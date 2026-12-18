// Bank reconciliation page: bank book (from the books) vs bank statement. Files are read in this tab.
import { readAny } from '/readers.js';
import { LEDGER_FIELDS, detectLedger, ledgerEntries } from '/match2.js';
import { bankRec, bankRecSheets, bankOnlyRows } from '/bankrec.js';
import { $, esc, inr, dmy, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { book: null, bank: null, res: null, tracked: false };
const SIDES = { book: { drop: '#dropBook', input: '#fileBook', out: '#bookFile', flip: false, label: 'bank book' }, bank: { drop: '#dropBank', input: '#fileBank', out: '#bankFile', flip: true, label: 'bank statement' } };

async function load(side, files) {
  try {
    S[side] = await bestSheet(files[0], detectLedger, { readAny });
    track('file_loaded', { side: `bankrec_${side}`, kind: 'table', ok: S[side].det.ok ? 1 : 0 });
  } catch (e) { S[side] = { error: e.message || String(e) }; track('file_error', { side: `bankrec_${side}`, code: 'other' }); }
  parse(side);
}

function parse(side) {
  const x = S[side], cfg = SIDES[side];
  if (!x) return;
  if (x.error) { $(cfg.out).innerHTML = fileLine(esc(x.error), true); x.data = null; build(); return; }
  x.data = x.det.ok ? ledgerEntries(x.rows, x.det, { flip: cfg.flip }) : null;
  const n = x.data ? x.data.entries.length : 0;
  $(cfg.out).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${x.data ? plural(n, 'entry', 'entries') : 'could not find the date and amount columns: pick them below'}${x.data && side === 'bank' && x.data.closingBalance !== null ? ` · closing balance ${inr(x.data.closingBalance, 2)}` : ''}${x.data && side === 'book' && x.data.opening ? ` · opening ${inr(x.data.opening, 2)}` : ''}`, !n)
    + mapperHtml(side, x.rows, x.det, LEDGER_FIELDS);
  build();
}

function build() {
  if (!S.book?.data || !S.bank?.data) { $('#brOut').innerHTML = ''; S.res = null; return; }
  const res = bankRec(S.book.data, S.bank.data, { window: +$('#brWindow').value || 7, bookBalance: $('#brBookBal').value, bankBalance: $('#brBankBal').value });
  S.res = res;
  const pro = isPro(), t = res.totals;
  const tbl = (list, what) => (list.length ? table(['Date', 'Particulars', 'Reference', 'Amount'], list.map((e) => [dmy(e.date), esc(e.desc), esc(e.ref), inr(Math.abs(e.amt), 2)]), { num: [3], limit: FREE, pro, what, reason: 'Every entry and the Excel BRS.' }) : '<p class="muted">None.</p>');
  $('#brOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Bank reconciliation</h2><span class="small muted">${res.counts.book} book and ${res.counts.bank} bank entries · ${res.pairs.length + res.groups.length} matched</span>
    <span class="right"><button class="btn btn-sm btn-ghost" id="brTally">Bank-only lines for Tally</button> <button class="btn btn-sm" id="brExport">Excel BRS${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Balance as per books', inr(res.bookBal, 2))}${kpi('Balance as per bank (worked out)', inr(res.computed, 2))}${kpi('Balance as per statement', res.bankBal === null ? '–' : inr(res.bankBal, 2))}
  ${kpi('Difference', res.diff === null ? 'enter the bank balance' : inr(res.diff, 2), res.diff ? 'older items outside these files, or a wrong balance' : 'reconciled', res.diff ? 'bad' : 'good')}</div>
  <div class="card" style="margin-top:12px"><table class="kv"><tbody>
    <tr><td>Balance as per books</td><td class="num">${inr(res.bookBal, 2)}</td></tr>
    <tr><td>Add: cheques issued, not yet presented (${res.items.issued.length})</td><td class="num">${inr(t.issued, 2)}</td></tr>
    <tr><td>Add: credits in bank, not in books (${res.items.credits.length})</td><td class="num">${inr(t.credits, 2)}</td></tr>
    <tr><td>Less: cheques deposited, not yet credited (${res.items.deposited.length})</td><td class="num">−${inr(t.deposited, 2)}</td></tr>
    <tr><td>Less: debits in bank, not in books (${res.items.debits.length})</td><td class="num">−${inr(t.debits, 2)}</td></tr>
    <tr><td><b>Balance as per bank</b></td><td class="num"><b>${inr(res.computed, 2)}</b></td></tr></tbody></table></div>
  <h3>Payments in books, not yet in the bank (${res.items.issued.length})</h3>${tbl(res.items.issued, 'payments')}
  <h3>Receipts in books, not yet in the bank (${res.items.deposited.length})</h3>${tbl(res.items.deposited, 'receipts')}
  <h3>Debits in the bank, not in books (${res.items.debits.length})</h3><p class="small muted">Bank charges, direct debits, EMIs: enter them in the books. "Bank-only lines for Tally" turns these into vouchers.</p>${tbl(res.items.debits, 'debits')}
  <h3>Credits in the bank, not in books (${res.items.credits.length})</h3>${tbl(res.items.credits, 'credits')}
  <p class="small muted">Entries match on the same amount and a shared cheque or reference number, or on the same amount within ${+$('#brWindow').value || 7} days; one entry can also match two on the other side. Check matches in the Excel report. An aid, not advice.</p>`;
  if (!S.tracked) { track('bankrec_run', { book: res.counts.book, bank: res.counts.bank, matched: res.pairs.length, open: res.onlyA.length + res.onlyB.length }); S.tracked = true; }
}

for (const side of Object.keys(SIDES)) {
  bindDrop($(SIDES[side].drop), $(SIDES[side].input), (f) => { S.tracked = false; load(side, f); });
  onMapChange(side, () => S[side]?.det, LEDGER_FIELDS, () => parse(side));
}
['#brWindow', '#brBookBal', '#brBankBal'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  if (e.target.id === 'brSample') { e.preventDefault(); await load('book', [await sampleFile('sample-bank-book.csv')]); await load('bank', [await sampleFile('sample-bank-statement.csv')]); }
  if (e.target.id === 'brExport' && S.res) {
    if (!isPro()) { openUpgrade('The bank reconciliation statement in Excel, with every entry, is a Pro feature.'); return; }
    downloadXlsx(bankRecSheets(S.res), '2Bmatch-bank-reconciliation.xlsx'); track('export', { what: 'bankrec' });
  }
  if (e.target.id === 'brTally' && S.res) downloadXlsx([{ name: 'Bank lines', rows: bankOnlyRows(S.res) }], '2Bmatch-bank-lines-for-tally.xlsx');
});
onLicenseChange(build);
