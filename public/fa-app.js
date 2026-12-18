// Fixed assets page: Schedule II depreciation (SLM or WDV), the PPE schedule and income-tax blocks.
import { readAny } from '/readers.js';
import { FA_FIELDS, detectAssets, assetsFromRows, runDepreciation, depreciationSheets, CLASSES } from '/depreciation.js';
import { fyOf } from '/returns.js';
import { $, esc, inr, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, assets: null, res: null, itOpen: {}, tracked: false };
const cur = fyOf(todayIso());
const fys = []; for (let y = +cur.slice(0, 4) - 4; y <= +cur.slice(0, 4); y++) fys.push(`${y}-${String((y + 1) % 100).padStart(2, '0')}`);
$('#faFy').innerHTML = fys.reverse().map((f) => `<option${f === cur ? ' selected' : ''}>${f}</option>`).join('');

async function load(files) {
  try { S.file = await bestSheet(files[0], detectAssets, { readAny }); track('file_loaded', { side: 'assets', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'assets', code: 'other' }); }
  S.tracked = false; S.itOpen = {}; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#faFile').innerHTML = fileLine(esc(x.error), true); S.assets = null; build(); return; }
  S.assets = x.det.ok ? assetsFromRows(x.rows, x.det) : null;
  $('#faFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.assets ? plural(S.assets.length, 'asset') : 'could not find the asset, date and cost columns: pick them below'}`, !S.assets) + mapperHtml('fa', x.rows, x.det, FA_FIELDS);
  build();
}

const clsOpts = (k) => CLASSES.map((c) => `<option value="${c.key}"${c.key === k ? ' selected' : ''}>${esc(c.label)}</option>`).join('');

function build() {
  if (!S.assets || !S.assets.length) { $('#faOut').innerHTML = ''; S.res = null; return; }
  const res = runDepreciation(S.assets.map((a) => ({ ...a })), { fy: $('#faFy').value, method: $('#faMethod').value, residualPct: Math.max(0, +$('#faRes').value || 0), itOpening: S.itOpen });
  S.res = res;
  const t = res.totals, it = res.it, pro = isPro();
  $('#faOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Depreciation for ${esc(res.fy)}</h2><span class="small muted">${plural(res.rows.length, 'asset')} · ${res.method.toUpperCase()}</span>
    <span class="right"><button class="btn btn-sm" id="faExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Depreciation (books)', inr(t.dep), 'Companies Act, Schedule II')}${kpi('Closing net block', inr(t.closeNbv), `gross ${inr(t.closeGross)}`)}
    ${kpi('Depreciation (income tax)', inr(it.totals.dep), `closing WDV ${inr(it.totals.closing)}`)}${kpi('Profit / loss on sale', inr(t.gain), t.del ? `${inr(t.del)} cost sold` : 'no sales', t.gain < 0 ? 'bad' : '')}</div>
  ${res.warnings.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${res.warnings.slice(0, 8).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  <h3>Register</h3><p class="small muted">Change an asset's class here if the guess is wrong; the life and the income-tax block follow it.</p>
  ${table(['Asset', 'Class', 'Put to use', 'Cost', 'Life', 'Opening acc. dep.', 'Depreciation', 'Closing acc. dep.', 'Closing net block', 'Sold'],
    res.rows.map((x) => [`${esc(x.asset)}${x.code ? `<br><span class="small muted">${esc(x.code)}</span>` : ''}${x.full ? ' <span class="pill info">fully depreciated</span>' : ''}`, `<select data-cls="${x.row}" aria-label="Class of ${esc(x.asset)}">${clsOpts(x.cls)}</select>`,
      dmy(x.date), inr(x.cost), x.life ? `${x.life} y${res.method === 'wdv' ? ` · ${x.rate}%` : ''}` : '-', inr(x.openAcc), inr(x.dep), inr(x.closeAcc), inr(x.closeNbv), x.sold ? `${dmy(x.saleDate)}<br><span class="small">${inr(x.saleValue)} · ${x.gain >= 0 ? 'profit' : 'loss'} ${inr(Math.abs(x.gain))}</span>` : '']),
    { num: [3, 5, 6, 7, 8], limit: FREE, pro, what: 'assets', reason: 'Every asset, the PPE schedule and income-tax blocks in Excel.' })}
  <h3>Property, plant and equipment schedule</h3>
  <div class="tbl-wrap"><table><thead><tr><th>Class</th><th class="num">Gross: opening</th><th class="num">Additions</th><th class="num">Deletions</th><th class="num">Gross: closing</th><th class="num">Dep.: opening</th><th class="num">For the year</th><th class="num">On deletions</th><th class="num">Dep.: closing</th><th class="num">Net block</th></tr></thead><tbody>
  ${res.classes.map((g) => `<tr><td>${esc(g.label)}</td>${[g.openGross, g.add, g.del, g.closeGross, g.openAcc, g.dep, g.onSale, g.closeAcc, g.closeNbv].map((v) => `<td class="num">${inr(v)}</td>`).join('')}</tr>`).join('')}
  <tr><td><b>Total</b></td>${[t.openGross, t.add, t.del, t.closeGross, t.openAcc, t.dep, t.onSale, t.closeAcc, t.closeNbv].map((v) => `<td class="num"><b>${inr(v)}</b></td>`).join('')}</tr></tbody></table></div>
  <h3>Income-tax blocks</h3><p class="small muted">Type last year's closing WDV for each block (from the tax audit report) to replace the figure worked out from this register.</p>
  <div class="tbl-wrap"><table class="inputs"><thead><tr><th>Rate</th><th>Block</th><th class="num">Opening WDV</th><th class="num">Additions (180+ days)</th><th class="num">Additions (under 180)</th><th class="num">Sales</th><th class="num">Depreciation</th><th class="num">Capital gain / loss</th><th class="num">Closing WDV</th></tr></thead><tbody>
  ${it.blocks.map((b) => `<tr><td>${b.rate}%</td><td class="small">${esc(b.label)}</td><td class="num"><input type="text" inputmode="decimal" data-itopen="${b.rate}" value="${b.typed ? b.opening : ''}" placeholder="${Math.round(b.opening)}" aria-label="Opening WDV ${b.rate}%"></td><td class="num">${inr(b.addsFull)}</td><td class="num">${inr(b.addsHalf)}</td><td class="num">${inr(b.sales)}</td><td class="num"><b>${inr(b.dep)}</b></td><td class="num">${b.stcg ? `gain ${inr(b.stcg)}` : b.stcl ? `loss ${inr(b.stcl)}` : ''}</td><td class="num">${inr(b.closing)}</td></tr>`).join('')}
  </tbody></table></div><ul class="small muted">${it.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
  <p class="small muted">Schedule II lives and the income-tax rates are those in force when this was written: check them for your year. An aid, not advice.</p>`;
  if (!S.tracked) { track('fa_run', { assets: res.rows.length, method: res.method, blocks: it.blocks.length }); S.tracked = true; }
}

bindDrop($('#dropFa'), $('#fileFa'), load);
onMapChange('fa', () => S.file?.det, FA_FIELDS, parse);
['#faFy', '#faMethod'].forEach((id) => $(id).addEventListener('change', build));
$('#faRes').addEventListener('input', build);
document.addEventListener('change', (e) => {
  const row = e.target.dataset?.cls;
  if (row && S.assets) { const a = S.assets.find((x) => String(x.row) === row); if (a) { a.cls = e.target.value; a.life = null; build(); } }
});
// Typing an opening WDV redraws the tables and puts the cursor back where it was.
document.addEventListener('input', (e) => {
  const rate = e.target.dataset?.itopen;
  if (!rate) return;
  const v = e.target.value.replace(/[₹,\s]/g, ''), pos = e.target.selectionStart;
  if (v === '') delete S.itOpen[rate]; else S.itOpen[rate] = +v || 0;
  build();
  const el = document.querySelector(`[data-itopen="${rate}"]`);
  if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch { /* not a text input */ } }
});
document.addEventListener('click', async (e) => {
  if (e.target.id === 'faSample') { e.preventDefault(); $('#faFy').value = '2026-27'; await load([await sampleFile('sample-fixed-assets.csv')]); }
  if (e.target.id === 'faExport' && S.res) {
    if (!isPro()) { openUpgrade('The fixed asset register, PPE schedule and income-tax blocks in Excel are a Pro feature.'); return; }
    downloadXlsx(depreciationSheets(S.res), `2Bmatch-depreciation-${S.res.fy}.xlsx`); track('export', { what: 'fa', rows: S.res.rows.length });
  }
});
onLicenseChange(build);
