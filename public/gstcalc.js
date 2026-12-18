// GST late fee and interest calculators. Pure functions, no DOM.
// Late fee: section 47 CGST Act with the caps of Notifications 19/2021-CT (GSTR-3B) and 20/2021-CT (GSTR-1),
// which apply from the June 2021 tax period. Interest: section 50(1) on tax paid late in cash, and
// rule 88B / section 50(3) on ITC wrongly availed and utilised, both at 18% a year.
import { parseDate } from './recon.js';

// Total late fee caps (CGST + SGST together), by aggregate annual turnover of the previous year.
export const LATE_FEE_CAPS = { nil: 500, upto1_5: 2000, '1_5to5': 5000, above5: 10000 };
export const AATO_LABELS = { upto1_5: 'Up to ₹1.5 crore', '1_5to5': '₹1.5 crore to ₹5 crore', above5: 'Above ₹5 crore' };

/** Whole days from date a to date b (b later), 0 if b is not after a. Dates in any format parseDate reads. */
export function daysLate(due, done) {
  const a = parseDate(due), b = parseDate(done);
  if (!a || !b) return null;
  return Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 864e5));
}

/** Late fee for GSTR-3B or GSTR-1: ₹50 a day (₹20 for a nil return), capped by turnover. */
export function lateFee({ dueDate, filedDate, nil = false, aato = 'upto1_5' }) {
  const days = daysLate(dueDate, filedDate);
  if (days === null) return null;
  const perDay = nil ? 20 : 50;
  const cap = nil ? LATE_FEE_CAPS.nil : LATE_FEE_CAPS[aato] ?? LATE_FEE_CAPS.upto1_5;
  const fee = Math.min(days * perDay, cap);
  return { days, perDay, cap, fee, cgst: fee / 2, sgst: fee / 2, capped: days * perDay > cap };
}

/** Simple interest at `rate`% a year for each day after the due date until payment. */
export function gstInterest({ amount, dueDate, paidDate, rate = 18 }) {
  const days = daysLate(dueDate, paidDate);
  const amt = +amount || 0;
  if (days === null) return null;
  const interest = Math.round(((amt * rate) / 100) * (days / 365) * 100) / 100;
  return { days, rate, amount: amt, interest };
}

/** Default due date for a monthly GSTR-3B: the 20th of the month after the tax period ('2026-11' -> '2026-12-20'). */
export function due3b(period) {
  const m = String(period).match(/^(\d{4})-(\d{2})$/);
  if (!m) return null;
  const y = +m[1], mo = +m[2];
  return mo === 12 ? `${y + 1}-01-20` : `${y}-${String(mo + 1).padStart(2, '0')}-20`;
}
/** Default due date for GSTR-1 (monthly): the 11th of the following month. */
export function due1(period) {
  const d = due3b(period);
  return d ? `${d.slice(0, 8)}11` : null;
}
