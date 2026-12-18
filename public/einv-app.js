// E-invoice reconciliation page: the sales register against the IRNs reported to the IRP and the e-way bills.
import { readAny } from '/readers.js';
import { detectColumns, tableToRecords } from '/recon.js';
import { EINV_FIELDS, EWB_FIELDS, detectEinv, detectEwb, einvFromRows, ewbFromRows, reconcileEinv, einvSheets, EINV_CHECKS } from '/einvrec.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const detBooks = (rows) => detectColumns(rows, { mode: 'sales' });
const SIDES = {
  B: { detect: detBooks, out: '#eiBFile', what: 'sales document' },
  I: { detect: detectEinv, out: '#eiIFile', fields: EINV_FIELDS, read: einvFromRows, what: 'e-invoice' },
  W: { detect: detectEwb, out: '#eiWFile', fields: EWB_FIELDS, read: ewbFromRows, what: 'e-way bill' },
};
const S = { B: null, I: null, W: null, res: null, filter: '', tracked: false };
const TONE = { fail: 'fail', warn: 'warn', info: 'info' };

async function load(side, files) {
  try { S[side] = await bestSheet(files[0], SIDES[side].detect, { readAny }); track('file_loaded', { side: `einv_${side}`, kind: 'table', ok: S[side].det.ok ? 1 : 0 }); }
  catch (e) { S[side] = { error: e.message || String(e) }; track('file_error', { side: `einv_${side}`, code: 'other' }); }
  S.tracked = false; parse(side);
}

function parse(side) {
  const x = S[side], cfg = SIDES[side];
  if (!x) return;
  if (x.error) { $(cfg.out).innerHTML = fileLine(esc(x.error), true); x.data = null; build(); return; }
  if (side === 'B') x.data = x.det.ok ? tableToRecords(x.rows, x.det, { mode: 'sales' }) : null;
  else x.data = x.det.ok ? cfg.read(x.rows, x.det) : null;
  const n = x.data ? x.data.length : 0;
  const why = side === 'B' ? 'could not find the invoice number, date and tax columns: save the register with its headings in the first rows' : 'could not find the document number: pick the columns below';
  $(cfg.out).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${x.data ? plural(n, cfg.what) : why}`, !n) + (cfg.fields ? mapperHtml(`ei${side}`, x.rows, x.det, cfg.fields) : '');
  build();
}

function build() {
  const books = S.B?.data, einv = S.I?.data;
  if (!books || !einv) { $('#eiOut').innerHTML = books || einv ? '<p class="small muted" style="margin-top:16px">Add the sales register and the e-invoice list to reconcile them; the e-way bills are optional.</p>' : ''; S.res = null; return; }
  const res = reconcileEinv(books, einv, S.W?.data || [], { tolerance: Math.max(0, +$('#eiTol').value || 0), late: Math.max(1, +$('#eiLate').value || 30), ewbLimit: Math.max(0, +$('#eiLimit').value || 0) });
  S.res = res;
  const s = res.summary, pro = isPro();
  const list = S.filter ? res.findings.filter((f) => f.check === S.filter) : res.findings;
  $('#eiOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Findings</h2><span class="small muted">${plural(s.books, 'document')} in the books · ${plural(s.irns, 'IRN')} · ${plural(s.ewbs, 'e-way bill')}</span>
    <span class="right"><button class="btn btn-sm" id="eiExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('B2B documents with a valid IRN', s.covered === null ? 'n/a' : `${s.covered}%`, `of ${s.b2b} to registered buyers`, s.covered === 100 ? 'good' : s.covered !== null ? 'bad' : '')}
    ${kpi('Problems to fix', String(s.fail), 'no IRN, cancelled, not booked, GSTIN', s.fail ? 'bad' : 'good')}${kpi('To check', String(s.warn), 'values, late, e-way bills')}
    ${kpi('Active IRNs', String(s.irnActive), `${s.irns - s.irnActive} cancelled`)}</div>
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-eif="${k}"><span class="pill ${TONE[EINV_CHECKS[k].tone]}">${n}</span> ${esc(EINV_CHECKS[k].label)}</button>`).join(' &nbsp; ') || 'Everything agrees.'}
    ${S.filter ? ' &nbsp; <button class="link" data-eif="">Show all</button>' : ''}</p>
  ${list.length ? table(['Check', 'Document', 'Date', 'Buyer GSTIN', 'Books', 'IRN / e-way bill', 'Difference', 'What to do'],
    list.map((f) => [`<span class="pill ${TONE[EINV_CHECKS[f.check].tone]}">${esc(EINV_CHECKS[f.check].label)}</span>`, esc(f.inv), dmy(f.date), `${esc(f.gstin)}${f.irnGstin ? `<br><span class="small">IRN: ${esc(f.irnGstin)}</span>` : ''}`,
      f.bookTotal !== undefined ? inr(f.bookTotal, 2) : '', f.ewb ? `EWB ${esc(f.ewb)}${f.ewbValue !== undefined ? `<br>${inr(f.ewbValue, 2)}` : ''}` : f.irn ? `<span class="small">${esc(String(f.irn).slice(0, 12))}…</span>${f.irnTotal !== undefined && f.irnTotal !== null ? `<br>${inr(f.irnTotal, 2)}` : ''}${f.ackDate ? `<br><span class="small muted">ack ${dmy(f.ackDate)}</span>` : ''}` : '',
      f.days !== undefined ? `${f.days} days` : f.diff !== undefined ? inr(f.diff, 2) : '', `<span class="small">${esc(EINV_CHECKS[f.check].note)}</span>`]),
    { num: [4, 6], limit: FREE, pro, what: 'findings', reason: 'Every finding, with the IRN and e-way bill details, in Excel.' }) : ''}
  <p class="small muted">Documents are matched on the document number (prefixes, slashes and leading zeros ignored) and the buyer GSTIN. E-way bill rules vary by State and goods. An aid, not legal advice.</p>`;
  if (!S.tracked) { track('einv_run', { books: s.books, irns: s.irns, ewbs: s.ewbs, fail: s.fail }); S.tracked = true; }
}

for (const side of Object.keys(SIDES)) bindDrop($(`#dropEi${side}`), $(`#fileEi${side}`), (f) => load(side, f));
onMapChange('eiI', () => S.I?.det, EINV_FIELDS, () => parse('I'));
onMapChange('eiW', () => S.W?.det, EWB_FIELDS, () => parse('W'));
['#eiTol', '#eiLate', '#eiLimit'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-eif]');
  if (f) { S.filter = f.dataset.eif; build(); return; }
  if (e.target.id === 'eiSample') {
    e.preventDefault();
    await load('B', [await sampleFile('sample-einv-books.csv')]); await load('I', [await sampleFile('sample-einv-irn.csv')]); await load('W', [await sampleFile('sample-ewb.csv')]);
  }
  if (e.target.id === 'eiExport' && S.res) {
    if (!isPro()) { openUpgrade('Every e-invoice and e-way bill finding in Excel is a Pro feature.'); return; }
    downloadXlsx(einvSheets(S.res), '2Bmatch-e-invoice-reconciliation.xlsx'); track('export', { what: 'einv', rows: S.res.findings.length });
  }
});
onLicenseChange(build);
