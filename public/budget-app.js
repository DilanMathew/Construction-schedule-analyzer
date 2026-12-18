// Budget vs actual page: year-to-date variances by account and department, with a full-year forecast.
import { readAny } from '/readers.js';
import { FY_MONTHS, readPlan, compareBudget, budgetSheets } from '/budget.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 12;
const S = { B: null, A: null, res: null, flagged: false, tracked: false };
$('#bvUpto').innerHTML = FY_MONTHS.map((m, k) => `<option value="${k}">${m}</option>`).join('');

async function read(file) {
  const items = await readAny(file.name, await file.arrayBuffer());
  const sheets = items.flatMap((it) => (it.kind === 'table' ? it.sheets : []));
  if (!sheets.length) throw new Error(`${file.name}: no spreadsheet found. Save it as Excel (.xlsx) or CSV.`);
  let best = null;
  for (const sh of sheets) { const p = readPlan(sh.rows); if (!best || p.items.length > best.items.length) best = { ...p, name: file.name }; }
  return best;
}

async function load(side, files) {
  try { S[side] = await read(files[0]); track('file_loaded', { side: `budget_${side}`, kind: 'table', ok: S[side].items.length ? 1 : 0 }); }
  catch (e) { S[side] = { error: e.message || String(e) }; track('file_error', { side: `budget_${side}`, code: 'other' }); }
  const x = S[side], out = side === 'B' ? '#bvBFile' : '#bvAFile';
  $(out).innerHTML = x.error ? fileLine(esc(x.error), true) : fileLine(`<b>${esc(x.name)}</b> · ${x.items.length ? `${plural(x.items.length, 'line')} (${x.layout === 'wide' ? 'months in columns' : 'account, month, amount'})` : 'no months found: put months (Apr-26, April 2026, 2026-04) in the heading row, or use account, month and amount columns'}`, !x.items?.length);
  if (side === 'A' && x.items?.length) { const last = Math.max(0, ...x.items.flatMap((i) => i.months.map((v, k) => (v ? k : 0)))); $('#bvUpto').value = String(last); }
  S.tracked = false; build();
}

function build() {
  if (!S.B?.items?.length || !S.A?.items?.length) { $('#bvOut').innerHTML = ''; S.res = null; return; }
  const res = compareBudget(S.B.items, S.A.items, { upto: +$('#bvUpto').value, pct: Math.max(0, +$('#bvPct').value || 0), min: Math.max(0, +$('#bvMin').value || 0) });
  S.res = res;
  const s = res.summary, pro = isPro(), upto = FY_MONTHS[res.upto];
  const lines = S.flagged ? res.lines.filter((x) => x.flag) : res.lines;
  const pill = (x) => (x.unbudgeted ? '<span class="pill warn">not budgeted</span>' : x.variance === 0 ? '' : `<span class="pill ${x.fav ? 'pass' : 'fail'}">${x.fav ? 'favourable' : 'adverse'}</span>`);
  $('#bvOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">April to ${upto}</h2><span class="small muted">${plural(s.lines, 'line')} · ${s.flagged} flagged</span>
    <span class="right"><button class="btn btn-sm" id="bvExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Income', inr(s.incomeActual), `budget ${inr(s.incomeBudget)}`, s.incomeActual < s.incomeBudget ? 'bad' : 'good')}${kpi('Expenses', inr(s.expenseActual), `budget ${inr(s.expenseBudget)}`, s.expenseActual > s.expenseBudget ? 'bad' : 'good')}
    ${kpi('Net', inr(s.netActual), `budget ${inr(s.netBudget)}`, s.netActual < s.netBudget ? 'bad' : 'good')}${kpi('Full-year outlook', inr(s.forecastNet), `full-year budget ${inr(s.fullNet)}`, s.forecastNet < s.fullNet ? 'bad' : 'good')}</div>
  <h3>Lines by size of variance</h3>
  <p class="small"><label><input type="checkbox" id="bvFlagged" ${S.flagged ? 'checked' : ''}> Show flagged lines only</label></p>
  ${table(['Account', 'Department', 'Budget', 'Actual', 'Variance', '%', '', 'Full-year budget', 'Outlook'],
    lines.map((x) => [`${x.flag ? '<b>' : ''}${esc(x.name)}${x.flag ? '</b>' : ''}${x.income ? ' <span class="small muted">income</span>' : ''}`, esc(x.group), inr(x.budget), inr(x.actual), inr(x.variance), x.pct === null ? '' : `${x.pct}%`, pill(x), inr(x.full), inr(x.forecast)]),
    { num: [2, 3, 4, 5, 7, 8], limit: FREE, pro, what: 'lines', reason: 'Every line, month by month, in Excel.' })}
  <h3>By month</h3>
  ${table(['Month', 'Income budget', 'Income actual', 'Expense budget', 'Expense actual', 'Net actual'],
    res.monthly.map((m, k) => [`${k <= res.upto ? '<b>' : ''}${m.month}${k <= res.upto ? '</b>' : ''}`, inr(m.inB), k <= res.upto ? inr(m.inA) : '', inr(m.exB), k <= res.upto ? inr(m.exA) : '', k <= res.upto ? inr(m.inA - m.exA) : '']), { num: [1, 2, 3, 4, 5] })}
  <p class="small muted">Income above budget and expenses below budget are favourable. Lines are matched by department and account, then by account alone. The outlook is actuals to date plus the remaining budget.</p>`;
  if (!S.tracked) { track('budget_run', { lines: s.lines, flagged: s.flagged }); S.tracked = true; }
}

bindDrop($('#dropBvB'), $('#fileBvB'), (f) => load('B', f));
bindDrop($('#dropBvA'), $('#fileBvA'), (f) => load('A', f));
$('#bvUpto').addEventListener('change', build);
['#bvPct', '#bvMin'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('change', (e) => { if (e.target.id === 'bvFlagged') { S.flagged = e.target.checked; build(); } });
document.addEventListener('click', async (e) => {
  if (e.target.id === 'bvSample') { e.preventDefault(); await load('B', [await sampleFile('sample-budget.csv')]); await load('A', [await sampleFile('sample-actuals.csv')]); }
  if (e.target.id === 'bvExport' && S.res) {
    if (!isPro()) { openUpgrade('Every line and month of the budget comparison in Excel is a Pro feature.'); return; }
    downloadXlsx(budgetSheets(S.res), '2Bmatch-budget-vs-actual.xlsx'); track('export', { what: 'budget', rows: S.res.lines.length });
  }
});
onLicenseChange(build);
