// Compliance calendar page: due dates from a company profile, ticks kept in this browser, ICS and Excel export.
import { complianceCalendar, toIcs, calendarSheets, CAL_AREAS, CAL_STATUS } from '/calendar.js';
import { $, esc, kpi, table, downloadXlsx, downloadText, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const KEY_P = 'bm_cal_profile', KEY_D = 'bm_cal_done';
const S = { res: null, tracked: true, used: false, area: '', open: null };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const done = new Set(read(KEY_D, []));
const F = { fyStart: ['calFy', 'v'], entity: ['calEntity', 'v'], gst: ['calGst', 'v'], qrmpDay: ['calQd', 'v'], turnover: ['calTo', 'n'], advanceTax: ['calAdv', 'v'], agm: ['calAgm', 'v'],
  tds: ['calTds', 'c'], salaryTds: ['calSal', 'c'], tcs: ['calTcs', 'c'], pfEsi: ['calPf', 'c'], taxAudit: ['calAudit', 'c'], tp: ['calTp', 'c'], jobWork: ['calJob', 'c'], msme: ['calMsme', 'c'], dpt3: ['calDpt', 'c'], kyc: ['calKyc', 'c'], adt1: ['calAdt', 'c'] };
{ const d = new Date(); $('#calFy').value = String(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1); if (!$('#calFy').value) $('#calFy').value = '2026'; }
const saved = read(KEY_P, null);
if (saved) for (const [k, [id, t]] of Object.entries(F)) if (k in saved) { const el = document.getElementById(id); if (t === 'c') el.checked = !!saved[k]; else if (k !== 'fyStart' || [...el.options].some((o) => o.value === String(saved[k]))) el.value = saved[k]; }

function profile() {
  const p = {};
  for (const [k, [id, t]] of Object.entries(F)) { const el = document.getElementById(id); p[k] = t === 'c' ? el.checked : t === 'n' ? +el.value || 0 : el.value; }
  p.fyStart = +p.fyStart;
  // An AGM date belongs to last year's accounts, so it must fall in the year shown.
  if (p.agm && (p.agm < `${p.fyStart}-04-01` || p.agm > `${p.fyStart + 1}-03-31`)) p.agm = '';
  return p;
}
const firm = () => ['company', 'llp'].includes($('#calEntity').value);

function build() {
  const p = profile();
  try { localStorage.setItem(KEY_P, JSON.stringify(p)); } catch { /* private mode */ }
  ['calAgm', 'calMsme', 'calDpt', 'calAdt'].forEach((id) => { document.getElementById(id).closest('label').style.display = $('#calEntity').value === 'company' ? '' : 'none'; });
  $('#calKyc').closest('label').style.display = firm() ? '' : 'none';
  $('#calQd').closest('label').style.display = $('#calGst').value === 'qrmp' ? '' : 'none';
  const res = complianceCalendar(p, { done });
  S.res = res;
  const pro = isPro();
  const shown = (e) => !S.area || e.area === S.area;
  const row = (e) => [`<input type="checkbox" data-done="${esc(e.id)}"${e.status === 'done' ? ' checked' : ''} aria-label="Filed: ${esc(e.title)} ${esc(e.period)}">`, `<b>${dmy(e.due)}</b>`,
    `<span class="pill" style="background:${CAL_AREAS[e.area].color};color:#fff">${esc(CAL_AREAS[e.area].label)}</span>`, `${esc(e.title)}${e.optional ? ' <span class="small muted">(optional)</span>' : ''}${e.note ? `<br><span class="small muted">${esc(e.note)}</span>` : ''}`,
    esc(e.period), esc(e.form), `<span class="pill ${CAL_STATUS[e.status].tone}">${e.status === 'soon' ? (e.days === 0 ? 'Due today' : `In ${e.days} day${e.days === 1 ? '' : 's'}`) : esc(CAL_STATUS[e.status].label)}</span>`];
  const head = ['Filed', 'Due', 'Area', 'What', 'Period', 'Form', 'Status'];
  const next = res.events.filter((e) => (e.status === 'soon' || e.status === 'upcoming') && shown(e)).slice(0, 8);
  const overdue = res.events.filter((e) => e.status === 'overdue' && shown(e));
  $('#calOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">${res.events.length} due dates in ${esc(res.label)}</h2>
    <span class="right"><button class="btn btn-sm" id="calIcs">Add to calendar (.ics)</button> <button class="btn btn-sm" id="calXlsx">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Due in the next 7 days', res.counts.soon, '', res.counts.soon ? 'bad' : 'good')}${kpi('Date passed, not ticked', res.counts.overdue, 'tick each one filed', res.counts.overdue ? 'bad' : 'good')}
    ${kpi('Filed', res.counts.done, 'ticks kept in this browser')}${kpi('Still to come', res.counts.upcoming)}</div>
  <p class="small" style="margin-top:12px">${Object.entries(CAL_AREAS).filter(([k]) => res.byArea[k]).map(([k, a]) => `<button class="link" data-area="${k}"><span class="pill" style="background:${a.color};color:#fff">${res.byArea[k]}</span> ${esc(a.label)}</button>`).join(' &nbsp; ')}
    ${S.area ? ' &nbsp; <button class="link" data-area="">Show all</button>' : ''}</p>
  <h3>Next up</h3>${next.length ? table(head, next.map(row)) : '<p>Nothing else due this year.</p>'}
  ${overdue.length ? `<h3>Dates passed, not ticked</h3>${table(head, overdue.map(row), { limit: 10, pro, what: 'dates', reason: 'The whole year in Excel.' })}` : ''}
  <h3>Month by month</h3>
  ${res.months.map((m) => { const xs = m.events.filter(shown); const isOpen = S.open ? S.open.has(m.key) : m.events.some((e) => e.status === 'soon'); return xs.length ? `<details data-m="${m.key}"${isOpen ? ' open' : ''}><summary><b>${esc(m.label)}</b> <span class="small muted">${xs.length} date${xs.length === 1 ? '' : 's'}${xs.every((e) => e.status === 'done') ? ' · all filed' : ''}</span></summary>${table(head, xs.map(row))}</details>` : ''; }).join('')}
  <p class="small muted">Statutory due dates as in the law; dates extended later by CBIC, CBDT or MCA are not tracked, and a date on a holiday is not moved. Professional tax, labour welfare fund, shops and establishments and other State filings are not included. Check each portal before you rely on a date.</p>`;
  if (!S.tracked) { track('calendar_run', { events: res.events.length, entity: p.entity, gst: p.gst }); S.tracked = true; }
}

$('#calProfile').addEventListener('input', () => { if (!S.used) { S.used = true; S.tracked = false; } build(); });
// Keep the months the user opened open when the calendar is redrawn.
document.addEventListener('toggle', (e) => {
  const m = e.target.dataset?.m;
  if (!m) return;
  if (!S.open) S.open = new Set([...document.querySelectorAll('#calOut details[data-m][open]')].map((d) => d.dataset.m));
  if (e.target.open) S.open.add(m); else S.open.delete(m);
}, true);
document.addEventListener('change', (e) => {
  const id = e.target.dataset?.done;
  if (!id) return;
  if (e.target.checked) done.add(id); else done.delete(id);
  try { localStorage.setItem(KEY_D, JSON.stringify([...done])); } catch { /* private mode */ }
  build();
});
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-area]');
  if (a) { S.area = a.dataset.area; build(); return; }
  if (e.target.id === 'calIcs' && S.res) { downloadText(toIcs(S.res), `2Bmatch-compliance-calendar-${S.res.label}.ics`, 'text/calendar'); track('export', { what: 'calendar_ics', rows: S.res.events.length }); }
  if (e.target.id === 'calXlsx' && S.res) {
    if (!isPro()) { openUpgrade('The full compliance calendar in Excel is a Pro feature. The .ics file for your calendar is free.'); return; }
    downloadXlsx(calendarSheets(S.res), `2Bmatch-compliance-calendar-${S.res.label}.xlsx`); track('export', { what: 'calendar', rows: S.res.events.length });
  }
});
onLicenseChange(build);
build(); // the opening view is not counted as a use; changing the profile is
