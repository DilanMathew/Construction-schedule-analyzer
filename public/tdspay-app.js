// TDS on payments page: section, threshold, rate and TDS due for each payment, short deductions, interest and deposits.
import { readAny } from '/readers.js';
import { SECTIONS, TDSP_FIELDS, TDSP_STATUS, detectTdsPay, paymentsFromRows, checkTdsPayments, tdsPaySheets } from '/tdspay.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy, todayIso } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, pays: null, res: null, filter: '', tracked: false };
$('#tpAsOf').value = todayIso();
$('#tpRates').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Section</th><th class="num">Rate %</th><th class="num">Individual / HUF %</th><th class="num">Threshold ₹</th><th class="num">Single bill ₹</th></tr></thead><tbody>${SECTIONS.map((s) => `<tr><td>${esc(s.label)}${s.basis === 'month' ? ' <span class="muted">(a month)</span>' : s.basis === 'excess' ? ' <span class="muted">(above)</span>' : ''}</td>
  <td class="num"><input type="number" step="0.1" min="0" style="width:80px" data-sec="${s.key}" data-f="rate" value="${s.rate}" aria-label="${esc(s.label)} rate"></td>
  <td class="num">${s.rateInd !== undefined ? `<input type="number" step="0.1" min="0" style="width:80px" data-sec="${s.key}" data-f="rateInd" value="${s.rateInd}" aria-label="${esc(s.label)} rate for individuals">` : ''}</td>
  <td class="num"><input type="number" step="1000" min="0" style="width:110px" data-sec="${s.key}" data-f="limit" value="${s.limit}" aria-label="${esc(s.label)} threshold"></td>
  <td class="num">${s.single ? `<input type="number" step="1000" min="0" style="width:100px" data-sec="${s.key}" data-f="single" value="${s.single}" aria-label="${esc(s.label)} single bill">` : ''}</td></tr>`).join('')}</tbody></table></div>`;

const sections = () => SECTIONS.map((s) => { const o = { ...s }; document.querySelectorAll(`[data-sec="${CSS.escape(s.key)}"]`).forEach((el) => { if (el.value !== '') o[el.dataset.f] = +el.value; }); return o; });

async function load(files) {
  try { S.file = await bestSheet(files[0], detectTdsPay, { readAny }); track('file_loaded', { side: 'tdspay', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'tdspay', code: 'other' }); }
  S.tracked = false; S.filter = ''; parse();
}
function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#tpFile').innerHTML = fileLine(esc(x.error), true); S.pays = null; build(); return; }
  S.pays = x.det.ok ? paymentsFromRows(x.rows, x.det) : null;
  $('#tpFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.pays ? plural(S.pays.length, 'payment') : 'could not find the party, date and amount columns: pick them below'}`, !S.pays) + mapperHtml('tp', x.rows, x.det, TDSP_FIELDS);
  build();
}

