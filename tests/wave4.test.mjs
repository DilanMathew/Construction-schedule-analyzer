// Tests for the fourth wave of apps: GSTR-9 worksheet, TDS vs 26AS, depreciation, financial statements, cash flow
// forecast, EMI, audit checks, payslips, gratuity and bonus, ABC analysis, and MSME interest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../public/readers.js';
import { buildGstr9, gstr9Sheets, gstr9Due } from '../public/gstr9.js';
import { parse26as, reconcileTds, nameScore, detectTds, tdsFromRows } from '../public/tds26as.js';
import { runDepreciation, wdvRate, guessClass, detectAssets, assetsFromRows, depreciationSheets } from '../public/depreciation.js';
import { buildStatements, guessLine, detectTb, tbFromRows, finstatSheets } from '../public/finstat.js';
import { forecast, occurrences, mondayOf } from '../public/cashflow.js';
import { emiOf, schedule, flatToEffective } from '../public/emi.js';
import { detectAudit, entriesFromRows, runAuditChecks } from '../public/auditchecks.js';
import { detectSlips, slipsFromRows, buildSlips, inWords } from '../public/payslip.js';
import { gratuity, serviceOf, bonus } from '../public/gratuity.js';
import { abcAnalysis } from '../public/abc.js';
import { detectStock, movementsFromRows } from '../public/stockval.js';
import { compoundMonthly, msmeInterest } from '../public/msmeinterest.js';

const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const sample = (f) => parseCsv(readFileSync(new URL(`../public/samples/${f}`, import.meta.url), 'utf8'));

const G = '27ZZZCD0001Z1ZM';
const g1 = (fp) => ({ gstin: G, fp,
  b2b: [{ ctin: '29ZZZCB2002Z1ZF', inv: [
    { inum: '1', inv_typ: 'R', rchrg: 'N', itms: [{ num: 1, itm_det: { rt: 18, txval: 1000, camt: 90, samt: 90 } }] },
    { inum: '2', inv_typ: 'SEWOP', rchrg: 'N', itms: [{ num: 1, itm_det: { rt: 0, txval: 500 } }] },
    { inum: '3', inv_typ: 'R', rchrg: 'Y', itms: [{ num: 1, itm_det: { rt: 18, txval: 200, iamt: 36 } }] }] }],
  b2cs: [{ txval: 300, iamt: 54 }],
  exp: [{ exp_typ: 'WPAY', inv: [{ inum: 'E1', itms: [{ txval: 400, iamt: 72 }] }] }, { exp_typ: 'WOPAY', inv: [{ inum: 'E2', itms: [{ txval: 600 }] }] }],
  cdnr: [{ ctin: '29ZZZCB2002Z1ZF', nt: [{ ntty: 'C', nt_num: 'C1', itms: [{ num: 1, itm_det: { txval: 100, camt: 9, samt: 9 } }] }] }],
  at: [{ itms: [{ ad_amt: 50, iamt: 9 }] }], txpd: [{ itms: [{ ad_amt: 20, iamt: 3.6 }] }],
  nil: { inv: [{ sply_ty: 'INTRB2B', expt_amt: 70, nil_amt: 30, ngsup_amt: 10 }] } });
const g3 = (p) => ({ gstin: G, ret_period: p,
  sup_details: { osup_det: { txval: 1230, iamt: 59.4, camt: 81, samt: 81 }, osup_zero: { txval: 1500, iamt: 72 }, osup_nil_exmp: { txval: 300 }, isup_rev: { txval: 1000, camt: 25, samt: 25 }, osup_nongst: { txval: 10 } },
  itc_elg: { itc_avl: [{ ty: 'IMPG', iamt: 100 }, { ty: 'IMPS' }, { ty: 'ISRC', camt: 25, samt: 25 }, { ty: 'ISD' }, { ty: 'OTH', iamt: 10, camt: 20, samt: 20 }], itc_rev: [{ ty: 'RUL', camt: 2, samt: 2 }, { ty: 'OTH' }] } });
