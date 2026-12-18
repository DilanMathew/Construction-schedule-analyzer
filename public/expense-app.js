// Expense claim audit page: policy limits by grade, duplicates, self-approval, missing bills, late claims and lost GST.
import { readAny } from '/readers.js';
import { EXP_FIELDS, EXP_CHECKS, CATS, DEFAULT_LIMITS, detectExpenses, claimsFromRows, auditClaims, parseOverrides, expenseSheets } from '/expenses.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, claims: null, res: null, filter: '', tracked: false };
const TONE = { fail: 'fail', warn: 'warn', info: 'info' };
$('#exLimits').innerHTML = CATS.filter((c) => c.key in DEFAULT_LIMITS).map((c) => `<label>${esc(c.label)}<input type="number" data-lim="${c.key}" value="${DEFAULT_LIMITS[c.key]}" min="0" step="100" aria-label="Daily limit ${esc(c.label)}"></label>`).join('');

async function load(files) {
  try { S.file = await bestSheet(files[0], detectExpenses, { readAny }); track('file_loaded', { side: 'expenses', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'expenses', code: 'other' }); }
  S.tracked = false; S.filter = ''; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#exFile').innerHTML = fileLine(esc(x.error), true); S.claims = null; build(); return; }
  S.claims = x.det.ok ? claimsFromRows(x.rows, x.det) : null;
  $('#exFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.claims ? plural(S.claims.length, 'claim') : 'could not find the employee, date, category and amount columns: pick them below'}`, !S.claims) + mapperHtml('ex', x.rows, x.det, EXP_FIELDS);
  build();
}

function build() {
  if (!S.claims || !S.claims.length) { $('#exOut').innerHTML = ''; S.res = null; return; }
  const limits = {}; document.querySelectorAll('[data-lim]').forEach((el) => { if (+el.value > 0) limits[el.dataset.lim] = +el.value; });
  const res = auditClaims(S.claims, { limits, overrides: parseOverrides($('#exOver').value), billLimit: Math.max(0, +$('#exBill').value || 0), lateDays: Math.max(1, +$('#exLate').value || 60),
    ourGstins: $('#exGstins').value.split(/[\s,;]+/).filter(Boolean) });
  S.res = res;
  const s = res.summary, pro = isPro();
  const list = S.filter ? res.flags.filter((f) => f.check === S.filter) : res.flags;
  $('#exOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Claims to look at</h2><span class="small muted">${plural(s.claims, 'claim')} by ${plural(s.employees, 'employee')} · ${inr(s.amount)}</span>
    <span class="right"><button class="btn btn-sm" id="exExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Claims flagged', `${s.flagged} of ${s.claims}`, `${inr(s.flaggedAmount)} claimed`, s.flagged ? 'bad' : 'good')}${kpi('Over the limits by', inr(s.excess), 'daily limits by category and grade')}
    ${kpi('GST credit lost', inr(s.itcLost), 'bills without the company GSTIN', s.itcLost ? 'bad' : '')}${kpi('GST credit available', inr(s.itcOk), `${inr(s.itcBlocked)} blocked (meals, gifts)`)}</div>
  ${$('#exGstins').value.trim() ? '' : '<p class="small muted">Type the company\'s GSTINs to check that GST bills carry one of them.</p>'}
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-exf="${k}"><span class="pill ${TONE[EXP_CHECKS[k].tone]}">${n}</span> ${esc(EXP_CHECKS[k].label)}</button>`).join(' &nbsp; ') || 'Nothing to flag.'}
    ${S.filter ? ' &nbsp; <button class="link" data-exf="">Show all</button>' : ''}</p>
  ${list.length ? table(['Check', 'Employee', 'Date', 'Category', 'Amount', 'Bill', 'Approver', 'Note'],
    list.map((f) => [`<span class="pill ${TONE[EXP_CHECKS[f.check].tone]}">${esc(EXP_CHECKS[f.check].label)}</span>`, `${esc(f.employee)}${f.grade ? ` <span class="small muted">${esc(f.grade)}</span>` : ''}`, dmy(f.date), esc(f.category), inr(f.amount),
      `${esc(f.billNo)}${f.vendor ? `<br><span class="small muted">${esc(f.vendor)}</span>` : ''}`, esc(f.approver), `<span class="small">${esc(f.note || '')}</span>`]),
    { num: [4], limit: FREE, pro, what: 'findings', reason: 'Every finding, the employee summary and the GST position in Excel.' }) : ''}
  <h3>By employee</h3>
  ${table(['Employee', 'Grade', 'Claims', 'Amount', 'Flagged', 'Flagged amount'], res.people.map((p) => [esc(p.employee), esc(p.grade), p.claims, inr(p.amount), p.flagged, inr(p.flaggedAmount)]), { num: [2, 3, 4, 5], limit: FREE, pro, what: 'employees', reason: 'Every employee in Excel.' })}
  <h3>By category</h3>
  ${table(['Category', 'Claims', 'Amount'], res.byCat.map((c) => [esc(c.label), c.count, inr(c.amount)]), { num: [1, 2] })}
  <p class="small muted">A flag is a claim to look at, not a finding. Limits are compared with the total for the day and category. GST credit needs a bill in the company's name with its GSTIN; meals, entertainment and gifts are blocked under section 17(5).</p>`;
  if (!S.tracked) { track('expense_run', { claims: s.claims, flagged: s.flagged }); S.tracked = true; }
}

bindDrop($('#dropEx'), $('#fileEx'), load);
onMapChange('ex', () => S.file?.det, EXP_FIELDS, parse);
['#exOver', '#exBill', '#exLate', '#exGstins'].forEach((id) => $(id).addEventListener('input', build));
$('#exLimits').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-exf]');
  if (f) { S.filter = f.dataset.exf; build(); return; }
  if (e.target.id === 'exSample') {
    e.preventDefault();
    $('#exOver').value = 'M3, hotel, 10000\nM3, client, 15000\nE1, meals, 800\nE2, hotel, 4000'; $('#exGstins').value = '27ZZZDP1234R1ZB, 29ZZZDP1234R1Z7';
    await load([await sampleFile('sample-expense-claims.csv')]);
  }
  if (e.target.id === 'exExport' && S.res) {
    if (!isPro()) { openUpgrade('Every expense finding, the employee summary and the GST position in Excel are a Pro feature.'); return; }
    downloadXlsx(expenseSheets(S.res), '2Bmatch-expense-claim-audit.xlsx'); track('export', { what: 'expense', rows: S.res.flags.length });
  }
});
onLicenseChange(build);
