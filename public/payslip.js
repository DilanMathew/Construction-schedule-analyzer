// Payslips from the payroll sheet: earnings (basic, DA, HRA, other allowances), deductions (PF, ESI,
// professional tax, TDS, recoveries) and net pay in words, worked out by the payroll engine. Pure functions.
import { parseAmount, r2 } from './recon.js';
import { detectBy } from './cols.js';
import { PAY_EMP_FIELDS, PAYROLL_PATTERNS, employeesFromRows, runPayroll } from './payroll.js';

export const SLIP_FIELDS = [...PAY_EMP_FIELDS, ['hra', 'HRA'], ['allow', 'Other allowances'], ['designation', 'Designation'], ['dept', 'Department'], ['pan', 'PAN'], ['bank', 'Bank account'], ['doj', 'Date of joining'], ['days', 'Days paid']];
const EXTRA = {
  hra: [[/^(hra|h\.r\.a\.|house rent allowance)$/, 10], [/house rent/, 9]],
  allow: [[/^(other allowances?|special allowance|allowances?|conveyance|other earnings)$/, 10], [/allowance/, 5]],
  designation: [[/designation|^role$|^title$|position/, 9]], dept: [[/department|^dept$|division/, 9]],
  pan: [[/^pan( no| number)?$/, 10]], bank: [[/bank (a\/?c|account)|account (no|number)|^a\/?c no/, 9]],
  doj: [[/date of joining|^doj$|joining date/, 10]], days: [[/days (paid|worked|present)|paid days|payable days|working days/, 9]],
};
export const detectSlips = (rows) => detectBy(rows, SLIP_FIELDS, { ...PAYROLL_PATTERNS, ...EXTRA }, { name: /code|id|no\b/, gross: /net/, pfwages: /net/, allow: /dearness|house rent|hra/, da: /other|special|house/ });

export function slipsFromRows(rows, det) {
  const emps = employeesFromRows(rows, det);
  const get = (r, f) => (f in det.map ? r[det.map[f]] : undefined);
  for (const e of emps) {
    const r = rows[e.row - 1] || [];
    e.hra = parseAmount(get(r, 'hra')); e.allow = parseAmount(get(r, 'allow'));
    for (const f of ['designation', 'dept', 'pan', 'bank', 'doj']) e[f] = String(get(r, f) ?? '').trim();
    e.days = parseAmount(get(r, 'days'));
  }
  return emps;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const three = (n) => `${n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ' ' : ''}` : ''}${n % 100 ? two(n % 100) : ''}`;
/** Rupees in words, Indian style: 1,23,45,678 -> One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight. */
export function inWords(amount) {
  let n = Math.round(Math.abs(+amount || 0));
  if (!n) return 'Zero';
  const parts = [];
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lk = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) parts.push(`${cr >= 100 ? inWords(cr) : two(cr)} Crore`);
  if (lk) parts.push(`${two(lk)} Lakh`);
  if (th) parts.push(`${two(th)} Thousand`);
  if (n) parts.push(three(n));
  return parts.join(' ');
}

/** One payslip per employee. o: payroll options plus { monthDays }. */
export function buildSlips(emps, o = {}) {
  const res = runPayroll(emps, o);
  const slips = res.rows.map((r) => {
    const earn = [];
    const named = (r.basic || 0) + (r.da || 0) + (r.hra || 0) + (r.allow || 0);
    if (r.basic) earn.push(['Basic', r.basic]);
    if (r.da) earn.push(['Dearness allowance', r.da]);
    if (r.hra) earn.push(['House rent allowance', r.hra]);
    if (r.allow) earn.push(['Other allowances', r.allow]);
    const rest = r2(r.gross - named);
    if (Math.abs(rest) >= 1) earn.push([named ? (rest > 0 ? 'Other earnings' : 'Less: loss of pay') : 'Gross salary', rest]);
    const ded = [];
    if (r.ee) ded.push(['Provident fund (employee)', r.ee]);
    if (r.esiEE) ded.push(['ESI (employee)', r.esiEE]);
    if (r.pt) ded.push(['Professional tax', r.pt]);
    if (r.tds) ded.push(['Income tax (TDS)', r.tds]);
    if (r.other) ded.push(['Advance / other recovery', r.other]);
    const employer = [['PF (employer: EPF + EPS)', r2(r.eps + r.erDiff)], ['EDLI', r.edli], ['ESI (employer)', r.esiER]].filter(([, v]) => v);
    const days = r.days ?? (o.monthDays ? o.monthDays - (r.ncp || 0) : null);
    return { name: r.name, code: r.code, uan: r.uan, ip: r.ip, designation: r.designation || '', dept: r.dept || '', pan: r.pan || '', bank: r.bank ? `XXXX${String(r.bank).replace(/\D/g, '').slice(-4)}` : '', doj: r.doj || '',
      days, ncp: r.ncp || 0, earn, ded, employer, gross: r.gross, deductions: r.deductions, net: r.net, words: `Rupees ${inWords(r.net)} only`, ctc: r.cost, notes: r.notes };
  });
  return { slips, totals: res.totals };
}

export function slipSheets(res, { month = '' } = {}) {
  return [{ name: 'Payslips', rows: [['Employee', 'Code', 'Designation', 'Days paid', 'Gross', 'Deductions', 'Net pay', 'Net pay in words', 'Cost to employer'],
    ...res.slips.map((s) => [s.name, s.code, s.designation, s.days ?? '', s.gross, s.deductions, s.net, s.words, s.ctc]), [], [`Payslips for ${month || 'the month'}`]] }];
}
