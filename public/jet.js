// Journal entry testing for audits (SA 240, SA 330): unbalanced vouchers, weekend and holiday postings, entries
// posted after the period closed, round sums, amounts just under an approval limit, rare users, manual entries to
// revenue or cash, missing narration, duplicates, and Benford's first-digit test. Pure functions, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const JET_FIELDS = [['voucher', 'Voucher no.', true], ['date', 'Voucher date', true], ['posted', 'Entered / posted on'], ['account', 'Account / ledger', true], ['debit', 'Debit'], ['credit', 'Credit'],
  ['amount', 'Amount (if one column)'], ['drcr', 'Dr / Cr'], ['narration', 'Narration'], ['user', 'Entered by'], ['type', 'Voucher type']];
const PATTERNS = {
  voucher: [[/^(voucher|voucher no|vch no|voucher number|journal no|je no|document no|doc no|entry no|transaction id)$/, 10], [/voucher|vch|journal no|je no|entry no|doc(ument)? no/, 8]],
  date: [[/^(date|voucher date|posting date|document date|vch date|gl date|transaction date)$/, 10], [/date/, 4]],
  posted: [[/^(entered on|entry date|created on|created date|posted on|system date|input date|entered date)$/, 10], [/entered|created|system date|posted on/, 8]],
  account: [[/^(account|ledger|ledger name|account name|gl account|particulars|account head|gl name)$/, 10], [/ledger|account|particulars/, 7]],
  debit: [[/^(debit|dr|debit amount|dr amount|debit inr)$/, 10], [/debit/, 8]],
  credit: [[/^(credit|cr|credit amount|cr amount|credit inr)$/, 10], [/credit/, 8]],
  amount: [[/^(amount|value|amount inr)$/, 9]],
  drcr: [[/^(dr cr|dr\/cr|drcr|type dr cr|debit credit)$/, 10]],
  narration: [[/^(narration|description|remarks|memo|line text|text)$/, 10], [/narrat|remark|memo/, 7]],
  user: [[/^(user|entered by|created by|posted by|user name|user id|maker)$/, 10], [/entered by|created by|posted by|user|maker/, 8]],
  type: [[/^(voucher type|vch type|type|journal type|document type|source)$/, 9], [/voucher type|vch type|doc(ument)? type/, 8]],
};
export const detectJet = (rows) => detectBy(rows, JET_FIELDS, PATTERNS, { voucher: /type|date/, date: /enter|creat|system|posted on/, account: /type/, amount: /debit|credit/, type: /dr|cr/ });

export function glFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const voucher = String(get(r, 'voucher') ?? '').trim(), account = String(get(r, 'account') ?? '').trim();
    if (!voucher || !account || /^(grand )?total\b/i.test(account)) continue;
    let dr = Math.abs(parseAmount(get(r, 'debit')) || 0), cr = Math.abs(parseAmount(get(r, 'credit')) || 0);
    if (!dr && !cr && 'amount' in map) { const a = parseAmount(get(r, 'amount')) || 0; const side = String(get(r, 'drcr') ?? '').trim(); if (/^c/i.test(side) || (!side && a < 0)) cr = Math.abs(a); else dr = Math.abs(a); }
    if (!dr && !cr) continue;
    out.push({ i: out.length, row: i + 1, voucher, date: parseDate(get(r, 'date')), posted: parseDate(get(r, 'posted')), account, dr: r2(dr), cr: r2(cr), amount: r2(dr || cr),
      narration: String(get(r, 'narration') ?? '').trim(), user: String(get(r, 'user') ?? '').trim(), type: String(get(r, 'type') ?? '').trim() });
  }
  return out;
}

export const BENFORD = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => Math.log10(1 + 1 / d));
/** Benford's first digit on amounts of 10 or more: counts, chi-square (8 df) and mean absolute deviation (Nigrini). */
export function benford(amounts) {
  const xs = amounts.filter((a) => a >= 10);
  const counts = Array(9).fill(0);
  for (const a of xs) counts[+String(Math.floor(a))[0] - 1]++;
  const n = xs.length;
  const rows = counts.map((c, k) => ({ digit: k + 1, count: c, actual: n ? c / n : 0, expected: BENFORD[k] }));
  const chi = n ? rows.reduce((s, x) => s + (x.count - n * x.expected) ** 2 / (n * x.expected), 0) : 0;
  const mad = n ? rows.reduce((s, x) => s + Math.abs(x.actual - x.expected), 0) / 9 : 0;
  const verdict = n < 300 ? 'too few' : mad <= 0.006 ? 'close conformity' : mad <= 0.012 ? 'acceptable conformity' : mad <= 0.015 ? 'marginal conformity' : 'nonconformity';
  return { n, rows, chi: r2(chi), mad: Math.round(mad * 10000) / 10000, verdict, chiFail: chi > 15.507 }; // 15.507 = chi-square, 8 df, 5%
}

export const JET_TESTS = {
  unbalanced: { label: 'Voucher debits and credits differ', tone: 'fail' },
  afterClose: { label: 'Posted after the period closed', tone: 'fail' },
  revenueManual: { label: 'Manual journal to revenue', tone: 'warn' },
  cashManual: { label: 'Manual journal to cash or bank', tone: 'warn' },
  belowLimit: { label: 'Just under the approval limit', tone: 'warn' },
  rareUser: { label: 'Entered by a user who rarely posts', tone: 'warn' },
  weekend: { label: 'Dated on a Sunday or holiday', tone: 'info' },
  round: { label: 'Round amount', tone: 'info' },
  noNarration: { label: 'No narration', tone: 'info' },
  duplicate: { label: 'Same account, date and amount twice', tone: 'info' },
};
const REVENUE = /\b(sales|revenue|income from operations|turnover|service income|export sales)\b/i;
const CASH = /\b(cash|bank|petty cash|current a\/?c|current account|od a\/?c|overdraft)\b/i;
const MANUAL = /^(j|jv|jnl|journal|general journal|manual|adjustment|gj)\b/i;

