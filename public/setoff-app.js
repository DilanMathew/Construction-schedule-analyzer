// GSTR-3B set-off calculator page. Runs locally.
import { setOff, setOffSheets, HEADS, HEAD_LABEL } from '/setoff.js';
import { $, inr, kpi, downloadXlsx } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const ROWS = [['liability', 'Tax payable (forward charge)'], ['rcm', 'Tax payable under reverse charge (cash only)'], ['itc', 'ITC available (credit ledger + this month)'], ['cashBal', 'Balance in the cash ledger']];
const SAMPLE = { liability: { igst: 84000, cgst: 61000, sgst: 61000, cess: 0 }, rcm: { igst: 0, cgst: 4500, sgst: 4500, cess: 0 }, itc: { igst: 120000, cgst: 22000, sgst: 15000, cess: 0 }, cashBal: { igst: 0, cgst: 2000, sgst: 0, cess: 0 } };
let tracked = false, last = null;

$('#soGrid').innerHTML = `<thead><tr><th></th>${HEADS.map((h) => `<th class="num">${HEAD_LABEL[h]} (₹)</th>`).join('')}</tr></thead><tbody>${ROWS.map(([k, l]) => `<tr><td>${l}</td>${HEADS.map((h) => `<td><input type="number" min="0" step="0.01" inputmode="decimal" data-k="${k}:${h}" aria-label="${l} ${HEAD_LABEL[h]}"></td>`).join('')}</tr>`).join('')}</tbody>`;

function read() {
  const o = Object.fromEntries(ROWS.map(([k]) => [k, {}]));
  document.querySelectorAll('#soGrid input').forEach((i) => { const [k, h] = i.dataset.k.split(':'); o[k][h] = +i.value || 0; });
  return o;
}

function calc() {
  const input = read();
  const any = Object.values(input).some((o) => Object.values(o).some(Boolean));
  if (!any) { $('#soOut').innerHTML = ''; last = null; return; }
  const r = setOff(input);
  last = { input, r };
  const cell = (v) => (v ? inr(v, 2) : '<span class="muted">–</span>');
  $('#soOut').innerHTML = `<div class="toolbar" style="margin-top:20px"><h2 style="margin:0">Set-off</h2><span class="right"><button class="btn btn-sm" id="soExport">Excel${isPro() ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Total payable', inr(r.totals.liability))}${kpi('Paid from ITC', inr(r.totals.itcUsed), '', 'good')}${kpi('Paid in cash', inr(r.totals.cash), `deposit ${inr(r.totals.deposit)} after the cash ledger balance`, r.totals.cash ? 'bad' : 'good')}${kpi('ITC carried forward', inr(r.totals.carry))}</div>
  <h3>How the credit is used (GSTR-3B Table 6.1)</h3>
  <div class="tbl-wrap"><table><thead><tr><th>Paid from</th>${HEADS.map((h) => `<th class="num">${HEAD_LABEL[h]}</th>`).join('')}<th class="num">Left over</th></tr></thead><tbody>
  ${HEADS.map((f) => `<tr><td>${HEAD_LABEL[f]} credit</td>${HEADS.map((t) => `<td class="num">${cell(r.use[f][t])}</td>`).join('')}<td class="num">${cell(r.carry[f])}</td></tr>`).join('')}
  <tr><td><b>Cash</b></td>${HEADS.map((t) => `<td class="num"><b>${cell(r.cash[t])}</b></td>`).join('')}<td></td></tr>
  <tr><td>Cash to deposit (PMT-06)</td>${HEADS.map((t) => `<td class="num">${cell(r.deposit[t])}</td>`).join('')}<td></td></tr></tbody></table></div>
  <p class="small muted">IGST credit is used for IGST first and must be used up before CGST or SGST credit; what is left of it goes first where CGST and SGST credit fall short, so the cash is the least the rules allow. The portal also lets you choose the split. Cash in one head of the cash ledger cannot pay another head without a PMT-09 transfer. Interest and late fee are paid in cash. An aid, not tax advice.</p>`;
  if (!tracked) { track('calc_use', { what: 'setoff' }); tracked = true; }
}

document.addEventListener('input', (e) => { if (e.target.closest('#soGrid')) calc(); });
document.addEventListener('click', (e) => {
  if (e.target.id === 'soSample') { e.preventDefault(); document.querySelectorAll('#soGrid input').forEach((i) => { const [k, h] = i.dataset.k.split(':'); i.value = SAMPLE[k][h] || ''; }); calc(); }
  if (e.target.id === 'soClear') { e.preventDefault(); document.querySelectorAll('#soGrid input').forEach((i) => { i.value = ''; }); calc(); }
  if (e.target.id === 'soExport' && last) {
    if (!isPro()) { openUpgrade('The set-off working in Excel is a Pro feature.'); return; }
    downloadXlsx(setOffSheets(last.input, last.r), '2Bmatch-GST-set-off.xlsx'); track('export', { what: 'setoff' });
  }
});
onLicenseChange(calc);
