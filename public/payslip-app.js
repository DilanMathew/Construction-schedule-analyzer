// Payslip page: one printable payslip per employee from the salary sheet.
import { readAny } from '/readers.js';
import { SLIP_FIELDS, detectSlips, slipsFromRows, buildSlips, slipSheets } from '/payslip.js';
import { $, esc, inr, kpi, bindDrop, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 5;
const S = { file: null, emps: null, res: null, tracked: false };
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const now = new Date(); $('#psMonth').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
const monthLabel = () => { const v = $('#psMonth').value; return v ? `${MON[+v.slice(5, 7) - 1]} ${v.slice(0, 4)}` : ''; };
const monthDays = () => { const v = $('#psMonth').value; return v ? new Date(+v.slice(0, 4), +v.slice(5, 7), 0).getDate() : 30; };

async function load(files) {
  try { S.file = await bestSheet(files[0], detectSlips, { readAny }); track('file_loaded', { side: 'payslip', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'payslip', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#psFile').innerHTML = fileLine(esc(x.error), true); S.emps = null; build(); return; }
  S.emps = x.det.ok ? slipsFromRows(x.rows, x.det) : null;
  $('#psFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.emps ? plural(S.emps.length, 'employee') : 'could not find the name and gross columns: pick them below'}`, !S.emps) + mapperHtml('ps', x.rows, x.det, SLIP_FIELDS);
  build();
}

const lines = (list) => list.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="num">${inr(v, 2)}</td></tr>`).join('');
function slipHtml(s) {
  const pad = Math.max(s.earn.length, s.ded.length);
  const fill = (n) => '<tr><td>&nbsp;</td><td></td></tr>'.repeat(Math.max(0, pad - n));
  const kv = [['Employee', s.name], ['Code', s.code], ['Designation', s.designation], ['Department', s.dept], ['UAN', s.uan], ['ESI no.', s.ip], ['PAN', s.pan], ['Bank account', s.bank], ['Days paid', s.days ?? ''], ['LOP days', s.ncp || '']].filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return `<div class="card payslip" style="margin-top:16px;break-inside:avoid;page-break-after:always">
  <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b style="font-size:1.1rem">${esc($('#psCo').value || 'Your company')}</b><br><span class="small muted">${esc($('#psAddr').value)}</span></div><div style="text-align:right"><b>Payslip</b><br>${esc(monthLabel())}</div></div>
  <table class="kv" style="margin-top:10px;table-layout:fixed;overflow-wrap:anywhere"><tbody>${kv.reduce((h, x, i) => h + (i % 2 === 0 ? `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td>${kv[i + 1] ? `<td>${esc(kv[i + 1][0])}</td><td>${esc(kv[i + 1][1])}</td>` : '<td></td><td></td>'}</tr>` : ''), '')}</tbody></table>
  <div class="grid2" style="margin-top:10px;gap:12px"><table class="kv"><tbody><tr><td><b>Earnings</b></td><td class="num"><b>₹</b></td></tr>${lines(s.earn)}${fill(s.earn.length)}<tr><td><b>Gross earnings</b></td><td class="num"><b>${inr(s.gross, 2)}</b></td></tr></tbody></table>
  <table class="kv"><tbody><tr><td><b>Deductions</b></td><td class="num"><b>₹</b></td></tr>${lines(s.ded)}${fill(s.ded.length)}<tr><td><b>Total deductions</b></td><td class="num"><b>${inr(s.deductions, 2)}</b></td></tr></tbody></table></div>
  <p style="margin:10px 0 4px;font-size:1.05rem"><b>Net pay: ${inr(s.net, 2)}</b></p><p class="small" style="margin:0">${esc(s.words)}</p>
  ${s.employer.length ? `<p class="small muted" style="margin:8px 0 0">Employer contributions (not deducted): ${s.employer.map(([l, v]) => `${esc(l)} ${inr(v)}`).join(' · ')}</p>` : ''}
  <p class="small muted" style="margin:8px 0 0">This is a computer-generated payslip.</p></div>`;
}

function build() {
  if (!S.emps || !S.emps.length) { $('#psOut').innerHTML = ''; S.res = null; return; }
  const res = buildSlips(S.emps, { capEE: $('#psCap').value !== 'actual', pt: +$('#psPt').value || 0, monthDays: monthDays() });
  S.res = res;
  const pro = isPro(), t = res.totals, shown = pro ? res.slips : res.slips.slice(0, FREE);
  $('#psOut').innerHTML = `<div class="toolbar no-print" style="margin-top:22px"><h2 style="margin:0">Payslips for ${esc(monthLabel())}</h2><span class="small muted">${plural(res.slips.length, 'employee')}</span>
    <span class="right"><button class="btn btn-sm btn-ghost" id="psPrint">Print / save PDF</button> <button class="btn btn-sm" id="psExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4 no-print">${kpi('Gross pay', inr(t.gross))}${kpi('Deductions', inr(t.gross - t.net))}${kpi('Net pay', inr(t.net))}${kpi('Cost to employer', inr(t.cost))}</div>
  ${shown.map(slipHtml).join('')}
  ${!pro && res.slips.length > FREE ? `<div class="card no-print" style="margin-top:16px"><b>${res.slips.length - FREE} more payslip${res.slips.length - FREE === 1 ? '' : 's'}</b> with Pro. <button class="btn btn-sm" id="psMore">See Pro</button></div>` : ''}`;
  if (!S.tracked) { track('payslip_run', { employees: res.slips.length }); S.tracked = true; }
}

bindDrop($('#dropPs'), $('#filePs'), load);
onMapChange('ps', () => S.file?.det, SLIP_FIELDS, parse);
['#psCo', '#psAddr', '#psMonth', '#psPt'].forEach((id) => $(id).addEventListener('input', build));
$('#psCap').addEventListener('change', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'psSample') { e.preventDefault(); $('#psCo').value = 'Demo Engineering Pvt Ltd'; $('#psAddr').value = 'Plot 12, Demo Industrial Area, Pune 411000'; $('#psMonth').value = '2026-12'; $('#psPt').value = 200; await load([await sampleFile('sample-payroll.csv')]); }
  if (e.target.id === 'psPrint') window.print();
  if (e.target.id === 'psMore') openUpgrade('Payslips for every employee are a Pro feature; the free plan prints five.');
  if (e.target.id === 'psExport' && S.res) {
    if (!isPro()) { openUpgrade('The payslip register in Excel is a Pro feature.'); return; }
    downloadXlsx(slipSheets(S.res, { month: monthLabel() }), `2Bmatch-payslips-${$('#psMonth').value}.xlsx`); track('export', { what: 'payslip', rows: S.res.slips.length });
  }
});
onLicenseChange(build);
