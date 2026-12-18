// TDS vs Form 26AS page: the TRACES text file (or an AIS / TDS sheet) against the TDS ledger in the books.
import { readAny } from '/readers.js';
import { parse26as, TDS_FIELDS, detectTds, tdsFromRows, reconcileTds, TDS_STATUS, tdsSheets } from '/tds26as.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { form: null, books: null, res: null, tracked: false };

async function read(file, side) {
  try {
    const items = await readAny(file.name, await file.arrayBuffer());
    const sheets = items.flatMap((it) => (it.kind === 'table' ? it.sheets : []));
    if (!sheets.length) throw new Error(`${file.name}: no table found. Use the 26AS text file, Excel or CSV.`);
    if (side === 'form') for (const sh of sheets) { const p = parse26as(sh.rows); if (p) { track('file_loaded', { side: 'tds26as', kind: 'text', ok: 1 }); return { name: file.name, kind: '26as', ...p }; } }
    let best = null;
    for (const sh of sheets) { const det = detectTds(sh.rows); if (!best || det.score > best.det.score) best = { name: file.name, rows: sh.rows, det }; }
    track('file_loaded', { side: side === 'form' ? 'tds26as' : 'tdsbooks', kind: 'table', ok: best.det.ok ? 1 : 0 });
    return best;
  } catch (e) { track('file_error', { side: 'tds', code: 'other' }); return { name: file.name, error: e.message || String(e) }; }
}

const entriesOf = (x) => (!x || x.error ? null : x.kind === '26as' ? x.deductors : x.det.ok ? tdsFromRows(x.rows, x.det) : null);

function files() {
  const line = (x, el, key) => {
    if (!x) { $(el).innerHTML = ''; return; }
    if (x.error) { $(el).innerHTML = fileLine(esc(x.error), true); return; }
    const es = entriesOf(x);
    const what = x.kind === '26as' ? `Form 26AS${x.fy ? ` ${esc(x.fy)}` : ''}${x.pan ? ` · PAN ${esc(x.pan)}` : ''} · ${plural(x.deductors.length, 'deductor')}${Object.keys(x.skipped).length ? ` · parts ${Object.keys(x.skipped).join(', ')} left out` : ''}`
      : es ? plural(es.length, 'entry', 'entries') : 'could not find the party and TDS columns: pick them below';
    $(el).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${what}`, !es) + (x.kind === '26as' ? '' : mapperHtml(key, x.rows, x.det, TDS_FIELDS));
  };
  line(S.form, '#tfFile', 'tf'); line(S.books, '#tbFile', 'tb');
  build();
}

function build() {
  const F = entriesOf(S.form), B = entriesOf(S.books);
  if (!F || !B) { $('#tdsOut').innerHTML = F || B ? '<p class="muted" style="margin-top:18px">Add the other file to reconcile.</p>' : ''; S.res = null; return; }
  const res = reconcileTds(B, F, { tolerance: Math.max(0, +$('#tdsTol').value || 0) });
  S.res = res;
  const s = res.summary, pro = isPro();
  $('#tdsOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">TDS reconciliation</h2><span class="small muted">${plural(s.deductors, 'deductor')}</span>
    <span class="right"><button class="btn btn-sm" id="tdsExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('TDS in books', inr(s.booksTds))}${kpi('TDS in 26AS', inr(s.formTds), `${s.diff >= 0 ? '+' : ''}${inr(s.diff)} vs books`)}
    ${kpi('Credit at risk', inr(s.atRisk), `${s.short + s.missing} deductor${s.short + s.missing === 1 ? '' : 's'} to chase`, s.atRisk ? 'bad' : 'good')}${kpi('In 26AS, not in books', inr(s.extraTds), `${s.extra + s.excess} deductor${s.extra + s.excess === 1 ? '' : 's'}`, s.extraTds ? 'bad' : '')}</div>
  ${s.pending ? `<p class="small"><span class="pill warn">${s.pending}</span> 26AS entries have a booking status other than F (final): the deductor's return has a mismatch to fix.</p>` : ''}
  ${table(['Status', 'Deductor', 'TAN', 'Sections', 'Income in books', 'Paid / credited (26AS)', 'TDS in books', 'TDS in 26AS', 'Difference', 'What to do'],
    res.rows.map((x) => [`<span class="pill ${TDS_STATUS[x.status].tone}">${TDS_STATUS[x.status].label}</span>`, `${esc(x.name)}${x.booksName && x.booksName.toLowerCase() !== x.name.toLowerCase() ? `<br><span class="small muted">books: ${esc(x.booksName)}</span>` : ''}${x.kind === 'TCS' ? ' <span class="pill info">TCS</span>' : ''}`,
      esc(x.tan), esc(x.sections), inr(x.booksAmount), inr(x.formAmount), inr(x.booksTds), inr(x.formTds), x.diff ? `<b>${inr(x.diff)}</b>` : '0', `<span class="small">${esc(TDS_STATUS[x.status].action)}${x.pending ? ` ${x.pending} entr${x.pending === 1 ? 'y is' : 'ies are'} not final.` : ''}</span>`]),
    { num: [4, 5, 6, 7, 8], limit: FREE, pro, what: 'deductors', reason: 'Every deductor and the Excel report.' })}
  <p class="small muted">Claim TDS only as it appears in Form 26AS and the AIS on the day you file. An aid, not tax advice.</p>`;
  if (!S.tracked) { track('tds_run', { deductors: s.deductors, short: s.short, missing: s.missing, extra: s.extra, text: S.form.kind === '26as' ? 1 : 0 }); S.tracked = true; }
}

bindDrop($('#dropTf'), $('#fileTf'), async (f) => { S.form = await read(f[0], 'form'); S.tracked = false; files(); });
bindDrop($('#dropTb'), $('#fileTb'), async (f) => { S.books = await read(f[0], 'books'); S.tracked = false; files(); });
onMapChange('tf', () => S.form?.det, TDS_FIELDS, files);
onMapChange('tb', () => S.books?.det, TDS_FIELDS, files);
$('#tdsTol').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'tdsSample') {
    e.preventDefault();
    S.form = await read(await sampleFile('sample-26as.txt'), 'form'); S.books = await read(await sampleFile('sample-tds-books.csv'), 'books'); S.tracked = false; files();
  }
  if (e.target.id === 'tdsExport' && S.res) {
    if (!isPro()) { openUpgrade('The TDS reconciliation in Excel is a Pro feature.'); return; }
    downloadXlsx(tdsSheets(S.res, { fy: S.form?.fy || '', pan: S.form?.pan || '' }), '2Bmatch-TDS-26AS-reconciliation.xlsx'); track('export', { what: 'tds', rows: S.res.rows.length });
  }
});
onLicenseChange(build);