const g2 = (p) => ({ data: { gstin: G, rtnprd: p, docdata: { b2b: [{ ctin: '29ZZZCB2002Z1ZF', trdnm: 'Demo', inv: [{ inum: 'S1', typ: 'R', dt: '05-04-2025', val: 60, txval: 10, igst: 10, cgst: 20, sgst: 20, cess: 0, itcavl: 'Y', rev: 'N' }] }] } } });

test('GSTR-9 tables 4 to 9 come from GSTR-1, GSTR-3B and GSTR-2B', () => {
  const files = [{ name: 'g1.json', json: g1('042025') }, { name: 'g3.json', json: g3('042025') }, { name: 'g2.json', json: g2('042025') }, { name: 'old.json', json: g1('032025') }];
  const r = buildGstr9(files, { fy: '2025-26', overrides: { '8C': { cgst: 5 }, '8G': { igst: 100 } } });
  const v = (k) => r.rows.find((x) => x.key === k && x.kind !== 'head').val;
  assert.deepEqual(v('4A'), { txval: 300, igst: 54, cgst: 0, sgst: 0, cess: 0 });
  assert.equal(v('4B').cgst, 90);
  assert.equal(v('4C').igst, 72);
  assert.equal(v('4F').txval, 30); near(v('4F').igst, 5.4);
  assert.equal(v('4G').cgst, 25);
  assert.equal(v('4I').txval, 100);
  assert.equal(v('4N').txval, 2630); near(v('4N').igst, 131.4); assert.equal(v('4N').cgst, 106);
  assert.equal(v('5A').txval, 600); assert.equal(v('5B').txval, 500); assert.equal(v('5C').txval, 200); assert.equal(v('5C').igst, 0);
  assert.equal(v('5D').txval, 70); assert.equal(v('5E').txval, 30); assert.equal(v('5F').txval, 10);
  assert.equal(v('5N').txval, 3040);
  assert.equal(v('6A').igst, 110); assert.equal(v('6B').cgst, 20); assert.equal(v('6C').sgst, 25); assert.equal(v('6E').igst, 100);
  assert.equal(v('6J').igst + v('6J').cgst + v('6J').sgst, 0);
  assert.equal(v('7J').cgst, 43);
  assert.equal(v('8A').cgst, 20); assert.equal(v('8D').cgst, -5); assert.equal(v('8I').igst, 0);
  near(v('9').igst, 131.4); assert.equal(v('9').cgst, 106);
  assert.equal(r.checks[0].tone, 'pass'); // output tax agrees
  assert.equal(r.checks[1].tone, 'pass'); // turnover agrees
  assert.equal(r.checks[2].tone, 'fail'); // 8D negative: claimed more than 2B with 8C
  assert.ok(r.warnings.some((w) => /outside FY 2025-26/.test(w)));
  assert.equal(r.missing.gstr1.length, 11);
  assert.equal(gstr9Due('2025-26'), '2026-12-31');
  assert.equal(gstr9Sheets(r).length, 4);
  // the year is guessed from the files when not given
  assert.equal(buildGstr9(files.slice(0, 3)).fy, '2025-26');
});

