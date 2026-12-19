// Salary TDS (section 192 of the 1961 Act; section 392 of the Income-tax Act, 2025 from 1 April 2026): each
// employee's tax for the year under the new regime (the default) and the old regime, the cheaper of the two, and
// the TDS to deduct each month for the rest of the year. Slabs and limits as set for FY 2025-26, which Budget 2026
// left unchanged for tax year 2026-27. Pure functions, no DOM.
import { parseAmount, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const NEW_SLABS = [[400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [Infinity, 30]];
export const oldSlabs = (age = 0) => [[age >= 80 ? 500000 : age >= 60 ? 300000 : 250000, 0], [500000, 5], [1000000, 20], [Infinity, 30]];
export const LIMITS = { stdNew: 75000, stdOld: 50000, c80: 150000, nps1b: 50000, homeLoan: 200000, pt: 2500, rebateNew: [1200000, 60000], rebateOld: [500000, 12500], empNpsNew: 14, empNpsOld: 10 };
const round10 = (n) => Math.round(n / 10) * 10;

export function slabTax(income, slabs) {
  let tax = 0, lo = 0;
  for (const [hi, rate] of slabs) { if (income > lo) tax += (Math.min(income, hi) - lo) * rate / 100; lo = hi; }
  return tax;
}

/** Surcharge with marginal relief: tax plus surcharge never exceeds the tax at the threshold plus the income above it. */
export function withSurcharge(income, tax, slabs, isNew) {
  const steps = [[50000000, isNew ? 25 : 37], [20000000, 25], [10000000, 15], [5000000, 10]];
  for (const [th, rate] of steps) {
    if (income <= th) continue;
    const full = tax * (1 + rate / 100);
    const prev = steps.find(([t]) => t < th);
    const atTh = slabTax(th, slabs) * (1 + (prev ? prev[1] : 0) / 100);
    return { surcharge: r2(Math.min(full, atTh + (income - th)) - tax), rate };
  }
  return { surcharge: 0, rate: 0 };
}

/** Tax for one regime. e: { gross, basic, hra, rent, metro, age, c80, d80, nps1b, homeLoan, otherDed, empNps, pt }. */
export function regimeTax(e, isNew) {
  const L = LIMITS;
  const lines = [];
  const add = (label, v) => { if (v) lines.push([label, r2(v)]); return v; };
  let income = e.gross;
  const std = add('Standard deduction', Math.min(isNew ? L.stdNew : L.stdOld, e.gross));
  income -= std;
  if (!isNew) {
    const hraEx = e.hra && e.rent ? Math.max(0, Math.min(e.hra, e.rent - 0.1 * e.basic, (e.metro ? 0.5 : 0.4) * e.basic)) : 0;
    income -= add('HRA exemption (s.10(13A))', hraEx);
    income -= add('Professional tax (s.16(iii))', Math.min(e.pt || 0, L.pt));
    income -= add('Home loan interest (s.24(b))', Math.min(e.homeLoan || 0, L.homeLoan));
  }
  const npsCap = (isNew ? L.empNpsNew : L.empNpsOld) / 100 * (e.basic || e.gross);
  income -= add('Employer NPS (s.80CCD(2))', Math.min(e.empNps || 0, npsCap));
  if (!isNew) {
    income -= add('Section 80C', Math.min(e.c80 || 0, L.c80));
    income -= add('Section 80D', e.d80 || 0);
    income -= add('Section 80CCD(1B)', Math.min(e.nps1b || 0, L.nps1b));
    income -= add('Other deductions (80E, 80G, 80TTA ...)', e.otherDed || 0);
  }
  income = Math.max(0, round10(income));
  const slabs = isNew ? NEW_SLABS : oldSlabs(e.age);
  let tax = slabTax(income, slabs);
  const [rebLimit, rebMax] = isNew ? L.rebateNew : L.rebateOld;
  let rebate = 0;
  if (income <= rebLimit) rebate = Math.min(tax, rebMax);
  else if (isNew && tax > income - rebLimit) rebate = tax - (income - rebLimit); // marginal relief just above ₹12 lakh
  tax -= rebate;
  const { surcharge } = withSurcharge(income, tax, slabs, isNew);
  const cess = (tax + surcharge) * 0.04;
  const total = round10(tax + surcharge + cess);
  return { income, slab: r2(slabTax(income, slabs)), rebate: r2(rebate), surcharge: r2(surcharge), cess: r2(cess), total, lines };
}

export const SAL_FIELDS = [['employee', 'Employee', true], ['pan', 'PAN'], ['regime', 'Regime (new / old)'], ['age', 'Age'], ['gross', 'Gross salary', true], ['basic', 'Basic + DA'], ['hra', 'HRA received'],
  ['rent', 'Rent paid'], ['metro', 'Metro city (Y/N)'], ['c80', '80C'], ['d80', '80D'], ['nps1b', '80CCD(1B)'], ['homeLoan', 'Home loan interest'], ['otherDed', 'Other deductions'], ['empNps', 'Employer NPS'], ['pt', 'Professional tax'], ['tdsSoFar', 'TDS deducted so far']];
const PATTERNS = {
  employee: [[/^(employee|employee name|name|emp name|staff name)$/, 10], [/employee|name/, 6]],
  pan: [[/^(pan|pan no|pan number)$/, 10], [/\bpan\b/, 8]],
  regime: [[/^(regime|tax regime|opted regime|option)$/, 10], [/regime/, 9]],
  age: [[/^(age|age years)$/, 10]],
  gross: [[/^(gross|gross salary|annual gross|gross annual salary|ctc gross|total earnings|gross pay)$/, 10], [/gross/, 8]],
  basic: [[/^(basic|basic da|basic \+ da|basic salary|basic and da)$/, 10], [/basic/, 8]],
  hra: [[/^(hra|hra received|house rent allowance)$/, 10], [/\bhra\b|house rent allow/, 8]],
  rent: [[/^(rent|rent paid|annual rent|rent paid annual)$/, 10], [/rent paid/, 9]],
  metro: [[/^(metro|metro city|metro y n|city type)$/, 10], [/metro/, 8]],
  c80: [[/^(80c|sec 80c|section 80c|80 c)$/, 10], [/80c\b|80 c\b/, 8]],
  d80: [[/^(80d|sec 80d|section 80d|medical insurance)$/, 10], [/80d\b/, 8]],
  nps1b: [[/^(80ccd 1b|80ccd1b|nps 1b|own nps)$/, 10], [/1b/, 7]],
  homeLoan: [[/^(home loan interest|housing loan interest|24b|sec 24 b|interest on housing loan)$/, 10], [/home loan|housing loan|24 ?b/, 8]],
  otherDed: [[/^(other deductions|other chapter vi a|80e|80g|other via)$/, 9], [/other ded/, 7]],
  empNps: [[/^(employer nps|80ccd 2|80ccd2|employer contribution nps|nps employer)$/, 10], [/employer nps|80ccd ?2/, 9]],
  pt: [[/^(pt|professional tax|prof tax|p tax)$/, 10], [/professional tax/, 9]],
  tdsSoFar: [[/^(tds so far|tds deducted|tds till date|tax deducted so far|tds ytd)$/, 10], [/tds/, 7]],
};
export const detectSalary = (rows) => detectBy(rows, SAL_FIELDS, PATTERNS, { employee: /pan|regime/, gross: /basic|hra/, rent: /allow/, empNps: /1b/, nps1b: /employer/ });

export function employeesFromRows(rows, { headerRow, map }, { monthly = false } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const n = (r, f) => Math.abs(parseAmount(get(r, f)) || 0);
  const k = monthly ? 12 : 1;
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const employee = String(get(r, 'employee') ?? '').trim();
    const gross = n(r, 'gross');
    if (!employee || !gross || /^(grand )?total\b/i.test(employee)) continue;
    out.push({ i: out.length, row: i + 1, employee, pan: String(get(r, 'pan') ?? '').toUpperCase().trim(), regime: /old/i.test(String(get(r, 'regime') ?? '')) ? 'old' : 'new',
      age: n(r, 'age'), gross: gross * k, basic: n(r, 'basic') * k, hra: n(r, 'hra') * k, rent: n(r, 'rent') * k, metro: /^(y|yes|metro|1|true)/i.test(String(get(r, 'metro') ?? '').trim()),
      c80: n(r, 'c80'), d80: n(r, 'd80'), nps1b: n(r, 'nps1b'), homeLoan: n(r, 'homeLoan'), otherDed: n(r, 'otherDed'), empNps: n(r, 'empNps') * k, pt: n(r, 'pt') * k, tdsSoFar: n(r, 'tdsSoFar') });
  }
  return out;
}

/** Both regimes for each employee and the monthly TDS for the remaining months. */
export function salaryTds(emps, { monthsLeft = 12 } = {}) {
  const m = Math.max(1, Math.min(12, Math.round(monthsLeft)));
  const list = emps.map((e) => {
    const nw = regimeTax(e, true), od = regimeTax(e, false);
    const chosen = e.regime === 'old' ? od : nw;
    const better = nw.total <= od.total ? 'new' : 'old';
    const remaining = Math.max(0, chosen.total - e.tdsSoFar);
    return { ...e, nw, od, chosen, better, saving: Math.abs(nw.total - od.total), remaining, monthly: Math.ceil(remaining / m) };
  });
  return { list, monthsLeft: m, summary: { employees: list.length, annualTax: list.reduce((a, x) => a + x.chosen.total, 0), monthly: list.reduce((a, x) => a + x.monthly, 0),
    tdsSoFar: r2(list.reduce((a, x) => a + x.tdsSoFar, 0)), couldSave: list.filter((x) => x.better !== x.regime && x.saving > 0).length, saveTotal: list.filter((x) => x.better !== x.regime).reduce((a, x) => a + x.saving, 0) } };
}

export function salaryTdsSheets(res) {
  return [
    { name: 'TDS by employee', rows: [['Employee', 'PAN', 'Regime', 'Gross', 'Taxable (new)', 'Tax (new)', 'Taxable (old)', 'Tax (old)', 'Cheaper', 'Tax for the year', 'TDS so far', 'Remaining', `Monthly TDS (${res.monthsLeft} months)`],
      ...res.list.map((x) => [x.employee, x.pan, x.regime, x.gross, x.nw.income, x.nw.total, x.od.income, x.od.total, x.better, x.chosen.total, x.tdsSoFar, x.remaining, x.monthly])] },
    { name: 'Workings', rows: [['Employee', 'Regime', 'Item', 'Amount'], ...res.list.flatMap((x) => [['new', x.nw], ['old', x.od]].flatMap(([k, t]) => [...t.lines.map(([l, v]) => [x.employee, k, l, v]),
      [x.employee, k, 'Taxable income', t.income], [x.employee, k, 'Tax on slabs', t.slab], [x.employee, k, 'Rebate / marginal relief (s.87A)', t.rebate], [x.employee, k, 'Surcharge', t.surcharge], [x.employee, k, 'Cess 4%', t.cess], [x.employee, k, 'Total tax', t.total]]))] },
  ];
}
