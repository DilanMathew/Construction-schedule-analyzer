// Deferred tax page: temporary differences, DTA and DTL by item, the net position and the year's charge.
import { readAny, parseCsv } from '/readers.js';
import { DT_RATES, DT_FIELDS, detectDt, dtItemsFromRows, deferredTax, dtSheets } from '/deferredtax.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, numVal } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const S = { file: null, items: null, res: null, tracked: false };
$('#dtRateSel').innerHTML = DT_RATES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('') + '<option value="">Other (type the rate)</option>';

async function load(files) {
  try { S.file = await bestSheet(files[0], detectDt, { readAny }); track('file_loaded', { side: 'deftax', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'deftax', code: 'other' }); }
  S.tracked = false; parse();
}
function fromPaste() {
  const t = $('#dtPaste').value.trim();
  if (!t) return null;
  const rows = t.includes('\t') ? t.split(/\r?\n/).map((l) => l.split('\t')) : parseCsv(t);
  return { name: 'Pasted rows', rows, det: detectDt(rows) };
}
function parse() {
  const x = S.file || fromPaste();
  if (!x) { $('#dtFile').innerHTML = ''; S.items = null; build(); return; }
  if (x.error) { $('#dtFile').innerHTML = fileLine(esc(x.error), true); S.items = null; build(); return; }
  S.items = x.det.ok ? dtItemsFromRows(x.rows, x.det) : null;
  $('#dtFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.items ? plural(S.items.length, 'item') : 'could not find the item and carrying amount columns: pick them below'}`, !S.items) + mapperHtml('dt', x.rows, x.det, DT_FIELDS);
  build();
}
function build() {
  if (!S.items || !S.items.length) { $('#dtOut').innerHTML = ''; S.res = null; return; }
  const rate = numVal('dtRate');
  const res = deferredTax(S.items, { rate, opening: numVal('dtOpen') });
  S.res = res;
  const pro = isPro();
  const net = res.net >= 0 ? `DTL ${inr(res.net)}` : `DTA ${inr(-res.net)}`;
  $('#dtOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Deferred tax at ${rate}%</h2><span class="right"><button class="btn btn-sm" id="dtExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Deferred tax liability', inr(res.dtl))}${kpi('Deferred tax asset', inr(res.dta), res.unrecognised ? `${inr(res.unrecognised)} not recognised` : '')}${kpi('Net position', net)}
    ${kpi(res.charge >= 0 ? 'Charge for the year' : 'Credit for the year', inr(Math.abs(res.charge)), `opening ${res.opening >= 0 ? 'DTL' : 'DTA'} ${inr(Math.abs(res.opening))}`)}</div>
  ${table(['Item', 'Type', 'Carrying amount', 'Tax base', 'Difference', 'DTA / DTL', 'Deferred tax', 'Recognised'],
    res.rows.map((x) => [esc(x.item), esc(x.kind), inr(x.book), x.kind === 'loss' ? '' : inr(x.tax), inr(x.diff), `<span class="pill ${x.nature === 'DTL' ? 'warn' : 'info'}">${x.nature}</span>`, inr(x.amount), x.counted ? 'Yes' : '<span class="pill fail">No</span>']), { num: [2, 3, 4, 6] })}
  <h3>Journal entry for the year</h3>
  ${table(['Debit', 'Credit', 'Amount'], [res.charge >= 0 ? ['Deferred tax expense (P&L)', 'Deferred tax liability (net)', inr(res.charge)] : ['Deferred tax asset (net)', 'Deferred tax credit (P&L)', inr(-res.charge)]], { num: [2] })}
  <p class="small muted">Assets: a carrying amount above the tax base gives a DTL. Liabilities: a carrying amount above the tax base gives a DTA. Losses give a DTA, recognised only where future taxable profit is probable. Take out items that go to other comprehensive income or equity, and offset DTA and DTL only where the law allows it.</p>`;
  if (!S.tracked) { track('deftax_run', { items: res.rows.length }); S.tracked = true; }
}

bindDrop($('#dropDt'), $('#fileDt'), load);
onMapChange('dt', () => (S.file || fromPaste())?.det, DT_FIELDS, parse);
$('#dtPaste').addEventListener('input', () => { S.file = null; parse(); });
$('#dtRateSel').addEventListener('input', () => { if ($('#dtRateSel').value) $('#dtRate').value = $('#dtRateSel').value; build(); });
$('#dtRate').addEventListener('input', () => { $('#dtRateSel').value = DT_RATES.some(([v]) => +v === numVal('dtRate')) ? String(DT_RATES.find(([v]) => +v === numVal('dtRate'))[0]) : ''; build(); });
$('#dtOpen').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'dtSample') { e.preventDefault(); $('#dtOpen').value = 300000; $('#dtPaste').value = ''; await load([await sampleFile('sample-deferred-tax.csv')]); }
  if (e.target.id === 'dtExport' && S.res) {
    if (!isPro()) { openUpgrade('The deferred tax working in Excel is a Pro feature.'); return; }
    downloadXlsx(dtSheets(S.res), '2Bmatch-deferred-tax.xlsx'); track('export', { what: 'deftax', rows: S.res.rows.length });
  }
});
onLicenseChange(build);