test('Form 26AS text is read deductor by deductor and reconciled with the books', () => {
  const rows = [
    ['File Creation Date', 'Permanent Account Number (PAN)', 'Current Status of PAN', 'Financial Year', 'Assessment Year'],
    ['01-06-2026', 'ZZZPZ9999Z', 'Active', '2025-2026', '2026-2027'],
    ['PART-I - Details of Tax Deducted at Source'],
    ['Sr. No.', 'Name of Deductor', 'TAN of Deductor', '', '', '', '', 'Total Amount Paid / Credited(Rs.)', 'Total Tax Deducted(Rs.)', 'Total TDS Deposited(Rs.)'],
    ['1', 'DEMO CLIENT ONE PRIVATE LIMITED', 'ZZZA99991A', '', '', '', '', '500000.00', '50000.00', '50000.00'],
    ['', 'Sr. No.', 'Section', 'Transaction Date', 'Status of Booking', 'Date of Booking', 'Remarks', 'Amount Paid / Credited(Rs.)', 'Tax Deducted(Rs.)', 'TDS Deposited(Rs.)'],
    ['', '1', '194J', '31-Mar-2026', 'F', '15-May-2026', '-', '500000.00', '50000.00', '50000.00'],
    ['2', 'DEMO CLIENT TWO LLP', 'ZZZB99992B', '', '', '', '', '200000.00', '4000.00', '4000.00'],
    ['', '1', '194C', '15-Jan-2026', 'U', '', '', '200000.00', '4000.00', '4000.00'],
    ['3', 'DEMO EXTRA CO', 'ZZZC99993C', '', '', '', '', '10000.00', '1000.00', '1000.00'],
    ['PART-VI - Details of Tax Collected at Source'],
    ['1', 'DEMO SELLER LTD', 'ZZZD99994D', '', '', '', '', '1000000.00', '1000.00', '1000.00'],
    ['PART-VIII - Details of Tax Deducted at Source for 194IA/194IB/194M/194S (For Deductor)'],
    ['1', 'SOMEONE', 'ZZZE99995E', '', '', '', '', '5000000.00', '50000.00', '50000.00'],
  ];
  const f = parse26as(rows);
  assert.equal(f.pan, 'ZZZPZ9999Z');
  assert.equal(f.deductors.length, 4); // Part VIII is skipped
  assert.equal(f.deductors[0].txns[0].section, '194J');
  assert.equal(f.deductors[3].kind, 'TCS');
  assert.equal(f.skipped.VIII, 1);
  assert.equal(parse26as([['Name', 'TAN', 'TDS'], ['A', 'ZZZA99991A', '10']]), null); // a plain table is not 26AS text
  const books = [{ name: 'Demo Client One Pvt Ltd', tan: '', amount: 500000, tds: 50000 }, { name: 'Demo Client Two LLP', tan: 'ZZZB99992B', amount: 300000, tds: 6000 }, { name: 'Demo Missing Ltd', tan: '', amount: 25000, tds: 2500 }];
  const r = reconcileTds(books, f.deductors);
  const by = (n) => r.rows.find((x) => x.name.toLowerCase().includes(n));
  assert.equal(by('client one').status, 'matched');
  assert.equal(by('client two').status, 'short'); assert.equal(by('client two').diff, -2000); assert.equal(by('client two').pending, 1);
  assert.equal(by('missing').status, 'missing');
  assert.equal(by('extra').status, 'extra');
  assert.equal(by('seller').kind, 'TCS');
  assert.equal(r.summary.atRisk, 4500);
  assert.ok(nameScore('Demo Client One Pvt Ltd', 'DEMO CLIENT ONE PRIVATE LIMITED') === 1);
  // a books ledger read from a sheet
  const sheet = [['Party', 'TAN', 'Income', 'TDS'], ['Demo Client One Pvt Ltd', 'zzza99991a', '5,00,000', '50,000'], ['Total', '', '', '50000']];
  const det = detectTds(sheet);
  assert.ok(det.ok);
  const es = tdsFromRows(sheet, det);
  assert.equal(es.length, 1); assert.equal(es[0].tan, 'ZZZA99991A'); assert.equal(es[0].tds, 50000);
});

