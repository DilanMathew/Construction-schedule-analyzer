// Expected credit loss on trade receivables by the simplified approach of Ind AS 109 (a provision matrix):
// loss rates by age bucket from history, adjusted for forward-looking information, applied to today's ageing.
// Receivables that are already credit-impaired (disputed, in insolvency, written-off candidates) are provided
// for one by one. Pure functions, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const ECL_BUCKETS = ['Not due', '1-30', '31-60', '61-90', '91-180', '181-365', 'Over 365'];
const DAY = 864e5;
export const bucketOf = (daysPastDue) => (daysPastDue <= 0 ? 0 : daysPastDue <= 30 ? 1 : daysPastDue <= 60 ? 2 : daysPastDue <= 90 ? 3 : daysPastDue <= 180 ? 4 : daysPastDue <= 365 ? 5 : 6);

export const ECL_FIELDS = [['party', 'Customer', true], ['inv', 'Invoice no.'], ['date', 'Invoice date', true], ['due', 'Due date'], ['amount', 'Amount outstanding', true], ['remark', 'Status / remark']];
const PATTERNS = {
  party: [[/^(party|party name|customer|customer name|debtor|name|ledger|account|client)$/, 10], [/party|customer|debtor|client/, 7]],
  inv: [[/^(invoice no|bill no|ref no|reference|invoice|bill|document no|voucher no)$/, 10], [/(invoice|bill|ref|doc|voucher) ?(no|number)?/, 6]],
  date: [[/^(date|invoice date|bill date|document date)$/, 10], [/date/, 5]],
  due: [[/^(due date|due on|due)$/, 10], [/due/, 8]],
  amount: [[/^(pending|pending amount|outstanding|balance|amount|amount due|balance due|closing balance|outstanding amount)$/, 10], [/pending|outstanding|balance|amount/, 6]],
  remark: [[/^(status|remark|remarks|note|notes|dispute|legal status|comments?)$/, 9], [/remark|status|dispute|comment/, 7]],
};
export const detectEcl = (rows) => detectBy(rows, ECL_FIELDS, PATTERNS, { party: /date|amount|due|no\b/, date: /due/ });
export const IMPAIRED = /\b(disput\w*|legal|suit|court|nclt|insolven\w*|liquidat\w*|ibc|bankrupt\w*|doubtful|fraud|closed down|absconding|write ?off)\b/i;

export function eclFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const party = String(get(r, 'party') ?? '').trim();
    const amount = parseAmount(get(r, 'amount'));
    if (!party || !amount || /^(grand )?total\b/i.test(party)) continue;
    out.push({ row: i + 1, party, inv: String(get(r, 'inv') ?? '').trim(), date: parseDate(get(r, 'date')), due: parseDate(get(r, 'due')), amount: r2(amount), remark: String(get(r, 'remark') ?? '').trim() });
  }
  return out;
}

/** Historical loss rate per bucket: later write-offs / balances in that bucket at past year-ends. */
export function lossRates(history) {
  return ECL_BUCKETS.map((_, k) => { const h = history[k] || {}; const bal = +h.balance || 0, lost = +h.lost || 0; return bal > 0 ? lost / bal : 0; });
}

/**
 * bills: eclFromRows; rates: fractions per bucket (from lossRates or typed); opts: { asOf, creditDays, forward (% uplift),
 * opening (provision at the start of the year), impairedRate (1 = 100%) }.
 */
export function eclMatrix(bills, rates, { asOf, creditDays = 30, forward = 0, opening = 0, impairedRate = 1 } = {}) {
  const buckets = ECL_BUCKETS.map((label, k) => ({ label, k, balance: 0, count: 0, hist: rates[k] || 0, rate: Math.min(1, (rates[k] || 0) * (1 + (+forward || 0) / 100)), ecl: 0 }));
  const specific = [], credits = [];
  for (const b of bills) {
    if (b.amount < 0) { credits.push(b); continue; }
    const due = b.due || (b.date ? new Date(Date.parse(b.date) + creditDays * DAY).toISOString().slice(0, 10) : asOf);
    const dpd = Math.round((Date.parse(asOf) - Date.parse(due)) / DAY);
    if (IMPAIRED.test(b.remark)) { specific.push({ ...b, dpd, ecl: r2(b.amount * impairedRate) }); continue; }
    const k = bucketOf(dpd);
    buckets[k].balance = r2(buckets[k].balance + b.amount); buckets[k].count++;
  }
  // Unapplied credits (advances, on-account receipts) are shown apart, not netted against the buckets.
  for (const x of buckets) x.ecl = r2(x.balance * x.rate);
  const matrixEcl = r2(buckets.reduce((s, x) => s + x.ecl, 0));
  const specificEcl = r2(specific.reduce((s, x) => s + x.ecl, 0));
  const gross = r2(buckets.reduce((s, x) => s + x.balance, 0) + specific.reduce((s, x) => s + x.amount, 0));
  const total = r2(matrixEcl + specificEcl);
  return { buckets, specific, credits, summary: { gross, matrixEcl, specificEcl, total, coverage: gross ? r2(total / gross * 100) : 0, opening: r2(+opening || 0), charge: r2(total - (+opening || 0)),
    credits: r2(credits.reduce((s, x) => s + x.amount, 0)), net: r2(gross - total) } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function eclSheets(res, { asOf = '', forward = 0 } = {}) {
  const s = res.summary;
  return [
    { name: 'Provision matrix', rows: [['Age (days past due)', 'Invoices', 'Balance', 'Historical loss rate %', `Rate used % (forward-looking ${forward}%)`, 'Expected credit loss'],
      ...res.buckets.map((x) => [x.label, x.count, x.balance, r2(x.hist * 100), r2(x.rate * 100), x.ecl]), ['Credit-impaired, one by one', res.specific.length, r2(res.specific.reduce((a, x) => a + x.amount, 0)), '', '', s.specificEcl],
      ['Total', '', s.gross, '', '', s.total]] },
    { name: 'Credit-impaired', rows: [['Customer', 'Invoice', 'Date', 'Days past due', 'Amount', 'Remark', 'Provision'], ...res.specific.map((x) => [x.party, x.inv, d(x.date), x.dpd, x.amount, x.remark, x.ecl])] },
    { name: 'Movement', rows: [['As at', d(asOf)], ['Opening provision', s.opening], ['Charge / (reversal) to profit and loss', s.charge], ['Closing provision', s.total], ['Coverage % of gross receivables', s.coverage],
      ['Unapplied credits (shown apart, not netted)', s.credits], [], ['Simplified approach under Ind AS 109 (lifetime expected losses). Document how the loss rates and the forward-looking adjustment were set. Not advice.']] },
  ];
}
