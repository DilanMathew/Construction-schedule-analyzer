// Drawing power calculator page. Book debts can come from a receivables report. Runs locally.
import { readAny } from '/readers.js';
import { drawingPower, dpSheets } from '/drawingpower.js';
import { detectReceivables, receivablesFromRows } from '/receivables.js';
import { $, esc, inr, kpi, todayIso, bindDrop, downloadXlsx, sampleFile, bestSheet, fileLine, numVal } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const STOCK = [['dpRm', 'Raw materials'], ['dpWip', 'Work in progress'], ['dpFg', 'Finished goods'], ['dpStores', 'Stores and spares']];
let tracked = false, last = null;
$('#dpAsOf').value = todayIso();

function input() {
  return { stock: STOCK.map(([id, label]) => ({ label, value: numVal(id) })), creditors: numVal('dpCred'), deductCreditors: $('#dpDeduct').checked, stockMargin: numVal('dpSm'),
    debtors: numVal('dpDebt'), debtorMargin: numVal('dpDm'), limit: numVal('dpLimit'), outstanding: numVal('dpUsed') };
}

function calc() {
  const inp = input();
  if (!inp.stock.some((x) => x.value) && !inp.debtors) { $('#dpOut').innerHTML = ''; last = null; return; }
  const r = drawingPower(inp);
  last = { inp, r };
  $('#dpOut').innerHTML = `<div class="toolbar" style="margin-top:20px"><h2 style="margin:0">Drawing power</h2><span class="right"><button class="btn btn-sm" id="dpExport">Excel${isPro() ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('On stock', inr(r.stockDp))}${kpi('On book debts', inr(r.debtorDp))}${kpi('Drawing power', inr(r.available), r.limitBinds ? `capped at the sanctioned limit; ${inr(r.dp)} worked out` : +inp.limit ? `within the sanctioned limit of ${inr(+inp.limit)}` : 'add the sanctioned limit to compare')}${kpi(r.irregular ? 'Over-drawn by' : 'Headroom', inr(Math.abs(r.headroom)), r.irregular ? 'bring the balance within drawing power' : 'still available', r.irregular ? 'bad' : 'good')}</div>
  <div class="card" style="margin-top:12px"><table class="kv"><tbody>
  <tr><td>Total stock</td><td class="num">${inr(r.stock)}</td></tr><tr><td>Less: trade creditors${inp.deductCreditors ? '' : ' (not deducted)'}</td><td class="num">${inp.deductCreditors ? `−${inr(inp.creditors)}` : '–'}</td></tr>
  <tr><td>Paid stock</td><td class="num">${inr(r.paid)}</td></tr><tr><td>Less: margin ${inp.stockMargin}%</td><td class="num">−${inr(r.paid - r.stockDp)}</td></tr><tr><td><b>Drawing power on stock</b></td><td class="num"><b>${inr(r.stockDp)}</b></td></tr>
  <tr><td>Book debts within the age limit</td><td class="num">${inr(inp.debtors)}</td></tr><tr><td>Less: margin ${inp.debtorMargin}%</td><td class="num">−${inr(inp.debtors - r.debtorDp)}</td></tr><tr><td><b>Drawing power on book debts</b></td><td class="num"><b>${inr(r.debtorDp)}</b></td></tr>
  </tbody></table></div><p class="small muted">Margins, the age limit for book debts and whether creditors are deducted are set by your sanction letter: change them above to match it. An aid, not advice.</p>`;
  if (!tracked) { track('calc_use', { what: 'drawing_power' }); tracked = true; }
}

async function loadDebtors(files) {
  try {
    const x = await bestSheet(files[0], detectReceivables, { readAny });
    if (!x.det.ok) throw new Error(`${files[0].name}: could not find the customer, date and amount columns. Use the receivables ageing page to map them.`);
    const bills = receivablesFromRows(x.rows, x.det);
    const asOf = $('#dpAsOf').value || todayIso(), limit = +$('#dpAge').value || 90;
    let ok = 0, old = 0;
    for (const b of bills) {
      if (!(b.pending > 0) || b.date > asOf) continue;
      const age = Math.round((Date.parse(asOf) - Date.parse(b.date)) / 864e5);
      if (age <= limit) ok += b.pending; else old += b.pending;
    }
    $('#dpDebt').value = Math.round(ok);
    $('#dpDebtFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${inr(ok)} up to ${limit} days old taken; ${inr(old)} older left out`);
    track('file_loaded', { side: 'dp_debtors', kind: 'table', ok: 1 });
  } catch (e) { $('#dpDebtFile').innerHTML = fileLine(esc(e.message || e), true); }
  calc();
}

bindDrop($('#dropDp'), $('#fileDp'), loadDebtors);
document.addEventListener('input', (e) => { if (e.target.closest('#dpForm')) calc(); });
document.addEventListener('click', async (e) => {
  if (e.target.id === 'dpSample') {
    e.preventDefault();
    Object.entries({ dpRm: 1850000, dpWip: 420000, dpFg: 960000, dpStores: 75000, dpCred: 640000, dpLimit: 2500000, dpUsed: 2210000 }).forEach(([k, v]) => { $(`#${k}`).value = v; });
    $('#dpAsOf').value = '2026-12-15';
    await loadDebtors([await sampleFile('sample-receivables.csv')]);
  }
  if (e.target.id === 'dpExport' && last) {
    if (!isPro()) { openUpgrade('The drawing power statement in Excel is a Pro feature.'); return; }
    downloadXlsx(dpSheets(last.inp, last.r, { asOf: $('#dpAsOf').value }), '2Bmatch-drawing-power.xlsx'); track('export', { what: 'drawing_power' });
  }
});
onLicenseChange(calc);
