// Expected credit loss page: Ind AS 109 provision matrix on open invoices, with specific provisions.
import { readAny } from '/readers.js';
import { ECL_FIELDS, ECL_BUCKETS, detectEcl, eclFromRows, eclMatrix, eclSheets } from '/ecl.js';
import { $, esc, inr, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const DEFAULT = [0.5, 2, 5, 10, 25, 50, 100];
const S = { file: null, bills: null, res: null, tracked: false };
$('#eclAsOf').value = todayIso();
$('#eclRates').innerHTML = ECL_BUCKETS.map((b, k) => `<label>${esc(b)}<input type="number" data-rate="${k}" value="${DEFAULT[k]}" min="0" max="100" step="0.1" aria-label="Loss rate ${esc(b)}"></label>`).join('');

async function load(files) {
  try { S.file = await bestSheet(files[0], detectEcl, { readAny }); track('file_loaded', { side: 'ecl', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'ecl', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#eclFile').innerHTML = fileLine(esc(x.error), true); S.bills = null; build(); return; }
  S.bills = x.det.ok ? eclFromRows(x.rows, x.det) : null;
  $('#eclFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.bills ? plural(S.bills.length, 'open item') : 'could not find the customer, date and amount columns: pick them below'}`, !S.bills) + mapperHtml('ecl', x.rows, x.det, ECL_FIELDS);
  build();
}

function build() {
  if (!S.bills || !S.bills.length) { $('#eclOut').innerHTML = ''; S.res = null; return; }
  const rates = [...document.querySelectorAll('[data-rate]')].map((el) => Math.max(0, Math.min(100, +el.value || 0)) / 100);
  const asOf = $('#eclAsOf').value || todayIso();
  const fwd = +$('#eclFwd').value || 0;
  const res = eclMatrix(S.bills, rates, { asOf, creditDays: Math.max(0, +$('#eclDays').value || 0), forward: fwd, opening: Math.max(0, +$('#eclOpen').value || 0), impairedRate: Math.max(0, Math.min(100, +$('#eclImp').value || 0)) / 100 });
  S.res = res;
  const s = res.summary, pro = isPro();
  $('#eclOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Expected credit loss as at ${dmy(asOf)}</h2><span class="small muted">${plural(S.bills.length, 'open item')}</span>
    <span class="right"><button class="btn btn-sm" id="eclExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Gross trade receivables', inr(s.gross), s.credits ? `credits of ${inr(-s.credits)} shown apart` : 'open invoices')}${kpi('Loss allowance', inr(s.total), `matrix ${inr(s.matrixEcl)} · specific ${inr(s.specificEcl)}`)}
    ${kpi('Coverage', `${s.coverage}%`, 'allowance / gross')}${kpi('Charge for the year', inr(s.charge), s.opening ? `opening allowance ${inr(s.opening)}` : 'type the opening allowance', s.charge < 0 ? 'good' : '')}</div>
  <h3>Provision matrix</h3>
  ${table(['Days past due', 'Invoices', 'Balance', 'Loss rate', fwd ? `Rate with ${fwd}% uplift` : 'Rate used', 'Expected loss'],
    [...res.buckets.map((b) => [esc(b.label), b.count, inr(b.balance), `${(b.hist * 100).toFixed(2)}%`, `${(b.rate * 100).toFixed(2)}%`, inr(b.ecl)]),
      ['Credit-impaired (one by one)', res.specific.length, inr(res.specific.reduce((a, x) => a + x.amount, 0)), '', `${+$('#eclImp').value || 0}%`, inr(s.specificEcl)],
      ['<b>Total</b>', `<b>${res.buckets.reduce((a, b) => a + b.count, 0) + res.specific.length}</b>`, `<b>${inr(s.gross)}</b>`, '', '', `<b>${inr(s.total)}</b>`]], { num: [1, 2, 3, 4, 5] })}
  ${res.specific.length ? `<h3>Credit-impaired customers</h3>${table(['Customer', 'Invoice', 'Date', 'Days past due', 'Amount', 'Remark', 'Provision'],
    res.specific.map((x) => [esc(x.party), esc(x.inv), dmy(x.date), x.dpd, inr(x.amount), esc(x.remark), inr(x.ecl)]), { num: [3, 4, 6], limit: FREE, pro, what: 'customers', reason: 'Every credit-impaired invoice and the full matrix in Excel.' })}` : ''}
  ${res.credits.length ? `<h3>Unapplied credits</h3>${table(['Customer', 'Reference', 'Date', 'Amount', 'Remark'], res.credits.map((x) => [esc(x.party), esc(x.inv), dmy(x.date), inr(x.amount), esc(x.remark)]), { num: [3], limit: FREE, pro, what: 'credits', reason: 'Every item in Excel.' })}` : ''}
  <p class="small muted">Lifetime expected losses under the simplified approach of Ind AS 109. Invoices with remarks such as dispute, legal, NCLT or insolvency are provided for one by one. Document how the loss rates and the uplift were set: an aid, not advice.</p>`;
  if (!S.tracked) { track('ecl_run', { items: S.bills.length, specific: res.specific.length }); S.tracked = true; }
}

bindDrop($('#dropEcl'), $('#fileEcl'), load);
onMapChange('ecl', () => S.file?.det, ECL_FIELDS, parse);
['#eclAsOf', '#eclDays', '#eclFwd', '#eclOpen', '#eclImp'].forEach((id) => $(id).addEventListener('input', build));
$('#eclRates').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'eclSample') { e.preventDefault(); $('#eclAsOf').value = '2026-03-31'; $('#eclFwd').value = '5'; $('#eclOpen').value = '1200000'; await load([await sampleFile('sample-receivables-ageing.csv')]); }
  if (e.target.id === 'eclExport' && S.res) {
    if (!isPro()) { openUpgrade('The provision matrix, credit-impaired list and movement in Excel are a Pro feature.'); return; }
    downloadXlsx(eclSheets(S.res, { asOf: $('#eclAsOf').value, forward: +$('#eclFwd').value || 0 }), '2Bmatch-ECL-provision-matrix.xlsx'); track('export', { what: 'ecl', rows: S.bills.length });
  }
});
onLicenseChange(build);
