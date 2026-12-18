// Receivables ageing and payment reminders, from a bills-receivable (outstanding) report. Pure functions, no DOM.
import { parseAmount, parseDate, cleanGstin, r2, fmtDate } from './recon.js';
import { detectBy } from './cols.js';
import { PAY_PATTERNS } from './payables.js';

export const REC_FIELDS = [
  ['party', 'Customer', true], ['gstin', 'GSTIN'], ['inv', 'Invoice / reference no.'], ['date', 'Invoice date', true], ['due', 'Due date'],
  ['amount', 'Invoice amount'], ['pending', 'Pending amount'], ['phone', 'Mobile / WhatsApp'], ['email', 'Email'],
];
const PATTERNS = {
  ...PAY_PATTERNS,
  party: [[/^(party|customer|client|debtor|particulars|ledger|name|account|account name|business partner|buyer)$/, 10],
    [/(party|customer|client|debtor|buyer|partner) ?s? ?name|name of (the )?(party|customer|client)/, 10], [/\bname\b|particulars|\bparty\b|\bcustomer\b|\bclient\b/, 5]],
  date: [[/\b(bill|invoice|inv|ref|reference|document|doc) ?date\b|^date$/, 10], [/\b(posting|voucher|vch|transaction) ?date\b/, 6]],
  due: [[/due ?(on|date)|^due$|payment ?due|due by/, 10]],
  phone: [[/mobile|phone|whatsapp|contact ?(no|number)|\bcell\b/, 10]],
  email: [[/e-?mail/, 10]],
};
const EXCLUDE = { amount: /pending|outstanding|balance|due|paid|tax|gst/, party: /gstin|number|\bno\b|date|amount|group|type|mobile|phone|mail/, date: /due/, pending: /date/ };
export const detectReceivables = (rows) => detectBy(rows, REC_FIELDS, PATTERNS, EXCLUDE);

const amt = (v) => { const n = parseAmount(v); if (n === null) return null; return typeof v === 'string' && /cr\.?\s*$/i.test(v.trim()) ? -Math.abs(n) : n; };

export function receivablesFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const party = String(get(r, 'party') ?? '').trim();
    const date = parseDate(get(r, 'date'));
    if (!party || /^(grand )?total\b|^sub ?total/i.test(party)) continue;
    const pending = amt(get(r, 'pending')), amount = amt(get(r, 'amount'));
    if (!date || (pending === null && amount === null)) continue;
    out.push({ party, gstin: cleanGstin(get(r, 'gstin')), inv: String(get(r, 'inv') ?? '').trim(), date, due: parseDate(get(r, 'due')),
      amount, pending: pending ?? amount, phone: String(get(r, 'phone') ?? '').replace(/[^\d+]/g, ''), email: String(get(r, 'email') ?? '').trim(), row: i + 1 });
  }
  const neg = out.filter((b) => b.pending < 0).length, pos = out.filter((b) => b.pending > 0).length;
  if (neg > pos) for (const b of out) { b.pending = -b.pending; if (b.amount !== null) b.amount = -b.amount; }
  return out;
}

export const BUCKETS = ['Not due', '1-30', '31-60', '61-90', '91-180', 'Over 180'];
const bucketOf = (late) => (late <= 0 ? 0 : late <= 30 ? 1 : late <= 60 ? 2 : late <= 90 ? 3 : late <= 180 ? 4 : 5);
const DAY = 864e5;
const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

