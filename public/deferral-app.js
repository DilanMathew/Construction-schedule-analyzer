// Deferred revenue and prepaid expenses page: day-based spread over the year, balances, current and non-current.
import { readAny } from '/readers.js';
import { DF_FIELDS, detectDeferrals, deferralsFromRows, deferralSchedule, deferralSheets } from '/deferrals.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, items: null, res: null, tracked: false };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mLabel = (ym) => `${MON[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`;
{ const d = new Date(); $('#dfFy').value = String(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1); if (!$('#dfFy').value) $('#dfFy').value = '2026'; }

async function load(files) {
  try { S.file = await bestSheet(files[0], detectDeferrals, { readAny }); track('file_loaded', { side: 'deferrals', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'deferrals', code: 'other' }); }
  S.tracked = false; parse();
}
function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#dfFile').innerHTML = fileLine(esc(x.error), true); S.items = null; build(); return; }
  S.items = x.det.ok ? deferralsFromRows(x.rows, x.det, { kind: $('#dfKind').value }) : null;
  $('#dfFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.items ? plural(S.items.length, 'item') : 'could not find the description, amount and period columns: pick them below'}`, !S.items) + mapperHtml('df', x.rows, x.det, DF_FIELDS);
  build();
}

function side(res, kind, label, entry) {
  const t = res[kind];
  const xs = res.list.filter((x) => x.kind === kind);
  if (!xs.length) return '';
  const pro = isPro();
  return `<h3>${label}</h3>
  <div class="grid4">${kpi('Opening balance', inr(t.opening))}${kpi(kind === 'revenue' ? 'Billed in the year' : 'Paid in the year', inr(t.additions))}${kpi(kind === 'revenue' ? 'Revenue recognised' : 'Expense recognised', inr(t.recognised))}
    ${kpi(`Balance at ${dmy(res.asOf)}`, inr(t.balance), `current ${inr(t.current)} · non-current ${inr(t.nonCurrent)}`)}</div>
  ${table(['Party', 'Description', 'Period', 'Amount', 'Opening', 'In the year', 'Balance', 'Current', 'Non-current'],
    xs.map((x) => [esc(x.party), `${esc(x.desc)}${x.ref ? `<br><span class="small muted">${esc(x.ref)}</span>` : ''}`, `${dmy(x.start)} to ${dmy(x.end)}`, inr(x.amount), inr(x.opening), inr(x.inYear), inr(x.balance), inr(x.current), inr(x.nonCurrent)]),
    { num: [3, 4, 5, 6, 7, 8], limit: FREE, pro, what: 'items', reason: 'The full schedule, month by month, in Excel.' })}
  <div class="tbl-wrap"><table class="small"><thead><tr><th>Month</th>${res.months.map((m) => `<th class="num">${mLabel(m)}</th>`).join('')}</tr></thead><tbody><tr><td>${entry}</td>${t.monthly.map((v) => `<td class="num">${inr(v)}</td>`).join('')}</tr></tbody></table></div>`;
}

function build() {
  if (!S.items || !S.items.length) { $('#dfOut').innerHTML = ''; S.res = null; return; }
  const fyStart = +$('#dfFy').value;
  let asOf = $('#dfAsOf').value;
  if (asOf && (asOf < `${fyStart}-04-01` || asOf > `${fyStart + 1}-03-31`)) asOf = '';
  const res = deferralSchedule(S.items, { fyStart, asOf });
  S.res = res;
  const pro = isPro();
  $('#dfOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Schedule for ${fyStart}-${String((fyStart + 1) % 100).padStart(2, '0')}</h2><span class="small muted">${plural(res.list.length, 'item')}</span>
    <span class="right"><button class="btn btn-sm" id="dfExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  ${side(res, 'revenue', 'Deferred revenue (contract liabilities)', 'Revenue')}${side(res, 'prepaid', 'Prepaid expenses', 'Expense')}
  <p class="small muted">Spread by days, including both the first and last day of each period. "Current" is the part that falls in the twelve months after ${dmy(res.asOf)}. Monthly entries: debit deferred revenue, credit revenue; debit the expense, credit prepaid expenses.</p>`;
  if (!S.tracked) { track('deferral_run', { items: res.list.length }); S.tracked = true; }
}

bindDrop($('#dropDf'), $('#fileDf'), load);
onMapChange('df', () => S.file?.det, DF_FIELDS, parse);
['#dfFy', '#dfAsOf'].forEach((id) => $(id).addEventListener('input', build));
$('#dfKind').addEventListener('input', parse);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'dfSample') { e.preventDefault(); $('#dfFy').value = '2026'; $('#dfAsOf').value = ''; await load([await sampleFile('sample-deferrals.csv')]); }
  if (e.target.id === 'dfExport' && S.res) {
    if (!isPro()) { openUpgrade('The deferred revenue and prepaid schedule, month by month, in Excel is a Pro feature.'); return; }
    downloadXlsx(deferralSheets(S.res), '2Bmatch-deferred-revenue-prepaid.xlsx'); track('export', { what: 'deferral', rows: S.res.list.length });
  }
});
onLicenseChange(build);
