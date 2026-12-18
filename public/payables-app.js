// Payables ageing page: rule 37 (180 days) and the MSME payment limit, from a bills-outstanding report.
// The file is read in this tab; analytics send counts only.
import { readAny } from '/readers.js';
import { PAY_FIELDS, detectPayables, payablesFromRows, agePayables, payablesSheets, monthLabel } from '/payables.js';
import { $, esc, inr, dmy, kpi, todayIso, bindDrop, table, downloadXlsx, sampleFile } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const state = { file: '', rows: null, det: null, bills: null, res: null, tracked: false };
$('#payAsOf').value = todayIso();
$('#payMsme').value = localStorage.getItem('bm_msme_list') || '';

async function load(files) {
  const file = files[0];
  state.file = file.name; state.tracked = false;
  try {
    const items = await readAny(file.name, await file.arrayBuffer());
    const sheets = items.flatMap((it) => (it.kind === 'table' ? it.sheets : []));
    if (!sheets.length) throw new Error(`${file.name}: no spreadsheet found. Export the outstanding bills (Bills Payable, AP ageing) to Excel or CSV.`);
    let best = null;
    for (const sh of sheets) { const det = detectPayables(sh.rows); if (!best || det.score > best.det.score) best = { sh, det }; }
    state.rows = best.sh.rows; state.det = best.det;
    track('file_loaded', { side: 'payables', kind: 'table', ok: best.det.ok ? 1 : 0 });
    parse();
  } catch (e) {
    state.rows = null; state.res = null;
    $('#payFile').innerHTML = `<div class="fileitem bad"><span>${esc(e.message || e)}</span></div>`;
    $('#payOut').innerHTML = '';
    track('file_error', { side: 'payables', code: /Save As/.test(e.message) ? 'xls' : 'other' });
  }
}

function mappingHtml() {
  const labels = (state.rows[state.det.headerRow] || []).map((v, i) => [i, String(v ?? '').trim() || `Column ${i + 1}`]);
  const opt = (f) => `<option value="">(none)</option>${labels.map(([i, l]) => `<option value="${i}"${state.det.map[f] === i ? ' selected' : ''}>${esc(l)}</option>`).join('')}`;
  return `<details class="card" style="margin-top:10px"${state.det.ok ? '' : ' open'}><summary><strong>Columns</strong> <span class="small muted">(change if a column was read wrongly)</span></summary>
    <div class="mapgrid" style="margin-top:8px">${PAY_FIELDS.map(([f, l, req]) => `<label>${esc(l)}${req ? ' *' : ''}<select data-payfield="${f}">${opt(f)}</select></label>`).join('')}</div></details>`;
}

function parse() {
  const det = state.det;
  const need = det.missing.map((f) => PAY_FIELDS.find((x) => x[0] === f)[1]);
  const noAmount = !('pending' in det.map) && !('amount' in det.map);
  state.bills = det.headerRow >= 0 && !need.length && !noAmount ? payablesFromRows(state.rows, det) : [];
  const open = state.bills.filter((b) => b.pending > 0.5).length, other = state.bills.length - open;
  $('#payFile').innerHTML = `<div class="fileitem${state.bills.length ? '' : ' bad'}"><span><b>${esc(state.file)}</b> · ${open} bill${open === 1 ? '' : 's'} with an amount pending${other ? ` · ${other} advance${other === 1 ? '' : 's'} or paid bill${other === 1 ? '' : 's'} left out` : ''}${need.length || noAmount ? ` · could not find ${[...need, ...(noAmount ? ['Pending amount'] : [])].join(', ')}: pick the columns below` : ''}</span></div>${det.headerRow >= 0 ? mappingHtml() : ''}`;
  build();
}

