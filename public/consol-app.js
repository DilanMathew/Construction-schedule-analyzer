// Consolidation page: one trial balance per group company into consolidated statements, with eliminations,
// goodwill or capital reserve and the non-controlling interest.
import { readAny } from '/readers.js';
import { detectTb, tbFromRows } from '/finstat.js';
import { consolidate, consolidationSheets, CONS_LINES } from '/consolidation.js';
import { $, esc, inr, kpi, bindDrop, downloadXlsx, sampleFile, bestSheet, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const S = { ents: [], res: null, tracked: false };
const guessName = (f) => f.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\b(tb|trial balance|sample)\b/gi, '').replace(/\s+/g, ' ').trim();
const n = (v) => (v === '' || v === null || v === undefined ? '' : +v);

async function load(files) {
  for (const file of files) {
    try {
      const x = await bestSheet(file, detectTb, { readAny });
      const ledgers = x.det.ok ? tbFromRows(x.rows, x.det) : [];
      const e = { file: x.name, name: guessName(x.name), parent: !S.ents.length, own: S.ents.length ? 100 : 100, acq: '', cost: '', stock: '', ledgers, ok: x.det.ok && ledgers.length > 0 };
      S.ents = S.ents.filter((y) => y.file !== e.file); S.ents.push(e);
      track('file_loaded', { side: 'consol', kind: 'table', ok: e.ok ? 1 : 0 });
    } catch (err) { S.ents.push({ file: file.name, error: err.message || String(err) }); track('file_error', { side: 'consol', code: 'other' }); }
  }
  if (S.ents.length && !S.ents.some((e) => e.parent && !e.error)) { const f = S.ents.find((e) => !e.error); if (f) f.parent = true; }
  S.tracked = false; listEnts(); build();
}

function listEnts() {
  if (!S.ents.length) { $('#csEnts').innerHTML = ''; return; }
  const cell = (i, f, v, ph = '', w = '8em') => `<input type="text" inputmode="decimal" data-cs="${i}:${f}" value="${esc(v)}" placeholder="${ph}" style="width:${w}" aria-label="${f} ${i + 1}">`;
  $('#csEnts').innerHTML = `<h3>Group companies</h3><p class="small muted" style="margin-top:0">Name each company as its ledgers are named in the others' books (for example "Demo Steel Pvt Ltd"), so intercompany ledgers and investments are found.</p>
  <div class="tbl-wrap" style="max-height:none"><table class="inputs"><thead><tr><th>File</th><th>Company</th><th>Parent</th><th class="num">% held by the group</th><th class="num">Equity at acquisition</th><th class="num">Cost of investment (if not in a ledger)</th><th class="num">Closing stock (if not in the TB)</th><th></th></tr></thead><tbody>
  ${S.ents.map((e, i) => (e.error ? `<tr><td colspan="8">${fileLine(esc(e.error), true)}</td></tr>` : `<tr><td class="small">${esc(e.file)}${e.ok ? `<br><span class="muted">${plural(e.ledgers.length, 'ledger')}</span>` : '<br><span class="pill fail">no trial balance found</span>'}</td>
    <td><input type="text" data-cs="${i}:name" value="${esc(e.name)}" style="width:14em" aria-label="Company name ${i + 1}"></td>
    <td><input type="radio" name="csParent" data-cs="${i}:parent" ${e.parent ? 'checked' : ''} aria-label="Parent"></td>
    <td class="num">${e.parent ? '100' : cell(i, 'own', e.own, '100', '5em')}</td><td class="num">${e.parent ? '' : cell(i, 'acq', e.acq, 'share capital')}</td><td class="num">${e.parent ? '' : cell(i, 'cost', e.cost, 'from ledger')}</td>
    <td class="num">${cell(i, 'stock', e.stock, 'from TB')}</td><td><button class="link" data-csdel="${i}">remove</button></td></tr>`)).join('')}</tbody></table></div>`;
}

