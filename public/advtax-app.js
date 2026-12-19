// Advance tax page: instalments, what is still due, and interest under sections 234C and 234B.
import { advanceTax, quickTax, advTaxSheets } from '/advtax.js';
import { parseAmount, parseDate } from '/recon.js';
import { $, esc, inr, kpi, table, downloadXlsx, dmy, numVal, todayIso } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const S = { res: null, tracked: false, bad: [] };
{ const d = new Date(); $('#atFy').value = String(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1); if (!$('#atFy').value) $('#atFy').value = '2026'; }

function payments() {
  S.bad = [];
  return $('#atPays').value.split(/\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^([0-9]{1,4}[-/.][0-9]{1,2}[-/.][0-9]{1,4})\s*[,;\t ]\s*(.+)$/);
    const date = m ? parseDate(m[1]) : '', amount = m ? parseAmount(m[2]) : NaN;
    if (!date || !(amount > 0)) { S.bad.push(l); return null; }
    return { date, amount };
  }).filter(Boolean);
}

function build() {
  const fyStart = +$('#atFy').value;
  const res = advanceTax({ fyStart, tax: numVal('atTax'), tds: numVal('atTds'), presumptive: $('#atPres').checked, payments: payments(), payDate: $('#atPayDate').value });
  S.res = res;
  const pro = isPro(), today = todayIso();
  const fy = `${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')}`;
  if (!res.liable) { $('#atOut').innerHTML = `<div class="callout" style="margin-top:18px">Tax after TDS is ${inr(res.assessed)}: below ₹10,000, so no advance tax is payable for ${esc(fy)} (section 208).</div>`; return; }
  const upcoming = res.rows.find((x) => x.due >= today && x.paid < x.need);
  $('#atOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Advance tax for ${esc(fy)}</h2><span class="right"><button class="btn btn-sm" id="atExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  ${S.bad.length ? `<p class="small" style="color:var(--bad)">Could not read: ${S.bad.map(esc).join('; ')}. Write each payment as date, amount.</p>` : ''}
  <div class="grid4">${kpi('Tax after TDS', inr(res.assessed))}${kpi('Paid so far', inr(res.advPaid), `${res.assessed ? Math.round(res.advPaid / res.assessed * 100) : 0}% of the year's tax`)}
    ${kpi(upcoming ? `Due by ${dmy(upcoming.due)}` : 'Still to pay', inr(upcoming ? upcoming.need - upcoming.paid : res.balance), upcoming ? `to reach ${upcoming.pct}%` : 'self-assessment tax', (upcoming ? upcoming.need - upcoming.paid : res.balance) > 0 ? 'bad' : 'good')}
    ${kpi('Interest', inr(res.total), `234C ${inr(res.c234)} · 234B ${inr(res.b234.interest)}`, res.total ? 'bad' : 'good')}</div>
  ${table(['Instalment', 'Due date', 'Cumulative %', 'Due by the date', 'Paid by the date', 'Shortfall', 'Months', 'Interest 234C'],
    res.rows.map((x) => [esc(x.label), dmy(x.due), `${x.pct}%`, inr(x.need), inr(x.paid), x.short ? `<span style="color:var(--bad)">${inr(x.short)}</span>` : (x.paid < x.need ? '<span class="small muted">within the safe limit</span>' : '—'), x.months, inr(x.interest)]), { num: [3, 4, 5, 6, 7] })}
  ${res.b234.applies ? `<p><b>Section 234B:</b> only ${inr(res.advPaid)} was paid by 31 March, less than 90% of ${inr(res.assessed)}. Interest at 1% a month on ${inr(res.b234.base)} for ${res.b234.months} month${res.b234.months === 1 ? '' : 's'} (from ${dmy(res.b234.from)} to ${dmy(res.b234.to)}): <b>${inr(res.b234.interest)}</b>. ${$('#atPayDate').value ? '' : 'Enter the date you will pay the balance for the full figure.'}</p>` : `<p class="small muted">No interest under section 234B: at least 90% of the tax ${res.advPaid >= 0.9 * res.assessed ? 'was' : 'must be'} paid by 31 March.</p>`}
  <p class="small muted">Shortfalls are rounded down to ₹100 (rule 119A). Interest is on the tax on returned income less TDS, TCS and relief. Capital gains or other income that arises after an instalment date can be paid in the remaining instalments without 234C interest; this estimate does not separate it.</p>`;
  if (!S.tracked) { track('advtax_run', { payments: res.rows.length, interest: res.total ? 1 : 0 }); S.tracked = true; }
}

document.querySelectorAll('#atFy, #atTax, #atTds, #atPres, #atPays, #atPayDate').forEach((el) => el.addEventListener('input', build));
document.addEventListener('click', (e) => {
  if (e.target.id === 'atEst') { const inc = numVal('atIncome'); if (inc > 0) { $('#atTax').value = quickTax(inc, $('#atKind').value); build(); } }
  if (e.target.id === 'atSample') {
    e.preventDefault();
    $('#atFy').value = '2026'; $('#atTax').value = 1258400; $('#atTds').value = 85000; $('#atPres').checked = false; $('#atIncome').value = 5000000; $('#atKind').value = 'company115BAA';
    $('#atPays').value = '14-06-2026, 1,50,000\n15-09-2026, 3,20,000\n12-12-2026, 3,00,000'; $('#atPayDate').value = '2027-07-25'; build();
  }
  if (e.target.id === 'atExport' && S.res) {
    if (!isPro()) { openUpgrade('The advance tax schedule with interest in Excel is a Pro feature.'); return; }
    downloadXlsx(advTaxSheets(S.res, { fy: $('#atFy').selectedOptions[0]?.textContent || '' }), '2Bmatch-advance-tax.xlsx'); track('export', { what: 'advtax', rows: S.res.rows.length });
  }
});
onLicenseChange(build);
S.tracked = true; build(); S.tracked = false; // the opening example is not a use of the app