/** Ages open bills at asOf. Due date: the report's, else the invoice date + creditDays. */
export function ageReceivables(bills, { asOf, creditDays = 30 } = {}) {
  const rows = [];
  for (const b of bills) {
    if (!(b.pending > 0.5) || b.date > asOf) continue;
    const due = b.due || addDays(b.date, creditDays);
    const late = diff(due, asOf);
    rows.push({ ...b, dueOn: due, age: diff(b.date, asOf), late, bucket: bucketOf(late) });
  }
  const parties = new Map();
  for (const x of rows) {
    const k = x.gstin || x.party.toLowerCase();
    if (!parties.has(k)) parties.set(k, { party: x.party, gstin: x.gstin, phone: '', email: '', bills: [], total: 0, overdue: 0, buckets: BUCKETS.map(() => 0), oldest: 0 });
    const p = parties.get(k);
    p.bills.push(x); p.total = r2(p.total + x.pending); if (x.late > 0) p.overdue = r2(p.overdue + x.pending);
    p.buckets[x.bucket] = r2(p.buckets[x.bucket] + x.pending); p.oldest = Math.max(p.oldest, x.late);
    if (!p.phone && x.phone) p.phone = x.phone; if (!p.email && x.email) p.email = x.email;
  }
  const customers = [...parties.values()].sort((a, b) => b.overdue - a.overdue || b.total - a.total);
  const buckets = BUCKETS.map((_, i) => r2(rows.filter((x) => x.bucket === i).reduce((s, x) => s + x.pending, 0)));
  const total = r2(rows.reduce((s, x) => s + x.pending, 0));
  return { asOf, rows: rows.sort((a, b) => b.late - a.late), customers, buckets, total, overdue: r2(total - buckets[0]), over90: r2(buckets[4] + buckets[5]) };
}

const money = (n) => `₹${(+n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Reminder text for one customer. opts: { ourName, upi, udyam, onlyOverdue } */
export function reminderText(c, { ourName = '', upi = '', udyam = '', onlyOverdue = true, asOf = '' } = {}) {
  const bills = c.bills.filter((b) => !onlyOverdue || b.late > 0);
  const due = r2(bills.reduce((s, b) => s + b.pending, 0));
  const lines = bills.slice(0, 15).map((b) => `- ${b.inv || 'Invoice'} dated ${fmtDate(b.date)}: ${money(b.pending)}${b.late > 0 ? ` (due ${fmtDate(b.dueOn)}, ${b.late} days overdue)` : ` (due ${fmtDate(b.dueOn)})`}`);
  if (bills.length > 15) lines.push(`- and ${bills.length - 15} more`);
  return `Dear ${c.party},\n\nAs per our books${asOf ? ` on ${fmtDate(asOf)}` : ''}, the following ${bills.length === 1 ? 'invoice is' : 'invoices are'} pending:\n${lines.join('\n')}\n\nTotal: ${money(due)}\n\nPlease arrange the payment, or tell us if any of these is already paid or disputed.${upi ? `\nUPI: ${upi}` : ''}${udyam ? `\n\nWe are a micro/small enterprise (Udyam ${udyam}). Under section 15 of the MSMED Act, payment is due within the agreed period, which cannot exceed 45 days.` : ''}\n\nRegards,\n${ourName || '[Your name]'}`;
}

export function whatsappLink(phone, text) {
  let p = String(phone || '').replace(/\D/g, '');
  if (p.length === 10) p = `91${p}`;
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}
export const mailtoLink = (email, subject, text) => `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;

export function receivablesSheets(res) {
  return [
    { name: 'By customer', rows: [['Customer', 'GSTIN', 'Bills', 'Outstanding', 'Overdue', ...BUCKETS, 'Most days overdue', 'Mobile', 'Email'],
      ...res.customers.map((c) => [c.party, c.gstin, c.bills.length, c.total, c.overdue, ...c.buckets, c.oldest, c.phone, c.email]),
      ['Total', '', res.rows.length, res.total, res.overdue, ...res.buckets]] },
    { name: 'Bills', rows: [['Customer', 'GSTIN', 'Invoice no.', 'Invoice date', 'Due date', 'Age (days)', 'Days overdue', 'Bucket', 'Pending'],
      ...res.rows.map((b) => [b.party, b.gstin, b.inv, fmtDate(b.date), fmtDate(b.dueOn), b.age, Math.max(0, b.late), BUCKETS[b.bucket], b.pending])] },
  ];
}
