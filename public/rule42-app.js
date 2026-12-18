// Rule 42 common credit reversal page. Runs locally.
import { rule42, rule42Annual, rule42Sheets, R42_HEADS } from '/rule42.js';
import { $, inr, kpi, esc, downloadXlsx } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const ROWS = [['T', 'T: total ITC on inputs and input services'], ['T1', 'T1: used only for non-business purposes'], ['T2', 'T2: used only for exempt supplies'], ['T3', 'T3: blocked under section 17(5)'], ['T4', 'T4: used only for taxable supplies (incl. zero-rated)']];
const LABEL = { igst: 'IGST', cgst: 'CGST', sgst: 'SGST/UTGST', cess: 'Cess' };
const SAMPLE = { T: { igst: 40000, cgst: 60000, sgst: 60000 }, T1: { cgst: 2000, sgst: 2000 }, T2: { igst: 5000, cgst: 3000, sgst: 3000 }, T3: { cgst: 4000, sgst: 4000 }, T4: { igst: 15000, cgst: 21000, sgst: 21000 }, E: 1800000, F: 9000000 };
let tracked = false, last = null;

$('#r42Grid').innerHTML = `<thead><tr><th></th>${R42_HEADS.map((h) => `<th class="num">${LABEL[h]} (₹)</th>`).join('')}</tr></thead><tbody>${ROWS.map(([k, l]) => `<tr><td>${l}</td>${R42_HEADS.map((h) => `<td><input type="number" min="0" step="0.01" inputmode="decimal" data-k="${k}:${h}" aria-label="${k} ${LABEL[h]}"></td>`).join('')}</tr>`).join('')}
<tr class="annual-only"><td>Already reversed in the months (D1 + D2)</td>${R42_HEADS.map((h) => `<td><input type="number" min="0" step="0.01" data-k="rev:${h}" aria-label="Reversed ${LABEL[h]}"></td>`).join('')}</tr></tbody>`;

function read() {
  const t = Object.fromEntries(ROWS.map(([k]) => [k, {}])), rev = {};
  document.querySelectorAll('#r42Grid input').forEach((i) => { const [k, h] = i.dataset.k.split(':'); if (k === 'rev') rev[h] = +i.value || 0; else t[k][h] = +i.value || 0; });
  return { args: { t, E: +$('#r42E').value || 0, F: +$('#r42F').value || 0, nonBusiness: $('#r42Nb').checked }, rev };
}

function calc() {
  const annual = $('#r42Mode').value === 'annual';
  document.querySelectorAll('.annual-only').forEach((el) => { el.style.display = annual ? '' : 'none'; });
  const { args, rev } = read();
  if (!R42_HEADS.some((h) => args.t.T[h])) { $('#r42Out').innerHTML = ''; last = null; return; }
  const r = annual ? rule42Annual(args, rev) : rule42(args);
  last = { args, r, annual };
  const row = (label, k, strong) => `<tr><td>${strong ? `<b>${label}</b>` : label}</td>${R42_HEADS.map((h) => `<td class="num">${strong ? '<b>' : ''}${inr(r.heads[h][k], 2)}${strong ? '</b>' : ''}</td>`).join('')}<td class="num">${inr(r.total[k], 2)}</td></tr>`;
  $('#r42Out').innerHTML = `<div class="toolbar" style="margin-top:20px"><h2 style="margin:0">${annual ? 'Annual true-up' : 'Reversal for the period'}</h2><span class="right"><button class="btn btn-sm" id="r42Export">Excel${isPro() ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('E / F', r.ratio === null ? '–' : `${(r.ratio * 100).toFixed(2)}%`)}${kpi('Common credit (C2)', inr(r.total.C2))}${kpi('Reverse (D1 + D2)', inr(r.total.reverse), 'GSTR-3B Table 4(B)(1)', r.total.reverse ? 'bad' : '')}${annual ? kpi(r.diffTotal >= 0 ? 'Reverse more' : 'Claim back', inr(Math.abs(r.diffTotal)), r.diffTotal >= 0 ? 'with interest from 1 April' : 'by the September return', r.diffTotal > 0 ? 'bad' : 'good') : kpi('Eligible common credit (C3)', inr(r.total.C3), '', 'good')}</div>
  ${r.warnings.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  <div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th></th>${R42_HEADS.map((h) => `<th class="num">${LABEL[h]}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
  ${row('C1: credit taken (T − T1 − T2 − T3)', 'C1')}${row('C2: common credit (C1 − T4)', 'C2')}${row('D1: for exempt supplies (E ÷ F × C2)', 'D1')}${row('D2: for non-business use (5% of C2)', 'D2')}${row('Reverse: D1 + D2', 'reverse', true)}${row('C3: eligible common credit', 'C3')}
  ${annual ? `<tr><td>Difference with the months (+ reverse, − claim)</td>${R42_HEADS.map((h) => `<td class="num">${inr(r.diff[h], 2)}</td>`).join('')}<td class="num"><b>${inr(r.diffTotal, 2)}</b></td></tr>` : ''}</tbody></table></div>
  <p class="small muted">Rule 42 of the CGST Rules. ${annual ? 'Under rule 42(2), an excess is reversed by the return for September after the year, with interest under section 50 from 1 April; a shortfall may be claimed in the same period.' : 'Recompute for the whole year after it ends (switch to "Annual true-up").'} An aid, not tax advice.</p>`;
  if (!tracked) { track('calc_use', { what: 'rule42' }); tracked = true; }
}

document.addEventListener('input', (e) => { if (e.target.closest('#r42Form')) calc(); });
document.addEventListener('click', (e) => {
  if (e.target.id === 'r42Sample') {
    e.preventDefault();
    document.querySelectorAll('#r42Grid input').forEach((i) => { const [k, h] = i.dataset.k.split(':'); i.value = SAMPLE[k]?.[h] || ''; });
    $('#r42E').value = SAMPLE.E; $('#r42F').value = SAMPLE.F; calc();
  }
  if (e.target.id === 'r42Export' && last) {
    if (!isPro()) { openUpgrade('The rule 42 working in Excel is a Pro feature.'); return; }
    downloadXlsx(rule42Sheets(last.args, last.r, last.annual ? last.r : null), '2Bmatch-rule-42.xlsx'); track('export', { what: 'rule42' });
  }
});
onLicenseChange(calc);
calc();
