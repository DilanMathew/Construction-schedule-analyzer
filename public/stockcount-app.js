// Physical stock count page: book stock against the count sheet, shortages and excesses, and the adjustment entry.
import { readAny } from '/readers.js';
import { SC_FIELDS, SC_STATUS, detectStock, stockFromRows, reconcileCount, stockCountSheets } from '/stockcount.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const SIDES = { scB: { out: '#scBFile', what: 'line' }, scC: { out: '#scCFile', what: 'counted line' } };
const S = { file: {}, lines: {}, res: null, filter: '', tracked: false };

async function load(side, files) {
  try { S.file[side] = await bestSheet(files[0], detectStock, { readAny }); track('file_loaded', { side: side === 'scB' ? 'book_stock' : 'stock_count', kind: 'table', ok: S.file[side].det.ok ? 1 : 0 }); }
  catch (e) { S.file[side] = { error: e.message || String(e) }; track('file_error', { side: side === 'scB' ? 'book_stock' : 'stock_count', code: 'other' }); }
  S.tracked = false; S.filter = ''; parse(side);
}
function parse(side) {
  const x = S.file[side], sd = SIDES[side];
  if (!x) return;
  if (x.error) { $(sd.out).innerHTML = fileLine(esc(x.error), true); S.lines[side] = null; build(); return; }
  S.lines[side] = x.det.ok ? stockFromRows(x.rows, x.det) : null;
  $(sd.out).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.lines[side] ? plural(S.lines[side].length, sd.what) : 'could not find the item code column: pick it below'}`, !S.lines[side]) + mapperHtml(side, x.rows, x.det, SC_FIELDS);
  build();
}

function build() {
  const book = S.lines.scB, count = S.lines.scC || [];
  if (!book || !book.length) { $('#scOut').innerHTML = ''; S.res = null; return; }
  if (!count.length && !book.some((x) => x.counted !== null)) { $('#scOut').innerHTML = '<p class="small muted" style="margin-top:18px">Add the count sheet, or a book stock file with a counted quantity column.</p>'; S.res = null; return; }
  const res = reconcileCount(book, count, { tolPct: Math.max(0, +$('#scPct').value || 0), tolValue: Math.max(0, +$('#scVal').value || 0), byLocation: $('#scLoc').checked });
  S.res = res;
  const s = res.summary, pro = isPro();
  const list = S.filter ? res.lines.filter((x) => x.status === S.filter) : res.lines.filter((x) => x.status !== 'ok');
  $('#scOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Count vs books</h2><span class="small muted">${plural(s.items, 'item')}${res.useLoc ? ' by location' : ''} · book value ${inr(s.bookValue)}</span>
    <span class="right"><button class="btn btn-sm" id="scExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Shortages', inr(-s.shortage), `${res.counts.shortage} items`, s.shortage ? 'bad' : 'good')}${kpi('Excesses', inr(s.excess), `${res.counts.excess + res.counts.notInBooks} items`)}
    ${kpi('Net difference', `${s.net < 0 ? '−' : ''}${inr(Math.abs(s.net))}`, 'at book rates', s.net < 0 ? 'bad' : '')}${kpi('Count accuracy', `${s.accuracy}%`, s.notCounted ? `${s.notCounted} not counted (${inr(s.uncountedValue)})` : 'every item counted', s.notCounted ? 'bad' : 'good')}</div>
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-scf="${k}"><span class="pill ${SC_STATUS[k].tone}">${n}</span> ${esc(SC_STATUS[k].label)}</button>`).join(' &nbsp; ')}
    ${S.filter ? ' &nbsp; <button class="link" data-scf="">Show differences only</button>' : ''}</p>
  ${list.length ? table(['Item', ...(res.useLoc ? ['Location'] : []), 'Book qty', 'Counted', 'Difference', '%', 'Rate', 'Value difference', 'Status'],
    list.map((x) => [`${esc(x.item)}${x.name ? `<br><span class="small muted">${esc(x.name)}</span>` : ''}`, ...(res.useLoc ? [esc(x.location)] : []), `${x.book} ${esc(x.unit)}`, x.counted ?? '—', x.diff ?? '', x.pct === null ? '' : `${x.pct}%`, inr(x.rate, 2), inr(x.value), `<span class="pill ${SC_STATUS[x.status].tone}">${esc(SC_STATUS[x.status].label)}</span>`]),
    { num: res.useLoc ? [2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6], limit: FREE, pro, what: 'items', reason: 'Every item, the recount list and the adjustment entry in Excel.' }) : '<p>Every counted item agrees with the books.</p>'}
  <h3>Adjustment entry</h3>
  ${table(['Debit', 'Credit', 'Amount'], [['Stock shortage / loss (P&L)', 'Inventory', inr(-s.shortage)], ['Inventory', 'Stock excess (P&L)', inr(s.excess)]], { num: [2] })}
  <p class="small muted">Recount large and unusual differences before posting. Items in the books but not counted are not in the entry: count them or explain them. Reverse GST input credit on goods lost or written off. Value at the book rate; use net realisable value if lower.</p>`;
  if (!S.tracked) { track('stockcount_run', { items: s.items, short: res.counts.shortage }); S.tracked = true; }
}

bindDrop($('#dropScB'), $('#fileScB'), (f) => load('scB', f));
bindDrop($('#dropScC'), $('#fileScC'), (f) => load('scC', f));
for (const side of Object.keys(SIDES)) onMapChange(side, () => S.file[side]?.det, SC_FIELDS, () => parse(side));
['#scPct', '#scVal', '#scLoc'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-scf]');
  if (f) { S.filter = f.dataset.scf; build(); return; }
  if (e.target.id === 'scSample') {
    e.preventDefault(); $('#scPct').value = 1; $('#scVal').value = 0; $('#scLoc').checked = true;
    const [b, c] = await Promise.all([sampleFile('sample-book-stock.csv'), sampleFile('sample-stock-count.csv')]);
    await load('scB', [b]); await load('scC', [c]);
  }
  if (e.target.id === 'scExport' && S.res) {
    if (!isPro()) { openUpgrade('The stock count reconciliation and adjustment entry in Excel are a Pro feature.'); return; }
    downloadXlsx(stockCountSheets(S.res), '2Bmatch-stock-count-reconciliation.xlsx'); track('export', { what: 'stockcount', rows: S.res.lines.length });
  }
});
onLicenseChange(build);
