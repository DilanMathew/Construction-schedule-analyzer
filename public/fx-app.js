// Forex revaluation page: foreign currency monetary items restated at closing rates.
import { readAny } from '/readers.js';
import { FX_FIELDS, detectFx, fxFromRows, revalue, fxSheets } from '/forex.js';
import { $, esc, inr, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, items: null, rates: {}, res: null, tracked: false };
$('#fxAsOf').value = todayIso();

async function load(files) {
  try { S.file = await bestSheet(files[0], detectFx, { readAny }); track('file_loaded', { side: 'fx', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'fx', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#fxFile').innerHTML = fileLine(esc(x.error), true); S.items = null; build(); return; }
  S.items = x.det.ok ? fxFromRows(x.rows, x.det) : null;
  $('#fxFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.items ? plural(S.items.length, 'item') : 'could not find the party, currency and foreign amount columns: pick them below'}`, !S.items) + mapperHtml('fx', x.rows, x.det, FX_FIELDS);
  const ccys = S.items ? [...new Set(S.items.map((i) => i.currency))].sort() : [];
  $('#fxRates').innerHTML = ccys.length ? ccys.map((c) => `<label>${esc(c)}<input type="number" data-fx="${esc(c)}" value="${S.rates[c] ?? ''}" min="0" step="0.0001" placeholder="rate" aria-label="Closing rate ${esc(c)}"></label>`).join('') : '<span class="small muted">The currencies in your file appear here.</span>';
  build();
}

function build() {
  if (!S.items || !S.items.length) { $('#fxOut').innerHTML = ''; S.res = null; return; }
  const res = revalue(S.items, S.rates);
  S.res = res;
  const s = res.summary, pro = isPro();
  const asOf = $('#fxAsOf').value;
  $('#fxOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Revaluation as at ${dmy(asOf)}</h2><span class="small muted">${plural(s.items, 'item')} in ${plural(res.byCcy.length, 'currency', 'currencies')}</span>
    <span class="right"><button class="btn btn-sm" id="fxExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Net exchange difference', inr(s.net), s.net >= 0 ? 'gain' : 'loss', s.net < 0 ? 'bad' : s.net > 0 ? 'good' : '')}${kpi('Gains', inr(s.gain), 'restated in your favour')}${kpi('Losses', inr(s.loss), 'restated against you')}
    ${kpi('Not revalued', String(s.nonMonetary + res.rows.filter((x) => x.diff === null).length), res.missing.length ? `type the rate for ${res.missing.join(', ')}` : 'advances (non-monetary)', res.missing.length ? 'bad' : '')}</div>
  <h3>By currency</h3>
  ${table(['Currency', 'Items', 'Closing rate', 'Gains', 'Losses', 'Net'], res.byCcy.map((c) => [esc(c.currency), c.items, c.rate ?? '<span class="pill warn">type it</span>', inr(c.gain, 2), inr(c.loss, 2), inr(c.gain + c.loss, 2)]), { num: [1, 2, 3, 4, 5] })}
  <h3>Items</h3>
  ${table(['Party', 'Type', 'Date', 'Currency', 'Foreign amount', 'Booked ₹', 'Closing rate', 'Restated ₹', 'Gain / (loss)'],
    res.rows.map((x) => [`${esc(x.party)}${x.ref ? `<br><span class="small muted">${esc(x.ref)}</span>` : ''}`, `${esc(x.label)}${x.note ? `<br><span class="small muted">${esc(x.note)}</span>` : ''}`, dmy(x.date), esc(x.currency),
      x.fc.toLocaleString('en-IN', { maximumFractionDigits: 2 }), inr(x.booked, 2), x.closingRate ?? '', inr(x.restated, 2), x.diff === null ? '' : inr(x.diff, 2)]),
    { num: [4, 5, 6, 7, 8], limit: FREE, pro, what: 'items', reason: 'Every item, the currency summary and the entry in Excel.' })}
  <h3>Entry</h3>
  <p>${s.net >= 0 ? `Dr receivables, payables and loans (net) ${inr(s.net, 2)}, Cr foreign exchange gain ${inr(s.net, 2)}` : `Dr foreign exchange loss ${inr(-s.net, 2)}, Cr receivables, payables and loans (net) ${inr(-s.net, 2)}`}.</p>
  <p class="small muted">Monetary items at the closing rate (Ind AS 21, AS 11). Advances paid or received stay at the historical rate. Long-term foreign currency loans may have other options (AS 11 paragraph 46A): see the FAQ.</p>`;
  if (!S.tracked && !res.missing.length) { track('fx_run', { items: s.items, currencies: res.byCcy.length }); S.tracked = true; }
}

bindDrop($('#dropFx'), $('#fileFx'), load);
onMapChange('fx', () => S.file?.det, FX_FIELDS, parse);
$('#fxAsOf').addEventListener('input', build);
$('#fxRates').addEventListener('input', (e) => { const c = e.target.dataset?.fx; if (!c) return; if (e.target.value === '') delete S.rates[c]; else S.rates[c] = +e.target.value; build(); });
document.addEventListener('click', async (e) => {
  if (e.target.id === 'fxSample') { e.preventDefault(); $('#fxAsOf').value = '2026-03-31'; S.rates = { USD: 85.5, EUR: 93.1, GBP: 110.8, AED: 23.3, JPY: 0.56 }; await load([await sampleFile('sample-forex-items.csv')]); }
  if (e.target.id === 'fxExport' && S.res) {
    if (!isPro()) { openUpgrade('The restatement of every item, by currency and the entry, in Excel is a Pro feature.'); return; }
    downloadXlsx(fxSheets(S.res, { asOf: $('#fxAsOf').value }), '2Bmatch-forex-revaluation.xlsx'); track('export', { what: 'fx', rows: S.res.rows.length });
  }
});
onLicenseChange(build);