function build() {
  const ents = S.ents.filter((e) => !e.error && e.ok);
  if (ents.length < 2) { $('#csOut').innerHTML = ents.length ? '<p class="small muted" style="margin-top:16px">Add the trial balance of at least one subsidiary.</p>' : ''; S.res = null; return; }
  const res = consolidate(ents.map((e) => ({ name: e.name || e.file, parent: e.parent, own: e.parent ? 100 : +e.own || 0, ledgers: e.ledgers, closingStock: +e.stock || 0, acqEquity: n(e.acq), investCost: +e.cost || 0 })),
    { urp: Math.max(0, +$('#csUrp').value || 0) });
  S.res = res;
  const t = res.totals, pro = isPro(), c = res.cons;
  const used = (k) => res.cols.some((col) => Math.abs(col[k]) > 0.004) || Math.abs(res.adj[k]) > 0.004;
  const val = (k) => (k === 'icBs' ? c.icBs - c.icBsLiab : c[k]);
  const line = (k) => `<tr><td>${esc(res.label(k))}</td>${res.cols.map((col) => `<td class="num">${inr(col[k])}</td>`).join('')}<td class="num">${res.adj[k] ? inr(res.adj[k]) : ''}</td><td class="num"><b>${inr(val(k))}</b></td></tr>`;
  const head = `<thead><tr><th>Line</th>${res.entities.map((e) => `<th class="num">${esc(e)}</th>`).join('')}<th class="num">Eliminations</th><th class="num">Consolidated</th></tr></thead>`;
  const blank = (label, v, per = []) => `<tr><td><b>${label}</b></td>${res.entities.map((_, i) => `<td class="num">${per[i] !== undefined ? `<b>${inr(per[i])}</b>` : ''}</td>`).join('')}<td></td><td class="num"><b>${v === '' ? '' : inr(v)}</b></td></tr>`;
  const sec = (label) => `<tr><td colspan="${res.entities.length + 3}" class="small muted"><b>${label}</b></td></tr>`;
  const dispA = t.totalA - c.icBsLiab, dispEl = t.totalEl - c.icBsLiab;
  const per = t.perEntity;
  const date = $('#csDate').value.trim();
  $('#csOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Consolidated statements${date ? ` as at ${esc(date)}` : ''}</h2><span class="small muted">${esc(res.parent)} and ${plural(res.subs.length, 'subsidiary', 'subsidiaries')}</span>
    <span class="right no-print"><button class="btn btn-sm btn-ghost" id="csPrint">Print</button> <button class="btn btn-sm" id="csExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Group revenue', inr(c.revenue), 'after eliminations')}${kpi('Profit for the year', inr(t.pat), `owners ${inr(t.ownersProfit)} · NCI ${inr(t.nciProfit)}`, t.pat < 0 ? 'bad' : '')}
    ${kpi('Goodwill', inr(c.goodwill), res.subs.some((s) => s.capitalReserve) ? `capital reserve ${inr(res.subs.reduce((a, s) => a + s.capitalReserve, 0))}` : 'on consolidation')}
    ${kpi('Balance sheet', Math.abs(t.unbalanced) <= 1 ? 'balances' : `out by ${inr(t.unbalanced)}`, `total ${inr(dispA)}`, Math.abs(t.unbalanced) <= 1 ? 'good' : 'bad')}</div>
  ${res.warnings.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${res.warnings.slice(0, 10).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  <h3>Consolidated balance sheet</h3>
  <div class="tbl-wrap" style="max-height:none"><table>${head}<tbody>${sec('Equity and liabilities')}${CONS_LINES.el.filter(used).map(line).join('')}${c.icBsLiab ? '' : ''}
    ${blank('Total equity and liabilities', dispEl, per.map((p) => p.totalA))}${sec('Assets')}${CONS_LINES.as.filter(used).map(line).join('')}${blank('Total assets', dispA, per.map((p) => p.totalA))}</tbody></table></div>
  <h3>Consolidated statement of profit and loss</h3>
  <div class="tbl-wrap" style="max-height:none"><table>${head}<tbody>${sec('Income')}${CONS_LINES.inc.filter(used).map(line).join('')}${sec('Expenses')}${CONS_LINES.exp.filter(used).map(line).join('')}
    ${blank('Profit before tax', t.pbt)}${CONS_LINES.tax.filter(used).map(line).join('')}${blank('Profit for the year', t.pat, per.map((p) => p.pat))}${blank('Attributable to owners of the parent', t.ownersProfit)}${blank('Attributable to non-controlling interest', t.nciProfit)}</tbody></table></div>
  ${res.subs.length ? `<h3>Subsidiaries</h3><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Subsidiary</th><th class="num">Held</th><th class="num">Cost of investment</th><th class="num">Equity at acquisition</th><th class="num">Equity now</th><th class="num">Goodwill</th><th class="num">Capital reserve</th><th class="num">NCI</th><th class="num">NCI share of profit</th></tr></thead><tbody>
    ${res.subs.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${s.own}%</td><td class="num">${inr(s.investment)}</td><td class="num">${inr(s.equityAtAcq)}</td><td class="num">${inr(s.equityNow)}</td><td class="num">${inr(s.goodwill)}</td><td class="num">${inr(s.capitalReserve)}</td><td class="num">${inr(s.nci)}</td><td class="num">${inr(s.nciProfit)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <details class="card no-print" style="margin-top:14px"><summary><strong>Eliminations</strong> <span class="small muted">(${res.elims.length})</span></summary><div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>Line</th><th>Company</th><th class="num">Amount</th><th>Why</th></tr></thead><tbody>
    ${res.elims.map((x) => `<tr><td>${esc(res.label(x.line))}</td><td>${esc(x.entity || '')}</td><td class="num">${inr(x.amount)}</td><td class="small">${esc(x.why)}</td></tr>`).join('')}</tbody></table></div></details>
  <p class="small muted">A working paper for AS 21 or Ind AS 110: line-by-line addition with eliminations. Not covered: fair value adjustments, associates and joint ventures, foreign subsidiaries, deferred tax on eliminations and changes in holding during the year.</p>`;
  if (!S.tracked) { track('consol_run', { companies: ents.length, balanced: Math.abs(t.unbalanced) <= 1 ? 1 : 0, ic: res.icFound.length }); S.tracked = true; }
}

bindDrop($('#dropCs'), $('#fileCs'), load);
$('#csUrp').addEventListener('input', build);
$('#csDate').addEventListener('input', build);
document.addEventListener('input', (e) => {
  const k = e.target.dataset?.cs;
  if (!k) return;
  const [i, f] = k.split(':'); const ent = S.ents[+i];
  if (!ent || f === 'parent') return;
  ent[f] = e.target.value; build();
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset?.cs;
  if (!k || !k.endsWith(':parent')) return;
  const i = +k.split(':')[0];
  S.ents.forEach((x, j) => { x.parent = j === i; });
  listEnts(); build();
});
document.addEventListener('click', async (e) => {
  const del = e.target.dataset?.csdel;
  if (del !== undefined) { S.ents.splice(+del, 1); if (S.ents.length && !S.ents.some((x) => x.parent)) S.ents[0].parent = true; listEnts(); build(); return; }
  if (e.target.id === 'csSample') {
    e.preventDefault(); S.ents = [];
    await load([await sampleFile('sample-tb-holdings.csv'), await sampleFile('sample-tb-steel.csv'), await sampleFile('sample-tb-logistics.csv')]);
    const set = [['Demo Holdings Ltd', 100, ''], ['Demo Steel Pvt Ltd', 80, '35000000'], ['Demo Logistics Pvt Ltd', 60, '11500000']];
    S.ents.forEach((x, i) => { [x.name, x.own, x.acq] = set[i]; x.parent = i === 0; });
    $('#csUrp').value = '150000'; $('#csDate').value = '31-03-2026';
    listEnts(); build();
  }
  if (e.target.id === 'csPrint') window.print();
  if (e.target.id === 'csExport' && S.res) {
    if (!isPro()) { openUpgrade('The consolidation working (statements, eliminations and subsidiaries) in Excel is a Pro feature.'); return; }
    downloadXlsx(consolidationSheets(S.res, { group: S.res.parent, date: $('#csDate').value.trim() }), '2Bmatch-consolidation.xlsx'); track('export', { what: 'consol', rows: S.res.elims.length });
  }
});
onLicenseChange(build);