test('depreciation follows Schedule II and the income-tax block rules', () => {
  near(wdvRate(3) * 100, 63.16, 0.01); near(wdvRate(15) * 100, 18.10, 0.01);
  assert.equal(guessClass('Dell laptop'), 'computer'); assert.equal(guessClass('Office chairs'), 'furniture'); assert.equal(guessClass('Maruti car'), 'car');
  const assets = [
    { asset: 'Laptop', cls: 'computer', date: '2025-04-01', cost: 90000, life: null, accdep: null, saleDate: null, saleValue: 0 },
    { asset: 'CNC machine', cls: 'plant', date: '2026-10-10', cost: 1500000, life: null, accdep: null, saleDate: null, saleValue: 0 },
    { asset: 'Old car', cls: 'car', date: '2020-06-15', cost: 800000, life: null, accdep: null, saleDate: '2026-09-30', saleValue: 300000 },
  ];
  const r = runDepreciation(assets.map((a) => ({ ...a })), { fy: '2026-27', method: 'slm', itOpening: { 15: 400000 } });
  const a = (n) => r.rows.find((x) => x.asset === n);
  assert.equal(a('Laptop').openAcc, 28500); assert.equal(a('Laptop').dep, 28500); assert.equal(a('Laptop').closeNbv, 33000);
  near(a('CNC machine').dep, 45027.40, 0.02); assert.equal(a('CNC machine').add, 1500000);
  near(a('Old car').openAcc, 550479.45, 0.02); near(a('Old car').dep, 47630.14, 0.02); near(a('Old car').gain, 98109.59, 0.05);
  assert.equal(a('Old car').closeGross, 0); assert.equal(a('Old car').del, 800000);
  const b15 = r.it.blocks.find((b) => b.rate === 15), b40 = r.it.blocks.find((b) => b.rate === 40);
  assert.equal(b15.addsHalf, 1500000); assert.equal(b15.sales, 300000); assert.equal(b15.dep, 127500); assert.equal(b15.closing, 1472500);
  assert.equal(b40.opening, 54000); assert.equal(b40.dep, 21600); // worked out from the register: 90,000 less 40% in 2025-26
  // a block that ends up negative gives a short-term capital gain
  const g = runDepreciation([{ asset: 'Van', cls: 'car', date: '2024-05-01', cost: 100000, life: null, accdep: null, saleDate: '2026-06-01', saleValue: 150000 }], { fy: '2026-27' });
  assert.ok(g.it.blocks[0].stcg > 0);
  // WDV method
  const w = runDepreciation([{ asset: 'PC', cls: 'computer', date: '2026-04-01', cost: 100000, life: null, accdep: null, saleDate: null, saleValue: 0 }], { fy: '2026-27', method: 'wdv' });
  near(w.rows[0].dep, 63159.66, 1);
  // a register read from a sheet
  const sheet = [['Asset', 'Category', 'Date put to use', 'Cost', 'Sale date', 'Sale value'], ['Godrej almirah', 'Furniture', '01-07-2025', '25,000', '', '']];
  const det = detectAssets(sheet);
  assert.ok(det.ok);
  assert.equal(assetsFromRows(sheet, det)[0].cls, 'furniture');
  assert.equal(depreciationSheets(r).length, 4);
});

