// Payroll variance page: last month's register against this month's, red flags and the gross bridge.
import { readAny } from '/readers.js';
import { PV_FIELDS, PV_CHECKS, detectPayroll, staffFromRows, payrollVariance, payrollVarSheets } from '/payrollvar.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const SIDES = { pv1: '#pv1File', pv2: '#pv2File' };
const S = { file: {}, staff: {}, res: null, filter: '', tracked: false };
{ const d = new Date(); $('#pvMonth').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }

async function load(side, files) {
  try { S.file[side] = await bestSheet(files[0], detectPayroll, { readAny }); track('file_loaded', { side: side === 'pv1' ? 'payroll_prev' : 'payroll_cur', kind: 'table', ok: S.file[side].det.ok ? 1 : 0 }); }
  catch (e) { S.file[side] = { error: e.message || String(e) }; track('file_error', { side: side === 'pv1' ? 'payroll_prev' : 'payroll_cur', code: 'other' }); }
  S.tracked = false; S.filter = ''; parse(side);
}
function parse(side) {
  const x = S.file[side];
  if (!x) return;
  if (x.error) { $(SIDES[side]).innerHTML = fileLine(esc(x.error), true); S.staff[side] = null; build(); return; }
  S.staff[side] = x.det.ok ? staffFromRows(x.rows, x.det) : null;
  $(SIDES[side]).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.staff[side] ? plural(S.staff[side].length, 'employee') : 'could not find the employee code and gross pay columns: pick them below'}`, !S.staff[side]) + mapperHtml(side, x.rows, x.det, PV_FIELDS);
  build();
}

function build() {
  const { pv1, pv2 } = S.staff;
  if (!pv1 || !pv2) { $('#pvOut').innerHTML = pv1 || pv2 ? '<p class="small muted" style="margin-top:18px">Add both months\' registers to compare.</p>' : ''; S.res = null; return; }
  const res = payrollVariance(pv1, pv2, { pct: Math.max(0, +$('#pvPct').value || 0), min: Math.max(0, +$('#pvMin').value || 0), monthStart: $('#pvMonth').value ? `${$('#pvMonth').value}-01` : '' });
  S.res = res;
  const s = res.summary, b = res.bridge, pro = isPro();
  const list = S.filter ? res.found.filter((f) => f.check === S.filter) : res.found;
  $('#pvOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Payroll variance</h2><span class="small muted">${s.prevHead} → ${s.curHead} employees</span>
    <span class="right"><button class="btn btn-sm" id="pvExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Gross pay', inr(b.cur), `${b.cur >= b.prev ? '+' : '−'}${inr(Math.abs(b.cur - b.prev))} on last month`)}${kpi('Joiners and leavers', `${s.joiners} / ${s.leavers}`)}
    ${kpi('Employees to check', s.flagged, 'red flags and pay changes', s.flagged ? 'bad' : 'good')}${kpi('Net pay', inr(s.curNet), `last month ${inr(s.prevNet)}`)}</div>
  <h3>Gross pay bridge</h3>
  ${table(['', 'Amount'], [['Last month', inr(b.prev)], [`Joiners (${s.joiners})`, inr(b.joiners)], [`Leavers (${s.leavers})`, inr(b.leavers)], ['Pay changes', inr(b.changes)], ['<b>This month</b>', `<b>${inr(b.cur)}</b>`],
    ['Difference', b.check ? `<span style="color:var(--bad)">${inr(b.check)}</span>` : '0 (agrees)']], { num: [1] })}
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-pvf="${k}"><span class="pill ${PV_CHECKS[k].tone}">${n}</span> ${esc(PV_CHECKS[k].label)}</button>`).join(' &nbsp; ') || 'Nothing to flag.'}
    ${S.filter ? ' &nbsp; <button class="link" data-pvf="">Show all</button>' : ''}</p>
  ${list.length ? table(['Check', 'Code', 'Name', 'Department', 'Gross', 'Net', 'Change', 'Note'],
    list.map((f) => [`<span class="pill ${PV_CHECKS[f.check].tone}">${esc(PV_CHECKS[f.check].label)}</span>`, esc(f.id), esc(f.name), esc(f.dept), inr(f.gross), inr(f.net), f.delta ? inr(f.delta) : '', `<span class="small">${esc(f.note)}</span>`]),
    { num: [4, 5, 6], limit: FREE, pro, what: 'findings', reason: 'Every finding, the bridge and the department summary in Excel.' }) : ''}
  <h3>By department</h3>
  ${table(['Department', 'Headcount before', 'Headcount now', 'Gross before', 'Gross now'], res.depts.map((x) => [esc(x.dept), x.prevHead, x.curHead, inr(x.prevGross), inr(x.curGross)]), { num: [1, 2, 3, 4] })}
  <p class="small muted">Employees are matched on employee code. Approve every joiner, leaver and pay change against HR records (appointment letters, exit forms, revision letters) before releasing salaries.</p>`;
  if (!S.tracked) { track('payvar_run', { employees: s.curHead, flagged: s.flagged }); S.tracked = true; }
}

bindDrop($('#dropPv1'), $('#filePv1'), (f) => load('pv1', f));
bindDrop($('#dropPv2'), $('#filePv2'), (f) => load('pv2', f));
for (const side of Object.keys(SIDES)) onMapChange(side, () => S.file[side]?.det, PV_FIELDS, () => parse(side));
['#pvPct', '#pvMin', '#pvMonth'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-pvf]');
  if (f) { S.filter = f.dataset.pvf; build(); return; }
  if (e.target.id === 'pvSample') {
    e.preventDefault(); $('#pvMonth').value = '2026-12';
    const [a, b] = await Promise.all([sampleFile('sample-payroll-nov.csv'), sampleFile('sample-payroll-dec.csv')]);
    await load('pv1', [a]); await load('pv2', [b]);
  }
  if (e.target.id === 'pvExport' && S.res) {
    if (!isPro()) { openUpgrade('The payroll variance findings, bridge and department summary in Excel are a Pro feature.'); return; }
    downloadXlsx(payrollVarSheets(S.res), '2Bmatch-payroll-variance.xlsx'); track('export', { what: 'payvar', rows: S.res.found.length });
  }
});
onLicenseChange(build);
