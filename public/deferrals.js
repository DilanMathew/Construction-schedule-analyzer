// Deferred revenue and prepaid expenses: amounts billed or paid for a period (AMCs, subscriptions, insurance,
// annual licences, advance rent) spread over the days of that period. Month-by-month recognition for the year,
// the balance at the year end split into current and non-current, and the journal entries. Pure, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const DF_FIELDS = [['party', 'Customer / vendor'], ['ref', 'Invoice / reference'], ['desc', 'Description', true], ['amount', 'Amount', true], ['start', 'Period from', true], ['end', 'Period to', true], ['kind', 'Type (revenue / prepaid)']];
const PATTERNS = {
  party: [[/^(party|customer|vendor|supplier|client|name|party name)$/, 10], [/customer|vendor|supplier|party|client/, 7]],
  ref: [[/^(invoice no|ref|reference|invoice|bill no|document no|voucher no)$/, 10], [/invoice|ref|bill no|voucher/, 6]],
  desc: [[/^(description|particulars|item|service|nature|narration|details)$/, 10], [/descri|particular|service|nature/, 6]],
  amount: [[/^(amount|value|invoice amount|taxable value|amount excl gst|net amount|premium)$/, 10], [/amount|value|premium/, 6]],
  start: [[/^(from|period from|start|start date|service from|coverage from|valid from|period start)$/, 10], [/from|start/, 7]],
  end: [[/^(to|period to|end|end date|service to|coverage to|valid to|valid till|period end|expiry)$/, 10], [/\bto\b|end|till|expir/, 7]],
  kind: [[/^(type|kind|category|revenue prepaid)$/, 9]],
};
export const detectDeferrals = (rows) => detectBy(rows, DF_FIELDS, PATTERNS, { desc: /from|to\b|date/, start: /\bto\b|end|till/, party: /descri/ });

export function deferralsFromRows(rows, { headerRow, map }, { kind = 'revenue' } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const amount = parseAmount(get(r, 'amount'));
    const start = parseDate(get(r, 'start')), end = parseDate(get(r, 'end'));
    const desc = String(get(r, 'desc') ?? '').trim();
    if (!amount || !start || !end || /^(grand )?total\b/i.test(desc)) continue;
    const t = String(get(r, 'kind') ?? '').toLowerCase();
    out.push({ i: out.length, row: i + 1, party: String(get(r, 'party') ?? '').trim(), ref: String(get(r, 'ref') ?? '').trim(), desc, amount: r2(amount), start: start <= end ? start : end, end: start <= end ? end : start,
      kind: /prepaid|expense|paid|insurance/.test(t) ? 'prepaid' : /revenue|income|sale|deferred/.test(t) ? 'revenue' : kind });
  }
  return out;
}

const day = (iso) => Date.parse(iso + 'T00:00:00Z') / 864e5;
const iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10);
const overlap = (s, e, a, b) => Math.max(0, Math.min(e, b) - Math.max(s, a) + 1);
const yearOn = (d) => { const t = new Date(d * 864e5); t.setUTCFullYear(t.getUTCFullYear() + 1); return Math.round(t.getTime() / 864e5); };
/** FY months (April to March) for the year starting in April of `fyStart`. */
export const fyMonths = (fyStart) => Array.from({ length: 12 }, (_, k) => { const y = fyStart + (k >= 9 ? 1 : 0), m = ((k + 3) % 12) + 1; return `${y}-${String(m).padStart(2, '0')}`; });
const monthEnd = (ym) => { const [y, m] = ym.split('-').map(Number); return iso(day(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`) - 1); };

/** Spreads each item over the FY by days; `asOf` (ISO) splits the balance into current (next 12 months) and non-current. */
export function deferralSchedule(items, { fyStart, asOf = '' } = {}) {
  const months = fyMonths(fyStart);
  const fyS = day(`${fyStart}-04-01`), fyE = day(`${fyStart + 1}-03-31`);
  const cut = asOf ? day(asOf) : fyE;
  const list = items.map((x) => {
    const s = day(x.start), e = day(x.end), days = e - s + 1;
    const rate = x.amount / days;
    const share = (a, b) => r2(overlap(s, e, a, b) * rate);
    const before = s < fyS ? share(s, fyS - 1) : 0;
    const byMonth = months.map((m) => share(day(`${m}-01`), day(monthEnd(m))));
    // rounding goes to the month in which the period ends (or the last month of the year it touches)
    const inYear = r2(byMonth.reduce((a, v) => a + v, 0));
    const after = r2(x.amount - before - inYear);
    if (e <= fyE && after) { const k = byMonth.findLastIndex((v) => v); if (k >= 0) byMonth[k] = r2(byMonth[k] + after); }
    const recognisedToCut = r2(before + (s <= cut ? share(Math.max(s, fyS), Math.min(cut, e)) : 0));
    const balance = r2(Math.max(0, x.amount - (e <= cut ? x.amount : recognisedToCut)));
    const current = r2(Math.min(balance, cut < e ? share(cut + 1, yearOn(cut)) : 0)); // falls due within the next 12 months
    return { ...x, days, opening: s < fyS ? r2(x.amount - before) : 0, addition: s >= fyS ? x.amount : 0, byMonth, inYear: r2(byMonth.reduce((a, v) => a + v, 0)), balance, current, nonCurrent: r2(balance - current) };
  });
  const tot = (k, kind) => r2(list.filter((x) => !kind || x.kind === kind).reduce((a, x) => a + x[k], 0));
  const sideSum = (kind) => ({ opening: tot('opening', kind), additions: tot('addition', kind), recognised: tot('inYear', kind), balance: tot('balance', kind), current: tot('current', kind), nonCurrent: tot('nonCurrent', kind),
    monthly: months.map((m, k) => r2(list.filter((x) => x.kind === kind).reduce((a, x) => a + x.byMonth[k], 0))) });
  const revenue = sideSum('revenue'), prepaid = sideSum('prepaid');
  return { list, months, revenue, prepaid, asOf: asOf || iso(fyE) };
}

export function deferralSheets(res) {
  const d = (x) => (x ? x.split('-').reverse().join('-') : '');
  return [
    { name: 'Schedule', rows: [['Type', 'Party', 'Ref', 'Description', 'From', 'To', 'Amount', 'Opening balance', ...res.months, 'Recognised in year', 'Balance', 'Current', 'Non-current'],
      ...res.list.map((x) => [x.kind, x.party, x.ref, x.desc, d(x.start), d(x.end), x.amount, x.opening, ...x.byMonth, x.inYear, x.balance, x.current, x.nonCurrent])] },
    { name: 'Summary', rows: [['', 'Deferred revenue', 'Prepaid expenses'], ...[['Opening balance', 'opening'], ['Billed / paid in the year', 'additions'], ['Recognised in the year', 'recognised'], ['Balance', 'balance'], ['Current', 'current'], ['Non-current', 'nonCurrent']].map(([l, k]) => [l, res.revenue[k], res.prepaid[k]]),
      [], ['Month', 'Revenue recognised', 'Expense recognised'], ...res.months.map((m, k) => [m, res.revenue.monthly[k], res.prepaid.monthly[k]])] },
  ];
}