test('a trial balance becomes a balanced Schedule III balance sheet and P&L', () => {
  const tb = [['Capital', 'Capital Account', -382000], ['Term loan SBI', 'Loans (Liability)', -300000], ['Demo Supplier', 'Sundry Creditors', -150000], ['Output CGST', 'Duties & Taxes', -20000],
    ['Plant', 'Fixed Assets', 600000], ['Accumulated depreciation', 'Fixed Assets', -100000], ['Demo Customer', 'Sundry Debtors', 250000], ['HDFC Bank', 'Bank Accounts', 80000], ['Cash', 'Cash-in-Hand', 20000],
    ['Opening Stock', '', 100000], ['Sales', 'Sales Accounts', -1500000], ['Interest received', 'Indirect Incomes', -10000], ['Purchases', 'Purchase Accounts', 900000],
    ['Salary', 'Indirect Expenses', 300000], ['Rent', 'Indirect Expenses', 120000], ['Depreciation', 'Indirect Expenses', 60000], ['Interest on term loan', 'Indirect Expenses', 30000], ['Bank charges', 'Indirect Expenses', 2000]]
    .map(([name, group, balance]) => ({ name, group, balance }));
  const r = buildStatements(tb, { closingStock: 150000 });
  assert.equal(r.pl.totalIncome, 1510000);
  assert.equal(r.pl.exp.stockChange, -50000);
  assert.equal(r.pl.exp.employee, 300000); assert.equal(r.pl.exp.finance, 30000); assert.equal(r.pl.exp.otherExp, 122000);
  assert.equal(r.pl.pbt, 148000);
  assert.equal(r.el.reserves, 148000); assert.equal(r.as.ppe, 500000); assert.equal(r.as.cash, 100000); assert.equal(r.as.inventory, 150000);
  assert.equal(r.totalA, 1000000); assert.equal(r.totalEl, 1000000); assert.equal(r.unbalanced, 0);
  assert.deepEqual(r.warnings, []);
  // a mapping override moves a ledger and the statements still balance
  const m = buildStatements(tb, { closingStock: 150000, map: { 'Term loan SBI': 'stBorrow' } });
  assert.equal(m.el.stBorrow, 300000); assert.equal(m.unbalanced, 0);
  assert.equal(guessLine('HDFC Bank CC', 'Bank OCC A/c', -5), 'stBorrow');
  // a trial balance read from a sheet with Dr/Cr columns
  const sheet = [['Particulars', 'Group', 'Debit', 'Credit'], ['Cash', 'Cash-in-Hand', '500', ''], ['Capital', 'Capital Account', '', '500'], ['Grand Total', '', '500', '500']];
  const det = detectTb(sheet);
  assert.ok(det.ok);
  assert.deepEqual(tbFromRows(sheet, det).map((l) => l.balance), [500, -500]);
  assert.equal(finstatSheets(r).length, 5);
});

test('the 13-week cash forecast places bills and recurring items in the right weeks', () => {
  assert.equal(mondayOf('2026-12-18'), '2026-12-14');
  assert.deepEqual(occurrences({ every: 'monthly', day: 31 }, '2026-12-14', '2027-03-14'), ['2026-12-31', '2027-01-31', '2027-02-28']);
  const r = forecast({ start: '2026-12-16', opening: 100000, minimum: 50000,
    receivables: [{ party: 'A', due: '2026-12-20', pending: 50000 }, { party: 'B', due: '2026-11-30', pending: 100000 }, { party: 'C', date: '2026-12-01', pending: 30000 }],
    payables: [{ party: 'S', due: '2026-12-25', pending: 120000 }],
    recurring: [{ label: 'Salaries', kind: 'out', every: 'monthly', day: 1, amount: 60000 }] });
  const w = r.weeks;
  assert.equal(w[0].start, '2026-12-14');
  assert.equal(w[0].inflow, 70000); assert.equal(w[0].closing, 170000);
  assert.equal(w[1].outflow, 120000); assert.equal(w[1].closing, 70000);
  assert.equal(w[2].inflow, 50000); assert.equal(w[2].outflow, 60000);
  assert.equal(w[7].outflow, 60000); assert.equal(w[11].outflow, 60000);
  assert.equal(r.doubtful, 20000);
  assert.equal(r.summary.firstShort, 7);
  assert.equal(r.summary.low.closing, -40000);
  assert.equal(r.summary.closing, -40000);
});