function build() {
  if (!state.bills || !state.bills.length) { $('#payOut').innerHTML = ''; return; }
  const list = $('#payMsme').value.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  localStorage.setItem('bm_msme_list', $('#payMsme').value);
  const rate = $('#payRate').value ? +$('#payRate').value : null;
  const res = agePayables(state.bills, { asOf: $('#payAsOf').value || todayIso(), creditDays: +$('#payTerms').value, rate, msmeList: list });
  state.res = res;
  const s = res.summary, pro = isPro(), R = res.rows;
  const hasMsme = 'msme' in state.det.map || list.length;
  const r37 = R.filter((x) => x.r37 === 'reverse'), soon = R.filter((x) => x.r37 === 'soon');
  const over = R.filter((x) => x.msmeStatus === 'overdue'), mSoon = R.filter((x) => x.msmeStatus === 'soon');
  const itcCell = (x) => (x.itc === null ? '<span class="muted">no GST column</span>' : `${inr(x.itc)}${x.itcEstimated ? ' <span class="small muted">est.</span>' : ''}`);
  const notes = [];
  if (s.r37.noItc) notes.push(`${s.r37.noItc} bill${s.r37.noItc === 1 ? '' : 's'} over 180 days ha${s.r37.noItc === 1 ? 's' : 've'} no GST amount: pick a GST rate above to estimate the ITC.`);
  if (!hasMsme) notes.push('No MSME column found. Add your MSME suppliers\' GSTINs or names above to check the 45-day limit.');
  if (s.msme.medium) notes.push(`${s.msme.medium} bill${s.msme.medium === 1 ? '' : 's'} from medium enterprises ${s.msme.medium === 1 ? 'is' : 'are'} outside the MSME rule.`);
  if (s.msme.unknown) notes.push(s.msme.unknown === 1 ? '1 MSME bill does not say micro or small: it is included; check the category.' : `${s.msme.unknown} MSME bills do not say micro or small: they are included; check the category.`);
  $('#payOut').innerHTML = `
  <div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Payables as of ${dmy(s.asOf)}</h2><span class="small muted">${s.bills} bills with an amount pending · ${inr(s.pending)}</span>
    <span class="right"><button class="btn btn-sm" id="payExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">
    ${kpi('ITC to reverse now (rule 37)', inr(s.r37.itc), `${s.r37.count} bill${s.r37.count === 1 ? '' : 's'} unpaid after 180 days`, s.r37.count ? 'bad' : 'good')}
    ${kpi('Reaching 180 days in 30 days', inr(s.soon.itc), `ITC on ${s.soon.count} bill${s.soon.count === 1 ? '' : 's'} · pay ${inr(s.soon.pending)} to keep it`)}
    ${kpi('MSME bills past the limit', inr(s.msme.overduePending), hasMsme ? `${s.msme.overdue} bill${s.msme.overdue === 1 ? '' : 's'}: deductible only when paid` : 'no MSME data', s.msme.overdue ? 'bad' : '')}
    ${kpi('Due to MSMEs in 15 days', inr(s.msme.soonPending), `${s.msme.soon} bill${s.msme.soon === 1 ? '' : 's'}`)}
  </div>
  ${notes.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div>` : ''}
  ${s.byMonth.length ? `<p class="small">Reverse in GSTR-3B: ${s.byMonth.map(([m, v]) => `<b>${monthLabel(`${m}-01`)}</b> ${inr(v)}`).join(' · ')}</p>` : ''}
  <h3>GST rule 37: unpaid after 180 days (${r37.length})</h3>
  ${r37.length ? table(['Supplier', 'Bill no.', 'Bill date', 'Age (days)', '180 days ended', 'Reverse in GSTR-3B for', 'Pending', 'ITC to reverse'],
    r37.map((x) => [esc(x.party), esc(x.inv), dmy(x.date), x.age, dmy(x.day180), monthLabel(`${x.reverseIn}-01`), inr(x.pending), itcCell(x)]), { num: [3, 6, 7], limit: FREE, pro, what: 'bills', reason: 'Every bill, the reversal month and the Excel report.' }) : '<p class="muted">None.</p>'}
  <h3>Reaching 180 days in the next 30 days (${soon.length})</h3>
  ${soon.length ? table(['Supplier', 'Bill no.', 'Bill date', 'Pay by', 'Pending', 'ITC at stake'],
    soon.map((x) => [esc(x.party), esc(x.inv), dmy(x.date), dmy(x.day180), inr(x.pending), itcCell(x)]), { num: [4, 5], limit: FREE, pro, what: 'bills', reason: 'Every bill and the Excel report.' }) : '<p class="muted">None.</p>'}
  <h3>MSME: past the payment limit (${over.length})</h3>
  ${over.length ? table(['Supplier', 'Bill no.', 'Bill date', 'MSME', 'Pay by', 'Days late', 'Pending'],
    over.map((x) => [esc(x.party), esc(x.inv), dmy(x.date), esc(x.msmeType === 'listed' ? 'your list' : x.msmeType === 'unknown' ? 'yes' : x.msmeType), dmy(x.deadline), x.msmeDays, inr(x.pending)]), { num: [5, 6], limit: FREE, pro, what: 'bills', reason: 'Every MSME bill and the Excel report.' }) : `<p class="muted">${hasMsme ? 'None.' : 'No MSME data.'}</p>`}
  <h3>MSME: due within 15 days (${mSoon.length})</h3>
  ${mSoon.length ? table(['Supplier', 'Bill no.', 'Bill date', 'Pay by', 'Days left', 'Pending'],
    mSoon.map((x) => [esc(x.party), esc(x.inv), dmy(x.date), dmy(x.deadline), -x.msmeDays, inr(x.pending)]), { num: [4, 5], limit: FREE, pro, what: 'bills', reason: 'Every MSME bill and the Excel report.' }) : '<p class="muted">None.</p>'}
  <p class="small muted">An aid, not tax advice. Interest under section 50 on reversed ITC is not included: use the <a href="/tools/gst-late-fee-interest-calculator">interest calculator</a>. MSME limits run from the acceptance date when the report has one, else from the bill date.</p>`;
  if (!state.tracked) { track('payables_run', { bills: s.bills, r37: s.r37.count, msme: s.msme.count, overdue: s.msme.overdue }); state.tracked = true; }
}

function exportX() {
  if (!state.res) return;
  if (!isPro()) { openUpgrade('The payables ageing Excel (rule 37 reversals and MSME bills) is a Pro feature.'); return; }
  downloadXlsx(payablesSheets(state.res), `2Bmatch-payables-ageing-${state.res.summary.asOf}.xlsx`);
  track('export', { what: 'payables', rows: state.res.rows.length });
}

bindDrop($('#dropPay'), $('#filePay'), load);
['#payAsOf', '#payTerms', '#payRate', '#payMsme'].forEach((id) => $(id).addEventListener('change', build));
document.addEventListener('change', (e) => {
  const f = e.target.dataset?.payfield;
  if (!f || !state.det) return;
  if (e.target.value === '') delete state.det.map[f]; else state.det.map[f] = +e.target.value;
  state.det.missing = PAY_FIELDS.filter(([x, , q]) => q && !(x in state.det.map)).map(([x]) => x);
  parse();
});
document.addEventListener('click', async (e) => {
  if (e.target.id === 'payExport') exportX();
  if (e.target.id === 'paySample') {
    e.preventDefault();
    $('#payAsOf').value = '2026-12-15';
    load([await sampleFile('sample-payables.csv')]);
  }
});
onLicenseChange(build);
