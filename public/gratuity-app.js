// Gratuity and bonus page.
import { readAny } from '/readers.js';
import { gratuity, bonus, bonusSheets } from '/gratuity.js';
import { detectEmployees, employeesFromRows } from '/payroll.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { emps: [{ name: 'Employee 1', salary: 18000, months: 12 }], bonus: null, gTracked: false, bTracked: false };

function grat() {
  const r = gratuity({ wage: +$('#grWage').value || 0, join: $('#grJoin').value, exit: $('#grExit').value, reason: $('#grReason').value, covered: $('#grCovered').checked,
    fixedTerm: $('#grFixed').checked, received: $('#grPaid').value === '' ? null : +$('#grPaid').value, ceiling: +$('#grCeil').value || 2000000 });
  const s = r.service;
  $('#grOut').innerHTML = `<div class="grid4">${kpi('Gratuity payable', r.eligible ? inr(r.payable) : 'Not yet', r.eligible ? `${r.completed} year${r.completed === 1 ? '' : 's'} × ${inr(r.perYear)}` : 'needs five years of service', r.eligible ? 'good' : 'bad')}
    ${kpi('Service', `${s.years}y ${s.months}m ${s.days}d`, r.roundedUp ? 'over six months: rounded up' : '')}${kpi('Tax-free', inr(r.taxExempt), 'least of three limits')}${kpi('Taxable', inr(r.taxable), r.received !== r.payable ? `of ${inr(r.received)} paid` : '', r.taxable ? 'bad' : '')}</div>
  ${r.notes.length ? `<ul class="small" style="margin:8px 0 0">${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
  if (!S.gTracked) { track('gratuity_run', { eligible: r.eligible ? 1 : 0 }); S.gTracked = true; }
}

function rowsHtml() {
  $('#boRows').innerHTML = `<div class="tbl-wrap" style="margin-top:8px"><table class="inputs"><thead><tr><th>Employee</th><th class="num">Basic + DA a month (₹)</th><th class="num">Months worked</th><th></th></tr></thead><tbody>
  ${S.emps.slice(0, 200).map((e, i) => `<tr><td><input data-bi="${i}" data-f="name" value="${esc(e.name)}" aria-label="Name"></td><td class="num"><input type="number" data-bi="${i}" data-f="salary" value="${e.salary}" min="0" aria-label="Salary"></td><td class="num"><input type="number" data-bi="${i}" data-f="months" value="${e.months}" min="0" max="12" aria-label="Months"></td><td><button class="link" data-bdel="${i}" aria-label="Remove">×</button></td></tr>`).join('')}
  </tbody></table></div>`;
}

function bon() {
  const res = bonus(S.emps, { rate: +$('#boRate').value || 8.33, eligibleUpTo: +$('#boElig').value || 21000, calcCeiling: +$('#boCeil').value || 7000, minWage: +$('#boMin').value || 0 });
  S.bonus = res;
  const pro = isPro();
  $('#boExport').textContent = `Excel${pro ? '' : ' (Pro)'}`;
  $('#boOut').innerHTML = `<div class="grid4" style="margin-top:12px">${kpi('Bonus payable', inr(res.total))}${kpi('Eligible', `${res.eligible} of ${res.rows.length}`)}${kpi('Rate', `${res.rate}%`)}${kpi('Salary taken as', inr(res.base), 'a month, at most')}</div>
  ${table(['Employee', 'Basic + DA', 'Months', 'Eligible', 'Bonus'], res.rows.map((x) => [esc(x.name), inr(x.salary), x.months, x.eligible ? 'Yes' : `<span class="muted">No: ${esc(x.reason)}</span>`, inr(x.bonus)]), { num: [1, 2, 4], limit: FREE, pro, what: 'employees', reason: 'Every employee and the Excel register.' })}
  <p class="small muted">Check the limits and your state's minimum wage. Pay within eight months of the year end. An aid, not advice.</p>`;
  if (!S.bTracked && S.emps.length > 1) { track('bonus_run', { employees: S.emps.length }); S.bTracked = true; }
}

async function load(files) {
  try {
    const x = await bestSheet(files[0], detectEmployees, { readAny });
    if (!x.det.ok) throw new Error(`${files[0].name}: could not find the employee name and gross columns.`);
    const emps = employeesFromRows(x.rows, x.det);
    S.emps = emps.map((e) => ({ name: e.name, salary: (e.basic || 0) + (e.da || 0) || e.gross, months: 12 }));
    $('#boFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${plural(emps.length, 'employee')}: basic + DA taken as the monthly salary for 12 months`);
    track('file_loaded', { side: 'bonus', kind: 'table', ok: 1 });
  } catch (e) { $('#boFile').innerHTML = fileLine(esc(e.message || String(e)), true); }
  rowsHtml(); bon();
}

['#grWage', '#grJoin', '#grExit', '#grPaid', '#grCeil'].forEach((id) => $(id).addEventListener('input', grat));
['#grReason', '#grCovered', '#grFixed'].forEach((id) => $(id).addEventListener('change', grat));
['#boRate', '#boElig', '#boCeil', '#boMin'].forEach((id) => $(id).addEventListener('input', bon));
bindDrop($('#dropBo'), $('#fileBo'), load);
document.addEventListener('input', (e) => {
  const i = e.target.dataset?.bi, f = e.target.dataset?.f;
  if (i === undefined || !f) return;
  S.emps[+i][f] = f === 'name' ? e.target.value : +e.target.value || 0;
  bon();
});
document.addEventListener('click', async (e) => {
  if (e.target.dataset?.bdel !== undefined) { S.emps.splice(+e.target.dataset.bdel, 1); rowsHtml(); bon(); }
  if (e.target.id === 'boAdd') { S.emps.push({ name: `Employee ${S.emps.length + 1}`, salary: 15000, months: 12 }); rowsHtml(); bon(); }
  if (e.target.id === 'boSample') { e.preventDefault(); await load([await sampleFile('sample-payroll.csv')]); }
  if (e.target.id === 'boExport' && S.bonus) {
    if (!isPro()) { openUpgrade('The bonus register in Excel is a Pro feature.'); return; }
    downloadXlsx(bonusSheets(S.bonus), '2Bmatch-bonus.xlsx'); track('export', { what: 'bonus', rows: S.bonus.rows.length });
  }
});
grat(); rowsHtml(); bon();
onLicenseChange(bon);