test('EMI, prepayment and the true rate of a flat-rate loan', () => {
  assert.equal(emiOf(1000000, 9, 120), 12667.58);
  assert.equal(emiOf(120000, 0, 12), 10000);
  const s = schedule({ p: 1000000, rate: 9, n: 120, first: '2027-01-05' });
  assert.equal(s.rows.length, 120); assert.equal(s.rows[119].closing, 0); near(s.totals.interest, 520109.1, 1);
  assert.equal(s.fy[0].fy, '2026-27'); assert.equal(s.rows[0].date, '2027-01-05');
  const p = schedule({ p: 1000000, rate: 9, n: 120, first: '2027-01-05', prepay: [{ month: 12, amount: 200000 }] });
  assert.ok(p.totals.months < 120); assert.ok(p.totals.interestSaved > 150000);
  const e = schedule({ p: 1000000, rate: 9, n: 120, first: '2027-01-05', prepay: [{ month: 12, amount: 200000 }], mode: 'emi' });
  assert.equal(e.totals.months, 120); assert.ok(e.rows[12].emi < s.rows[12].emi);
  near(flatToEffective(10, 36).rate, 17.92, 0.05);
});

test('audit checks flag cash limits, duplicates, round sums, Sundays, gaps and negative cash', () => {
  const rows = [['Date', 'Voucher Type', 'Voucher No', 'Particulars', 'Narration', 'Receipt', 'Payment'],
    ['01-04-2026', 'Payment', 'P1', 'Demo Transport', 'freight', '', '8000'],
    ['01-04-2026', 'Payment', 'P2', 'Demo Transport', 'freight', '', '5000'],
    ['02-04-2026', 'Receipt', 'R1', 'Demo Customer', 'sale', '250000', ''],
    ['03-04-2026', 'Receipt', 'R2', 'Demo Director Loan', 'loan received', '50000', ''],
    ['05-04-2026', 'Payment', 'P5', 'Demo Rent', '', '', '100000'],
    ['07-04-2026', 'Payment', 'P6', 'Demo Stationery', 'stationery', '', '1200'],
    ['07-04-2026', 'Payment', 'P7', 'Demo Stationery', 'stationery', '', '1200']];
  const det = detectAudit(rows);
  assert.ok(det.ok);
  const es = entriesFromRows(rows, det, { cashBook: true });
  assert.equal(es.length, 7);
  const r = runAuditChecks(es, { opening: 0 });
  assert.equal(r.counts.cashPay, 2); assert.equal(r.amounts.cashPay, 113000); // transport (two payments in a day) and rent
  assert.equal(r.counts.cashRec, 1);
  assert.equal(r.counts.cashLoan, 1);
  assert.equal(r.counts.duplicate, 1);
  assert.equal(r.counts.round, 3); // 2,50,000, 50,000 and 1,00,000
  assert.equal(r.counts.sunday, 1); // 5 April 2026
  assert.equal(r.counts.noNarration, 1);
  assert.equal(r.counts.gap, 1); assert.match(r.findings.find((f) => f.check === 'gap').detail, /P3, P4/);
  assert.equal(r.counts.negative, 1); // day one with no opening cash
  assert.equal(runAuditChecks(es, { opening: 100000 }).counts.negative, 0);
});

test('payslips use the payroll engine and print net pay in words', () => {
  assert.equal(inWords(123456789), 'Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine');
  assert.equal(inWords(100000), 'One Lakh');
  assert.equal(inWords(68800), 'Sixty Eight Thousand Eight Hundred');
  const rows = sample('sample-payroll.csv');
  const det = detectSlips(rows);
  assert.ok(det.ok); assert.ok('hra' in det.map && 'allow' in det.map && 'da' in det.map);
  const res = buildSlips(slipsFromRows(rows, det), { monthDays: 31 });
  const s = res.slips[0];
  assert.deepEqual(s.earn.map((e) => e[0]), ['Basic', 'House rent allowance', 'Other allowances']);
  assert.equal(s.gross, 75000); assert.equal(s.deductions, 6200); assert.equal(s.net, 68800);
  assert.equal(s.words, 'Rupees Sixty Eight Thousand Eight Hundred only');
  assert.equal(s.days, 31);
});

