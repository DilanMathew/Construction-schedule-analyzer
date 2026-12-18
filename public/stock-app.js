// Stock valuation page: FIFO and weighted average from a stock movement register, with ageing.
import { readAny } from '/readers.js';
import { STK_FIELDS, detectStock, movementsFromRows, valueStock, stockSheets, AGE_BUCKETS } from '/stockval.js';
import { $, esc, inr, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, moves: null, res: null, tracked: false };
$('#skAsOf').value = todayIso();

async function load(files) {
  try { S.file = await bestSheet(files[0], detectStock, { readAny }); track('file_loaded', { side: 'stock', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'stock', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#skFile').innerHTML = fileLine(esc(x.error), true); S.moves = null; build(); return; }
  S.moves = x.det.ok ? movementsFromRows(x.rows, x.det) : null;
  $('#skFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.moves ? `${plural(S.moves.length, 'movement')} of ${plural(new Set(S.moves.map((m) => m.item)).size, 'item')}` : 'could not find the date, item and quantity columns: pick them below'}`, !S.moves) + mapperHtml('sk', x.rows, x.det, STK_FIELDS);
  build();
}

function build() {
  if (!S.moves || !S.moves.length) { $('#skOut').innerHTML = ''; S.res = null; return; }
  const res = valueStock(S.moves, { asOf: $('#skAsOf').value || null, slowDays: +$('#skSlow').value || 180 });
  S.res = res;
  const pro = isPro(), t = res.totals;
  const held = res.items.filter((x) => x.qty > 0);
  $('#skOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Closing stock</h2><span class="small muted">${plural(held.length, 'item')} in stock</span>
    <span class="right"><button class="btn btn-sm" id="skExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('FIFO value', inr(t.fifo))}${kpi('Weighted average value', inr(t.avg), `${t.fifo ? (t.avg >= t.fifo ? '+' : '') + inr(t.avg - t.fifo) : ''} vs FIFO`)}${kpi('Older than 180 days', inr(t.ages[2] + t.ages[3]), 'FIFO layers', t.ages[2] + t.ages[3] ? 'bad' : '')}${kpi('Slow-moving items', t.slow, `${inr(t.slowValue)} at FIFO`, t.slow ? 'bad' : '')}</div>
  ${res.warnings.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${res.warnings.slice(0, 8).map((w) => `<li>${esc(w)}</li>`).join('')}${res.warnings.length > 8 ? `<li>and ${res.warnings.length - 8} more</li>` : ''}</ul></div>` : ''}
  <h3>Valuation</h3>
  ${table(['Item', 'Closing qty', 'FIFO value', 'FIFO rate', 'Average value', 'Average rate', ...AGE_BUCKETS, 'Days since last issue'],
    res.items.map((x) => [`${esc(x.item)}${x.slow ? ' <span class="pill warn">slow</span>' : ''}${x.negative ? ' <span class="pill fail">negative</span>' : ''}`, `${x.qty} ${esc(x.unit)}`, inr(x.fifo), inr(x.fifoRate, 2), inr(x.avg), inr(x.avgRate, 2), ...x.ages.map((a) => (a ? inr(a) : '')), x.idle]),
    { num: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], limit: FREE, pro, what: 'items', reason: 'Every item, the ageing and the Excel report.' })}
  <p class="small muted">FIFO and weighted average (moving, after each receipt) are both allowed by AS 2 and Ind AS 2; stock is carried at the lower of cost and net realisable value, so look hard at old and slow-moving lines. An aid, not advice.</p>`;
  if (!S.tracked) { track('stock_run', { items: res.items.length, moves: S.moves.length }); S.tracked = true; }
}

bindDrop($('#dropSk'), $('#fileSk'), load);
onMapChange('sk', () => S.file?.det, STK_FIELDS, parse);
['#skAsOf', '#skSlow'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  if (e.target.id === 'skSample') { e.preventDefault(); $('#skAsOf').value = '2026-12-31'; await load([await sampleFile('sample-stock.csv')]); }
  if (e.target.id === 'skExport' && S.res) {
    if (!isPro()) { openUpgrade('The stock valuation and ageing in Excel is a Pro feature.'); return; }
    downloadXlsx(stockSheets(S.res), `2Bmatch-stock-valuation-${S.res.asOf}.xlsx`); track('export', { what: 'stock', rows: S.res.items.length });
  }
});
onLicenseChange(build);
