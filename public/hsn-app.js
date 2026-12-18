// HSN summary page: read an item-wise sales register, build GSTR-1 Table 12 (B2B and B2C), show checks, export.
// The file is read in this tab; analytics send counts only.
import { readAny } from '/readers.js';
import * as R from '/recon.js';
import { hsnSummary, hsnSheets, hsnRow } from '/hsn.js';
import { buildXlsx } from '/xlsx.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FREE_ROWS = 10;
const state = { records: null, file: '', res: null };

$('#hsnGstin').value = localStorage.getItem('bm_ourgstin') || '';

async function load(file) {
  state.file = file.name;
  try {
    const items = await readAny(file.name, await file.arrayBuffer());
    const sheets = items.flatMap((it) => (it.kind === 'table' ? it.sheets : []));
    if (!sheets.length) throw new Error(`${file.name}: no spreadsheet found. Export the item-wise sales register to Excel or CSV.`);
    let best = null;
    for (const sh of sheets) { const det = R.detectColumns(sh.rows, { mode: 'sales' }); if (!best || det.score + ('hsn' in det.map ? 50 : 0) > best.score) best = { sh, det, score: det.score + ('hsn' in det.map ? 50 : 0) }; }
    if (!('hsn' in best.det.map)) throw new Error(`${file.name}: no HSN or SAC column found. Export an item-wise register that has an "HSN" or "HSN/SAC" column.`);
    state.records = R.tableToRecords(best.sh.rows, best.det, { src: 'books', mode: 'sales', withLines: true, file: file.name });
    if (!state.records.length) throw new Error(`${file.name}: no invoice lines found under the header row.`);
    $('#hsnFile').innerHTML = `<div class="fileitem"><span><b>${esc(file.name)}</b> · ${state.records.length} document${state.records.length === 1 ? '' : 's'} · ${state.records.reduce((n, r) => n + (r.lines?.length || 0), 0)} lines</span></div>`;
    track('file_loaded', { side: 'hsn', kind: 'table', n: state.records.length, ok: 1 });
    build();
  } catch (e) {
    state.records = null;
    $('#hsnFile').innerHTML = `<div class="fileitem bad"><span>${esc(e.message || e)}</span></div>`;
    $('#hsnOut').innerHTML = '';
    track('file_error', { side: 'hsn', code: /HSN/.test(e.message) ? 'nohsn' : /Save As/.test(e.message) ? 'xls' : 'other' });
  }
}

function table(rows, pro) {
  const shown = pro ? rows : rows.slice(0, FREE_ROWS);
  const head = ['HSN', 'Description', 'UQC', 'Quantity', 'Total value', 'Rate %', 'Taxable', 'IGST', 'CGST', 'SGST', 'Cess'];
  const num = (v) => (typeof v === 'number' ? R.fmtINR(v, 2).replace('₹', '') : esc(v));
  return `<div class="tbl-wrap"><table><thead><tr>${head.map((h, i) => `<th${i >= 3 ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>
  ${shown.map((r) => `<tr>${hsnRow(r).map((v, i) => `<td${i >= 3 ? ' class="num"' : ''}>${i === 0 && !v ? '<span class="pill fail">missing</span>' : i === 3 || i === 5 ? esc(v === '' ? '' : (+v).toLocaleString('en-IN')) : i >= 3 ? num(v) : esc(v)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>${!pro && rows.length > FREE_ROWS ? `<p class="small"><b>${rows.length - FREE_ROWS} more rows.</b> <button class="link" data-upgrade="hsn" data-reason="The full HSN summary and its Excel download.">See all with Pro</button></p>` : ''}`;
}

function build() {
  if (!state.records) return;
  const gstin = R.cleanGstin($('#hsnGstin').value);
  localStorage.setItem('bm_ourgstin', gstin);
  const res = hsnSummary(state.records, { aato: $('#hsnAato').value, ourGstin: R.validateGstin(gstin).ok ? gstin : '' });
  state.res = res;
  const pro = isPro();
  const b2b = res.rows.filter((r) => r.table === 'B2B'), b2c = res.rows.filter((r) => r.table === 'B2C');
  const tone = { error: 'fail', warn: 'warn', info: 'info' };
  $('#hsnOut').innerHTML = `
  <div class="toolbar" style="margin-top:22px"><h2 style="margin:0">HSN summary</h2><span class="small muted">${res.totals.documents} documents · ${res.totals.lines} lines · taxable ${R.fmtINR(res.totals.taxable)}</span>
    <span class="right"><button class="btn btn-sm" id="hsnExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  ${res.checks.length ? `<div class="card"><strong>Checks</strong><ul class="small" style="margin:6px 0 0">${res.checks.map(([l, t]) => `<li><span class="pill ${tone[l]}">${l}</span> ${esc(t)}</li>`).join('')}</ul></div>` : '<p><span class="pill pass">No problems found</span></p>'}
  <h3>B2B: supplies to registered customers (${b2b.length} rows, taxable ${R.fmtINR(res.totals.b2b)})</h3>${b2b.length ? table(b2b, pro) : '<p class="muted">None.</p>'}
  <h3>B2C: supplies to unregistered customers (${b2c.length} rows, taxable ${R.fmtINR(res.totals.b2c)})</h3>${b2c.length ? table(b2c, pro) : '<p class="muted">None.</p>'}
  <p class="small muted">An aid for GSTR-1 Table 12, built from your register. Check it before filing.</p>`;
  track('hsn_build', { docs: res.totals.documents, rows: res.rows.length, issues: res.checks.length });
}

function exportX() {
  if (!state.res) return;
  if (!isPro()) { openUpgrade('The HSN summary Excel (B2B, B2C and checks) is a Pro feature.'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(buildXlsx(hsnSheets(state.res)));
  a.download = '2Bmatch-HSN-summary.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  track('export', { what: 'hsn', rows: state.res.rows.length });
}

const drop = $('#dropHsn'), input = $('#fileHsn');
drop.addEventListener('click', (e) => { if (e.target.tagName !== 'A') input.click(); });
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
input.addEventListener('change', () => { if (input.files[0]) load(input.files[0]); input.value = ''; });
$('#hsnAato').addEventListener('change', build);
$('#hsnGstin').addEventListener('change', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'hsnExport') exportX();
  if (e.target.id === 'hsnSample') {
    e.preventDefault();
    const b = await (await fetch('/samples/sample-sales-items.csv')).blob();
    if (!$('#hsnGstin').value) $('#hsnGstin').value = '27ZZZCD0001Z1ZM';
    load(new File([b], 'sample-sales-items.csv'));
  }
});
onLicenseChange(build);