test('gratuity rounds a part year over six months and applies the ceiling; bonus uses the wage ceilings', () => {
  assert.deepEqual(serviceOf('2019-01-10', '2026-08-20'), { years: 7, months: 7, days: 11, totalDays: 2780 });
  const g = gratuity({ wage: 30000, join: '2019-01-10', exit: '2026-08-20' });
  assert.equal(g.completed, 8); assert.ok(g.roundedUp); near(g.payable, 138461.54, 0.01);
  const short = gratuity({ wage: 30000, years: 4, months: 10, reason: 'resignation' });
  assert.equal(short.eligible, false); assert.equal(short.payable, 0); assert.ok(short.notes.length);
  assert.ok(gratuity({ wage: 30000, years: 4, months: 10, reason: 'death' }).payable > 0);
  assert.equal(gratuity({ wage: 300000, years: 30 }).payable, 2000000);
  const t = gratuity({ wage: 30000, years: 10, received: 250000 });
  near(t.taxExempt, 173076.92, 0.01); near(t.taxable, 76923.08, 0.01);
  const b = bonus([{ name: 'A', salary: 18000 }, { name: 'B', salary: 25000 }, { name: 'C', salary: 6000, months: 6 }]);
  assert.deepEqual(b.rows.map((x) => x.bonus), [6997, 0, 2999]);
  assert.equal(b.rows[1].eligible, false);
  assert.equal(bonus([{ name: 'A', salary: 18000 }], { minWage: 12000 }).rows[0].bonus, 11995);
  assert.equal(bonus([{ name: 'A', salary: 18000 }], { rate: 50 }).rate, 20);
});

test('ABC analysis ranks items by value issued and sets reorder levels', () => {
  const mv = (i, date, item, qty, rate) => ({ i, row: i + 2, date, item, type: '', qty, rate, unit: 'nos', opening: false });
  const moves = [mv(0, '2026-01-01', 'X', 100, 10), mv(1, '2026-01-01', 'Y', 100, 10), mv(2, '2026-01-01', 'Z', 100, 10),
    mv(3, '2026-01-10', 'X', -70, null), mv(4, '2026-01-10', 'Y', -20, null), mv(5, '2026-01-10', 'Z', -10, null)];
  const r = abcAnalysis(moves, { a: 70, b: 20 });
  assert.deepEqual(r.items.map((x) => `${x.item}${x.cls}`), ['XA', 'YB', 'ZC']);
  const x = r.items[0];
  assert.equal(x.daily, 7); assert.equal(x.rol, 154); assert.equal(x.reorder, true); assert.ok(x.orderQty > 0);
  assert.equal(r.summary.periodDays, 10);
  const s = sample('sample-stock.csv');
  const real = abcAnalysis(movementsFromRows(s, detectStock(s)));
  assert.equal(real.classes.reduce((a, c) => a + c.items, 0), real.items.length);
  assert.equal(real.items[0].cls, 'A');
});

test('MSME interest compounds monthly at three times the bank rate', () => {
  assert.equal(compoundMonthly(100000, 18, '2026-01-16', '2026-03-15').interest, 3022.5);
  const r = msmeInterest([{ party: 'Demo Micro', date: '2026-01-01', amount: 100000, paid: '2026-03-15', msme: 'micro' },
    { party: 'Demo Medium', date: '2026-01-01', amount: 50000, msme: 'medium' },
    { party: 'Demo On Time', date: '2026-03-01', amount: 10000, terms: 45, msme: 'small' }], { bankRate: 6, asOf: '2026-03-31' });
  assert.equal(r.rate, 18);
  const m = r.rows.find((x) => x.party === 'Demo Micro');
  assert.equal(m.due, '2026-01-16'); assert.equal(m.late, 58); near(m.interest, 2968.13, 0.01);
  assert.ok(r.rows.find((x) => x.party === 'Demo Medium').skip);
  assert.equal(r.rows.find((x) => x.party === 'Demo On Time').interest, 0);
  assert.equal(r.summary.skipped, 1); assert.equal(r.summary.late, 1);
});
