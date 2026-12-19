// Salary TDS page: one employee in a form, or a salary sheet for everyone; new vs old regime and monthly TDS.
import { readAny } from '/readers.js';
import { SAL_FIELDS, regimeTax, detectSalary, employeesFromRows, salaryTds, salaryTdsSheets } from '/salarytds.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, numVal } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, emps: null, res: null, tracked: false, oneTracked: false };
// Months of TDS left in the financial year, counting this month.
{ const m = new Date().getMonth() + 1; $("#stLeft").value = m >= 4 ? 16 - m : 4 - m; }

function one() {
  const e = { gross: numVal('s1Gross'), basic: numVal('s1Basic'), hra: numVal('s1Hra'), rent: numVal('s1Rent'), metro: $('#s1Metro').checked, c80: numVal('s1C80'), d80: numVal('s1D80'), nps1b: numVal('s1Nps'),
    homeLoan: numVal('s1Home'), empNps: numVal('s1EmpNps'), age: numVal('s1Age'), pt: 2500, otherDed: 0 };
  if (!e.gross) { $('#s1Out').innerHTML = ''; return; }
  const nw = regimeTax(e, true), od = regimeTax(e, false), better = nw.total <= od.total ? 'new' : 'old';
  const lines = (t) => t.lines.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="num">${inr(v)}</td></tr>`).join('');
  const col = (t, name) => `<div><h4 style="margin:0 0 6px">${name}${better === (name.startsWith('New') ? 'new' : 'old') ? ' <span class="pill pass">cheaper</span>' : ''}</h4><table class="small"><tbody>${lines(t)}
    <tr><td><b>Taxable income</b></td><td class="num"><b>${inr(t.income)}</b></td></tr><tr><td>Tax on slabs</td><td class="num">${inr(t.slab)}</td></tr>${t.rebate ? `<tr><td>Rebate / relief (87A)</td><td class="num">−${inr(t.rebate)}</td></tr>` : ''}
    ${t.surcharge ? `<tr><td>Surcharge</td><td class="num">${inr(t.surcharge)}</td></tr>` : ''}<tr><td>Cess 4%</td><td class="num">${inr(t.cess)}</td></tr><tr><td><b>Tax for the year</b></td><td class="num"><b>${inr(t.total)}</b></td></tr><tr><td>A month (12)</td><td class="num">${inr(Math.ceil(t.total / 12))}</td></tr></tbody></table></div>`;
  $('#s1Out').innerHTML = `<div class="grid2">${col(nw, 'New regime')}${col(od, 'Old regime')}</div><p class="small" style="margin:8px 0 0">The ${better} regime saves <b>${inr(Math.abs(nw.total - od.total))}</b> a year. Professional tax of ₹2,500 is assumed in the old regime.</p>`;
  if (!S.oneTracked) { track('salarytds_run', { employees: 1, mode: 'form' }); S.oneTracked = true; }
}

async function load(files) {
  try { S.file = await bestSheet(files[0], detectSalary, { readAny }); track('file_loaded', { side: 'salary', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'salary', code: 'other' }); }
  S.tracked = false; parse();
}
function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#stFile').innerHTML = fileLine(esc(x.error), true); S.emps = null; build(); return; }
  S.emps = x.det.ok ? employeesFromRows(x.rows, x.det, { monthly: $('#stMonthly').checked }) : null;
  $('#stFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.emps ? plural(S.emps.length, 'employee') : 'could not find the employee and gross salary columns: pick them below'}`, !S.emps) + mapperHtml('st', x.rows, x.det, SAL_FIELDS);
  build();
}
function build() {
  if (!S.emps || !S.emps.length) { $('#stOut').innerHTML = ''; S.res = null; return; }
  const res = salaryTds(S.emps, { monthsLeft: +$('#stLeft').value || 12 });
  S.res = res;
  const s = res.summary, pro = isPro();
  $('#stOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">TDS for each employee</h2><span class="small muted">${plural(s.employees, 'employee')} · ${res.monthsLeft} months left</span>
    <span class="right"><button class="btn btn-sm" id="stExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Tax for the year', inr(s.annualTax), 'under each employee\'s regime')}${kpi('TDS so far', inr(s.tdsSoFar))}${kpi('TDS a month from now', inr(s.monthly), `for ${res.monthsLeft} months`)}
    ${kpi('Could save by switching', s.couldSave, s.couldSave ? `${inr(s.saveTotal)} in all` : 'everyone is on the cheaper regime', s.couldSave ? 'bad' : 'good')}</div>
  ${table(['Employee', 'Regime', 'Gross', 'Tax (new)', 'Tax (old)', 'Cheaper', 'Tax for the year', 'TDS so far', 'Remaining', 'A month'],
    res.list.map((x) => [`${esc(x.employee)}${x.pan ? `<br><span class="small muted">${esc(x.pan)}</span>` : '<br><span class="small" style="color:var(--bad)">no PAN: 20% under 206AA if higher</span>'}`, esc(x.regime), inr(x.gross), inr(x.nw.total), inr(x.od.total),
      x.better === x.regime || !x.saving ? esc(x.better) : `<span class="pill warn">${esc(x.better)}: saves ${inr(x.saving)}</span>`, inr(x.chosen.total), inr(x.tdsSoFar), inr(x.remaining), `<b>${inr(x.monthly)}</b>`]),
    { num: [2, 3, 4, 6, 7, 8, 9], limit: FREE, pro, what: 'employees', reason: 'Every employee with the workings for both regimes in Excel.' })}
  <p class="small muted">The employee's declared regime decides TDS; an employee can choose the other regime when filing the return. Rent above ₹1 lakh a year needs the landlord's PAN for HRA. Perquisites, arrears, previous employment and other income are not included.</p>`;
  if (!S.tracked) { track('salarytds_run', { employees: s.employees, mode: 'file' }); S.tracked = true; }
}

document.querySelectorAll('[id^="s1"]').forEach((el) => el.addEventListener('input', one));
S.oneTracked = true; one(); S.oneTracked = false; // the opening example is not a use of the app
bindDrop($('#dropSt'), $('#fileSt'), load);
onMapChange('st', () => S.file?.det, SAL_FIELDS, parse);
$('#stLeft').addEventListener('input', build);
$('#stMonthly').addEventListener('input', parse);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'stSample') { e.preventDefault(); $('#stMonthly').checked = false; $('#stLeft').value = 4; await load([await sampleFile('sample-salary.csv')]); }
  if (e.target.id === 'stExport' && S.res) {
    if (!isPro()) { openUpgrade('Salary TDS for every employee, with the workings for both regimes, in Excel is a Pro feature.'); return; }
    downloadXlsx(salaryTdsSheets(S.res), '2Bmatch-salary-tds.xlsx'); track('export', { what: 'salarytds', rows: S.res.list.length });
  }
});
onLicenseChange(build);
