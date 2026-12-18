// Payroll page: PF, ESI, professional tax and net pay from an employee sheet, and the EPFO ECR file.
import { readAny } from '/readers.js';
import { PAY_EMP_FIELDS, detectEmployees, employeesFromRows, runPayroll, ecrText, payrollSheets } from '/payroll.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, downloadText } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, emps: null, res: null, tracked: false };
const now = new Date();
$('#prMonth').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

async function load(files) {
  try { S.file = await bestSheet(files[0], detectEmployees, { readAny }); track('file_loaded', { side: 'payroll', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'payroll', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#prFile').innerHTML = fileLine(esc(x.error), true); S.emps = null; build(); return; }
  S.emps = x.det.ok ? employeesFromRows(x.rows, x.det) : null;
  $('#prFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.emps ? plural(S.emps.length, 'employee') : 'could not find the name and gross columns: pick them below'}`, !S.emps) + mapperHtml('pr', x.rows, x.det, PAY_EMP_FIELDS);
  build();
}

function opts() {
  return { capEE: $('#prCap').value === 'cap', ceiling: +$('#prCeiling').value || 15000, esiLimit: +$('#prEsiLimit').value || 21000, pt: +$('#prPt').value || 0 };
}

function build() {
  if (!S.emps || !S.emps.length) { $('#prOut').innerHTML = ''; S.res = null; return; }
  const res = runPayroll(S.emps, opts());
  S.res = res;
  const pro = isPro(), t = res.totals;
  const noted = res.rows.filter((r) => r.notes.length);
  $('#prOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Payroll</h2><span class="small muted">${plural(res.rows.length, 'employee')}</span>
    <span class="right"><button class="btn btn-sm btn-ghost" id="prEcr">ECR file${pro ? '' : ' (Pro)'}</button> <button class="btn btn-sm" id="prExport">Excel register${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Gross', inr(t.gross))}${kpi('Net pay', inr(t.net))}${kpi('PF challan', inr(t.challan.ac1 + t.challan.ac2 + t.challan.ac10 + t.challan.ac21), `A/c 1 ${inr(t.challan.ac1)} · A/c 2 ${inr(t.challan.ac2)} · A/c 10 ${inr(t.challan.ac10)} · A/c 21 ${inr(t.challan.ac21)}`)}${kpi('ESI', inr(t.esiEE + t.esiER), `employee ${inr(t.esiEE)} · employer ${inr(t.esiER)}`)}</div>
  ${noted.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${noted.slice(0, 8).map((r) => `<li><b>${esc(r.name)}</b>: ${esc(r.notes.join('; '))}</li>`).join('')}${noted.length > 8 ? `<li>and ${noted.length - 8} more</li>` : ''}</ul></div>` : ''}
  <h3>Register</h3>
  ${table(['Employee', 'Gross', 'PF wages', 'PF 12%', 'EPS 8.33%', 'EPF employer', 'ESI 0.75%', 'ESI 3.25%', 'PT', 'TDS', 'Net pay', 'Cost'],
    res.rows.map((r) => [esc(r.name), inr(r.gross), inr(r.epfWages), inr(r.ee), inr(r.eps), inr(r.erDiff), r.esiCovered ? inr(r.esiEE) : '<span class="muted">–</span>', r.esiCovered ? inr(r.esiER) : '<span class="muted">–</span>', inr(r.pt), inr(r.tds), `<b>${inr(r.net)}</b>`, inr(r.cost)]),
    { num: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], limit: FREE, pro, what: 'employees', reason: 'Every employee, the Excel register and the ECR file.' })}
  <p class="small muted">EDLI (0.5% on wages up to the ceiling) is ${inr(t.edli)}; EPF admin charges (0.5%, at least ₹500) are ${inr(t.challan.ac2)}. ESI is rounded up to the next rupee. Rates and ceilings are the long-standing ones and can be changed above; check them, and the ECR format, on the EPFO and ESIC portals before you pay. An aid, not advice.</p>`;
  if (!S.tracked) { track('payroll_run', { employees: res.rows.length }); S.tracked = true; }
}

bindDrop($('#dropPr'), $('#filePr'), load);
onMapChange('pr', () => S.file?.det, PAY_EMP_FIELDS, parse);
['#prCap', '#prCeiling', '#prEsiLimit', '#prPt', '#prMonth'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  if (e.target.id === 'prSample') { e.preventDefault(); await load([await sampleFile('sample-payroll.csv')]); }
  if (e.target.id === 'prExport' && S.res) {
    if (!isPro()) { openUpgrade('The payroll register in Excel is a Pro feature.'); return; }
    downloadXlsx(payrollSheets(S.res, { month: $('#prMonth').value }), `2Bmatch-payroll-${$('#prMonth').value}.xlsx`); track('export', { what: 'payroll', rows: S.res.rows.length });
  }
  if (e.target.id === 'prEcr' && S.res) {
    if (!isPro()) { openUpgrade('The EPFO ECR file is a Pro feature.'); return; }
    const txt = ecrText(S.res);
    if (!txt) { alert('No employee has a UAN: add a UAN column.'); return; }
    downloadText(txt, `ECR-${$('#prMonth').value}.txt`); track('export', { what: 'ecr', rows: txt.split('\n').length });
  }
});
onLicenseChange(build);
