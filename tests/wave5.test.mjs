// Tests for the fifth wave of apps (for larger companies): ISD distribution, blocked ITC and reverse charge,
// GSTR-9C, e-invoice and e-way bill reconciliation, intercompany reconciliation, consolidation, leases
// (Ind AS 116), expected credit loss, forex revaluation, budget vs actual, and expense claim audit.
// All GSTINs and names are invented (ZZZ...).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCsv } from '../public/readers.js';
import { detectColumns, tableToRecords } from '../public/recon.js';
import { detectIsd, isdInvoicesFromRows, cleanRecipients, targetsOf, distributeIsd, isdSheets } from '../public/isd.js';
import { detectItc, itcRowsFromRows, checkItc, itcSheets } from '../public/itccheck.js';
import { build9c, from9, gstr9cSheets } from '../public/gstr9c.js';
import { detectEinv, einvFromRows, detectEwb, ewbFromRows, reconcileEinv, einvSheets } from '../public/einvrec.js';
import { detectIc, icFromRows, reconcileIc, resolveEntity, icSheets } from '../public/intercompany.js';
import { consolidate, consolidationSheets } from '../public/consolidation.js';
import { leaseSchedule, leaseYear, leasePortfolio, payments, detectLeases, leasesFromRows, leaseSheets } from '../public/leases.js';
import { eclMatrix, lossRates, bucketOf, detectEcl, eclFromRows, eclSheets } from '../public/ecl.js';
import { revalue, detectFx, fxFromRows, typeOf, fxSheets } from '../public/forex.js';
import { monthIndex, readPlan, compareBudget, budgetSheets } from '../public/budget.js';
import { detectExpenses, claimsFromRows, auditClaims, parseOverrides, catOf, expenseSheets } from '../public/expenses.js';

const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const sample = (f) => parseCsv(readFileSync(new URL(`../public/samples/${f}`, import.meta.url), 'utf8'));
const sheetsOk = (sheets) => { assert.ok(sheets.length >= 1); for (const s of sheets) { assert.ok(s.name.length <= 31, s.name); assert.ok(Array.isArray(s.rows)); } };

// ---------- ISD ----------
const RECIPIENTS = cleanRecipients([
  { gstin: '27ZZZAA0001Z2ZA', name: 'ZZZ Pune Plant', turnover: '6,00,000' },
  { gstin: '29ZZZAA0001Z1ZB', name: 'ZZZ Bengaluru Office', turnover: 300000 },
  { gstin: '33ZZZAA0001Z1ZC', name: 'ZZZ Chennai Depot', turnover: 100000 },
  { gstin: 'bad', name: 'Not a GSTIN', turnover: 5 },
]);
test('ISD: recipients are cleaned and targets resolve by GSTIN, state code, state name and name', () => {
  assert.equal(RECIPIENTS.length, 3);
  assert.equal(RECIPIENTS[0].turnover, 600000);
  assert.equal(RECIPIENTS[1].stateName, 'Karnataka');
  assert.equal(targetsOf('all', RECIPIENTS).list.length, 3);
  assert.deepEqual(targetsOf('29ZZZAA0001Z1ZB', RECIPIENTS).list.map((x) => x.state), ['29']);
  assert.deepEqual(targetsOf('27; 33', RECIPIENTS).list.map((x) => x.state), ['27', '33']);
  assert.deepEqual(targetsOf('Karnataka', RECIPIENTS).list.map((x) => x.state), ['29']);
  assert.deepEqual(targetsOf('ZZZ Chennai Depot', RECIPIENTS).list.map((x) => x.state), ['33']);
  assert.deepEqual(targetsOf('Mars Unit', RECIPIENTS).unknown, ['Mars Unit']);
});

