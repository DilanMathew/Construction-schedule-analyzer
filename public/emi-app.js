// Loan EMI page: EMI, amortisation schedule, financial-year split, prepayment and the true rate of a flat-rate loan.
import { schedule, flatToEffective, emiSheets } from '/emi.js';
import { $, esc, inr, kpi, table, downloadXlsx, todayIso, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 24;
const S = { res: null, args: null, tracked: false };
const next5 = () => { const d = new Date(`${todayIso()}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1, 5); return d.toISOString().slice(0, 10); };
$('#emiFirst').value = next5();

function build() {
  const p = +$('#emiP').value || 0, rate = Math.max(0, +$('#emiR').value || 0), n = Math.min(600, Math.max(1, Math.round(+$('#emiN').value || 0)));
  const pre = +$('#emiPre').value || 0, at = Math.max(1, Math.round(+$('#emiPreAt').value || 1));
  if (!(p > 0)) { $('#emiOut').innerHTML = ''; return; }
  let res;
  try { res = schedule({ p, rate, n, first: $('#emiFirst').value || '', prepay: pre > 0 ? [{ month: at, amount: pre }] : [], mode: $('#emiMode').value }); }
  catch (e) { $('#emiOut').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  S.res = res; S.args = { p, rate, n };
  const t = res.totals, pro = isPro();
  $('#emiOut').innerHTML = `<div class="toolbar" style="margin-top:18px"><h2 style="margin:0">EMI ${inr(res.emi)}</h2><span class="small muted">${n} months at ${rate}%</span>
    <span class="right"><button class="btn btn-sm" id="emiExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Total interest', inr(t.interest), `${p ? (t.interest / p * 100).toFixed(1) : 0}% of the loan`)}${kpi('Total paid', inr(t.paid))}
    ${kpi('Loan ends', t.lastDate ? dmy(t.lastDate) : `after ${t.months} months`, `${t.months} EMIs${t.monthsSaved ? `, ${t.monthsSaved} fewer` : ''}`)}${kpi('Saved by prepaying', inr(t.interestSaved), pre > 0 ? `${inr(pre)} after EMI ${at}` : 'add a prepayment to see', t.interestSaved ? 'good' : '')}</div>
  <h3>By financial year</h3>
  <div class="tbl-wrap"><table><thead><tr><th>Year</th><th class="num">Interest</th><th class="num">Principal</th><th class="num">Prepaid</th><th class="num">Balance at year end</th></tr></thead><tbody>
  ${res.fy.map((g) => `<tr><td>${esc(g.fy)}</td><td class="num">${inr(g.interest)}</td><td class="num">${inr(g.principal)}</td><td class="num">${g.prepaid ? inr(g.prepaid) : ''}</td><td class="num">${inr(g.closing)}</td></tr>`).join('')}</tbody></table></div>
  <h3>Schedule</h3>
  ${table(['No.', 'Date', 'Opening', 'EMI', 'Interest', 'Principal', 'Prepaid', 'Closing'], res.rows.map((r) => [r.k, dmy(r.date), inr(r.opening), inr(r.emi, 2), inr(r.interest, 2), inr(r.principal, 2), r.prepaid ? inr(r.prepaid) : '', inr(r.closing)]),
    { num: [2, 3, 4, 5, 6, 7], limit: FREE, pro, what: 'months', reason: 'The full schedule and the Excel download.' })}
  <p class="small muted">Reducing balance with monthly rests. Your lender's figures may differ by a few rupees (rounding, broken-period interest, day count). An aid, not advice.</p>`;
  if (!S.tracked) { track('emi_run', { months: n, prepay: pre > 0 ? 1 : 0 }); S.tracked = true; }
}

function flat() {
  const r = Math.max(0, +$('#flatR').value || 0), n = Math.max(1, Math.round(+$('#flatN').value || 1));
  const x = flatToEffective(r, n);
  $('#flatOut').innerHTML = `A flat ${r}% for ${n} months works out to about <b>${x.rate}% a year</b> on the reducing balance (EMI ${inr(x.emi)} on every ₹1,00,000 borrowed).`;
}

['#emiP', '#emiR', '#emiN', '#emiFirst', '#emiPre', '#emiPreAt'].forEach((id) => $(id).addEventListener('input', build));
$('#emiMode').addEventListener('change', build);
['#flatR', '#flatN'].forEach((id) => $(id).addEventListener('input', flat));
document.addEventListener('click', (e) => {
  if (e.target.id === 'emiExport' && S.res) {
    if (!isPro()) { openUpgrade('The full amortisation schedule in Excel is a Pro feature.'); return; }
    downloadXlsx(emiSheets(S.res, S.args), '2Bmatch-loan-schedule.xlsx'); track('export', { what: 'emi', rows: S.res.rows.length });
  }
});
build(); flat();
onLicenseChange(build);
