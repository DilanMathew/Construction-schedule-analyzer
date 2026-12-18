// ABC analysis and reorder levels page.
import { readAny } from '/readers.js';
import { STK_FIELDS, detectStock, movementsFromRows } from '/stockval.js';
import { abcAnalysis, abcSheets, POLICY } from '/abc.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, moves: null, res: null, tracked: false };
const opts = () => ({ a: +$('#abA').value || 70, b: +$('#abB').value || 0, lead: +$('#abLead').value || 0, safety: +$('#abSafety').value || 0, orderCost: +$('#abOrder').value || 0, carrying: +$('#abCarry').value || 20 });

async function load(files) {
  try { S.file = await bestSheet(files[0], detectStock, { readAny }); track('file_loaded', { side: 'abc', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'abc', code: 'other' }); }
  S.tracked = false; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#abFile').innerHTML = fileLine(esc(x.error), true); S.moves = null; build(); return; }
  S.moves = x.det.ok ? movementsFromRows(x.rows, x.det) : null;
  $('#abFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.moves ? `${plural(S.moves.length, 'movement')} of ${plural(new Set(S.moves.map((m) => m.item)).size, 'item')}` : 'could not find the date, item and quantity columns: pick them below'}`, !S.moves) + mapperHtml('ab', x.rows, x.det, STK_FIELDS);
  build();
}

function build() {
  if (!S.moves || !S.moves.length) { $('#abOut').innerHTML = ''; S.res = null; return; }
  const o = opts();
  const res = abcAnalysis(S.moves, o);
  S.res = res;
  const s = res.summary, pro = isPro();
  const order = res.items.filter((x) => x.reorder);
  $('#abOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">ABC analysis</h2><span class="small muted">${dmy(s.from)} to ${dmy(s.asOf)} · ${s.periodDays} days</span>
    <span class="right"><button class="btn btn-sm" id="abExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${res.classes.map((c) => kpi(`Class ${c.cls}`, `${c.items} item${c.items === 1 ? '' : 's'}`, `${c.usageShare}% of value used · ${c.itemShare}% of items`)).join('')}${kpi('Order now', order.length, order.length ? 'at or below the reorder level' : 'nothing below its reorder level', order.length ? 'bad' : 'good')}</div>
  <div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Class</th><th class="num">Value used</th><th class="num">Closing stock</th><th>Suggested policy</th></tr></thead><tbody>
  ${res.classes.map((c) => `<tr><td><b>${c.cls}</b></td><td class="num">${inr(c.usage)}</td><td class="num">${inr(c.stock)}</td><td class="small">${esc(POLICY[c.cls])}</td></tr>`).join('')}</tbody></table></div>
  <h3>Items</h3>
  ${table(['Class', 'Item', 'Value used', 'Share', 'Daily use', 'Reorder level', 'EOQ', 'In stock', 'Days of cover', 'Order'],
    res.items.map((x) => [`<b>${x.cls}</b>`, esc(x.item), inr(x.usage), `${x.share}%`, `${x.daily} ${esc(x.unit)}`, x.rol, x.eoq, `${x.qty} ${esc(x.unit)}`, x.cover ?? '<span class="muted">no issues</span>', x.reorder ? `<span class="pill fail">order ${x.orderQty}</span>` : '']),
    { num: [2, 3, 5, 6, 7, 8], limit: FREE, pro, what: 'items', reason: 'Every item, reorder levels and the Excel report.' })}
  ${res.warnings.length ? `<p class="small muted">${esc(res.warnings.slice(0, 3).join(' '))}</p>` : ''}
  <p class="small muted">Daily use is the quantity issued over the period divided by its days. Reorder level = daily use × (lead time + safety days). An aid, not advice.</p>`;
  if (!S.tracked) { track('abc_run', { items: res.items.length, reorder: order.length }); S.tracked = true; }
}

bindDrop($('#dropAb'), $('#fileAb'), load);
onMapChange('ab', () => S.file?.det, STK_FIELDS, parse);
['#abA', '#abB', '#abLead', '#abSafety', '#abOrder', '#abCarry'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  if (e.target.id === 'abSample') { e.preventDefault(); await load([await sampleFile('sample-stock.csv')]); }
  if (e.target.id === 'abExport' && S.res) {
    if (!isPro()) { openUpgrade('ABC analysis and reorder levels in Excel are a Pro feature.'); return; }
    downloadXlsx(abcSheets(S.res, opts()), '2Bmatch-abc-reorder-levels.xlsx'); track('export', { what: 'abc', rows: S.res.items.length });
  }
});
onLicenseChange(build);
