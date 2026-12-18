// Payables ageing for two payment-time rules. Pure functions, no DOM.
//
// 1. GST, rule 37 of the CGST Rules read with the second proviso to section 16(2): ITC on a bill that is not
//    paid within 180 days of the invoice date is paid or reversed, proportionate to the amount not paid, with
//    interest under section 50, in GSTR-3B for the tax period after the 180 days. It can be re-availed on payment.
// 2. Income tax, payments to micro and small enterprises: section 15 of the MSMED Act allows at most 45 days
//    from acceptance under a written agreement, or 15 days without one. A sum still unpaid past that limit is
//    deductible only when paid (section 43B(h) of the Income-tax Act, 1961; section 37(2)(g) of the
//    Income-tax Act, 2025 from tax year 2026-27). Medium enterprises are outside the rule.
import { parseAmount, parseDate, cleanGstin, validateGstin, r2, fmtDate } from './recon.js';
import { detectBy } from './cols.js';

export const PAY_FIELDS = [
  ['party', 'Supplier', true], ['gstin', 'GSTIN'], ['inv', 'Bill / reference no.'], ['date', 'Bill date', true],
  ['amount', 'Bill amount'], ['pending', 'Pending amount'], ['tax', 'GST on the bill (ITC)'], ['msme', 'MSME category / Udyam no.'],
  ['accept', 'Date accepted (GRN)'], ['terms', 'Agreed credit days'],
];
export const PAY_PATTERNS = {
  party: [[/^(party|vendor|supplier|creditor|particulars|ledger|name|account|account name|business partner|bp name)$/, 10],
    [/(party|vendor|supplier|creditor|partner) ?s? ?name|name of (the )?(party|supplier|vendor)/, 10], [/\bname\b|particulars|\bparty\b|\bsupplier\b|\bvendor\b/, 5]],
  gstin: [[/\bgstin\b|\bgstn\b|gst ?(no|number|regn|registration|id)\b|\btax ?id\b/, 10]],
  inv: [[/\b(bill|ref|reference|invoice|inv|supplier invoice) ?(no|num|number|#)\b|^(ref|reference|bill|invoice)$|bill ?#|invoice ?#/, 10],
    [/\b(transaction|document|doc) ?(no|num|number|#)\b|transaction ?#/, 8], [/\b(voucher|vch) ?(no|num|number)\b/, 5]],
  date: [[/\b(bill|invoice|inv|supplier invoice|ref|reference|document|doc) ?date\b|^date$/, 10], [/\b(posting|voucher|vch|transaction) ?date\b/, 6]],
  amount: [[/opening ?(amount|balance)|invoiced ?amount|(bill|invoice|inv|original|gross|document) ?(amount|value|total)|grand ?total/, 9], [/^(amount|total|value)$/, 6]],
  pending: [[/pending|outstanding|unpaid|balance ?due|amount ?due|due ?amount|^balance$|closing ?balance/, 10]],
  tax: [[/^(gst|tax|itc|igst cgst sgst)$|\b(gst|tax|itc) ?(amount|amt|value)\b|input ?tax|total ?(tax|gst)/, 8]],
  msme: [[/msme|udyam|udyog|\bmse\b|enterprise ?(type|category|status)|msmed/, 10]],
  accept: [[/accept|grn ?date|goods ?receipt|receipt ?date|received ?(on|date)/, 9]],
  terms: [[/credit ?(days|period|terms)|payment ?terms|agreed ?(days|period)|terms ?\(?days/, 9]],
};
export const PAY_EXCLUDE = { amount: /pending|outstanding|balance|due|paid|tax|gst/, party: /gstin|number|\bno\b|date|amount|group|type/, date: /due|accept|grn|receipt/ };

export const detectPayables = (rows) => detectBy(rows, PAY_FIELDS, PAY_PATTERNS, PAY_EXCLUDE);

const DAY = 864e5;
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
export const diffDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthLabel = (iso) => (iso ? `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}` : '');

/** Amount in a payables report: "Dr" marks a debit balance (an advance), so it counts as negative. */
function payAmount(v) {
  const n = parseAmount(v);
  if (n === null) return null;
  return typeof v === 'string' && /dr\.?\s*$/i.test(v.trim()) ? -Math.abs(n) : n;
}

/** '' (not an MSME), 'micro', 'small', 'medium', or 'unknown' (an MSME of unstated category). */
export function msmeClass(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s || /^(no|n|none|na|n\/a|nil|-|0|false)$/.test(s) || /\b(not|non|un) ?-?(registered|msme|applicable)|\bnot an?\b|^non\b/.test(s)) return '';
  if (/medium/.test(s)) return 'medium';
  if (/micro/.test(s)) return 'micro';
  if (/small/.test(s)) return 'small';
  return 'unknown';
}

/** Reads rows into bills: { party, gstin, inv, date, amount, pending, tax, msme, accept, terms, row }. */
export function payablesFromRows(rows, det) {
  const { headerRow, map } = det;
  const get = (row, f) => (f in map ? row[map[f]] : undefined);
  const out = [];
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const party = String(get(row, 'party') ?? '').trim();
    const date = parseDate(get(row, 'date'));
    if (!party || /^(grand )?total\b|^sub ?total/i.test(party)) continue;
    const pending = payAmount(get(row, 'pending'));
    const amount = payAmount(get(row, 'amount'));
    if (!date || (pending === null && amount === null)) continue;
    const tax = parseAmount(get(row, 'tax'));
    const termsN = parseAmount(get(row, 'terms'));
    out.push({
      party, gstin: cleanGstin(get(row, 'gstin')), inv: String(get(row, 'inv') ?? '').trim(), date,
      amount, pending: pending ?? amount, tax: tax === null ? null : Math.abs(tax),
      msme: msmeClass(get(row, 'msme')), msmeRaw: String(get(row, 'msme') ?? '').trim(),
      accept: parseDate(get(row, 'accept')), terms: termsN !== null && termsN >= 0 ? Math.round(termsN) : null, row: r + 1,
    });
  }
  // Some reports show payables as negative balances: flip when most of them are negative.
  const neg = out.filter((b) => b.pending < 0).length, pos = out.filter((b) => b.pending > 0).length;
  if (neg > pos) for (const b of out) { b.pending = -b.pending; if (b.amount !== null) b.amount = -b.amount; }
  return out;
}

const normName = (s) => String(s ?? '').toLowerCase().replace(/\b(m\/s|messrs|pvt|private|ltd|limited|llp|co|company|the)\b|[^a-z0-9]/g, '');

/**
 * Ages the bills at `asOf` (ISO date).
 * opts: creditDays (45 with a written agreement, 15 without), rate (GST % to estimate ITC when the report
 * has no tax column; null for none), msmeList (GSTINs or names of MSME suppliers, one per entry).
 */
export function agePayables(bills, { asOf, creditDays = 45, rate = null, msmeList = [] } = {}) {
  const listG = new Set(), listN = new Set();
  for (const x of msmeList) { const g = cleanGstin(x); if (validateGstin(g).ok) listG.add(g); else if (normName(x)) listN.add(normName(x)); }
  const rows = [];
  for (const b of bills) {
    if (!(b.pending > 0.5)) continue; // paid, or an advance
    const age = diffDays(b.date, asOf);
    if (age < 0) continue; // dated after the as-of date
    const day180 = addDays(b.date, 180);
    const share = b.amount > 0 ? Math.min(1, b.pending / b.amount) : 1;
    const base = b.amount > 0 ? b.amount : b.pending;
    const itcFull = b.tax !== null ? b.tax : rate ? r2((base * rate) / (100 + rate)) : null;
    const itc = itcFull === null ? null : r2(itcFull * share);
    const r37 = age > 180 ? 'reverse' : age > 150 ? 'soon' : '';
    let msme = b.msme;
    if (!msme && (listG.has(b.gstin) || listN.has(normName(b.party)))) msme = 'listed';
    const mse = ['micro', 'small', 'unknown', 'listed'].includes(msme);
    const start = b.accept || b.date;
    const limit = b.terms !== null ? Math.min(b.terms, 45) : creditDays;
    const deadline = mse ? addDays(start, limit) : null;
    const msmeDays = deadline ? diffDays(deadline, asOf) : null;
    rows.push({
      ...b, age, day180, reverseIn: addDays(b.date, 181).slice(0, 7), share: r2(share), itc, itcEstimated: b.tax === null && itcFull !== null,
      r37, msmeType: msme, mse, deadline, limit: mse ? limit : null,
      msmeStatus: !mse ? '' : msmeDays > 0 ? 'overdue' : msmeDays >= -15 ? 'soon' : 'ok', msmeDays,
    });
  }
  rows.sort((a, b) => b.age - a.age);
  const sumBy = (xs, f) => r2(xs.reduce((s, x) => s + (x[f] || 0), 0));
  const rev = rows.filter((x) => x.r37 === 'reverse'), soon = rows.filter((x) => x.r37 === 'soon');
  const mse = rows.filter((x) => x.mse), over = mse.filter((x) => x.msmeStatus === 'overdue'), mSoon = mse.filter((x) => x.msmeStatus === 'soon');
  const summary = {
    asOf, bills: rows.length, pending: sumBy(rows, 'pending'),
    r37: { count: rev.length, pending: sumBy(rev, 'pending'), itc: sumBy(rev, 'itc'), noItc: rev.filter((x) => x.itc === null).length, estimated: rev.some((x) => x.itcEstimated) },
    soon: { count: soon.length, pending: sumBy(soon, 'pending'), itc: sumBy(soon, 'itc') },
    msme: { count: mse.length, pending: sumBy(mse, 'pending'), overdue: over.length, overduePending: sumBy(over, 'pending'), soon: mSoon.length, soonPending: sumBy(mSoon, 'pending'),
      medium: rows.filter((x) => x.msmeType === 'medium').length, unknown: mse.filter((x) => x.msmeType === 'unknown').length },
    noGstin: rows.filter((x) => !x.gstin).length,
    byMonth: Object.entries(rev.reduce((m, x) => { m[x.reverseIn] = r2((m[x.reverseIn] || 0) + (x.itc || 0)); return m; }, {})).sort(),
  };
  return { rows, summary };
}

const R37_HEAD = ['Supplier', 'GSTIN', 'Bill no.', 'Bill date', 'Age (days)', '180 days ended', 'Reverse in GSTR-3B for', 'Bill amount', 'Pending', 'Unpaid share', 'ITC to reverse', 'ITC basis'];
const MSME_HEAD = ['Supplier', 'GSTIN', 'Bill no.', 'Bill date', 'MSME', 'Days allowed', 'Pay by', 'Days past limit', 'Pending'];
export const r37Row = (x) => [x.party, x.gstin, x.inv, fmtDate(x.date), x.age, fmtDate(x.day180), monthLabel(`${x.reverseIn}-01`), x.amount ?? '', x.pending, x.share, x.itc ?? '', x.itc === null ? 'no tax column' : x.itcEstimated ? 'estimated from rate' : 'from report'];
export const msmeRow = (x) => [x.party, x.gstin, x.inv, fmtDate(x.date), x.msmeType === 'listed' ? 'in your MSME list' : x.msmeType === 'unknown' ? (x.msmeRaw || 'MSME') : x.msmeType, x.limit, fmtDate(x.deadline), Math.max(0, x.msmeDays), x.pending];
export { R37_HEAD, MSME_HEAD };

/** Sheets for the Excel download. */
export function payablesSheets(res) {
  const s = res.summary;
  const R = res.rows;
  return [
    { name: 'Summary', rows: [
      ['2Bmatch payables ageing', ''], ['As of', fmtDate(s.asOf)], ['Bills with an amount pending', s.bills], ['Pending in all', s.pending], ['', ''],
      ['GST rule 37: unpaid after 180 days', s.r37.count], ['Pending on those bills', s.r37.pending], ['ITC to reverse', s.r37.itc],
      ['Reaching 180 days within 30 days', s.soon.count], ['ITC on those bills', s.soon.itc], ['', ''],
      ['MSME bills (micro, small or not stated)', s.msme.count], ['Past the MSME payment limit', s.msme.overdue], ['Pending on those bills', s.msme.overduePending],
      ['Due to MSMEs within 15 days', s.msme.soon], ['', ''],
      ['An aid, not tax advice. Rule 37 interest under section 50 is not included. MSME limits are counted from the acceptance date when the report has one, else from the bill date.', ''],
    ] },
    { name: 'Rule 37 reversal', rows: [R37_HEAD, ...R.filter((x) => x.r37 === 'reverse').map(r37Row)] },
    { name: 'Reaching 180 days', rows: [R37_HEAD, ...R.filter((x) => x.r37 === 'soon').map(r37Row)] },
    { name: 'MSME past limit', rows: [MSME_HEAD, ...R.filter((x) => x.msmeStatus === 'overdue').map(msmeRow)] },
    { name: 'MSME due soon', rows: [MSME_HEAD, ...R.filter((x) => x.msmeStatus === 'soon').map(msmeRow)] },
    { name: 'All bills', rows: [['Supplier', 'GSTIN', 'Bill no.', 'Bill date', 'Age (days)', 'Bill amount', 'Pending', 'ITC on pending', 'MSME'],
      ...R.map((x) => [x.party, x.gstin, x.inv, fmtDate(x.date), x.age, x.amount ?? '', x.pending, x.itc ?? '', x.mse ? x.msmeType : x.msmeType === 'medium' ? 'medium (outside the rule)' : ''])] },
  ];
}