/** opts: { periodEnd (ISO), closeDays, holidays: [ISO], saturday, roundTo, roundMin, limit, limitBand (%), rarePct }. */
export function testJournals(lines, { periodEnd = '', closeDays = 0, holidays = [], saturday = false, roundTo = 100000, roundMin = 100000, limit = 0, limitBand = 5, rarePct = 1 } = {}) {
  const found = [];
  const add = (test, x, note = '') => found.push({ test, ...x, note });
  const byV = new Map();
  for (const x of lines) { if (!byV.has(x.voucher)) byV.set(x.voucher, []); byV.get(x.voucher).push(x); }
  const hol = new Set(holidays);
  const userCount = new Map();
  for (const x of lines) if (x.user) userCount.set(x.user, (userCount.get(x.user) || 0) + 1);
  const rare = new Set([...userCount].filter(([, n]) => n / lines.length * 100 < rarePct).map(([u]) => u));
  const closeBy = periodEnd ? new Date(Date.parse(periodEnd) + closeDays * 864e5).toISOString().slice(0, 10) : '';
  for (const [v, xs] of byV) {
    const dr = r2(xs.reduce((s, x) => s + x.dr, 0)), cr = r2(xs.reduce((s, x) => s + x.cr, 0));
    const head = xs[0];
    if (Math.abs(dr - cr) > 0.5) add('unbalanced', head, `Debits ₹${dr.toLocaleString('en-IN')}, credits ₹${cr.toLocaleString('en-IN')}`);
    if (closeBy && head.posted && head.date && head.date <= periodEnd && head.posted > closeBy) add('afterClose', head, `Dated ${head.date}, entered ${head.posted}`);
    const manual = MANUAL.test(head.type) || (!head.type && /^j/i.test(v));
    if (manual && xs.some((x) => REVENUE.test(x.account))) add('revenueManual', xs.find((x) => REVENUE.test(x.account)));
    if (manual && xs.some((x) => CASH.test(x.account))) add('cashManual', xs.find((x) => CASH.test(x.account)));
    if (head.user && rare.has(head.user)) add('rareUser', head, `${userCount.get(head.user)} lines by ${head.user}`);
    if (head.date) { const wd = new Date(head.date + 'T00:00:00Z').getUTCDay(); if (wd === 0 || (saturday && wd === 6) || hol.has(head.date)) add('weekend', head); }
    if (!xs.some((x) => x.narration.length >= 4)) add('noNarration', head);
    const big = Math.max(dr, cr);
    if (limit && big < limit && big >= limit * (1 - limitBand / 100)) add('belowLimit', head, `₹${big.toLocaleString('en-IN')} against a limit of ₹${limit.toLocaleString('en-IN')}`);
    if (roundTo && big >= roundMin && big % roundTo === 0) add('round', head, `₹${big.toLocaleString('en-IN')}`);
  }
  const seen = new Map();
  for (const x of lines) { const k = `${x.account.toLowerCase()}|${x.date}|${x.dr}|${x.cr}`; if (seen.has(k) && seen.get(k).voucher !== x.voucher) add('duplicate', x, `Also voucher ${seen.get(k).voucher}`); else seen.set(k, x); }
  const order = Object.keys(JET_TESTS);
  found.sort((a, b) => order.indexOf(a.test) - order.indexOf(b.test) || b.amount - a.amount);
  const counts = Object.fromEntries(order.map((t) => [t, found.filter((f) => f.test === t).length]));
  const users = [...userCount].map(([user, n]) => ({ user, lines: n, vouchers: new Set(lines.filter((x) => x.user === user).map((x) => x.voucher)).size, rare: rare.has(user) })).sort((a, b) => b.lines - a.lines);
  const flaggedV = new Set(found.filter((f) => JET_TESTS[f.test].tone !== 'info').map((f) => f.voucher));
  return { found, counts, users, benford: benford(lines.map((x) => x.amount)), summary: { lines: lines.length, vouchers: byV.size, debits: r2(lines.reduce((s, x) => s + x.dr, 0)), credits: r2(lines.reduce((s, x) => s + x.cr, 0)), flagged: flaggedV.size } };
}

export function jetSheets(res) {
  const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
  return [
    { name: 'Exceptions', rows: [['Test', 'Voucher', 'Date', 'Entered on', 'Account', 'Debit', 'Credit', 'User', 'Type', 'Narration', 'Note'], ...res.found.map((f) => [JET_TESTS[f.test].label, f.voucher, d(f.date), d(f.posted), f.account, f.dr, f.cr, f.user, f.type, f.narration, f.note])] },
    { name: 'Benford', rows: [['First digit', 'Count', 'Actual %', 'Expected %'], ...res.benford.rows.map((x) => [x.digit, x.count, r2(x.actual * 100), r2(x.expected * 100)]), [], ['Amounts tested', res.benford.n], ['Chi-square (8 df)', res.benford.chi], ['MAD', res.benford.mad], ['Verdict', res.benford.verdict]] },
    { name: 'Users', rows: [['User', 'Lines', 'Vouchers', 'Rare'], ...res.users.map((u) => [u.user, u.lines, u.vouchers, u.rare ? 'Yes' : ''])] },
  ];
}
