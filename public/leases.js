// Lessee accounting under Ind AS 116 (and IFRS 16): lease liability at the present value of the payments,
// discounted at the incremental borrowing rate; right-of-use (ROU) asset depreciated straight-line over the
// lease term; interest on the liability. One lease or a portfolio (a file of leases). Pure functions, no DOM.
// Conventions here: the annual rate is turned into a monthly rate by compounding, (1 + r)^(1/12) - 1; payments
// fall on the first day of a period (in advance) or the last (in arrears); escalation applies every N months.
// Short-term leases (12 months or less) and low-value assets may be expensed instead: the page says so.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

const addMonths = (iso, n) => {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + n, d = +iso.slice(8, 10);
  const Y = y + Math.floor(m / 12), M = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  return `${Y}-${String(M + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};
const FREQ = { monthly: 1, quarterly: 3, 'half-yearly': 6, yearly: 12 };
export const fyOf = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 4 ? y : y - 1; };
export const fyLabel = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;

/** Payment list: [{ n (month index from 0), date, amount }]. */
export function payments({ start, months, payment, freq = 'monthly', timing = 'advance', escalation = 0, every = 12 }) {
  const step = FREQ[freq] || 1;
  const out = [];
  for (let k = 0; k * step < months; k++) {
    const m0 = k * step;
    const n = timing === 'advance' ? m0 : Math.min(months, m0 + step);
    const bumps = every > 0 ? Math.floor(m0 / every) : 0;
    out.push({ n, date: timing === 'advance' ? addMonths(start, m0) : addMonths(addMonths(start, Math.min(months, m0 + step)), 0), amount: r2(payment * (1 + escalation / 100) ** bumps) });
  }
  return out;
}

/**
 * lease: { name, start, months, payment, freq, timing, escalation (% per step), every (months between steps),
 *   ibr (% a year), idc (initial direct costs), incentives, restoration, life (useful life in months if shorter) }.
 * Returns the monthly schedule and the totals.
 */
export function leaseSchedule(lease) {
  const months = Math.max(1, Math.round(+lease.months || 0));
  const i = (1 + (+lease.ibr || 0) / 100) ** (1 / 12) - 1;
  const pays = payments({ ...lease, months, payment: +lease.payment || 0 });
  const pv = r2(pays.reduce((s, p) => s + p.amount / (1 + i) ** p.n, 0));
  const rou0 = r2(pv + (+lease.idc || 0) + (+lease.restoration || 0) - (+lease.incentives || 0));
  const depMonths = Math.max(1, Math.min(months, +lease.life || months));
  const dep = rou0 / depMonths;
  const payAt = new Map(); for (const p of pays) payAt.set(p.n, r2((payAt.get(p.n) || 0) + p.amount));
  const rows = [];
  let liab = pv, rou = rou0;
  const advance = lease.timing !== 'arrears';
  for (let m = 0; m < months; m++) {
    const date = addMonths(lease.start, m);
    const open = liab;
    const pStart = advance ? payAt.get(m) || 0 : 0; // in advance: paid on the first day of month m
    liab -= pStart;
    const interest = liab * i;
    liab += interest;
    const pEnd = advance ? 0 : payAt.get(m + 1) || 0; // in arrears: paid on the last day of month m
    liab -= pEnd;
    const d = m < depMonths ? Math.min(rou, dep) : 0;
    rou -= d;
    rows.push({ m, date, open: r2(open), payment: r2(pStart + pEnd), interest: r2(interest) || 0, close: r2(liab) || 0, dep: r2(d), rou: r2(rou) || 0 });
  }
  const last = rows[rows.length - 1];
  if (Math.abs(last.close) < 1) last.close = 0;
  const totalPay = r2(pays.reduce((s, p) => s + p.amount, 0));
  return { name: lease.name || 'Lease', start: lease.start, months, rate: r2(i * 1200 * 100) / 100, monthly: i, pays, pv, rou0, rows, totalPay,
    totalInterest: r2(rows.reduce((s, r) => s + r.interest, 0)), totalDep: r2(rows.reduce((s, r) => s + r.dep, 0)), shortTerm: months <= 12 };
}

/** Figures for one financial year (starting year y): interest, depreciation, payments, closing liability split. */
export function leaseYear(sch, y) {
  const from = `${y}-04-01`, to = `${y + 1}-03-31`;
  if (sch.start > to) return { fy: fyLabel(y), opening: 0, added: 0, interest: 0, paid: 0, closing: 0, current: 0, nonCurrent: 0, dep: 0, rouClose: 0, charge: 0, rent: 0, notStarted: true };
  const inY = sch.rows.filter((r) => r.date >= from && r.date <= to);
  const before = sch.rows.filter((r) => r.date < from);
  const after = sch.rows.filter((r) => r.date > to);
  const opening = before.length ? before[before.length - 1].close : (sch.start >= from && sch.start <= to ? 0 : null);
  const closing = after.length ? (inY.length ? inY[inY.length - 1].close : before.length ? before[before.length - 1].close : sch.pv) : 0;
  const rouClose = inY.length ? inY[inY.length - 1].rou : before.length ? before[before.length - 1].rou : sch.rou0;
  // Current portion: principal repaid in the next 12 months = closing less the liability 12 months later.
  const next12 = sch.rows.filter((r) => r.date > to).slice(0, 12);
  const in12 = next12.length ? next12[next12.length - 1].close : 0;
  const current = after.length ? r2(closing - in12) : 0;
  const interest = r2(inY.reduce((s, r) => s + r.interest, 0)), dep = r2(inY.reduce((s, r) => s + r.dep, 0)), paid = r2(inY.reduce((s, r) => s + r.payment, 0));
  return { fy: fyLabel(y), opening: opening ?? 0, added: sch.start >= from && sch.start <= to ? sch.pv : 0, interest, paid, closing: r2(closing), current, nonCurrent: r2(closing - current),
    dep, rouClose: r2(after.length ? rouClose : 0), charge: r2(interest + dep), rent: paid };
}

export const LEASE_FIELDS = [['name', 'Lease / premises', true], ['start', 'Start date', true], ['months', 'Term (months)'], ['end', 'End date'], ['payment', 'Payment', true],
  ['freq', 'Frequency'], ['timing', 'In advance / arrears'], ['escalation', 'Escalation %'], ['every', 'Escalation every (months)'], ['ibr', 'Discount rate % (IBR)'], ['idc', 'Initial direct costs']];
const PATTERNS = {
  name: [[/^(lease|premises|property|asset|location|branch|description|lease name|site)$/, 10], [/lease|premises|property|location|branch/, 6]],
  start: [[/^(start date|commencement date|start|from|lease start|commencement)$/, 10], [/start|commence|from/, 7]],
  months: [[/^(term|term months|tenure|months|lease term|period months|lease term months)$/, 10], [/term|tenure|months/, 7]],
  end: [[/^(end date|end|to|lease end|expiry|expiry date)$/, 10], [/end|expir/, 7]],
  payment: [[/^(rent|payment|monthly rent|lease rent|rent amount|payment amount|lease payment|instalment)$/, 10], [/rent|payment|instal/, 7]],
  freq: [[/^(frequency|payment frequency|periodicity)$/, 10], [/frequen|period/, 6]],
  timing: [[/^(timing|in advance|advance ?\/ ?arrears|payable)$/, 10], [/advance|arrear|timing/, 7]],
  escalation: [[/^(escalation|escalation %|increase %|step up %|escalation rate)$/, 10], [/escalat|increase|step/, 7]],
  every: [[/^(escalation every|every|escalation frequency|escalation months|step every)$/, 10], [/every/, 7]],
  ibr: [[/^(ibr|discount rate|incremental borrowing rate|rate|interest rate|ibr %)$/, 10], [/ibr|discount|borrowing/, 8]],
  idc: [[/^(initial direct costs?|idc|brokerage|stamp duty)$/, 10], [/direct cost|brokerage|stamp/, 7]],
};
export const detectLeases = (rows) => detectBy(rows, LEASE_FIELDS, PATTERNS, { name: /date|rent|payment|rate|term/, payment: /date|frequen|escalat/ });

export function leasesFromRows(rows, { headerRow, map }, { ibr = 9 } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = String(get(r, 'name') ?? '').trim();
    const start = parseDate(get(r, 'start'));
    const payment = parseAmount(get(r, 'payment'));
    if (!name || !start || !payment) continue;
    let months = +parseAmount(get(r, 'months')) || 0;
    const end = parseDate(get(r, 'end'));
    if (!months && end) months = Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / (864e5 * 30.4375)));
    const f = String(get(r, 'freq') ?? '').toLowerCase();
    const t = String(get(r, 'timing') ?? '').toLowerCase();
    out.push({ row: i + 1, name, start, months, payment: Math.abs(payment), freq: /quarter/.test(f) ? 'quarterly' : /half/.test(f) ? 'half-yearly' : /year|annual/.test(f) ? 'yearly' : 'monthly',
      timing: /arrear|end/.test(t) ? 'arrears' : 'advance', escalation: +parseAmount(String(get(r, 'escalation') ?? '').replace('%', '')) || 0, every: +parseAmount(get(r, 'every')) || 12,
      ibr: +parseAmount(String(get(r, 'ibr') ?? '').replace('%', '')) || ibr, idc: +parseAmount(get(r, 'idc')) || 0 });
  }
  return out;
}

/** A portfolio for one year: each lease's figures and the totals, with short-term leases set apart. */
export function leasePortfolio(leases, y, { expenseShortTerm = true } = {}) {
  const list = leases.map((l) => { const s = leaseSchedule(l); return { lease: l, sch: s, yr: leaseYear(s, y) }; });
  const inScope = list.filter((x) => !(expenseShortTerm && x.sch.shortTerm));
  const sum = (k) => r2(inScope.reduce((s, x) => s + x.yr[k], 0));
  return { list, y, totals: { leases: inScope.length, shortTerm: list.length - inScope.length, opening: sum('opening'), added: sum('added'), interest: sum('interest'), paid: sum('paid'), closing: sum('closing'),
    current: sum('current'), nonCurrent: sum('nonCurrent'), dep: sum('dep'), rouClose: sum('rouClose'), charge: sum('charge'), rent: sum('rent'),
    shortTermRent: r2(list.filter((x) => expenseShortTerm && x.sch.shortTerm).reduce((s, x) => s + x.yr.paid, 0)) } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function leaseSheets(port) {
  const t = port.totals;
  return [
    { name: 'Portfolio', rows: [['Lease', 'Start', 'Months', 'Rate %', 'Liability at start', 'ROU at start', 'Opening liability', 'Interest', 'Paid', 'Closing liability', 'Current', 'Non-current', 'Depreciation', 'Closing ROU', 'Short-term'],
      ...port.list.map(({ lease, sch, yr }) => [lease.name, d(lease.start), sch.months, +lease.ibr || 0, sch.pv, sch.rou0, yr.opening, yr.interest, yr.paid, yr.closing, yr.current, yr.nonCurrent, yr.dep, yr.rouClose, sch.shortTerm ? 'Yes' : '']),
      ['Total (excluding short-term)', '', '', '', '', '', t.opening, t.interest, t.paid, t.closing, t.current, t.nonCurrent, t.dep, t.rouClose, t.shortTerm]] },
    ...port.list.slice(0, 20).map(({ lease, sch }, k) => ({ name: `${k + 1} ${lease.name}`.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '), rows: [['Month', 'Date', 'Opening liability', 'Payment', 'Interest', 'Closing liability', 'Depreciation', 'ROU (closing)'],
      ...sch.rows.map((r) => [r.m + 1, d(r.date), r.open, r.payment, r.interest, r.close, r.dep, r.rou])] })),
    { name: 'Entries', rows: [['Year', fyLabel(port.y)], ['At commencement: Dr Right-of-use asset, Cr Lease liability', t.added], ['Interest: Dr Finance costs, Cr Lease liability', t.interest], ['Payments: Dr Lease liability, Cr Bank', t.paid],
      ['Depreciation: Dr Depreciation, Cr Right-of-use asset (accumulated depreciation)', t.dep], ['Short-term leases expensed as rent', t.shortTermRent], [], ['A working under Ind AS 116 for review; check the term, the rate and any modifications. Not advice.']] },
  ];
}
