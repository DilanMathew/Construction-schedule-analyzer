// Ind AS 116 page: lease liability, right-of-use asset, interest and depreciation for a lease register or one lease.
import { readAny } from '/readers.js';
import { LEASE_FIELDS, detectLeases, leasesFromRows, leasePortfolio, leaseSheets, fyOf } from '/leases.js';
import { $, esc, inr, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 12;
const S = { file: null, leases: null, res: null, pick: 0, tracked: false };
const cur = fyOf(todayIso());
const ys = []; for (let y = cur - 4; y <= cur + 2; y++) ys.push(y);
$('#lsFy').innerHTML = ys.reverse().map((y) => `<option value="${y}"${y === cur - 1 ? ' selected' : ''}>${y}-${String((y + 1) % 100).padStart(2, '0')}</option>`).join('');

async function load(files) {
  try { S.file = await bestSheet(files[0], detectLeases, { readAny }); track('file_loaded', { side: 'leases', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'leases', code: 'other' }); }
  S.tracked = false; S.pick = 0; parse();
}

function parse() {
  const x = S.file;
  if (!x) { build(); return; }
  if (x.error) { $('#lsFile').innerHTML = fileLine(esc(x.error), true); S.leases = null; build(); return; }
  S.leases = x.det.ok ? leasesFromRows(x.rows, x.det, { ibr: +$('#lsIbr').value || 9 }) : null;
  $('#lsFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.leases ? plural(S.leases.length, 'lease') : 'could not find the lease, start date and rent columns: pick them below'}`, !S.leases) + mapperHtml('ls', x.rows, x.det, LEASE_FIELDS);
  build();
}

function typed() {
  const pay = +$('#lsPay').value || 0, months = +$('#lsMonths').value || 0, start = $('#lsStart').value;
  if (!pay || !months || !start) return null;
  return { name: $('#lsName').value.trim() || 'Lease', start, months, payment: pay, freq: $('#lsFreq').value, timing: $('#lsTiming').value, escalation: +$('#lsEsc').value || 0, every: +$('#lsEvery').value || 12, ibr: +$('#lsIbr').value || 9, idc: +$('#lsIdc').value || 0 };
}

function build() {
  const list = S.leases && S.leases.length ? S.leases : typed() ? [typed()] : null;
  if (!list) { $('#lsOut').innerHTML = ''; S.res = null; return; }
  const y = +$('#lsFy').value;
  const port = leasePortfolio(list, y, { expenseShortTerm: $('#lsShort').checked });
  S.res = port;
  const t = port.totals, pro = isPro();
  const fy = `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  if (S.pick >= port.list.length) S.pick = 0;
  const one = port.list[S.pick];
  const rowsIn = one.sch.rows.filter((r) => r.date >= `${y}-04-01` && r.date <= `${y + 1}-03-31`);
  $('#lsOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Leases for ${fy}</h2><span class="small muted">${plural(t.leases, 'lease')} under Ind AS 116${t.shortTerm ? ` · ${t.shortTerm} short-term expensed` : ''}</span>
    <span class="right"><button class="btn btn-sm" id="lsExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Lease liability at year end', inr(t.closing), `current ${inr(t.current)} · non-current ${inr(t.nonCurrent)}`)}${kpi('Right-of-use asset', inr(t.rouClose), 'net, at year end')}
    ${kpi('Charge to profit and loss', inr(t.charge), `interest ${inr(t.interest)} · depreciation ${inr(t.dep)}`)}${kpi('Lease payments', inr(t.paid), t.shortTermRent ? `plus ${inr(t.shortTermRent)} short-term rent` : 'cash paid in the year')}</div>
  <h3>Each lease</h3>
  ${table(['Lease', 'Start', 'Term', 'Rate', 'Present value', 'Opening liability', 'New in year', 'Interest', 'Paid', 'Closing liability', 'Current', 'ROU at year end', 'Depreciation'],
    port.list.map((x, i) => [`<button class="link" data-lspick="${i}">${esc(x.lease.name)}</button>${x.sch.shortTerm && $('#lsShort').checked ? ' <span class="pill info">short-term</span>' : ''}${x.yr.notStarted ? ' <span class="pill info">starts later</span>' : ''}`,
      dmy(x.lease.start), `${x.sch.months} m`, `${x.lease.ibr}%`,
      ...(x.sch.shortTerm && $('#lsShort').checked ? ['<span class="small muted">expensed as rent</span>', '', '', '', inr(x.yr.paid), '', '', '', '']
        : [inr(x.sch.pv), inr(x.yr.opening), inr(x.yr.added), inr(x.yr.interest), inr(x.yr.paid), inr(x.yr.closing), inr(x.yr.current), inr(x.yr.rouClose), inr(x.yr.dep)])]),
    { num: [4, 5, 6, 7, 8, 9, 10, 11, 12] })}
  <h3>Entries for the year</h3>
  <div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Entry</th><th>Debit</th><th>Credit</th><th class="num">Amount</th></tr></thead><tbody>
    <tr><td>New leases</td><td>Right-of-use asset</td><td>Lease liability</td><td class="num">${inr(t.added)}</td></tr>
    <tr><td>Interest</td><td>Finance costs</td><td>Lease liability</td><td class="num">${inr(t.interest)}</td></tr>
    <tr><td>Payments</td><td>Lease liability</td><td>Bank</td><td class="num">${inr(t.paid)}</td></tr>
    <tr><td>Depreciation</td><td>Depreciation</td><td>Right-of-use asset</td><td class="num">${inr(t.dep)}</td></tr>
    ${t.shortTermRent ? `<tr><td>Short-term leases</td><td>Rent</td><td>Bank</td><td class="num">${inr(t.shortTermRent)}</td></tr>` : ''}</tbody></table></div>
  <p class="small muted">Initial direct costs, if any, are added to the right-of-use asset when the lease starts.</p>
  <h3>Monthly schedule: ${esc(one.lease.name)}</h3>
  ${table(['Month', 'Opening', 'Payment', 'Interest', 'Closing', 'Depreciation', 'ROU asset'],
    rowsIn.map((r) => [dmy(r.date), inr(r.open, 2), inr(r.payment, 2), inr(r.interest, 2), inr(r.close, 2), inr(r.dep, 2), inr(r.rou, 2)]),
    { num: [1, 2, 3, 4, 5, 6], limit: FREE, pro, what: 'months', reason: 'Every lease\'s full schedule, month by month, in Excel.' })}
  ${rowsIn.length ? '' : '<p class="small muted">This lease has no months in the year chosen.</p>'}
  <p class="small muted">Monthly compounding at the annual rate given; straight-line depreciation over the term. Not covered: modifications, reassessments, index-linked payments and lessor accounting. A working paper, not advice.</p>`;
  if (!S.tracked) { track('lease_run', { leases: list.length, typed: S.leases ? 0 : 1 }); S.tracked = true; }
}

bindDrop($('#dropLs'), $('#fileLs'), load);
onMapChange('ls', () => S.file?.det, LEASE_FIELDS, parse);
$('#lsFy').addEventListener('change', build);
$('#lsShort').addEventListener('change', build);
$('#lsIbr').addEventListener('input', () => (S.file ? parse() : build()));
['#lsName', '#lsStart', '#lsMonths', '#lsPay', '#lsEsc', '#lsEvery', '#lsIdc'].forEach((id) => $(id).addEventListener('input', () => { S.tracked = S.leases ? S.tracked : false; build(); }));
['#lsFreq', '#lsTiming'].forEach((id) => $(id).addEventListener('change', build));
document.addEventListener('click', async (e) => {
  const p = e.target.dataset?.lspick;
  if (p !== undefined) { S.pick = +p; build(); return; }
  if (e.target.id === 'lsSample') { e.preventDefault(); $('#lsFy').value = '2025'; await load([await sampleFile('sample-leases.csv')]); }
  if (e.target.id === 'lsExport' && S.res) {
    if (!isPro()) { openUpgrade('The lease portfolio and every monthly schedule in Excel are a Pro feature.'); return; }
    downloadXlsx(leaseSheets(S.res), `2Bmatch-leases-${S.res.y}.xlsx`); track('export', { what: 'lease', rows: S.res.list.length });
  }
});
onLicenseChange(build);
