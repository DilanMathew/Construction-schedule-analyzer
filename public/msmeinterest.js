// Interest on late payments to micro and small enterprises (MSMED Act, 2006). Pure functions, no DOM.
// s.15: pay by the agreed day, at most 45 days from acceptance, or within 15 days without an agreement.
// s.16: if not, compound interest with monthly rests at three times the bank rate notified by the RBI, from
// the day after that date. s.23: this interest is not deductible for income tax. Medium enterprises are not
// "suppliers" under the Act. A part month is charged pro rata here (a convention: check your agreement).
import { r2 } from './recon.js';

const DAY = 864e5;
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const addMonth = (iso) => {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7), d = +iso.slice(8, 10);
  const Y = m === 12 ? y + 1 : y, M = m === 12 ? 1 : m + 1;
  const last = new Date(Date.UTC(Y, M, 0)).getUTCDate();
  return `${Y}-${String(M).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

/** Interest on amount from `from` (the first day of delay) to `to` (the day paid) at annual rate %, monthly rests. */
export function compoundMonthly(amount, rate, from, to) {
  if (!(amount > 0) || !from || !to || to < from) return { interest: 0, months: 0, days: 0 };
  const i = rate / 1200;
  let bal = amount, start = from, months = 0;
  for (let next = addMonth(start); next <= addDays(to, 1); next = addMonth(start)) { bal *= 1 + i; start = next; months++; }
  const days = Math.max(0, diffDays(start, to) + 1);
  const monthLen = diffDays(start, addMonth(start));
  bal *= 1 + i * (days / monthLen);
  return { interest: r2(bal - amount), months, days };
}

/**
 * bills: [{ party, inv, date, accept, amount (or pending), paid (date paid, else asOf), terms, msme }].
 * opts: { bankRate (RBI bank rate %), asOf, creditDays (15 with no agreement, up to 45) }.
 */
export function msmeInterest(bills, { bankRate, asOf, creditDays = 15 } = {}) {
  const rate = r2(3 * (+bankRate || 0));
  const rows = [];
  for (const b of bills) {
    const amount = +(b.pending ?? b.amount) || 0;
    if (!(amount > 0) || !b.date) continue;
    const cls = b.msme || '';
    if (cls === 'medium') { rows.push({ ...b, amount, skip: 'medium enterprise: outside sections 15 and 16' }); continue; }
    const start = b.accept || b.date;
    const limit = b.terms !== null && b.terms !== undefined && b.terms !== '' ? Math.min(+b.terms, 45) : creditDays;
    const due = addDays(start, limit);
    const paid = b.paid || asOf;
    const late = diffDays(due, paid);
    const ci = late > 0 ? compoundMonthly(amount, rate, addDays(due, 1), paid) : { interest: 0, months: 0, days: 0 };
    rows.push({ ...b, amount, start, limit, due, paidOn: paid, open: !b.paid, late: Math.max(0, late), interest: ci.interest, months: ci.months, days: ci.days });
  }
  rows.sort((a, b) => (b.interest || 0) - (a.interest || 0));
  const live = rows.filter((x) => !x.skip);
  const s = (k, xs = live) => r2(xs.reduce((a, x) => a + (x[k] || 0), 0));
  return { rate, rows, summary: { bills: live.length, late: live.filter((x) => x.late > 0).length, amount: s('amount'), lateAmount: s('amount', live.filter((x) => x.late > 0)), interest: s('interest'), skipped: rows.length - live.length } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function msmeInterestSheets(res, { bankRate, asOf }) {
  return [
    { name: 'Interest', rows: [['Supplier', 'Bill no.', 'Bill date', 'Accepted', 'Days allowed', 'Pay by', 'Paid on / up to', 'Days late', 'Amount', 'Interest (s.16)', 'Note'],
      ...res.rows.map((x) => [x.party, x.inv || '', d(x.date), d(x.accept || ''), x.skip ? '' : x.limit, x.skip ? '' : d(x.due), x.skip ? '' : `${d(x.paidOn)}${x.open ? ' (unpaid)' : ''}`, x.skip ? '' : x.late, x.amount, x.skip ? '' : x.interest, x.skip || ''])] },
    { name: 'Notes', rows: [[`Bank rate ${bankRate}% (enter the RBI bank rate for the period); interest at three times, ${res.rate}% a year, compounded monthly.`], [`Unpaid bills are worked out up to ${d(asOf)}.`],
      ['Interest under section 16 is not deductible (section 23). Disclose principal and interest due to micro and small enterprises in the accounts, and file MSME Form I half-yearly if your company owes them past 45 days.'],
      ['An aid, not legal advice.']] },
  ];
}
