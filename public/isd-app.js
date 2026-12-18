// ISD credit distribution page: the input-service invoices of an Input Service Distributor split among the
// company's registrations under rule 39, by tax head, for the ISD invoices and GSTR-6.
import { readAny, parseCsv } from '/readers.js';
import { ISD_FIELDS, detectIsd, isdInvoicesFromRows, cleanRecipients, distributeIsd, isdSheets } from '/isd.js';
import { validateGstin } from '/recon.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, inv: null, res: null, tracked: false };

async function load(files) {
  try { S.file = await bestSheet(files[0], detectIsd, { readAny }); track('file_loaded', { side: 'isd', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'isd', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#isdFile').innerHTML = fileLine(esc(x.error), true); S.inv = null; build(); return; }
  S.inv = x.det.ok ? isdInvoicesFromRows(x.rows, x.det) : null;
  $('#isdFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.inv ? plural(S.inv.length, 'invoice') : 'could not find the supplier and tax columns: pick them below'}`, !S.inv) + mapperHtml('isd', x.rows, x.det, ISD_FIELDS);
  build();
}

// Recipient lines: GSTIN, name, turnover (comma, semicolon, tab or bar between them; Indian digit groups allowed).
const ONLY = /^\s*([0-9A-Za-z]{15})\s*[,;\t|]\s*(₹?\s*[\d,.]+)\s*$/;
const FULL = /^\s*([0-9A-Za-z]{15})\s*[,;\t|]\s*(.*?)\s*[,;\t|]\s*(₹?\s*[\d,.]+)\s*$/;
function recipients() {
  const out = [], bad = [];
  for (const raw of $('#isdRec').value.split(/\n+/)) {
    const line = raw.trim();
    if (!line || /^gstin\b/i.test(line)) continue;
    let m = line.match(ONLY);
    if (m) { out.push({ gstin: m[1], name: '', turnover: m[2].replace(/[₹\s]/g, '') }); continue; }
    m = line.match(FULL);
    if (m) { out.push({ gstin: m[1], name: m[2], turnover: m[3].replace(/[₹\s]/g, '') }); continue; }
    m = line.match(/^\s*([0-9A-Za-z]{15})\s*[,;\t|]?\s*(.*)$/);
    if (m) out.push({ gstin: m[1], name: m[2], turnover: 0 }); else bad.push(line);
  }
  return { list: cleanRecipients(out), bad };
}

function build() {
  if (!S.inv || !S.inv.length) { $('#isdOut').innerHTML = ''; S.res = null; return; }
  const { list, bad } = recipients();
  if (!list.length) { $('#isdOut').innerHTML = '<div class="card" style="margin-top:16px"><p class="small" style="margin:0"><b>Add the recipients</b>: one line for each registration of the company, with its GSTIN, name and turnover in the relevant period (the previous year).</p></div>'; S.res = null; return; }
  const isd = $('#isdGstin').value.trim().toUpperCase();
  const notes = [];
  if (isd.length !== 15) notes.push('Type the ISD GSTIN: its State decides whether CGST and SGST go out as CGST and SGST or as IGST. Until then all of it goes out as IGST.');
  else if (!validateGstin(isd).ok) notes.push(`The ISD GSTIN ${isd} ${validateGstin(isd).reason}.`);
  for (const r of list) {
    if (!validateGstin(r.gstin).ok) notes.push(`${r.gstin}: ${validateGstin(r.gstin).reason}.`);
    if (isd.length === 15 && r.gstin.slice(2, 12) !== isd.slice(2, 12)) notes.push(`${r.gstin} has a different PAN from the ISD: credit goes only to registrations of the same company.`);
  }
  for (const b of bad) notes.push(`Could not read the recipient line "${b}".`);
  const res = distributeIsd(isd, list, S.inv);
  S.res = res;
  const s = res.summary, pro = isPro();
  const live = list.filter((r) => r.operational);
  const tsum = live.reduce((a, r) => a + r.turnover, 0);
  const H = ['igst', 'cgst', 'sgst', 'cess'];
  const tot = (k) => res.recipients.reduce((a, p) => a + p[k], 0);
  const totH = (b, h) => res.recipients.reduce((a, p) => a + p[b][h], 0);
  const credit = (x) => x.sign * (x.igst + x.cgst + x.sgst + x.cess);
  $('#isdOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Distribution${$('#isdMonth').value.trim() ? ` for ${esc($('#isdMonth').value.trim())}` : ''}</h2><span class="small muted">${plural(s.invoices, 'invoice')} · ${plural(list.length, 'recipient')}</span>
    <span class="right"><button class="btn btn-sm" id="isdExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Credit received', inr(s.available), 'net of credit notes')}${kpi('Distributed as eligible', inr(s.distributed - s.ineligible), `${inr(s.headsOut.igst)} as IGST`)}
    ${kpi('Ineligible (17(5))', inr(s.ineligible), 'distributed separately')}${kpi('Not distributed', inr(s.unallocated), s.balanced ? 'totals agree' : 'totals do not agree', s.unallocated ? 'bad' : 'good')}</div>
  ${notes.length || res.warnings.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${[...notes, ...res.warnings].slice(0, 12).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  <h3>Credit for each registration</h3>
  ${table(['Recipient', 'State', 'Turnover', 'Share of common credit', 'IGST', 'CGST', 'SGST / UTGST', 'Cess', 'Eligible total', 'Ineligible'],
    [...res.recipients.map((p) => [`${esc(p.name || p.gstin)}<br><span class="small muted">${esc(p.gstin)}</span>`, esc(p.stateName), inr(p.turnover), tsum && p.operational ? `${(p.turnover / tsum * 100).toFixed(2)}%` : '-',
      inr(p.eligible.igst, 2), inr(p.eligible.cgst, 2), inr(p.eligible.sgst, 2), inr(p.eligible.cess, 2), `<b>${inr(p.eligibleTotal, 2)}</b>`, inr(p.ineligibleTotal, 2)]),
    ['<b>Total</b>', '', inr(tsum), '', ...H.map((h) => `<b>${inr(totH('eligible', h), 2)}</b>`), `<b>${inr(tot('eligibleTotal'), 2)}</b>`, `<b>${inr(tot('ineligibleTotal'), 2)}</b>`]],
    { num: [2, 3, 4, 5, 6, 7, 8, 9] })}
  <p class="small muted">Received ${H.map((h) => `${h.toUpperCase()} ${inr(s.headsIn[h], 2)}`).join(', ')}; distributed ${H.map((h) => `${h.toUpperCase()} ${inr(s.headsOut[h], 2)}`).join(', ')}. CGST and SGST sent to other States go out as IGST.</p>
  <h3>Invoices</h3>
  ${table(['Supplier', 'Invoice', 'Date', 'Service', 'For', 'Credit', 'Shared among'],
    res.lines.map((l) => [esc(l.supplier), esc(l.inv), dmy(l.date), `${esc(l.desc)}${l.ineligible ? ' <span class="pill warn">ineligible</span>' : ''}${l.sign < 0 ? ' <span class="pill info">credit note</span>' : ''}`, esc(l.to), inr(credit(l), 2), plural(l.recipients.length, 'GSTIN')]),
    { num: [5], limit: FREE, pro, what: 'invoices', reason: 'Every invoice and the allocation of each to every GSTIN, in Excel.' })}
  ${res.unallocated.length ? `<h3>Not distributed</h3>${table(['Supplier', 'Invoice', 'For', 'Credit', 'Why'], res.unallocated.map((x) => [esc(x.supplier), esc(x.inv), esc(x.to), inr(credit(x), 2), esc(x.why)]), { num: [3] })}` : ''}
  <p class="small muted">Issue an ISD invoice to each recipient for the month and file GSTR-6 by the 13th of the next month. Check rule 39 and the notifications for your period: an aid, not legal advice.</p>`;
  if (!S.tracked) { track('isd_run', { invoices: s.invoices, recipients: list.length, unallocated: res.unallocated.length }); S.tracked = true; }
}

bindDrop($('#dropIsd'), $('#fileIsd'), load);
onMapChange('isd', () => S.file?.det, ISD_FIELDS, parse);
['#isdGstin', '#isdMonth', '#isdRec'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  if (e.target.id === 'isdSample') {
    e.preventDefault();
    $('#isdGstin').value = '27ZZZDG1234Q9ZE'; $('#isdMonth').value = 'April 2026';
    const rows = parseCsv(await (await fetch('/samples/sample-isd-recipients.csv')).text());
    $('#isdRec').value = rows.slice(1).filter((r) => r[0]).map((r) => `${r[0]}, ${r[1]}, ${Number(r[2]).toLocaleString('en-IN')}`).join('\n');
    await load([await sampleFile('sample-isd-invoices.csv')]);
  }
  if (e.target.id === 'isdExport' && S.res) {
    if (!isPro()) { openUpgrade('The allocation of every invoice to every GSTIN, in Excel for the ISD invoices and GSTR-6, is a Pro feature.'); return; }
    downloadXlsx(isdSheets(S.res, { isdGstin: $('#isdGstin').value.trim().toUpperCase(), month: $('#isdMonth').value.trim() }), '2Bmatch-ISD-distribution.xlsx'); track('export', { what: 'isd', rows: S.res.lines.length });
  }
});
onLicenseChange(build);
