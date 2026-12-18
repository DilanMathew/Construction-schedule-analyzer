// Audit checks on a cash book, bank book, day book or ledger export: the cash limits of the Income-tax Act, and
// the usual red flags an auditor scans for (duplicates, round sums, Sunday entries, missing narration, gaps in
// voucher numbers, cash going negative). Pure functions, no DOM.
//
// Cash limits used (Income-tax Act, 1961, carried into the Income-tax Act, 2025: check the sections for your year):
//   cash payment to one person in one day over ₹10,000 is disallowed (₹35,000 for payments to transporters);
//   cash receipt of ₹2,00,000 or more from one person in a day, for one transaction or one event, attracts a
//   penalty equal to the amount; loans and deposits of ₹20,000 or more are not to be taken or repaid in cash.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const AUD_FIELDS = [['date', 'Date', true], ['party', 'Party / ledger / particulars', true], ['vchType', 'Voucher type'], ['vchNo', 'Voucher no.'], ['narration', 'Narration'],
  ['receipt', 'Debit / receipt'], ['payment', 'Credit / payment'], ['amount', 'Amount (signed)'], ['mode', 'Mode / account (cash or bank)']];
const PATTERNS = {
  date: [[/^(date|voucher date|vch date|posting date|transaction date|txn date|value date)$/, 10], [/date/, 5]],
  party: [[/^(particulars|party|party name|ledger|ledger name|account|account name|name|payee|paid to|received from|description)$/, 10], [/particulars|party|ledger|payee|account/, 6]],
  vchType: [[/^(voucher type|vch type|type|voucher|entry type|transaction type)$/, 10], [/voucher type|vch type/, 9]],
  vchNo: [[/^(voucher no|vch no|voucher number|voucher #|doc no|document no|reference|ref no|bill no|receipt no)$/, 10], [/(voucher|vch|doc|ref) ?(no|number|#)/, 8]],
  narration: [[/^(narration|remarks|memo|notes?|description|details)$/, 9], [/narration|remark|memo/, 8]],
  receipt: [[/^(debit|dr|receipts?|inflow|deposits?|money in|debit amount|dr amount|received)$/, 10], [/\bdebit\b|receipt|inflow/, 7]],
  payment: [[/^(credit|cr|payments?|outflow|withdrawals?|money out|credit amount|cr amount|paid)$/, 10], [/\bcredit\b|payment|outflow|withdrawal/, 7]],
  amount: [[/^(amount|value|net amount|transaction amount)$/, 8]],
  mode: [[/^(mode|payment mode|cash ?\/ ?bank|account|bank ?\/ ?cash|instrument|paid by|payment method)$/, 9], [/mode/, 7]],
};
export const detectAudit = (rows) => {
  const det = detectBy(rows, AUD_FIELDS, PATTERNS, { party: /date|type|no\b|number|amount|debit|credit|narration/, narration: /type|no\b/ });
  const has = ['receipt', 'payment', 'amount'].some((f) => f in det.map);
  return { ...det, ok: det.ok && has, missing: has ? det.missing : [...det.missing, 'amount'] };
};

/** Rows into entries { date, party, vchType, vchNo, narration, dir: 'in'|'out', amount, cash }. */
export function entriesFromRows(rows, { headerRow, map }, { cashBook = false } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const date = parseDate(get(r, 'date'));
    const party = String(get(r, 'party') ?? '').trim();
    if (!date || /^(grand )?total\b|^opening balance|^closing balance|^balance b\/?[fd]|^by balance|^to balance/i.test(party)) {
      if (/^opening balance|^balance b\/f|^to balance b\/d/i.test(party)) out.opening = (parseAmount(get(r, 'receipt')) || 0) - (parseAmount(get(r, 'payment')) || 0) || parseAmount(get(r, 'amount')) || 0;
      continue;
    }
    const vchType = String(get(r, 'vchType') ?? '').trim();
    let dir = null, amount = null;
    const rc = parseAmount(get(r, 'receipt')), py = parseAmount(get(r, 'payment')), am = parseAmount(get(r, 'amount'));
    if (rc) { dir = 'in'; amount = Math.abs(rc); } else if (py) { dir = 'out'; amount = Math.abs(py); }
    else if (am) {
      amount = Math.abs(am);
      dir = /receipt|sales|income|contra in/i.test(vchType) ? 'in' : /payment|purchase|expense/i.test(vchType) ? 'out' : am < 0 ? 'out' : 'in';
    }
    if (!amount) continue;
    const mode = String(get(r, 'mode') ?? '').trim();
    const cash = cashBook || /\bcash\b/i.test(mode) || (!mode && /\bcash\b/i.test(vchType));
    out.push({ i: out.length, row: i + 1, date, party, vchType, vchNo: String(get(r, 'vchNo') ?? '').trim(), narration: String(get(r, 'narration') ?? '').trim(), dir, amount: r2(amount), cash });
  }
  return out;
}

export const CHECKS = {
  cashPay: { label: 'Cash payment over ₹10,000 to one person in a day', tone: 'fail', note: 'Disallowed as an expense (s.40A(3) of the 1961 Act; ₹35,000 for transporters). Pay by bank, or check the exceptions in rule 6DD.' },
  cashRec: { label: 'Cash receipt of ₹2,00,000 or more from one person in a day', tone: 'fail', note: 'Penalty equal to the amount received (s.269ST read with s.271DA of the 1961 Act). Check whether the receipt was one transaction or one event.' },
  cashLoan: { label: 'Loan or deposit of ₹20,000 or more in cash', tone: 'fail', note: 'Loans and deposits must not be taken or repaid in cash at ₹20,000 or more (s.269SS and s.269T of the 1961 Act).' },
  negative: { label: 'Cash balance went negative', tone: 'fail', note: 'Cash cannot be below nil: an entry is missing, misdated, or cash was spent before it was received.' },
  duplicate: { label: 'Possible duplicate entry', tone: 'warn', note: 'Same date, party, amount and direction. Check it was not booked twice.' },
  round: { label: 'Round-sum entry', tone: 'info', note: 'Large round amounts are often estimates or advances: check the voucher.' },
  sunday: { label: 'Entry dated on a Sunday', tone: 'info', note: 'Unusual for most businesses: check the date.' },
  noNarration: { label: 'No narration', tone: 'info', note: 'Add a narration so the entry can be understood later.' },
  gap: { label: 'Gap in voucher numbers', tone: 'warn', note: 'Missing voucher numbers: deleted or unrecorded vouchers.' },
  outside: { label: 'Dated outside the year', tone: 'warn', note: 'The entry falls outside the period you chose.' },
};

const LOAN_RE = /\bloans?\b|deposits? (from|received|accepted|repaid)|unsecured|borrow|advance from|partner'?s? (loan|current)/i;
// Cash moved to or from your own bank account is not a payment to or a receipt from a person.
const isContra = (e) => /contra/i.test(e.vchType) || /cash (deposited|withdrawn)|deposited (in|into|to) (the )?bank|withdrawn from (the )?bank/i.test(e.narration) || /\bbank\b.*\b(a\/c|account|current|savings)\b/i.test(e.party);

/**
 * Runs every check. opts: { cashLimit: 10000, receiptLimit: 200000, loanLimit: 20000, roundUnit: 10000,
 * roundMin: 50000, from, to, opening (cash at the start) }. Returns { findings: [{ check, date, party, amount, rows, detail }], counts, cash }.
 */
export function runAuditChecks(entries, { cashLimit = 10000, receiptLimit = 200000, loanLimit = 20000, roundUnit = 10000, roundMin = 50000, from = '', to = '', opening = null } = {}) {
  const F = [];
  const push = (check, x) => F.push({ check, ...x });
  // Cash limits: grouped by person and day.
  const byDay = new Map();
  for (const e of entries.filter((x) => x.cash && !isContra(x))) {
    const k = `${e.dir}|${e.date}|${e.party.toLowerCase()}`;
    if (!byDay.has(k)) byDay.set(k, { dir: e.dir, date: e.date, party: e.party, amount: 0, list: [] });
    const g = byDay.get(k); g.amount = r2(g.amount + e.amount); g.list.push(e);
  }
  for (const g of byDay.values()) {
    const loan = LOAN_RE.test(g.party) || g.list.some((e) => LOAN_RE.test(e.narration));
    if (loan && g.amount >= loanLimit) push('cashLoan', { date: g.date, party: g.party, amount: g.amount, rows: g.list.map((e) => e.row), detail: g.dir === 'in' ? 'taken in cash' : 'repaid in cash' });
    else if (g.dir === 'out' && g.amount > cashLimit) push('cashPay', { date: g.date, party: g.party, amount: g.amount, rows: g.list.map((e) => e.row), detail: g.list.length > 1 ? `${g.list.length} payments in the day` : '' });
    else if (g.dir === 'in' && g.amount >= receiptLimit) push('cashRec', { date: g.date, party: g.party, amount: g.amount, rows: g.list.map((e) => e.row), detail: g.list.length > 1 ? `${g.list.length} receipts in the day` : '' });
  }
  // Cash balance day by day.
  const cashEntries = entries.filter((e) => e.cash);
  let cash = null;
  if (cashEntries.length) {
    let bal = +(opening ?? entries.opening ?? 0) || 0, low = null;
    const days = [...new Set(cashEntries.map((e) => e.date))].sort();
    for (const d of days) {
      for (const e of cashEntries.filter((x) => x.date === d)) bal = r2(bal + (e.dir === 'in' ? e.amount : -e.amount));
      if (bal < -0.5) push('negative', { date: d, party: '', amount: bal, rows: [], detail: `cash short by ₹${(-bal).toLocaleString('en-IN')} at the end of the day` });
      if (low === null || bal < low.bal) low = { date: d, bal };
    }
    cash = { opening: +(opening ?? entries.opening ?? 0) || 0, closing: bal, low, days: days.length };
  }
  // Duplicates.
  const dup = new Map();
  for (const e of entries) { const k = `${e.date}|${e.party.toLowerCase()}|${e.amount}|${e.dir}`; dup.set(k, [...(dup.get(k) || []), e]); }
  for (const list of dup.values()) if (list.length > 1) push('duplicate', { date: list[0].date, party: list[0].party, amount: list[0].amount, rows: list.map((e) => e.row), detail: `${list.length} entries${list.some((e) => e.vchNo) ? `: ${list.map((e) => e.vchNo).filter(Boolean).join(', ')}` : ''}` });
  for (const e of entries) {
    if (e.amount >= roundMin && e.amount % roundUnit === 0 && !isContra(e)) push('round', { date: e.date, party: e.party, amount: e.amount, rows: [e.row], detail: e.vchNo });
    if (new Date(`${e.date}T00:00:00Z`).getUTCDay() === 0) push('sunday', { date: e.date, party: e.party, amount: e.amount, rows: [e.row], detail: e.vchNo });
    if (!e.narration && entries.some((x) => x.narration)) push('noNarration', { date: e.date, party: e.party, amount: e.amount, rows: [e.row], detail: e.vchNo });
    if ((from && e.date < from) || (to && e.date > to)) push('outside', { date: e.date, party: e.party, amount: e.amount, rows: [e.row], detail: e.vchNo });
  }
  // Gaps in voucher numbers, by voucher type and prefix.
  const seq = new Map();
  for (const e of entries) {
    const m = e.vchNo.match(/^(.*?)(\d+)$/);
    if (!m) continue;
    const k = `${e.vchType}|${m[1]}`;
    if (!seq.has(k)) seq.set(k, { type: e.vchType, prefix: m[1], nums: new Set() });
    seq.get(k).nums.add(+m[2]);
  }
  for (const s of seq.values()) {
    const n = [...s.nums].sort((a, b) => a - b);
    if (n.length < 3) continue;
    const missing = [];
    for (let k = 1; k < n.length; k++) for (let x = n[k - 1] + 1; x < n[k] && missing.length < 50; x++) missing.push(x);
    if (missing.length && missing.length <= n.length) push('gap', { date: '', party: s.type || 'Vouchers', amount: missing.length, rows: [], detail: `${s.prefix}${missing.slice(0, 12).join(`, ${s.prefix}`)}${missing.length > 12 ? ' …' : ''}` });
  }
  const order = Object.keys(CHECKS);
  F.sort((a, b) => order.indexOf(a.check) - order.indexOf(b.check) || String(a.date).localeCompare(String(b.date)));
  const counts = Object.fromEntries(order.map((k) => [k, F.filter((f) => f.check === k).length]));
  const amounts = Object.fromEntries(['cashPay', 'cashRec', 'cashLoan'].map((k) => [k, r2(F.filter((f) => f.check === k).reduce((s, f) => s + f.amount, 0))]));
  return { findings: F, counts, amounts, cash, entries: entries.length, cashEntries: cashEntries.length };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function auditSheets(res) {
  return [
    { name: 'Summary', rows: [['Check', 'Found', 'Amount', 'What it means'], ...Object.entries(CHECKS).map(([k, c]) => [c.label, res.counts[k], res.amounts[k] ?? '', c.note]), [],
      ['Entries read', res.entries], ['Cash entries', res.cashEntries], ...(res.cash ? [['Cash at the start', res.cash.opening], ['Cash at the end', res.cash.closing], ['Lowest cash', res.cash.low?.bal], ['On', d(res.cash.low?.date)]] : []), [],
      ['An aid for review, not an audit opinion. Check each finding against the voucher.']] },
    { name: 'Findings', rows: [['Check', 'Date', 'Party / ledger', 'Amount', 'Rows in your file', 'Detail'], ...res.findings.map((f) => [CHECKS[f.check].label, d(f.date), f.party, f.amount, f.rows.join(', '), f.detail])] },
  ];
}
