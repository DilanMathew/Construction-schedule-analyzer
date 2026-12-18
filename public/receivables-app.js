// Receivables ageing and payment reminders page. The report is read in this tab.
import { readAny } from '/readers.js';
import { REC_FIELDS, detectReceivables, receivablesFromRows, ageReceivables, receivablesSheets, reminderText, whatsappLink, mailtoLink, BUCKETS } from '/receivables.js';
import { $, esc, inr, dmy, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10, PK = 'bm_rec_profile';
const S = { file: null, bills: null, res: null, tracked: false };
$('#recAsOf').value = todayIso();
const prof = (() => { try { return JSON.parse(localStorage.getItem(PK)) || {}; } catch { return {}; } })();
['recOur', 'recUpi', 'recUdyam'].forEach((id) => { if (prof[id]) $(`#${id}`).value = prof[id]; });

async function load(files) {
  try { S.file = await bestSheet(files[0], detectReceivables, { readAny }); track('file_loaded', { side: 'receivables', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'receivables', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#recFile').innerHTML = fileLine(esc(x.error), true); S.bills = null; build(); return; }
  const noAmt = !('pending' in x.det.map) && !('amount' in x.det.map);
  S.bills = x.det.ok && !noAmt ? receivablesFromRows(x.rows, x.det) : null;
  $('#recFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.bills ? plural(S.bills.filter((b) => b.pending > 0.5).length, 'open bill') : 'could not find the customer, date and amount columns: pick them below'}`, !S.bills) + mapperHtml('rec', x.rows, x.det, REC_FIELDS);
  build();
}

function build() {
  ['recOur', 'recUpi', 'recUdyam'].forEach((id) => { prof[id] = $(`#${id}`).value; });
  localStorage.setItem(PK, JSON.stringify(prof));
  if (!S.bills || !S.bills.length) { $('#recOut').innerHTML = ''; S.res = null; return; }
  const res = ageReceivables(S.bills, { asOf: $('#recAsOf').value || todayIso(), creditDays: +$('#recDays').value || 30 });
  S.res = res;
  const pro = isPro();
  const max = Math.max(1, ...res.buckets);
  $('#recOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Receivables as of ${dmy(res.asOf)}</h2><span class="small muted">${plural(res.customers.length, 'customer')} · ${plural(res.rows.length, 'bill')}</span>
    <span class="right"><button class="btn btn-sm" id="recExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Outstanding', inr(res.total))}${kpi('Overdue', inr(res.overdue), `${res.total ? Math.round(res.overdue / res.total * 100) : 0}% of the total`, res.overdue ? 'bad' : 'good')}${kpi('Over 90 days', inr(res.over90), '', res.over90 ? 'bad' : '')}${kpi('Customers with overdue bills', res.customers.filter((c) => c.overdue > 0).length)}</div>
  <div class="card" style="margin-top:12px">${BUCKETS.map((b, i) => `<div style="display:flex;gap:10px;align-items:center;margin:4px 0"><span class="small" style="width:90px">${b === 'Not due' ? b : `${b} days`}</span><span style="flex:1;background:var(--bg);border-radius:4px;height:14px"><span style="display:block;height:14px;border-radius:4px;width:${(res.buckets[i] / max * 100).toFixed(1)}%;background:${i === 0 ? '#86efac' : i < 3 ? '#fcd34d' : '#f87171'}"></span></span><span class="small num" style="width:110px;text-align:right">${inr(res.buckets[i])}</span></div>`).join('')}</div>
  <h3>Customers, most overdue first</h3>
  ${table(['Customer', 'Bills', 'Outstanding', 'Overdue', 'Over 90 days', 'Most days late', 'Remind'], res.customers.map((c, i) => [esc(c.party), c.bills.length, inr(c.total), inr(c.overdue), inr(c.buckets[4] + c.buckets[5]), c.oldest > 0 ? c.oldest : '', c.overdue > 0 ? `<button class="link" data-remind="${i}">Reminder</button>` : '']),
    { num: [1, 2, 3, 4, 5], limit: FREE, pro, what: 'customers', reason: 'Every customer, reminders for all, and the Excel ageing.' })}
  <div id="recReminder"></div>
  <p class="small muted">Due date: the report's due date, else the invoice date plus ${+$('#recDays').value || 30} days. Reminders open in WhatsApp or your email app with the text filled in: nothing is sent from here.</p>`;
  if (!S.tracked) { track('receivables_run', { bills: res.rows.length, customers: res.customers.length }); S.tracked = true; }
}

function remind(i, quiet = false) {
  const c = S.res.customers[i];
  S.open = i;
  if (!isPro() && i >= FREE) { openUpgrade('Reminders for every customer are a Pro feature.'); return; }
  const text = reminderText(c, { ourName: $('#recOur').value, upi: $('#recUpi').value, udyam: $('#recUdyam').value, asOf: S.res.asOf });
  $('#recReminder').innerHTML = `<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Reminder to ${esc(c.party)}</h3><textarea id="recText" rows="10" style="width:100%" spellcheck="false">${esc(text)}</textarea>
  <div class="toolbar"><a class="btn btn-sm" target="_blank" rel="noopener" id="recWa" href="${esc(whatsappLink(c.phone, text))}">WhatsApp${c.phone ? '' : ' (choose contact)'}</a> <a class="btn btn-sm btn-ghost" id="recMail" href="${esc(mailtoLink(c.email, `Payment reminder: ${c.party}`, text))}">Email</a> <button class="btn btn-sm btn-ghost" id="recCopy">Copy</button></div></div>`;
  if (quiet) return;
  $('#recReminder').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  track('followup_copy', { what: 'receivable' });
}

bindDrop($('#dropRec'), $('#fileRec'), load);
onMapChange('rec', () => S.file?.det, REC_FIELDS, parse);
['#recAsOf', '#recDays'].forEach((id) => $(id).addEventListener('input', build));
// Name, UPI and Udyam only change the reminder text: save them and refresh an open reminder, without redrawing the table.
['#recOur', '#recUpi', '#recUdyam'].forEach((id) => $(id).addEventListener('input', () => {
  ['recOur', 'recUpi', 'recUdyam'].forEach((k) => { prof[k] = $(`#${k}`).value; });
  localStorage.setItem(PK, JSON.stringify(prof));
  if (S.res && S.open !== undefined && $('#recText')) remind(S.open, true);
}));
document.addEventListener('input', (e) => {
  if (e.target.id === 'recText' && S.res) { const t = e.target.value; const wa = $('#recWa'); if (wa) wa.href = wa.href.replace(/text=.*$/, `text=${encodeURIComponent(t)}`); const m = $('#recMail'); if (m) m.href = m.href.replace(/body=.*$/, `body=${encodeURIComponent(t)}`); }
});
document.addEventListener('click', async (e) => {
  if (e.target.dataset?.remind !== undefined) { e.preventDefault(); remind(+e.target.dataset.remind); }
  if (e.target.id === 'recCopy') { navigator.clipboard?.writeText($('#recText').value); e.target.textContent = 'Copied'; }
  if (e.target.id === 'recSample') { e.preventDefault(); $('#recAsOf').value = '2026-12-15'; await load([await sampleFile('sample-receivables.csv')]); }
  if (e.target.id === 'recExport' && S.res) {
    if (!isPro()) { openUpgrade('The receivables ageing in Excel is a Pro feature.'); return; }
    downloadXlsx(receivablesSheets(S.res), `2Bmatch-receivables-${S.res.asOf}.xlsx`); track('export', { what: 'receivables' });
  }
});
onLicenseChange(build);
