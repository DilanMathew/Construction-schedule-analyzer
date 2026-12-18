// Blocked ITC and reverse charge page: section 17(5) credits and reverse-charge services in the purchase register.
import { readAny } from '/readers.js';
import { ITC_FIELDS, detectItc, itcRowsFromRows, checkItc, itcSheets, RCM_STATUS } from '/itccheck.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, rows: null, res: null, tracked: false };
const TONE = { due: 'fail', booked: 'pass', charged: 'warn', forward: 'info' };

async function load(files) {
  try { S.file = await bestSheet(files[0], detectItc, { readAny }); track('file_loaded', { side: 'itc', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'itc', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#itcFile').innerHTML = fileLine(esc(x.error), true); S.rows = null; build(); return; }
  S.rows = x.det.ok ? itcRowsFromRows(x.rows, x.det) : null;
  $('#itcFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.rows ? plural(S.rows.length, 'line') : 'could not find the supplier, description and taxable value: pick them below'}`, !S.rows) + mapperHtml('itc', x.rows, x.det, ITC_FIELDS);
  build();
}

function build() {
  if (!S.rows || !S.rows.length) { $('#itcOut').innerHTML = ''; S.res = null; return; }
  const res = checkItc(S.rows, { ourGstin: $('#itcGstin').value.trim() });
  S.res = res;
  const s = res.summary, pro = isPro();
  const ourOk = $('#itcGstin').value.trim().length === 15;
  $('#itcOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">What to look at</h2><span class="small muted">${plural(s.rows, 'line')} · GST on them ${inr(s.itcClaimed)}</span>
    <span class="right"><button class="btn btn-sm" id="itcExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Likely blocked credit', inr(s.blockedSure), `${plural(res.blocked.filter((x) => x.sure).length, 'line')}, section 17(5)`, s.blockedSure ? 'bad' : 'good')}
    ${kpi('Blocked: check the facts', inr(s.blockedCheck), plural(res.blocked.filter((x) => !x.sure).length, 'line'), '')}
    ${kpi('Reverse charge to pay', inr(s.rcmDue), `${plural(s.rcmRows, 'line')} · GSTR-3B 3.1(d)`, s.rcmDue ? 'bad' : 'good')}
    ${kpi('Self-invoices needed', String(s.selfInvoices), `${inr(s.rcmBooked)} already booked under RCM`)}</div>
  ${ourOk ? '' : '<p class="small muted">Type your GSTIN to split reverse-charge tax into CGST and SGST or IGST correctly.</p>'}
  <h3>Blocked credit by category</h3>
  ${res.blockedBy.length ? table(['Category', 'Section', 'Lines', 'GST'], res.blockedBy.map((c) => [esc(c.label), esc(c.law), c.count, inr(c.amount, 2)]), { num: [2, 3] }) : '<p class="small muted">No blocked credit found by the words and HSN codes checked.</p>'}
  ${res.blocked.length ? table(['Supplier', 'Invoice', 'Date', 'Description', 'Taxable', 'GST', 'Category', 'Why'],
    res.blocked.map((x) => [esc(x.supplier), esc(x.inv), dmy(x.date), esc(x.desc), inr(x.taxable), inr(x.itc, 2), `${esc(x.label)} <span class="pill ${x.sure ? 'fail' : 'warn'}">${x.sure ? 'likely' : 'check'}</span>`, `<span class="small">${esc(x.note)}</span>`]),
    { num: [4, 5], limit: FREE, pro, what: 'lines', reason: 'Every blocked and reverse-charge line, with notes, in Excel.' }) : ''}
  <h3>Reverse charge</h3>
  ${res.rcm.length ? table(['Supplier', 'Invoice', 'Description', 'Taxable', 'Status', 'Rate', 'Tax under RCM', 'IGST', 'CGST + SGST', 'Self-invoice'],
    res.rcm.map((x) => [`${esc(x.supplier)}${x.gstin ? '' : '<br><span class="small muted">unregistered</span>'}`, esc(x.inv), `${esc(x.desc)}<br><span class="small muted">${esc(x.label)}</span>`, inr(x.taxable),
      `<span class="pill ${TONE[x.status]}">${esc(RCM_STATUS[x.status])}</span>`, `${x.rateUsed}%`, inr(x.due, 2), inr(x.split.igst, 2), inr(x.split.cgst + x.split.sgst, 2), x.selfInvoice && x.status === 'due' ? 'Yes' : '']),
    { num: [3, 5, 6, 7, 8], limit: FREE, pro, what: 'lines', reason: 'Every blocked and reverse-charge line, with notes, in Excel.' }) : '<p class="small muted">No reverse-charge services found by the words and SAC codes checked.</p>'}
  ${res.rcmBy.length ? `<p class="small">${res.rcmBy.map((c) => `${esc(c.label)}: ${inr(c.amount)} (${c.count})`).join(' · ')}</p>` : ''}
  <p class="small muted">Hits are found by words and HSN/SAC codes: review each one. Reverse-charge tax is paid in cash; its credit, where allowed, is claimed in Table 4A(3) of the same GSTR-3B. Check the current notifications: an aid, not legal advice.</p>`;
  if (!S.tracked) { track('itc_run', { rows: s.rows, blocked: s.blockedRows, rcm: s.rcmRows }); S.tracked = true; }
}

bindDrop($('#dropItc'), $('#fileItc'), load);
onMapChange('itc', () => S.file?.det, ITC_FIELDS, parse);
$('#itcGstin').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'itcSample') { e.preventDefault(); $('#itcGstin').value = '27ZZZDP1234R1ZB'; await load([await sampleFile('sample-itc-purchases.csv')]); }
  if (e.target.id === 'itcExport' && S.res) {
    if (!isPro()) { openUpgrade('Every blocked-credit and reverse-charge line in Excel, with the tax split and notes, is a Pro feature.'); return; }
    downloadXlsx(itcSheets(S.res), '2Bmatch-blocked-ITC-and-RCM.xlsx'); track('export', { what: 'itc', rows: S.res.blocked.length + S.res.rcm.length });
  }
});
onLicenseChange(build);