function build() {
  if (!S.pays || !S.pays.length) { $('#tpOut').innerHTML = ''; S.res = null; return; }
  const res = checkTdsPayments(S.pays, { sections: sections(), asOf: $('#tpAsOf').value || todayIso(), buyerOver10cr: $('#tpQ').checked, tolerance: Math.max(0, +$('#tpTol').value || 0) });
  S.res = res;
  const s = res.summary, pro = isPro();
  const problems = res.rows.filter((x) => ['none', 'short', 'excess', 'nosec'].includes(x.status));
  const list = S.filter ? res.rows.filter((x) => x.status === S.filter) : problems;
  $('#tpOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">TDS on payments</h2><span class="small muted">${plural(s.payments, 'payment')} · ${s.guessed} sections read from the ledger name</span>
    <span class="right"><button class="btn btn-sm" id="tpExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('TDS due', inr(s.due), `${inr(s.deducted)} deducted`)}${kpi('Short or not deducted', inr(s.short), `${res.counts.none + res.counts.short} payments`, s.short ? 'bad' : 'good')}
    ${kpi('Interest so far', inr(s.interest), `at 1% a month to ${dmy($('#tpAsOf').value)}`, s.interest ? 'bad' : '')}${kpi('Payees without PAN', s.noPan, 'TDS at 20% or more', s.noPan ? 'bad' : 'good')}</div>
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-tpf="${k}"><span class="pill ${TDSP_STATUS[k].tone}">${n}</span> ${esc(TDSP_STATUS[k].label)}</button>`).join(' &nbsp; ')}
    ${S.filter ? ' &nbsp; <button class="link" data-tpf="">Show problems only</button>' : ''}</p>
  ${list.length ? table(['Party', 'Date', 'Nature', 'Amount', 'Section', 'Rate', 'TDS due', 'Deducted', 'Short', 'Interest', 'Status'],
    list.map((x) => [`${esc(x.party)}<br><span class="small muted">${esc(x.pan || 'no PAN')}</span>`, dmy(x.date), esc(x.nature), inr(x.amount), x.sec ? `${esc(x.sec.key)}${x.how === 'guessed' ? ' <span class="small muted">(guessed)</span>' : ''}` : '', x.rate ? `${x.rate}%` : '',
      inr(x.due), inr(x.tds), inr(x.short), inr(x.interest), `<span class="pill ${TDSP_STATUS[x.status].tone}">${esc(TDSP_STATUS[x.status].label)}</span>${x.note ? `<br><span class="small muted">${esc(x.note)}</span>` : ''}`]),
    { num: [3, 6, 7, 8, 9], limit: FREE, pro, what: 'payments', reason: 'Every payment with its section, rate and TDS due, by section, month and payee, in Excel.' }) : '<p>No problems found.</p>'}
  <h3>By section</h3>
  ${table(['Section', 'Payments', 'Amount', 'TDS due', 'Deducted', 'Short'], res.bySection.map((x) => [esc(x.label), x.count, inr(x.amount), inr(x.due), inr(x.deducted), inr(x.short)]), { num: [1, 2, 3, 4, 5] })}
  <h3>Deposits by month</h3>
  ${table(['Month', 'Deposit by', 'TDS due', 'Deducted'], res.byMonth.map((m) => [esc(m.month), dmy(m.depositBy), inr(m.due), inr(m.deducted)]), { num: [2, 3] })}
  <h3>By payee</h3>
  ${table(['Payee', 'PAN', 'Type', 'Sections', 'Amount', 'TDS due', 'Deducted', 'Short'], res.byParty.map((p) => [esc(p.party), esc(p.pan), esc(p.type), esc(p.sections), inr(p.amount), inr(p.due), inr(p.deducted), inr(p.short)]),
    { num: [4, 5, 6, 7], limit: FREE, pro, what: 'payees', reason: 'Every payee in Excel.' })}
  <p class="small muted">Thresholds are added up for each payee (by PAN, or name) and section across the financial year, or the month for rent; once crossed, every payment in the year is liable. Without a valid PAN the rate is at least 20% (5% for 194Q). From April 2026 these payments sit in section 393 of the Income-tax Act, 2025 under new codes. A check, not advice: review guessed sections and exemptions (lower deduction certificates, Form 15G/15H, transporters with 10 or fewer goods carriages).</p>`;
  if (!S.tracked) { track('tdspay_run', { payments: s.payments, short: s.short ? 1 : 0 }); S.tracked = true; }
}

bindDrop($('#dropTp'), $('#fileTp'), load);
onMapChange('tp', () => S.file?.det, TDSP_FIELDS, parse);
['#tpAsOf', '#tpTol', '#tpQ'].forEach((id) => $(id).addEventListener('input', build));
$('#tpRates').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-tpf]');
  if (f) { S.filter = f.dataset.tpf; build(); return; }
  if (e.target.id === 'tpSample') { e.preventDefault(); $('#tpQ').checked = true; $('#tpAsOf').value = '2026-12-19'; await load([await sampleFile('sample-tds-payments.csv')]); }
  if (e.target.id === 'tpExport' && S.res) {
    if (!isPro()) { openUpgrade('Every payment with its TDS section and rate, by section, month and payee, in Excel is a Pro feature.'); return; }
    downloadXlsx(tdsPaySheets(S.res), '2Bmatch-tds-on-payments.xlsx'); track('export', { what: 'tdspay', rows: S.res.rows.length });
  }
});
onLicenseChange(build);
