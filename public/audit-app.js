// Audit checks page: cash limits, duplicates, round sums, Sunday entries, voucher gaps and negative cash.
import { readAny } from '/readers.js';
import { AUD_FIELDS, detectAudit, entriesFromRows, runAuditChecks, CHECKS, auditSheets } from '/auditchecks.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, entries: null, res: null, tracked: false };

async function load(files) {
  try { S.file = await bestSheet(files[0], detectAudit, { readAny }); track('file_loaded', { side: 'audit', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'audit', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#auFile').innerHTML = fileLine(esc(x.error), true); S.entries = null; build(); return; }
  S.entries = x.det.ok ? entriesFromRows(x.rows, x.det, { cashBook: $('#auCash').checked }) : null;
  const dates = S.entries?.map((e) => e.date).sort() || [];
  $('#auFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.entries ? `${plural(S.entries.length, 'entry', 'entries')}${dates.length ? `, ${dmy(dates[0])} to ${dmy(dates[dates.length - 1])}` : ''}${S.entries.opening ? ` · opening cash ${inr(S.entries.opening)}` : ''}` : 'could not find the date, particulars and amount columns: pick them below'}`, !S.entries)
    + mapperHtml('au', x.rows, x.det, AUD_FIELDS);
  build();
}

function build() {
  if (!S.entries || !S.entries.length) { $('#auOut').innerHTML = ''; S.res = null; return; }
  const open = $('#auOpen').value === '' ? null : +$('#auOpen').value;
  const res = runAuditChecks(S.entries, { cashLimit: Math.max(0, +$('#auLimit').value || 10000), from: $('#auFrom').value, to: $('#auTo').value, opening: open });
  S.res = res;
  const c = res.counts, a = res.amounts, pro = isPro();
  const limits = c.cashPay + c.cashRec + c.cashLoan;
  $('#auOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Findings</h2><span class="small muted">${plural(res.findings.length, 'finding')} in ${plural(res.entries, 'entry', 'entries')}</span>
    <span class="right"><button class="btn btn-sm" id="auExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Over the cash limits', limits, limits ? `${inr(a.cashPay + a.cashRec + a.cashLoan)} in all` : 'none found', limits ? 'bad' : 'good')}
    ${kpi('Days with negative cash', c.negative, res.cash?.low ? `lowest ${inr(res.cash.low.bal)} on ${dmy(res.cash.low.date)}` : '', c.negative ? 'bad' : 'good')}
    ${kpi('Possible duplicates', c.duplicate, '', c.duplicate ? 'bad' : '')}${kpi('Other entries to look at', c.round + c.sunday + c.noNarration + c.gap + c.outside, 'round sums, Sundays, no narration, gaps')}</div>
  <div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Check</th><th class="num">Found</th><th class="num">Amount</th><th>What it means</th></tr></thead><tbody>
  ${Object.entries(CHECKS).map(([k, x]) => `<tr><td><span class="pill ${c[k] ? x.tone : 'pass'}">${c[k] ? c[k] : 'none'}</span> ${esc(x.label)}</td><td class="num">${c[k]}</td><td class="num">${a[k] ? inr(a[k]) : ''}</td><td class="small">${esc(x.note)}</td></tr>`).join('')}</tbody></table></div>
  <h3>Entries</h3>
  ${table(['Check', 'Date', 'Party / ledger', 'Amount', 'Rows in your file', 'Detail'],
    res.findings.map((f) => [`<span class="pill ${CHECKS[f.check].tone}">${esc(CHECKS[f.check].label)}</span>`, dmy(f.date), esc(f.party), f.check === 'gap' ? `${f.amount} missing` : inr(f.amount), esc(f.rows.join(', ')), esc(f.detail)]),
    { num: [3], limit: FREE, pro, what: 'findings', reason: 'Every finding and the Excel report.' })}
  <p class="small muted">Section numbers are those of the Income-tax Act, 1961, carried into the 2025 Act: check the sections and exceptions for your year. An aid for review, not an audit opinion.</p>`;
  if (!S.tracked) { track('audit_run', { entries: res.entries, findings: res.findings.length, limits }); S.tracked = true; }
}

bindDrop($('#dropAu'), $('#fileAu'), load);
onMapChange('au', () => S.file?.det, AUD_FIELDS, parse);
$('#auCash').addEventListener('change', parse);
['#auOpen', '#auFrom', '#auTo', '#auLimit'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  if (e.target.id === 'auSample') { e.preventDefault(); $('#auCash').checked = true; $('#auFrom').value = '2026-04-01'; $('#auTo').value = '2026-06-30'; await load([await sampleFile('sample-cash-book.csv')]); }
  if (e.target.id === 'auExport' && S.res) {
    if (!isPro()) { openUpgrade('The audit findings in Excel are a Pro feature.'); return; }
    downloadXlsx(auditSheets(S.res), '2Bmatch-audit-checks.xlsx'); track('export', { what: 'audit', rows: S.res.findings.length });
  }
});
onLicenseChange(build);