test('ISD: credit is split by turnover, CGST/SGST becomes IGST outside the ISD state, and the totals balance', () => {
  const rows = [
    ['Supplier', 'Invoice No', 'Invoice Date', 'Service', 'IGST', 'CGST', 'SGST', 'For', 'Type', 'Ineligible'],
    ['ZZZ Audit LLP', 'A1', '05-04-2026', 'Audit fees', '', '900', '900', 'All', 'Invoice', ''],
    ['ZZZ Cloud Ltd', 'C1', '06-04-2026', 'Cloud hosting', '1000', '', '', '29ZZZAA0001Z1ZB', 'Invoice', ''],
    ['ZZZ Cloud Ltd', 'C1-CN', '20-04-2026', 'Credit for downtime', '100', '', '', 'all', 'Credit note', ''],
    ['ZZZ Club', 'K1', '21-04-2026', 'Club membership', '500', '', '', 'Karnataka', 'Invoice', 'Yes'],
    ['ZZZ Misc', 'M1', '22-04-2026', 'Event', '200', '', '', 'Mars Unit', 'Invoice', ''],
    ['Total', '', '', '', '1800', '900', '900', '', '', ''],
  ];
  const det = detectIsd(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const inv = isdInvoicesFromRows(rows, det);
  assert.equal(inv.length, 5);
  assert.equal(inv[2].sign, -1);
  assert.equal(inv[3].ineligible, true);
  const res = distributeIsd('27ZZZAA0001Z1ZI', RECIPIENTS, inv);
  const by = Object.fromEntries(res.recipients.map((p) => [p.state, p]));
  assert.deepEqual(by['27'].eligible, { igst: -60, cgst: 540, sgst: 540, cess: 0 });
  assert.equal(by['27'].eligibleTotal, 1020);
  assert.deepEqual(by['29'].eligible, { igst: 1510, cgst: 0, sgst: 0, cess: 0 });
  assert.equal(by['29'].ineligibleTotal, 500);
  assert.deepEqual(by['33'].eligible, { igst: 170, cgst: 0, sgst: 0, cess: 0 });
  assert.equal(res.summary.available, 3400);
  assert.equal(res.summary.distributed, 3200);
  assert.equal(res.summary.unallocated, 200);
  assert.equal(res.summary.ineligible, 500);
  assert.equal(res.summary.balanced, true);
  assert.equal(res.unallocated.length, 1);
  assert.ok(res.warnings.some((w) => /Mars Unit/.test(w)));
  sheetsOk(isdSheets(res, { isdGstin: '27ZZZAA0001Z1ZI', month: 'April 2026' }));
});

test('ISD: paise are split so the parts add up exactly', () => {
  const r = cleanRecipients([{ gstin: '27ZZZAA0001Z2ZA', turnover: 1 }, { gstin: '27ZZZAA0001Z3ZA', turnover: 1 }, { gstin: '27ZZZAA0001Z4ZA', turnover: 1 }]);
  const res = distributeIsd('27ZZZAA0001Z1ZI', r, [{ row: 2, supplier: 'S', igst: 100, cgst: 0, sgst: 0, cess: 0, to: 'all', sign: 1, ineligible: false }]);
  const parts = res.recipients.map((p) => p.eligible.igst).sort();
  assert.deepEqual(parts, [33.33, 33.33, 33.34]);
  assert.equal(res.summary.balanced, true);
});

// ---------- Blocked ITC and reverse charge ----------
test('ITC check: blocked credits under 17(5) and reverse charge due, booked, charged and skipped', () => {
  const rows = [
    ['Supplier', 'GSTIN', 'Invoice No', 'Invoice Date', 'Description', 'HSN/SAC', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Rate', 'Reverse Charge'],
    ['ZZZ Caterers', '27ZZZCA1111Z1Z1', 'F1', '05-04-2026', 'Staff lunch', '', '10000', '', '250', '250', '5', 'N'],
    ['ZZZ Roadlines', '', 'T1', '06-04-2026', 'Freight inward', '', '20000', '', '', '', '', 'N'],
    ['ZZZ Legal Associates', '', 'L1', '07-04-2026', 'Legal fees', '', '50000', '', '', '', '', 'N'],
    ['ZZZ Security Services Pvt Ltd', '27ZZZSE1111Z1Z1', 'S1', '08-04-2026', 'Security services', '', '30000', '', '2700', '2700', '18', 'N'],
    ['ZZZ Guards', '27ZZZGU1111Z1Z1', 'G1', '08-04-2026', 'Security guards', '', '40000', '', '', '', '', 'N'],
    ['ZZZ Software Inc', '', 'I1', '09-04-2026', 'Import of services - software subscription', '', '100000', '', '', '', '', 'N'],
    ['ZZZ Transport Co', '29ZZZTR1111Z1Z1', 'T2', '10-04-2026', 'Freight outward', '', '10000', '1200', '', '', '12', 'N'],
    ['ZZZ Advocates', '', 'L2', '11-04-2026', 'Legal fees', '', '20000', '', '', '', '18', 'Y'],
    ['ZZZ Club', '27ZZZCL1111Z1Z1', 'K1', '12-04-2026', 'Club membership', '', '10000', '', '900', '900', '18', 'N'],
    ['ZZZ Cab Co', '27ZZZCB1111Z1Z1', 'C1', '13-04-2026', 'Cab hire for visitors', '', '5000', '', '125', '125', '5', 'N'],
    ['Mr ZZZ Landlord', '', 'R1', '01-04-2026', 'Office rent April', '', '50000', '', '', '', '', 'N'],
    ['Mrs ZZZ Owner', '', 'R2', '01-04-2026', 'Guest house rent', '', '20000', '', '', '', '', 'N'],
  ];
  const det = detectItc(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const xs = itcRowsFromRows(rows, det);
  assert.equal(xs.length, 12);
  const res = checkItc(xs, { ourGstin: '27ZZZAA0001Z1ZA' });
  assert.deepEqual(res.blocked.map((x) => x.cat).sort(), ['carHire', 'club', 'food']);
  assert.equal(res.summary.blockedSure, 2300);
  assert.equal(res.summary.blockedCheck, 250);
  const rc = Object.fromEntries(res.rcm.map((x) => [x.inv, x]));
  assert.equal(rc.S1, undefined, 'security by a body corporate is not under reverse charge');
  assert.equal(rc.T1.status, 'due');
  assert.equal(rc.T1.due, 1000);
  assert.deepEqual(rc.T1.split, { igst: 0, cgst: 500, sgst: 500 });
  assert.equal(rc.L1.due, 9000);
  assert.equal(rc.G1.due, 7200);
  assert.equal(rc.G1.selfInvoice, false);
  assert.equal(rc.I1.cat, 'import');
  assert.deepEqual(rc.I1.split, { igst: 18000, cgst: 0, sgst: 0 });
  assert.equal(rc.T2.status, 'forward');
  assert.equal(rc.T2.due, 0);
  assert.equal(rc.L2.status, 'booked');
  assert.equal(rc.R1.cat, 'rentCom');
  assert.equal(rc.R2.cat, 'rentRes');
  assert.equal(res.summary.rcmDue, 47800);
  assert.equal(res.summary.rcmRows, 6);
  assert.equal(res.summary.rcmBooked, 3600);
  assert.equal(res.summary.selfInvoices, 5);
  assert.equal(res.summary.itcClaimed, 9150);
  sheetsOk(itcSheets(res));
});

test('ITC check: repairs are not construction, and sponsorship by a body corporate is forward charge', () => {
  const x = (supplier, desc, taxable, gstin = '27ZZZXX1111Z1Z1') => ({ row: 2, supplier, gstin, inv: 'X', date: '2026-04-01', desc, hsn: '', taxable, igst: 0, cgst: 0, sgst: 0, cess: 0, tax: 0, rate: null, rc: false });
  const res = checkItc([x('ZZZ Electricals', 'Repairs to factory building wiring', 1000), x('ZZZ Events Pvt Ltd', 'Sponsorship of trade fair', 1000), x('ZZZ Sports Club (AOP)', 'Sponsorship of tournament', 1000)]);
  assert.equal(res.blocked.length, 0);
  assert.deepEqual(res.rcm.map((r) => r.supplier), ['ZZZ Sports Club (AOP)']);
});

// ---------- GSTR-9C ----------
test('GSTR-9C: table 5, 7, 9 and 12 arithmetic and the open checks', () => {
  const res = build9c({ fsTurnover: 10000000, adj: { B: 200000, C: 50000, H: 300000, I: 20000 },
    t7: { B: 500000, C: 1000000, D: 0 }, turnover9: 9930000, taxable9: 8400000,
    booksTax: { igst: 600000, cgst: 300000, sgst: 300000 }, taxPaid9: { igst: 600000, cgst: 297300, sgst: 297300 },
    itcBooks: 900000, itcPrior: 20000, itcNext: 50000, itc9: 870000 });
  assert.equal(res.t5.P, 9930000);
  assert.equal(res.t5.R, 0);
  assert.equal(res.t7.E, 8430000);
  assert.equal(res.t7.G, -30000);
  assert.deepEqual(res.t9.map((x) => x.diff), [0, 2700, 2700, 0]);
  assert.equal(res.t12.D, 870000);
  assert.equal(res.t12.F, 0);
  const ok = Object.fromEntries(res.checks.map((c) => [c.key, c.ok]));
  assert.deepEqual(ok, { '5R': true, '7G': false, '9': false, '12F': true });
  assert.equal(res.summary.open, 2);
  // A sign can be flipped.
  const flipped = build9c({ fsTurnover: 100, adj: { E: 10 }, signs: { E: 1 }, turnover9: 110 });
  assert.equal(flipped.t5.P, 110);
  assert.equal(flipped.t5.R, 0);
  sheetsOk(gstr9cSheets(res, { gstin: '27ZZZAA0001Z1ZA', fy: '2025-26' }));
});

test('GSTR-9C: figures are read from a GSTR-9 worksheet, skipping heading rows', () => {
  const z = { txval: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
  const g = { rows: [
    { key: '4N', val: { ...z, txval: 900 } }, { key: '4G', val: { ...z, txval: 100 } },
    { key: '5A', val: { ...z, txval: 50 } }, { key: '5B', val: { ...z, txval: 25 } }, { key: '5C', val: { ...z, txval: 10 } },
    { key: '5D', val: { ...z, txval: 5 } }, { key: '5E', val: { ...z, txval: 3 } }, { key: '5F', val: { ...z, txval: 2 } },
    { key: '5N', val: { ...z, txval: 995 } },
    { key: '9', kind: 'head', val: { ...z, igst: 999 } }, { key: '9', val: { ...z, igst: 72, cgst: 9, sgst: 9 } },
    { key: '7J', val: { ...z, igst: 40, cgst: 5, sgst: 5 } }] };
  const f = from9(g);
  assert.deepEqual(f, { turnover: 995, exempt: 10, zeroRated: 75, rcm: 10, taxable: 800, taxPaid: { igst: 72, cgst: 9, sgst: 9, cess: 0 }, itc: 50 });
  const res = build9c({ fsTurnover: 995, g9: f, booksTax: { igst: 72, cgst: 9, sgst: 9 }, itcBooks: 50 });
  assert.equal(res.t7.E, 900);
  assert.equal(res.t7.G, -100);
  assert.equal(res.summary.open, 1);
});

// ---------- E-invoice and e-way bill ----------
test('E-invoice: books against IRNs and e-way bills', () => {
  const sales = [['Invoice No', 'Invoice Date', 'Customer GSTIN', 'Customer Name', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value', 'Voucher Type'],
    ['S/001', '01-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '100000', '18000', '', '', '118000', 'Sales'],
    ['S/002', '02-04-2026', '', 'Walk-in', '20000', '', '1800', '1800', '23600', 'Sales'],
    ['CN/001', '05-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '-5000', '-900', '', '', '-5900', 'Credit Note'],
    ['S/003', '06-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '60000', '10800', '', '', '70800', 'Sales'],
    ['S/004', '07-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '40000', '7200', '', '', '47200', 'Sales'],
    ['S/005', '08-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '30000', '5400', '', '', '35400', 'Sales'],
    ['S/007', '09-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '10000', '1800', '', '', '11800', 'Sales'],
    ['S/008', '10-04-2026', '29ZZZCB2002Z1ZF', 'ZZZ Buyer', '80000', '14400', '', '', '94400', 'Sales']];
  const det = detectColumns(sales, { mode: 'sales' });
  const books = tableToRecords(sales, det, { mode: 'sales' });
  assert.equal(books.length, 8);
  const irns = [['Doc No', 'Doc Date', 'Buyer GSTIN', 'IRN', 'Ack No', 'Ack Date', 'Assessable Value', 'Total Invoice Value', 'Status'],
    ['S/001', '01-04-2026', '29ZZZCB2002Z1ZF', 'irn001', '1001', '01-04-2026', '100000', '118000', 'ACT'],
    ['CN/001', '05-04-2026', '29ZZZCB2002Z1ZF', 'irn002', '1002', '20-05-2026', '5000', '5900', 'ACT'],
    ['S/004', '07-04-2026', '29ZZZCB2002Z1ZF', 'irn004', '1004', '07-04-2026', '41000', '48380', 'ACT'],
    ['S/005', '08-04-2026', '29ZZZCB2002Z1ZF', 'irn005', '1005', '08-04-2026', '30000', '35400', 'CNL'],
    ['S/006', '08-04-2026', '29ZZZCB2002Z1ZF', 'irn006', '1006', '08-04-2026', '9000', '10620', 'ACT'],
    ['S/007', '09-04-2026', '27ZZZCD0001Z1ZM', 'irn007', '1007', '09-04-2026', '10000', '11800', 'ACT'],
    ['S/008', '10-04-2026', '29ZZZCB2002Z1ZF', 'irn008', '1008', '10-04-2026', '80000', '94400', 'ACT']];
  const de = detectEinv(irns);
  assert.ok(de.ok, JSON.stringify(de.missing));
  const einv = einvFromRows(irns, de);
  assert.equal(einv.filter((e) => e.cancelled).length, 1);
  const ewbs = [['EWB No', 'EWB Date', 'Doc No', 'Doc Date', 'To GSTIN', 'Total Invoice Value', 'Status'],
    ['331000000001', '01-04-2026', 'S/001', '01-04-2026', '29ZZZCB2002Z1ZF', '118000', 'Active'],
    ['331000000008', '10-04-2026', 'S/008', '10-04-2026', '29ZZZCB2002Z1ZF', '90000', 'Active'],
    ['331000000009', '11-04-2026', 'S/009', '11-04-2026', '29ZZZCB2002Z1ZF', '60000', 'Active']];
  const dw = detectEwb(ewbs);
  assert.ok(dw.ok, JSON.stringify(dw.missing));
  const ewb = ewbFromRows(ewbs, dw);
  const res = reconcileEinv(books, einv, ewb);
  assert.deepEqual(res.counts, { noIrn: 1, cancelledIrn: 1, irnOnly: 1, gstinDiff: 1, valueDiff: 1, late: 1, b2cIrn: 0, noEwb: 1, ewbValueDiff: 1, ewbOnly: 1 });
  const f = (c) => res.findings.find((x) => x.check === c);
  assert.equal(f('noIrn').inv, 'S/003');
  assert.equal(f('valueDiff').diff, 1000);
  assert.equal(f('late').days, 45);
  assert.equal(f('irnOnly').inv, 'S/006');
  assert.equal(f('noEwb').inv, 'S/003');
  assert.equal(f('ewbOnly').inv, 'S/009');
  assert.equal(res.summary.b2b, 7);
  assert.equal(res.summary.covered, 71.43);
  assert.equal(res.summary.fail, 4);
  assert.equal(res.summary.warn, 5);
  sheetsOk(einvSheets(res));
});

// ---------- Intercompany ----------
test('Intercompany: pairs, amount differences, entries in one set of books only, and third parties', () => {
  const ents = ['ZZZ Holdings Ltd', 'ZZZ Steel Pvt Ltd', 'ZZZ Logistics Pvt Ltd'];
  assert.equal(resolveEntity('ZZZ Holdings Limited', ents), 'ZZZ Holdings Ltd');
  assert.equal(resolveEntity('ZZZ Bank', ents), null);
  const rows = [['Entity', 'Counterparty', 'Date', 'Reference', 'Narration', 'Debit', 'Credit'],
    ['ZZZ Holdings Ltd', 'ZZZ Steel Pvt Ltd', '10-04-2026', 'INV-101', 'Sale of coils', '100000', ''],
    ['ZZZ Holdings Ltd', 'ZZZ Steel Pvt Ltd', '20-04-2026', 'INV-102', 'Sale of sheets', '50000', ''],
    ['ZZZ Holdings Ltd', 'ZZZ Steel Pvt Ltd', '25-04-2026', 'UTR 123456', 'Receipt', '', '30000'],
    ['ZZZ Steel Pvt Ltd', 'ZZZ Holdings Limited', '11-04-2026', 'INV-101', 'Purchase of coils', '', '100000'],
    ['ZZZ Steel Pvt Ltd', 'ZZZ Holdings Limited', '21-04-2026', 'INV-102', 'Purchase of sheets', '', '48000'],
    ['ZZZ Steel Pvt Ltd', 'ZZZ Holdings Limited', '26-04-2026', 'UTR 123456', 'Payment', '30000', ''],
    ['ZZZ Holdings Ltd', 'ZZZ Logistics', '15-04-2026', 'ADV-1', 'Freight advance', '25000', ''],
    ['ZZZ Holdings Ltd', 'ZZZ Bank', '15-04-2026', '', 'Charges', '', '10000']];
  const det = detectIc(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const entries = icFromRows(rows, det);
  assert.equal(entries.length, 8);
  const res = reconcileIc(entries, { entities: ents });
  assert.equal(res.pairs.length, 2);
  const [log, steel] = res.pairs;
  assert.equal(log.b, 'ZZZ Logistics Pvt Ltd');
  assert.equal(log.diff, 25000);
  assert.equal(log.onlyA.length, 1);
  assert.equal(steel.balA, 120000);
  assert.equal(steel.balB, -118000);
  assert.equal(steel.diff, 2000);
  assert.equal(steel.amountDiffs.length, 1);
  assert.equal(steel.amountDiffs[0].gap, 2000);
  assert.equal(steel.onlyA.length + steel.onlyB.length, 0);
  assert.deepEqual(res.thirdParties, [{ party: 'ZZZ Bank', amt: -10000 }]);
  assert.equal(res.summary.open, 2);
  assert.equal(res.summary.gross, 27000);
  assert.equal(res.matrix[0][1], 120000);
  assert.equal(res.matrix[1][0], -118000);
  sheetsOk(icSheets(res));
});

// ---------- Consolidation ----------
const tb = (list) => list.map(([name, group, balance]) => ({ name, group, balance }));
const PARENT = tb([['Share Capital', 'Capital Account', -1000000], ['Reserves & Surplus', 'Reserves & Surplus', -200000],
  ['Investment in ZZZ Steel Pvt Ltd', 'Investments', 700000], ['ZZZ Steel Pvt Ltd', 'Sundry Debtors', 50000], ['HDFC Bank', 'Bank Accounts', 450000],
  ['Plant & Machinery', 'Fixed Assets', 200000], ['Sales', 'Sales Accounts', -1000000], ['Purchases', 'Purchase Accounts', 600000], ['Salaries', 'Indirect Expenses', 200000]]);
const SUB = (icPayable = -50000, other = -100000) => tb([['Share Capital', 'Capital Account', -500000], ['Reserves & Surplus', 'Reserves & Surplus', -300000],
  ['ZZZ Holdings Ltd', 'Sundry Creditors', icPayable], ['ABC Suppliers', 'Sundry Creditors', other], ['Cash', 'Cash-in-Hand', 300000],
  ['Plant', 'Fixed Assets', 700000], ['XYZ Customer', 'Sundry Debtors', 50000], ['Sales', 'Sales Accounts', -800000], ['Purchases', 'Purchase Accounts', 500000], ['Wages', 'Direct Expenses', 200000]]);
test('Consolidation: eliminations, goodwill, NCI and a balanced group balance sheet', () => {
  const res = consolidate([
    { name: 'ZZZ Holdings Ltd', parent: true, own: 100, ledgers: PARENT },
    { name: 'ZZZ Steel Pvt Ltd', own: 80, ledgers: SUB(), acqEquity: 600000 }]);
  assert.deepEqual(res.warnings, []);
  const c = res.cons;
  assert.equal(c.capital, 1000000);
  assert.equal(c.reserves, 640000);
  assert.equal(c.nci, 180000);
  assert.equal(c.payables, 100000);
  assert.equal(c.goodwill, 220000);
  assert.equal(c.ncInvest, 0);
  assert.equal(c.receivables, 50000);
  assert.equal(c.cash, 750000);
  assert.equal(res.totals.totalA, 1920000);
  assert.equal(res.totals.totalEl, 1920000);
  assert.equal(res.totals.unbalanced, 0);
  assert.equal(res.totals.pat, 300000);
  assert.equal(res.totals.nciProfit, 20000);
  assert.equal(res.totals.ownersProfit, 280000);
  assert.equal(res.subs[0].goodwill, 220000);
  assert.equal(res.icFound.length, 2);
  sheetsOk(consolidationSheets(res, { group: 'ZZZ group', date: '31-03-2027' }));
});

test('Consolidation: unrealised profit and intercompany balances that do not cancel keep the sheet balanced', () => {
  const urp = consolidate([
    { name: 'ZZZ Holdings Ltd', parent: true, ledgers: PARENT },
    { name: 'ZZZ Steel Pvt Ltd', own: 80, ledgers: SUB(), acqEquity: 600000 }], { urp: 10000 });
  assert.equal(urp.totals.pat, 290000);
  assert.equal(urp.cons.reserves, 630000);
  assert.equal(urp.totals.unbalanced, 0);
  const gap = consolidate([
    { name: 'ZZZ Holdings Ltd', parent: true, ledgers: PARENT },
    { name: 'ZZZ Steel Pvt Ltd', own: 80, ledgers: SUB(-45000, -105000), acqEquity: 600000 }]);
  assert.equal(gap.cons.icBs, 5000);
  assert.equal(gap.totals.unbalanced, 0);
  assert.ok(gap.warnings.some((w) => /do not cancel/.test(w)));
  // A shortfall of cost below the share of equity is a capital reserve, not goodwill.
  const cheap = consolidate([
    { name: 'ZZZ Holdings Ltd', parent: true, ledgers: PARENT },
    { name: 'ZZZ Steel Pvt Ltd', own: 100, ledgers: SUB(), acqEquity: 800000 }]);
  assert.equal(cheap.subs[0].capitalReserve, 100000);
  assert.equal(cheap.cons.goodwill, 0);
  assert.equal(cheap.totals.unbalanced, 0);
});

// ---------- Leases ----------
test('Leases: present value of an annuity in arrears and a schedule that runs off to nil', () => {
  const s = leaseSchedule({ name: 'Godown', start: '2026-04-01', months: 12, payment: 1000, timing: 'arrears', ibr: 12 });
  near(s.pv, 11291.52, 0.02);
  assert.equal(s.rows[11].close, 0);
  near(s.totalInterest, 12000 - s.pv, 0.05);
  near(s.totalDep, s.rou0, 0.05);
  assert.equal(s.shortTerm, true);
  const p = payments({ start: '2026-04-01', months: 24, payment: 100, freq: 'quarterly', timing: 'advance', escalation: 10, every: 12 });
  assert.equal(p.length, 8);
  assert.deepEqual(p.map((x) => x.amount), [100, 100, 100, 100, 110, 110, 110, 110]);
  assert.equal(p[1].n, 3);
});

test('Leases: a five-year office lease paid in advance with escalation, year by year', () => {
  const lease = { name: 'Office', start: '2026-04-01', months: 60, payment: 100000, timing: 'advance', escalation: 5, every: 12, ibr: 10 };
  const s = leaseSchedule(lease);
  near(s.pv, 5246570.13, 0.05);
  const y = leaseYear(s, 2026);
  assert.equal(y.fy, '2026-27');
  assert.equal(y.paid, 1200000);
  assert.equal(y.added, s.pv);
  near(y.closing, y.opening + y.added + y.interest - y.paid, 0.05);
  near(y.current + y.nonCurrent, y.closing, 0.01);
  near(y.dep, s.pv / 5, 0.5);
  const y2 = leaseYear(s, 2027);
  near(y2.opening, y.closing, 0.01);
  assert.equal(y2.paid, 1260000);
  assert.equal(leaseYear(s, 2025).notStarted, true);
  assert.equal(leaseYear(s, 2031).closing, 0);
  const port = leasePortfolio([lease, { name: 'Guest house', start: '2026-06-01', months: 11, payment: 20000, ibr: 10 }], 2026);
  assert.equal(port.totals.leases, 1);
  assert.equal(port.totals.shortTerm, 1);
  assert.equal(port.totals.shortTermRent, 200000);
  sheetsOk(leaseSheets(port));
});

test('Leases: rows with an end date instead of a term', () => {
  const rows = [['Premises', 'Start Date', 'End Date', 'Monthly Rent', 'Escalation %', 'IBR %', 'Payable'],
    ['ZZZ Office Andheri', '01-04-2026', '31-03-2029', '1,50,000', '5%', '9.5', 'In advance'],
    ['ZZZ Warehouse', '01-07-2026', '30-06-2027', '40000', '', '', 'Arrears']];
  const det = detectLeases(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const ls = leasesFromRows(rows, det);
  assert.equal(ls.length, 2);
  assert.equal(ls[0].months, 36);
  assert.equal(ls[0].ibr, 9.5);
  assert.equal(ls[0].escalation, 5);
  assert.equal(ls[1].timing, 'arrears');
  assert.equal(ls[1].ibr, 9);
});

// ---------- Expected credit loss ----------
test('ECL: provision matrix by age bucket, forward-looking uplift and specific provisions', () => {
  assert.equal(bucketOf(0), 0); assert.equal(bucketOf(30), 1); assert.equal(bucketOf(31), 2); assert.equal(bucketOf(366), 6);
  assert.deepEqual(lossRates([{ balance: 1000, lost: 10 }, { balance: 0, lost: 5 }]).slice(0, 2), [0.01, 0]);
  const rows = [['Customer', 'Invoice No', 'Invoice Date', 'Due Date', 'Outstanding', 'Remarks'],
    ['ZZZ Alpha', 'A1', '15-03-2027', '', '100000', ''],
    ['ZZZ Beta', 'B1', '30-01-2027', '01-03-2027', '50000', ''],
    ['ZZZ Gamma', 'C1', '16-12-2026', '15-01-2027', '40000', ''],
    ['ZZZ Delta', 'D1', '01-01-2026', '01-02-2026', '10000', ''],
    ['ZZZ Epsilon', 'E1', '01-06-2026', '', '20000', 'Under dispute, NCLT filed'],
    ['ZZZ Alpha', 'ADV', '20-03-2027', '', '-5000', 'On account'],
    ['Grand Total', '', '', '', '215000', '']];
  const det = detectEcl(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const bills = eclFromRows(rows, det);
  assert.equal(bills.length, 6);
  const res = eclMatrix(bills, [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1], { asOf: '2027-03-31', creditDays: 30, forward: 10, opening: 30000 });
  assert.deepEqual(res.buckets.map((b) => b.balance), [100000, 50000, 0, 40000, 0, 0, 10000]);
  assert.equal(res.summary.matrixEcl, 16600);
  assert.equal(res.summary.specificEcl, 20000);
  assert.equal(res.summary.total, 36600);
  assert.equal(res.summary.gross, 220000);
  assert.equal(res.summary.coverage, 16.64);
  assert.equal(res.summary.charge, 6600);
  assert.equal(res.summary.credits, -5000);
  assert.equal(res.summary.net, 183400);
  sheetsOk(eclSheets(res, { asOf: '2027-03-31', forward: 10 }));
});

// ---------- Forex ----------
test('Forex: monetary items restated at the closing rate, advances left at the historical rate', () => {
  assert.equal(typeOf('Advance received from customer'), 'advRecd');
  assert.equal(typeOf('ECB loan'), 'loanTaken');
  assert.equal(typeOf('EEFC account'), 'bank');
  assert.equal(typeOf('Import creditor'), 'payable');
  const rows = [['Party', 'Type', 'Currency', 'Amount in FC', 'Booked Rate', 'INR Amount'],
    ['ZZZ Corp (USA)', 'Receivable', 'USD', '1000', '83', ''],
    ['ZZZ Supplies', 'Payable', 'USD', '2000', '84', ''],
    ['ZZZ Bank GmbH', 'ECB loan', 'EUR', '10000', '', '900000'],
    ['ZZZ Tools', 'Advance paid to supplier', 'USD', '500', '82', ''],
    ['ZZZ UK', 'Receivable', 'GBP', '100', '105', ''],
    ['ZZZ Local', 'Receivable', 'INR', '100', '1', '']];
  const det = detectFx(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const items = fxFromRows(rows, det);
  assert.equal(items.length, 5);
  const res = revalue(items, { USD: 85, EUR: 92 });
  assert.deepEqual(res.rows.map((x) => x.diff), [2000, -2000, -20000, 0, null]);
  assert.deepEqual(res.missing, ['GBP']);
  assert.equal(res.summary.gain, 2000);
  assert.equal(res.summary.loss, -22000);
  assert.equal(res.summary.net, -20000);
  assert.equal(res.summary.nonMonetary, 1);
  sheetsOk(fxSheets(res, { asOf: '31-03-2027' }));
});

// ---------- Budget vs actual ----------
const M = ['Apr-26', 'May-26', 'Jun-26', 'Jul-26', 'Aug-26', 'Sep-26', 'Oct-26', 'Nov-26', 'Dec-26', 'Jan-27', 'Feb-27', 'Mar-27'];
test('Budget: month headers and both layouts are read', () => {
  assert.equal(monthIndex('Apr-26'), 0);
  assert.equal(monthIndex('March 2027'), 11);
  assert.equal(monthIndex('2026-12'), 8);
  assert.equal(monthIndex('Description'), null);
  assert.equal(monthIndex('Marketing'), null);
  const long = readPlan([['Account', 'Department', 'Month', 'Amount'], ['Revenue', 'Sales', '31-05-2026', '500'], ['Revenue', 'Sales', 'May', '100'], ['Rent', 'Admin', 'Jun-26', '80']]);
  assert.equal(long.layout, 'long');
  assert.equal(long.items.length, 2);
  assert.equal(long.items[0].months[1], 600);
  assert.equal(long.items[1].months[2], 80);
});

test('Budget: a department called Sales does not make its expenses income', () => {
  const plan = readPlan([['Account', 'Department', ...M], ['Travel', 'Sales', '100'], ['Sales promotion', 'Marketing', '50'], ['Commission received', 'Finance', '20'], ['Freight income', 'Sales Accounts', '30'], ['Rent', 'Income', '40']]);
  const res = compareBudget(plan.items, plan.items, { upto: 0 });
  const L = Object.fromEntries(res.lines.map((x) => [x.name, x.income]));
  assert.deepEqual(L, { Travel: false, 'Sales promotion': false, 'Commission received': true, 'Freight income': true, Rent: true });
});

test('Budget: year-to-date variance, favourable for income above budget, unbudgeted lines and forecast', () => {
  const b = readPlan([['Account', 'Department', ...M, 'Total'], ['Revenue', 'Sales', ...M.map(() => '100'), '1200'], ['Salaries', 'Admin', ...M.map(() => '50'), '600'], ['Total', '', ...M.map(() => '150'), '1800']]);
  assert.equal(b.layout, 'wide');
  assert.equal(b.items.length, 2);
  const a = readPlan([['Account', 'Department', ...M], ['Revenue', 'Sales', '110', '90', '120'], ['Salaries', 'Admin', '50', '60', '70'], ['Travel', 'Admin', '10']]);
  const res = compareBudget(b.items, a.items, { upto: 2, pct: 10 });
  const L = Object.fromEntries(res.lines.map((x) => [x.name, x]));
  assert.equal(L.Revenue.variance, 20);
  assert.equal(L.Revenue.fav, true);
  assert.equal(L.Revenue.flag, false);
  assert.equal(L.Salaries.variance, 30);
  assert.equal(L.Salaries.pct, 20);
  assert.equal(L.Salaries.fav, false);
  assert.equal(L.Salaries.flag, true);
  assert.equal(L.Salaries.forecast, 630);
  assert.equal(L.Travel.unbudgeted, true);
  assert.equal(L.Travel.flag, true);
  assert.equal(res.summary.netBudget, 150);
  assert.equal(res.summary.netActual, 130);
  assert.equal(res.summary.forecastNet, 580);
  assert.equal(res.summary.fullNet, 600);
  assert.equal(res.summary.flagged, 2);
  assert.equal(res.monthly[0].inA, 110);
  sheetsOk(budgetSheets(res));
});

// ---------- Expense claims ----------
test('Expenses: limits by grade, duplicates, self-approval, missing bills, late, Sunday, round amounts and lost GST', () => {
  assert.equal(catOf({ category: 'Repairs' }).key, 'other');
  assert.equal(catOf({ category: 'Training' }).key, 'other');
  assert.deepEqual(parseOverrides('M2,meals,700\nbad line'), { 'm2|meals': 700 });
  const rows = [['Employee', 'Grade', 'Expense Date', 'Category', 'Amount', 'Bill No', 'Vendor', 'GSTIN', 'GST Amount', 'Approved By', 'Submitted On'],
    ['Asha', 'M1', '01-06-2026', 'Hotel', '7080', 'H1', 'ZZZ Hotel', '27ZZZAA0001Z1ZA', '840', 'Ravi', '05-06-2026'],
    ['Ben', 'M2', '02-06-2026', 'Meals', '800', 'M1', 'ZZZ Cafe', '', '', 'Ben', '05-06-2026'],
    ['Ben', 'M2', '03-06-2026', 'Local conveyance', '600', '', '', '', '', 'Ravi', '05-06-2026'],
    ['Ben', 'M2', '03-06-2026', 'Local conveyance', '600', '', '', '', '', 'Ravi', '05-06-2026'],
    ['Chitra', 'M1', '07-06-2026', 'Air fare', '4500', 'A1', 'ZZZ Air', '29ZZZXX9999Z1ZZ', '225', 'Ravi', '01-09-2026'],
    ['Dev', 'M1', '08-06-2026', 'Client gifts', '3000', 'G1', 'ZZZ Gifts', '27ZZZAA0001Z1ZA', '540', 'Ravi', '10-06-2026'],
    ['Esha', 'M1', '10-06-2026', 'Hotel', '5000', 'H1', 'ZZZ Hotel', '', '', 'Ravi', '12-06-2026']];
  const det = detectExpenses(rows);
  assert.ok(det.ok, JSON.stringify(det.missing));
  const claims = claimsFromRows(rows, det);
  assert.equal(claims.length, 7);
  const res = auditClaims(claims, { overrides: parseOverrides('M2,meals,700'), ourGstins: ['27ZZZAA0001Z1ZA'] });
  assert.deepEqual(res.counts, { overLimit: 2, duplicate: 2, selfApproved: 1, noBill: 2, late: 1, weekend: 1, round: 3, gstLost: 1 });
  assert.equal(res.summary.excess, 1180);
  assert.equal(res.summary.itcOk, 840);
  assert.equal(res.summary.itcLost, 225);
  assert.equal(res.summary.itcBlocked, 540);
  assert.equal(res.summary.flagged, 6);
  assert.equal(res.summary.flaggedAmount, 18580);
  assert.ok(res.flags.some((f) => f.check === 'duplicate' && /Asha/.test(f.note)));
  assert.equal(res.people[0].employee, 'Asha');
  sheetsOk(expenseSheets(res));
});

// ---------- Samples ----------
test('Wave 5 samples are read and give results', () => {
  const isd = sample('sample-isd-invoices.csv');
  const di = detectIsd(isd);
  assert.ok(di.ok);
  assert.ok(isdInvoicesFromRows(isd, di).length >= 8);
  const itc = sample('sample-itc-purchases.csv');
  const r = checkItc(itcRowsFromRows(itc, detectItc(itc)), { ourGstin: itc[2][1] });
  assert.ok(r.blocked.length >= 4 && r.rcm.length >= 4);
  const ic = sample('sample-intercompany.csv');
  assert.ok(reconcileIc(icFromRows(ic, detectIc(ic))).summary.pairs >= 2);
  const le = sample('sample-leases.csv');
  assert.ok(leasesFromRows(le, detectLeases(le)).length >= 4);
  const ec = sample('sample-receivables-ageing.csv');
  assert.ok(eclFromRows(ec, detectEcl(ec)).length >= 15);
  const fx = sample('sample-forex-items.csv');
  assert.ok(fxFromRows(fx, detectFx(fx)).length >= 6);
  assert.equal(readPlan(sample('sample-budget.csv')).layout, 'wide');
  assert.equal(readPlan(sample('sample-actuals.csv')).layout, 'wide');
  const ex = sample('sample-expense-claims.csv');
  assert.ok(auditClaims(claimsFromRows(ex, detectExpenses(ex))).flags.length >= 8);
});
