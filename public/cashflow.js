// 13-week cash flow forecast: opening cash, customer bills by expected collection date, supplier bills by due
// date, and recurring items (salaries, rent, GST, TDS, EMIs). Pure functions, no DOM.
import { r2 } from './recon.js';

const DAY = 864e5;
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** The Monday on or before iso. */
export const mondayOf = (iso) => { const d = new Date(`${iso}T00:00:00Z`); const w = (d.getUTCDay() + 6) % 7; return addDays(iso, -w); };

export const PRESETS = [
  { label: 'Salaries', kind: 'out', every: 'monthly', day: 1, amount: 0 },
  { label: 'Rent', kind: 'out', every: 'monthly', day: 5, amount: 0 },
  { label: 'TDS deposit', kind: 'out', every: 'monthly', day: 7, amount: 0 },
  { label: 'PF and ESI', kind: 'out', every: 'monthly', day: 15, amount: 0 },
  { label: 'GST (GSTR-3B)', kind: 'out', every: 'monthly', day: 20, amount: 0 },
  { label: 'Loan EMI', kind: 'out', every: 'monthly', day: 5, amount: 0 },
];

/** Dates on which a recurring item falls between from and to (inclusive). */
export function occurrences(item, from, to) {
  const out = [];
  const start = item.start && item.start > from ? item.start : from;
  if (item.every === 'once') { if (item.date && item.date >= from && item.date <= to) out.push(item.date); return out; }
  if (item.every === 'weekly') {
    const wd = ((+item.day || 1) + 6) % 7; // 1 = Monday ... 7 = Sunday
    let d = mondayOf(start); d = addDays(d, wd); if (d < start) d = addDays(d, 7);
    for (; d <= to; d = addDays(d, 7)) out.push(d);
    return out;
  }
  // monthly (and quarterly: every third month from the start month)
  const step = item.every === 'quarterly' ? 3 : 1;
  let y = +start.slice(0, 4), m = +start.slice(5, 7);
  for (let guard = 0; guard < 60; guard++) {
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const dd = Math.min(+item.day || 1, last);
    const d = `${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
    if (d > to) break;
    if (d >= start) out.push(d);
    m += step; if (m > 12) { m -= 12; y++; }
  }
  return out;
}

/**
 * receivables / payables: [{ party, inv, due (or date), pending }]. opts: { start (ISO, moved to its Monday),
 * opening, minimum (cash buffer), weeks: 13, delay (days customers pay after the due date), creditDays (due
 * date when a bill has none), overduePct (share of overdue receivables you expect to collect), overdueWeeks
 * (spread over), payOverdueWeeks, recurring: [{ label, kind: 'in'|'out', every, day, amount, start, date }] }.
 */
export function forecast({ receivables = [], payables = [], recurring = [], start, opening = 0, minimum = 0, weeks = 13, delay = 0, creditDays = 30, payCreditDays = 30,
  overduePct = 80, overdueWeeks = 4, payOverdueWeeks = 2 } = {}) {
  const s = mondayOf(start);
  const W = Array.from({ length: weeks }, (_, i) => ({ i, start: addDays(s, i * 7), end: addDays(s, i * 7 + 6), inflow: 0, outflow: 0, items: [] }));
  const end = W[W.length - 1].end;
  const later = { inflow: 0, outflow: 0, n: 0 };
  let doubtful = 0;
  const weekOf = (d) => Math.floor(diff(s, d) / 7);
  const place = (w, kind, amount, label, src) => {
    if (!(amount > 0)) return;
    if (w >= weeks) { later[kind === 'in' ? 'inflow' : 'outflow'] = r2(later[kind === 'in' ? 'inflow' : 'outflow'] + amount); later.n++; return; }
    const x = W[Math.max(0, w)];
    if (kind === 'in') x.inflow = r2(x.inflow + amount); else x.outflow = r2(x.outflow + amount);
    x.items.push({ kind, amount: r2(amount), label, src });
  };
  for (const b of receivables) {
    if (!(b.pending > 0)) continue;
    const due = b.due || (b.date ? addDays(b.date, creditDays) : null);
    if (!due) continue;
    const exp = addDays(due, delay);
    const label = `${b.party}${b.inv ? ` ${b.inv}` : ''}`;
    if (exp < s) {
      const get = r2(b.pending * overduePct / 100);
      doubtful = r2(doubtful + b.pending - get);
      const n = Math.max(1, overdueWeeks);
      for (let k = 0; k < n; k++) place(k, 'in', r2(get / n), `${label} (overdue)`, 'receivable');
    } else place(weekOf(exp), 'in', b.pending, label, 'receivable');
  }
  for (const b of payables) {
    if (!(b.pending > 0)) continue;
    const due = b.due || b.deadline || (b.date ? addDays(b.date, b.limit ?? payCreditDays) : null);
    if (!due) continue;
    const label = `${b.party}${b.inv ? ` ${b.inv}` : ''}${b.mse ? ' (MSME)' : ''}`;
    if (due < s) { const n = Math.max(1, payOverdueWeeks); for (let k = 0; k < n; k++) place(k, 'out', r2(b.pending / n), `${label} (overdue)`, 'payable'); }
    else place(weekOf(due), 'out', b.pending, label, 'payable');
  }
  for (const r of recurring) {
    if (!(+r.amount > 0)) continue;
    for (const d of occurrences(r, s, end)) place(weekOf(d), r.kind === 'in' ? 'in' : 'out', +r.amount, r.label || (r.kind === 'in' ? 'Receipt' : 'Payment'), 'recurring');
  }
  let bal = +opening || 0, low = null, firstShort = null;
  for (const w of W) {
    w.opening = r2(bal); w.net = r2(w.inflow - w.outflow); bal = r2(bal + w.net); w.closing = bal;
    w.short = bal < minimum;
    if (low === null || bal < low.closing) low = { week: w.i, closing: bal, start: w.start };
    if (w.short && firstShort === null) firstShort = w.i;
    w.items.sort((a, b) => b.amount - a.amount);
  }
  const T = (k) => r2(W.reduce((a, w) => a + w[k], 0));
  return { weeks: W, later, doubtful, summary: { opening: +opening || 0, inflow: T('inflow'), outflow: T('outflow'), closing: bal, low, firstShort, minimum, start: s, end } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function cashflowSheets(res) {
  const W = res.weeks;
  return [
    { name: '13-week forecast', rows: [['', ...W.map((w) => `Week ${w.i + 1}`)], ['Week starting', ...W.map((w) => d(w.start))], ['Opening cash', ...W.map((w) => w.opening)],
      ['Receipts', ...W.map((w) => w.inflow)], ['Payments', ...W.map((w) => w.outflow)], ['Net', ...W.map((w) => w.net)], ['Closing cash', ...W.map((w) => w.closing)],
      ['Below your minimum', ...W.map((w) => (w.short ? 'Yes' : ''))]] },
    { name: 'Items', rows: [['Week', 'Week starting', 'Receipt / payment', 'Item', 'Source', 'Amount'], ...W.flatMap((w) => w.items.map((x) => [w.i + 1, d(w.start), x.kind === 'in' ? 'Receipt' : 'Payment', x.label, x.src, x.amount]))] },
    { name: 'Notes', rows: [[`Forecast from ${d(res.summary.start)} to ${d(res.summary.end)}.`], ['Receipts beyond 13 weeks', res.later.inflow], ['Payments beyond 13 weeks', res.later.outflow],
      ['Overdue receivables not expected (doubtful)', res.doubtful], [], ['A forecast from your assumptions, not a promise. Update it weekly with actual collections and payments.']] },
  ];
}
