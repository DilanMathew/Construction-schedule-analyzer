// Loan EMI and amortisation schedule (reducing balance, monthly rests), part-prepayments that cut the tenure or
// the EMI, principal and interest by financial year, and the true rate behind a flat-rate quote. Pure functions.
import { r2 } from './recon.js';

/** EMI for principal p, annual rate % and n months. */
export function emiOf(p, rate, n) {
  if (!(p > 0) || !(n > 0)) return 0;
  const i = rate / 1200;
  if (!i) return r2(p / n);
  const f = Math.pow(1 + i, n);
  return r2((p * i * f) / (f - 1));
}

const addMonths = (iso, k) => {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + k, d = +iso.slice(8, 10);
  const Y = y + Math.floor(m / 12), M = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate();
  return `${Y}-${String(M + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};
const fyOf = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };

/**
 * p: principal, rate: annual %, n: months, first: date of the first EMI (ISO). prepay: [{ month (1-based EMI
 * number after which it is paid), amount }]. mode: 'tenure' (EMI stays, loan ends sooner) or 'emi' (tenure stays,
 * EMI falls). Returns { emi, rows, fy, totals }.
 */
export function schedule({ p, rate, n, first, prepay = [], mode = 'tenure' }) {
  const i = rate / 1200;
  let emi = emiOf(p, rate, n), bal = p;
  const pre = new Map();
  for (const x of prepay) if (x && x.month > 0 && x.amount > 0) pre.set(Math.round(x.month), r2((pre.get(Math.round(x.month)) || 0) + +x.amount));
  const rows = [];
  for (let k = 1; bal > 0.005 && k <= 1200; k++) {
    const interest = r2(bal * i);
    let principal = r2(emi - interest);
    if (principal <= 0 && i) throw new Error('The EMI does not cover the interest: check the rate and tenure.');
    let pay = emi;
    if (principal >= bal || k >= n) { principal = r2(bal); pay = r2(principal + interest); }
    bal = r2(bal - principal);
    let extra = 0;
    if (pre.has(k) && bal > 0) {
      extra = Math.min(pre.get(k), bal); bal = r2(bal - extra);
      if (mode === 'emi' && bal > 0) emi = emiOf(bal, rate, Math.max(1, n - k));
    }
    rows.push({ k, date: first ? addMonths(first, k - 1) : '', opening: r2(bal + principal + extra), emi: pay, interest, principal, prepaid: r2(extra), closing: bal });
  }
  const fy = new Map();
  for (const r of rows) {
    const key = r.date ? fyOf(r.date) : `Year ${Math.ceil(r.k / 12)}`;
    if (!fy.has(key)) fy.set(key, { fy: key, interest: 0, principal: 0, prepaid: 0, paid: 0, closing: 0 });
    const g = fy.get(key); g.interest = r2(g.interest + r.interest); g.principal = r2(g.principal + r.principal); g.prepaid = r2(g.prepaid + r.prepaid); g.paid = r2(g.paid + r.emi + r.prepaid); g.closing = r.closing;
  }
  const T = (k) => r2(rows.reduce((a, r) => a + r[k], 0));
  const base = prepay.length ? schedule({ p, rate, n, first, prepay: [], mode }) : null;
  return { emi: emiOf(p, rate, n), rows, fy: [...fy.values()],
    totals: { interest: T('interest'), principal: T('principal'), prepaid: T('prepaid'), paid: r2(T('emi') + T('prepaid')), months: rows.length,
      interestSaved: base ? r2(base.totals.interest - T('interest')) : 0, monthsSaved: base ? base.totals.months - rows.length : 0, lastEmi: rows.length ? rows[rows.length - 1].emi : 0, lastDate: rows.length ? rows[rows.length - 1].date : '' } };
}

/** The reducing-balance rate (annual %) that a flat-rate quote works out to: flat % a year on the full principal for n months. */
export function flatToEffective(flat, n) {
  const p = 100000;
  const emi = (p + (p * flat * n) / 1200) / n;
  let lo = 0, hi = 200;
  for (let k = 0; k < 100; k++) { const mid = (lo + hi) / 2; if (emiOf(p, mid, n) > emi) hi = mid; else lo = mid; }
  return { emi: r2(emi), rate: Math.round(((lo + hi) / 2) * 100) / 100 };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function emiSheets(res, { p, rate, n }) {
  return [
    { name: 'Summary', rows: [['Loan amount', p], ['Interest rate % a year', rate], ['Tenure (months)', n], ['EMI', res.emi], ['Total interest', res.totals.interest], ['Total paid', res.totals.paid],
      ['Months taken', res.totals.months], ['Last EMI', res.totals.lastEmi], ['Last EMI date', d(res.totals.lastDate)], ['Interest saved by prepayment', res.totals.interestSaved], ['Months saved', res.totals.monthsSaved], [],
      ['Reducing balance with monthly rests. Your lender\'s schedule may differ by a few rupees (rounding, broken-period interest, the day count).']] },
    { name: 'Schedule', rows: [['No.', 'Date', 'Opening balance', 'EMI', 'Interest', 'Principal', 'Prepayment', 'Closing balance'], ...res.rows.map((r) => [r.k, d(r.date), r.opening, r.emi, r.interest, r.principal, r.prepaid, r.closing])] },
    { name: 'By financial year', rows: [['Financial year', 'Interest', 'Principal (EMIs)', 'Prepaid', 'Paid in all', 'Balance at year end'], ...res.fy.map((g) => [g.fy, g.interest, g.principal, g.prepaid, g.paid, g.closing])] },
  ];
}
