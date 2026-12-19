// Advance tax: the instalments due (sections 208–211), interest under section 234C on each short instalment and
// under section 234B when less than 90% of the assessed tax was paid by 31 March. Pure functions, no DOM.
import { r2 } from './recon.js';

const down100 = (n) => Math.floor(Math.max(0, n) / 100) * 100; // rule 119A: ignore any fraction of ₹100
/** Months or part months from one date to another, counting both end months. */
const monthsPart = (from, to) => (to >= from ? (+to.slice(0, 4) * 12 + +to.slice(5, 7)) - (+from.slice(0, 4) * 12 + +from.slice(5, 7)) + 1 : 0);

/** Instalments for the financial year starting in April of `fyStart`. Presumptive (44AD/44ADA): all by 15 March. */
export function instalments(fyStart, presumptive = false) {
  const y = fyStart, n = fyStart + 1;
  if (presumptive) return [{ due: `${n}-03-15`, pct: 100, floor: 100, months: 1, label: 'By 15 March' }];
  return [
    { due: `${y}-06-15`, pct: 15, floor: 12, months: 3, label: 'By 15 June' },
    { due: `${y}-09-15`, pct: 45, floor: 36, months: 3, label: 'By 15 September' },
    { due: `${y}-12-15`, pct: 75, floor: 75, months: 3, label: 'By 15 December' },
    { due: `${n}-03-15`, pct: 100, floor: 100, months: 1, label: 'By 15 March' },
  ];
}

/**
 * opts: { fyStart (e.g. 2026), tax (tax on the year's income incl. surcharge and cess, after rebate), tds (TDS/TCS and
 * relief), presumptive, payments: [{ date, amount }], payDate (when the balance will be paid, for 234B) }.
 */
export function advanceTax({ fyStart, tax, tds = 0, presumptive = false, payments = [], payDate = '' }) {
  const assessed = r2(Math.max(0, tax - tds));
  const pays = payments.filter((p) => p.date && p.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  const paidBy = (iso) => r2(pays.filter((p) => p.date <= iso).reduce((s, p) => s + p.amount, 0));
  const liable = assessed >= 10000; // section 208
  const rows = instalments(fyStart, presumptive).map((ins) => {
    const need = r2(assessed * ins.pct / 100), paid = paidBy(ins.due);
    const short = liable && paid < assessed * ins.floor / 100 ? down100(need - paid) : 0;
    return { ...ins, need, paid, short, interest: r2(short * ins.months / 100) };
  });
  const yearEnd = `${fyStart + 1}-03-31`;
  const advPaid = paidBy(yearEnd);
  let b234 = { applies: false, base: 0, months: 0, interest: 0 };
  if (liable && advPaid < 0.9 * assessed) {
    const from = `${fyStart + 1}-04-01`, to = payDate && payDate >= from ? payDate : from;
    const base = down100(assessed - advPaid), months = monthsPart(from, to);
    b234 = { applies: true, base, months, interest: r2(base * months / 100), from, to };
  }
  const next = rows.find((x) => x.paid < x.need && x.short >= 0);
  return { assessed, liable, rows, advPaid, balance: r2(Math.max(0, assessed - advPaid)), b234, c234: r2(rows.reduce((s, x) => s + x.interest, 0)),
    total: r2(rows.reduce((s, x) => s + x.interest, 0) + b234.interest), next: next ? { due: next.due, amount: r2(next.need - next.paid) } : null };
}

/** Tax on an estimated income, for a quick estimate. kind: 'company115BAA' | 'company25' | 'company30' | 'firm'. */
export function quickTax(income, kind) {
  const base = { company115BAA: 22, company25: 25, company30: 30, firm: 30 }[kind] ?? 30;
  let sur = 0;
  if (kind === 'company115BAA') sur = 10;
  else if (kind === 'firm') sur = income > 10000000 ? 12 : 0;
  else sur = income > 100000000 ? 12 : income > 10000000 ? 7 : 0;
  const t = income * base / 100;
  return Math.round(t * (1 + sur / 100) * 1.04);
}

export function advTaxSheets(res, { fy = '' } = {}) {
  const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
  return [
    { name: 'Instalments', rows: [['Instalment', 'Due date', '% due', 'Amount due (cumulative)', 'Paid by the date', 'Shortfall', 'Months', 'Interest 234C'],
      ...res.rows.map((x) => [x.label, d(x.due), x.pct, x.need, x.paid, x.short, x.months, x.interest]), ['Total 234C', '', '', '', '', '', '', res.c234]] },
    { name: 'Summary', rows: [['Financial year', fy], ['Assessed tax (tax less TDS/TCS)', res.assessed], ['Advance tax paid by 31 March', res.advPaid], ['Balance', res.balance],
      ['Interest 234C', res.c234], ['Interest 234B', res.b234.interest], ['234B base', res.b234.base], ['234B months', res.b234.months], ['Total interest', res.total]] },
  ];
}
