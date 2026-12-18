// Cash flow forecast page: 13 weeks from receivables, payables and regular items.
import { readAny } from '/readers.js';
import { REC_FIELDS, detectReceivables, receivablesFromRows } from '/receivables.js';
import { PAY_FIELDS, detectPayables, payablesFromRows, agePayables } from '/payables.js';
import { forecast, mondayOf, PRESETS, cashflowSheets } from '/cashflow.js';
import { $, esc, inr, kpi, todayIso, bindDrop, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const S = { rec: null, pay: null, recBills: [], payBills: [], items: PRESETS.map((p) => ({ ...p })), res: null, tracked: false };
$('#cfStart').value = mondayOf(todayIso());

async function load(files, side) {
  const detect = side === 'rec' ? detectReceivables : detectPayables;
  try { S[side] = await bestSheet(files[0], detect, { readAny }); track('file_loaded', { side: `cashflow_${side}`, kind: 'table', ok: S[side].det.ok ? 1 : 0 }); }
  catch (e) { S[side] = { error: e.message || String(e) }; }
  S.tracked = false; parse();
}

function parse() {
  for (const side of ['rec', 'pay']) {
    const x = S[side], el = side === 'rec' ? '#crFile' : '#cpFile';
    if (!x) continue;
    if (x.error) { $(el).innerHTML = fileLine(esc(x.error), true); S[`${side}Bills`] = []; continue; }
    const bills = x.det.ok ? (side === 'rec' ? receivablesFromRows(x.rows, x.det) : payablesFromRows(x.rows, x.det)) : null;
    // Payables: the MSME pay-by date is the due date where the report has no other.
    S[`${side}Bills`] = !bills ? [] : side === 'pay' ? agePayables(bills, { asOf: '9999-12-31' }).rows.map((b) => ({ ...b, due: b.deadline || null })) : bills;
    $(el).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${bills ? `${plural(bills.filter((b) => b.pending > 0).length, 'open bill')}, ${inr(bills.reduce((s, b) => s + Math.max(0, b.pending), 0))}` : 'could not find the party, date and amount columns: pick them below'}`, !bills)
      + mapperHtml(side === 'rec' ? 'cr' : 'cp', x.rows, x.det, side === 'rec' ? REC_FIELDS : PAY_FIELDS);
  }
  build();
}

function recurringHtml() {
  $('#cfRec').innerHTML = `<div class="tbl-wrap"><table class="inputs"><thead><tr><th>Item</th><th>In / out</th><th>Every</th><th>Day</th><th class="num">Amount (₹)</th><th></th></tr></thead><tbody>
  ${S.items.map((r, i) => `<tr><td><input data-ri="${i}" data-f="label" value="${esc(r.label)}" aria-label="Item"></td>
    <td><select data-ri="${i}" data-f="kind" aria-label="In or out"><option value="out"${r.kind === 'out' ? ' selected' : ''}>Payment</option><option value="in"${r.kind === 'in' ? ' selected' : ''}>Receipt</option></select></td>
    <td><select data-ri="${i}" data-f="every" aria-label="How often">${['monthly', 'weekly', 'quarterly', 'once'].map((v) => `<option${r.every === v ? ' selected' : ''}>${v}</option>`).join('')}</select></td>
    <td>${r.every === 'once' ? `<input type="date" data-ri="${i}" data-f="date" value="${r.date || ''}" aria-label="Date">` : `<input type="number" data-ri="${i}" data-f="day" value="${r.day}" min="1" max="31" style="width:5em" aria-label="${r.every === 'weekly' ? 'Weekday 1-7' : 'Day of month'}">`}</td>
    <td class="num"><input type="number" data-ri="${i}" data-f="amount" value="${r.amount || ''}" min="0" placeholder="0" aria-label="Amount"></td><td><button class="link" data-rdel="${i}" aria-label="Remove">×</button></td></tr>`).join('')}
  </tbody></table></div>`;
}

function bars(res) {
  const W = res.weeks, max = Math.max(1, ...W.map((w) => Math.abs(w.closing)), Math.abs(res.summary.minimum));
  return `<div style="display:flex;align-items:flex-end;gap:4px;height:140px;border-bottom:1px solid var(--line);margin:8px 0 4px" role="img" aria-label="Closing cash by week">
  ${W.map((w) => `<div title="Week ${w.i + 1} (${dmy(w.start)}): ${inr(w.closing)}" style="flex:1;height:${Math.max(2, Math.abs(w.closing) / max * 136)}px;background:${w.closing < 0 ? 'var(--bad)' : w.short ? '#f59e0b' : 'var(--brand)'};border-radius:3px 3px 0 0;opacity:.85"></div>`).join('')}</div>
  <div style="display:flex;gap:4px" class="small muted">${W.map((w) => `<div style="flex:1;text-align:center">${w.i + 1}</div>`).join('')}</div>`;
}

function build() {
  const has = S.recBills.length || S.payBills.length || S.items.some((r) => +r.amount > 0);
  if (!has) { $('#cfOut').innerHTML = ''; S.res = null; return; }
  const res = forecast({ receivables: S.recBills, payables: S.payBills, recurring: S.items, start: $('#cfStart').value || todayIso(), opening: +$('#cfOpening').value || 0,
    minimum: +$('#cfMin').value || 0, delay: +$('#cfDelay').value || 0, overduePct: Math.min(100, Math.max(0, +$('#cfPct').value || 0)) });
  S.res = res;
  const s = res.summary, pro = isPro();
  $('#cfOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Next 13 weeks</h2><span class="small muted">${dmy(s.start)} to ${dmy(s.end)}</span>
    <span class="right"><button class="btn btn-sm" id="cfExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Receipts expected', inr(s.inflow))}${kpi('Payments due', inr(s.outflow))}${kpi('Cash after 13 weeks', inr(s.closing), '', s.closing < 0 ? 'bad' : '')}
    ${kpi('Lowest week', inr(s.low.closing), `week ${s.low.week + 1} (${dmy(s.low.start)})${s.firstShort !== null ? ` · below your minimum from week ${s.firstShort + 1}` : ''}`, s.firstShort !== null ? 'bad' : 'good')}</div>
  ${bars(res)}
  <div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Week</th><th>Starting</th><th class="num">Opening</th><th class="num">Receipts</th><th class="num">Payments</th><th class="num">Closing</th><th>Largest items</th></tr></thead><tbody>
  ${res.weeks.map((w) => `<tr${w.short ? ' style="background:#fef2f2"' : ''}><td>${w.i + 1}</td><td>${dmy(w.start)}</td><td class="num">${inr(w.opening)}</td><td class="num">${w.inflow ? inr(w.inflow) : ''}</td><td class="num">${w.outflow ? inr(w.outflow) : ''}</td><td class="num"><b>${inr(w.closing)}</b></td>
    <td class="small">${w.items.slice(0, pro ? 4 : 2).map((x) => `${x.kind === 'in' ? '+' : '−'}${inr(x.amount)} ${esc(x.label)}`).join('<br>')}${w.items.length > (pro ? 4 : 2) ? `<br><span class="muted">and ${w.items.length - (pro ? 4 : 2)} more</span>` : ''}</td></tr>`).join('')}
  </tbody></table></div>
  ${res.doubtful ? `<p class="small">${inr(res.doubtful)} of overdue receivables is left out as doubtful (you expect ${esc($('#cfPct').value)}% of overdue bills).</p>` : ''}
  ${res.later.n ? `<p class="small muted">After week 13: receipts ${inr(res.later.inflow)}, payments ${inr(res.later.outflow)}.</p>` : ''}
  <p class="small muted">A forecast from your assumptions, not a promise. Update it every week. An aid, not advice.</p>`;
  if (!S.tracked) { track('cashflow_run', { rec: S.recBills.length, pay: S.payBills.length, recurring: S.items.filter((r) => +r.amount > 0).length, short: s.firstShort !== null ? 1 : 0 }); S.tracked = true; }
}

bindDrop($('#dropCr'), $('#fileCr'), (f) => load(f, 'rec'));
bindDrop($('#dropCp'), $('#fileCp'), (f) => load(f, 'pay'));
onMapChange('cr', () => S.rec?.det, REC_FIELDS, parse);
onMapChange('cp', () => S.pay?.det, PAY_FIELDS, parse);
['#cfStart', '#cfOpening', '#cfMin', '#cfDelay', '#cfPct'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('input', (e) => {
  const i = e.target.dataset?.ri, f = e.target.dataset?.f;
  if (i === undefined || !f) return;
  S.items[+i][f] = ['amount', 'day'].includes(f) ? +e.target.value || 0 : e.target.value;
  if (f === 'every') recurringHtml();
  build();
});
document.addEventListener('click', async (e) => {
  if (e.target.dataset?.rdel !== undefined) { S.items.splice(+e.target.dataset.rdel, 1); recurringHtml(); build(); }
  if (e.target.id === 'cfAdd') { S.items.push({ label: 'Other payment', kind: 'out', every: 'monthly', day: 10, amount: 0 }); recurringHtml(); }
  if (e.target.id === 'cfSample') {
    e.preventDefault();
    $('#cfStart').value = '2026-12-14'; $('#cfOpening').value = 650000; $('#cfMin').value = 200000; $('#cfDelay').value = 10;
    const v = { Salaries: 285000, Rent: 60000, 'TDS deposit': 18000, 'PF and ESI': 42000, 'GST (GSTR-3B)': 95000, 'Loan EMI': 48500 };
    for (const r of S.items) if (v[r.label] !== undefined) r.amount = v[r.label];
    recurringHtml();
    await load([await sampleFile('sample-receivables.csv')], 'rec'); await load([await sampleFile('sample-payables.csv')], 'pay');
  }
  if (e.target.id === 'cfExport' && S.res) {
    if (!isPro()) { openUpgrade('The 13-week forecast in Excel is a Pro feature.'); return; }
    downloadXlsx(cashflowSheets(S.res), `2Bmatch-cash-flow-forecast-${S.res.summary.start}.xlsx`); track('export', { what: 'cashflow', rows: 13 });
  }
});
recurringHtml();
onLicenseChange(build);
