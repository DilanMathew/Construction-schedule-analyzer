// Gratuity and statutory bonus. Pure functions, no DOM. Every limit is an option you can change.
//
// Gratuity (Payment of Gratuity Act, 1972, now carried into the Code on Social Security, 2020): 15 days' wages
// (basic + DA) for each completed year of service, a day's wage being a month's wage / 26; a part year of more
// than six months counts as a full year. Payable after five years of continuous service, or on death or
// disablement at any time; the Code gives fixed-term employees gratuity after one year. Ceiling ₹20,00,000.
// For income tax, the exempt part for an employee covered by the Act is the least of the amount received, the
// formula above and the ceiling (s.10(10)(ii) of the 1961 Act); for one not covered, half a month's average
// salary (of the last ten months) for each completed year, without rounding up (s.10(10)(iii)).
//
// Bonus (Payment of Bonus Act, 1965, now in the Code on Wages, 2019): employees earning up to ₹21,000 a month
// who worked at least 30 days in the year; at least 8.33% and at most 20% of salary, salary being taken as the
// higher of ₹7,000 and the minimum wage when it is above that.
import { r2 } from './recon.js';

const DAY = 864e5;
/** Years, months and days of service from join to exit (both ISO). */
export function serviceOf(join, exit) {
  const a = new Date(`${join}T00:00:00Z`), b = new Date(`${exit}T00:00:00Z`);
  if (!(b >= a)) return { years: 0, months: 0, days: 0, totalDays: 0 };
  let y = b.getUTCFullYear() - a.getUTCFullYear(), m = b.getUTCMonth() - a.getUTCMonth(), d = b.getUTCDate() - a.getUTCDate() + 1;
  if (d < 1) { m--; d += new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)).getUTCDate(); }
  if (m < 0) { y--; m += 12; }
  const dim = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
  if (d >= dim) { m++; d = 0; if (m === 12) { y++; m = 0; } }
  return { years: y, months: m, days: d, totalDays: Math.round((b - a) / DAY) + 1 };
}

export const GRATUITY_DEFAULTS = { ceiling: 2000000, minYears: 5, fixedTermYears: 1 };

/**
 * o: { wage (monthly basic + DA), join, exit, years, months (when no dates), reason: 'resignation' | 'retirement'
 * | 'termination' | 'death' | 'disablement', covered (by the Act, default true), fixedTerm, avgSalary (last ten
 * months, for employees not covered), received (gratuity actually paid, for the tax split), ceiling, minYears }.
 */
export function gratuity(o) {
  const c = { ...GRATUITY_DEFAULTS, ...o };
  const s = c.join && c.exit ? serviceOf(c.join, c.exit) : { years: +c.years || 0, months: +c.months || 0, days: +c.days || 0 };
  const extra = s.months > 6 || (s.months === 6 && s.days > 0);
  const completed = s.years + (extra ? 1 : 0);
  const notes = [];
  const exempt = ['death', 'disablement'].includes(c.reason);
  const need = c.fixedTerm ? c.fixedTermYears : c.minYears;
  const eligible = exempt || s.years >= need;
  if (!eligible && s.years === need - 1 && s.months >= 7) notes.push('Some High Courts count four years and about 240 days of work in the fifth year as five years of continuous service. Check this case.');
  if (c.fixedTerm) notes.push(`Fixed-term employee: gratuity after ${c.fixedTermYears} year(s) under the Code on Social Security, 2020. Check that it applies to this employer.`);
  const wage = +c.wage || 0;
  const covered = c.covered !== false;
  const formula = covered ? r2((wage * 15 / 26) * completed) : r2(((+c.avgSalary || wage) / 2) * s.years);
  const payable = eligible ? r2(Math.min(formula, c.ceiling)) : 0;
  if (eligible && formula > c.ceiling) notes.push(`Capped at the ceiling of ₹${c.ceiling.toLocaleString('en-IN')}. An employer may pay more under its own scheme; the excess is taxable.`);
  const received = c.received === undefined || c.received === null || c.received === '' ? payable : +c.received;
  const taxExempt = r2(Math.min(received, covered ? formula : r2(((+c.avgSalary || wage) / 2) * s.years), c.ceiling));
  return { service: s, completed: covered ? completed : s.years, roundedUp: covered && extra, eligible, reason: c.reason || 'resignation', wage, formula, payable,
    received, taxExempt: eligible || received ? taxExempt : 0, taxable: r2(Math.max(0, received - taxExempt)), perYear: r2(wage * 15 / 26), notes };
}

export const BONUS_DEFAULTS = { rate: 8.33, eligibleUpTo: 21000, calcCeiling: 7000, minWage: 0, minDays: 30, minBonus: 100 };

/**
 * emps: [{ name, salary (monthly basic + DA), months (worked in the year, default 12), days (worked, optional) }].
 * o: BONUS_DEFAULTS overrides; rate between 8.33 and 20.
 */
export function bonus(emps, o = {}) {
  const c = { ...BONUS_DEFAULTS, ...o };
  const rate = Math.min(20, Math.max(8.33, +c.rate || 8.33));
  const base = Math.max(+c.calcCeiling || 0, +c.minWage || 0);
  const rows = emps.map((e) => {
    const salary = +e.salary || 0, months = e.months === undefined || e.months === null || e.months === '' ? 12 : +e.months;
    const days = e.days === undefined || e.days === null || e.days === '' ? months * 26 : +e.days;
    const eligible = salary <= c.eligibleUpTo && days >= c.minDays;
    const monthly = Math.min(salary, base);
    let amt = eligible ? r2(monthly * months * rate / 100) : 0;
    if (eligible && amt < c.minBonus && months >= 12) amt = c.minBonus;
    return { ...e, salary, months, days, eligible, reason: eligible ? '' : salary > c.eligibleUpTo ? `salary over ₹${c.eligibleUpTo.toLocaleString('en-IN')}` : `worked under ${c.minDays} days`, base: monthly, bonus: Math.round(amt) };
  });
  return { rate, base, rows, total: rows.reduce((s, x) => s + x.bonus, 0), eligible: rows.filter((x) => x.eligible).length };
}

export function bonusSheets(res) {
  return [{ name: 'Bonus', rows: [['Employee', 'Monthly basic + DA', 'Months', 'Eligible', 'Why not', 'Monthly salary for bonus', `Bonus at ${res.rate}%`],
    ...res.rows.map((x) => [x.name, x.salary, x.months, x.eligible ? 'Yes' : 'No', x.reason, x.base, x.bonus]), ['Total', '', '', res.eligible, '', '', res.total], [],
    ['Check the limits and the minimum wage notified for your state and industry. Bonus is due within eight months of the year end. An aid, not advice.']] }];
}
