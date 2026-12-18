// MSME delayed payment interest page: one bill, or every bill in a payables report.
import { readAny } from '/readers.js';
import { PAY_FIELDS, detectPayables, payablesFromRows } from '/payables.js';
import { msmeInterest, compoundMonthly, addDays, msmeInterestSheets } from '/msmeinterest.js';
import { $, esc, inr, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, bills: null, res: null, tracked: false };
$('#miAsOf').value = todayIso();

async function load(files) {
  try { S.file = await bestSheet(files[0], detectPayables, { readAny }); track('file_loaded', { side: 'msmeint', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'msmeint', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#miFile').innerHTML = fileLine(esc(x.error), true); S.bills = null; build(); return; }
  S.bills = x.det.ok ? payablesFromRows(x.rows, x.det) : null;
  const ms = S.bills ? S.bills.filter((b) => ['micro', 'small', 'unknown'].includes(b.msme)).length : 0;
  $('#miFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.bills ? `${plural(S.bills.length, 'bill')}, ${ms} marked micro or small${'msme' in x.det.map ? '' : ' (no MSME column: untick the box to include every bill)'}` : 'could not find the supplier, date and amount columns: pick them below'}`, !S.bills)
    + mapperHtml('mi', x.rows, x.det, PAY_FIELDS);
  build();
}

const rate = () => +$('#miRate').value || 0;

function one() {
  const amt = +$('#miAmt').value || 0, acc = $('#miAcc').value, paid = $('#miPaid').value || $('#miAsOf').value;
  if (!(amt > 0) || !acc || !rate()) { $('#miOne').innerHTML = '<span class="small muted">Enter the bank rate above, the amount and the acceptance date.</span>'; return; }
  const terms = $('#miTerms').value === '' ? +$('#miDays').value || 15 : Math.min(45, +$('#miTerms').value);
  const due = addDays(acc, terms);
  const ci = paid > due ? compoundMonthly(amt, 3 * rate(), addDays(due, 1), paid) : { interest: 0, months: 0, days: 0 };
  $('#miOne').innerHTML = paid > due ? `Due by <b>${dmy(due)}</b>. Paid ${dmy(paid)}: interest <b>${inr(ci.interest, 2)}</b> at ${3 * rate()}% a year (${ci.months} month${ci.months === 1 ? '' : 's'} and ${ci.days} day${ci.days === 1 ? '' : 's'}, monthly rests).`
    : `Due by <b>${dmy(due)}</b>: paid in time, no interest.`;
}

function build() {
  one();
  if (!S.bills || !S.bills.length) { $('#miOut').innerHTML = ''; S.res = null; return; }
  if (!rate()) { $('#miOut').innerHTML = '<p class="muted" style="margin-top:18px">Enter the RBI bank rate for the period to work out the interest.</p>'; return; }
  const only = $('#miOnly').checked;
  const list = S.bills.filter((b) => b.pending > 0 && (!only || ['micro', 'small', 'unknown', 'medium'].includes(b.msme))).map((b) => ({ ...b, paid: null }));
  const res = msmeInterest(list, { bankRate: rate(), asOf: $('#miAsOf').value || todayIso(), creditDays: Math.min(45, Math.max(0, +$('#miDays').value || 15)) });
  S.res = res;
  const s = res.summary, pro = isPro();
  $('#miOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Interest on unpaid bills</h2><span class="small muted">up to ${dmy($('#miAsOf').value)} at ${res.rate}% a year</span>
    <span class="right"><button class="btn btn-sm" id="miExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Bills checked', s.bills, s.skipped ? `${s.skipped} medium left out` : '')}${kpi('Paid late or overdue', s.late, inr(s.lateAmount), s.late ? 'bad' : 'good')}${kpi('Interest (section 16)', inr(s.interest), 'not deductible (section 23)', s.interest ? 'bad' : '')}${kpi('Rate', `${res.rate}%`, `3 × bank rate ${rate()}%`)}</div>
  ${table(['Supplier', 'Bill', 'Bill date', 'Pay by', 'Days late', 'Amount', 'Interest'],
    res.rows.map((x) => [`${esc(x.party)}${x.msme ? ` <span class="small muted">${esc(x.msme === 'unknown' ? 'MSME' : x.msme)}</span>` : ''}`, esc(x.inv || ''), dmy(x.date), x.skip ? '<span class="small muted">outside the Act</span>' : dmy(x.due), x.skip ? '' : x.late, inr(x.amount), x.skip ? '' : x.interest ? `<b>${inr(x.interest, 2)}</b>` : inr(0)]),
    { num: [4, 5, 6], limit: FREE, pro, what: 'bills', reason: 'Every bill and the Excel working.' })}
  <p class="small muted">Unpaid bills are worked out up to the date above; days allowed are counted from the acceptance date where the report has one, else the bill date. An aid, not legal advice.</p>`;
  if (!S.tracked) { track('msmeint_run', { bills: s.bills, late: s.late }); S.tracked = true; }
}

bindDrop($('#dropMi'), $('#fileMi'), load);
onMapChange('mi', () => S.file?.det, PAY_FIELDS, parse);
['#miRate', '#miAsOf', '#miDays', '#miAmt', '#miAcc', '#miTerms', '#miPaid'].forEach((id) => $(id).addEventListener('input', build));
$('#miOnly').addEventListener('change', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'miSample') { e.preventDefault(); if (!$('#miRate').value) $('#miRate').value = 5.75; $('#miAsOf').value = '2026-12-15'; await load([await sampleFile('sample-payables.csv')]); }
  if (e.target.id === 'miExport' && S.res) {
    if (!isPro()) { openUpgrade('The MSME interest working in Excel is a Pro feature.'); return; }
    downloadXlsx(msmeInterestSheets(S.res, { bankRate: rate(), asOf: $('#miAsOf').value }), '2Bmatch-MSME-interest.xlsx'); track('export', { what: 'msmeint', rows: S.res.rows.length });
  }
});
build();
onLicenseChange(build);
