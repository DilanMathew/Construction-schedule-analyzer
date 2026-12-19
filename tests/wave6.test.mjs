// Tests for the sixth wave of apps: TDS on payments, salary TDS, advance tax, deferred tax, compliance calendar,
// three-way match, journal entry testing, vendor master audit, payroll variance, deferred revenue and prepaid
// expenses, and physical stock count. Every name, PAN and GSTIN is invented (ZZZ...).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gstinCheckChar } from '../public/recon.js';
import { detectTdsPay, paymentsFromRows, checkTdsPayments, depositDue, monthsPart, fyOfDate, panType, tdsPaySheets } from '../public/tdspay.js';
import { regimeTax, salaryTds, detectSalary, employeesFromRows, salaryTdsSheets } from '../public/salarytds.js';
import { advanceTax, instalments, quickTax, advTaxSheets } from '../public/advtax.js';
import { deferredTax, kindOf, detectDt, dtItemsFromRows, dtSheets } from '../public/deferredtax.js';
import { complianceCalendar, toIcs, calendarSheets } from '../public/calendar.js';
import { detectPo, detectGrn, detectInv, linesFromRows, threeWay, threeWaySheets } from '../public/threeway.js';
import { benford, testJournals, detectJet, glFromRows, jetSheets } from '../public/jet.js';
import { detectVendors, detectEmployees, partiesFromRows, auditVendors, vendorSheets } from '../public/vendormaster.js';
import { detectPayroll, staffFromRows, payrollVariance, payrollVarSheets } from '../public/payrollvar.js';
import { detectDeferrals, deferralsFromRows, deferralSchedule, deferralSheets } from '../public/deferrals.js';
import { detectStock, stockFromRows, reconcileCount, stockCountSheets } from '../public/stockcount.js';

const near = (a, b, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const sheetsOk = (sheets) => { assert.ok(sheets.length >= 1); for (const s of sheets) { assert.ok(s.name.length <= 31, s.name); assert.ok(Array.isArray(s.rows) && s.rows.length >= 1); } };
const G = (state, pan, code = '1') => { const s = `${state}${pan}${code}Z`; return s + gstinCheckChar(s); };
const fromRows = (rows, detect, read, ...rest) => { const det = detect(rows); assert.ok(det.ok, `missing: ${det.missing}`); return read(rows, det, ...rest); };

// ---------- TDS on payments ----------
const TDS_ROWS = [
  ['Party', 'PAN', 'Date', 'Ledger', 'Amount', 'TDS deducted', 'Section'],
  ['ZZZ Transport Co', 'ZZZPT1234A', '10-05-2026', 'Freight charges', '40,000', '400', ''],
  ['Demo Logistics Pvt Ltd', 'ZZZCL1234B', '12-05-2026', 'Transport charges', '25000', '0', ''],
  ['Demo Logistics Pvt Ltd', 'ZZZCL1234B', '12-06-2026', 'Transport charges', '25000', '0', ''],
  ['Demo Logistics Pvt Ltd', 'ZZZCL1234B', '12-07-2026', 'Transport charges', '25000', '0', ''],
  ['Demo Logistics Pvt Ltd', 'ZZZCL1234B', '12-08-2026', 'Transport charges', '30000', '0', ''],
  ['Demo Consultants', '', '01-06-2026', 'Professional fees', '60000', '6000', ''],
  ['Demo Estates', 'ZZZPE1234C', '01-04-2026', 'Office rent', '45000', '0', ''],
  ['Demo Estates', 'ZZZPE1234C', '01-05-2026', 'Office rent', '45000', '0', ''],
  ['Demo Estates', 'ZZZPE1234C', '01-06-2026', 'Office rent', '60000', '6000', ''],
  ['Demo Transport', 'ZZZPT1234A', '10-05-2026', 'IGST on freight', '7200', '0', ''],
  ['Demo Metals Ltd', 'ZZZCM1234D', '15-06-2026', 'Raw material purchase', '70,00,000', '0', ''],
  ['Partner A', 'ZZZPA1234E', '31-07-2026', "Partner's salary", '300000', '30000', ''],
  ['Demo Agents', 'ZZZPG1234F', '20-07-2026', 'Sales promotion', '15000', '0', '194H'],
  ['Grand total', '', '', '', '999', '', ''],
];
test('TDS: helpers for deposit dates, months, year and PAN type', () => {
  assert.equal(depositDue('2026-05-12'), '2026-06-07');
  assert.equal(depositDue('2027-03-31'), '2027-04-30');
  assert.equal(depositDue('2026-12-05'), '2027-01-07');
  assert.equal(monthsPart('2026-05-12', '2026-12-19'), 8);
  assert.equal(fyOfDate('2027-02-01'), '2026-27');
  assert.equal(panType('ZZZCL1234B'), 'Company');
  assert.equal(panType('ZZZPT1234A'), 'Individual');
});
test('TDS: sections, thresholds, rates, no-PAN rate, short deduction and interest', () => {
  const pays = fromRows(TDS_ROWS, detectTdsPay, paymentsFromRows);
  assert.equal(pays.length, 13);
  const res = checkTdsPayments(pays, { asOf: '2026-12-19' });
  const r = res.rows;
  // 194C individual, single bill above ₹30,000: 1%
  assert.equal(r[0].sec.key, '194C'); assert.equal(r[0].due, 400); assert.equal(r[0].status, 'ok');
  // 194C company: four bills of ₹25-30k cross ₹1 lakh in the year, so all are liable at 2%
  assert.deepEqual(r.slice(1, 5).map((x) => x.due), [500, 500, 500, 600]);
  assert.ok(r.slice(1, 5).every((x) => x.status === 'none'));
  assert.deepEqual(r.slice(1, 5).map((x) => x.interest), [40, 35, 30, 30]);
  // 194J without PAN: 20%
  assert.equal(r[5].sec.key, '194J(b)'); assert.equal(r[5].rate, 20); assert.equal(r[5].due, 12000); assert.equal(r[5].status, 'short'); assert.equal(r[5].short, 6000);
  assert.equal(r[5].interest, 420);
  // 194I rent: ₹45,000 in a month is below ₹50,000; ₹60,000 is liable at 10%
  assert.equal(r[6].status, 'below'); assert.equal(r[7].status, 'below'); assert.equal(r[8].due, 6000); assert.equal(r[8].status, 'ok');
  assert.equal(r[9].status, 'exempt'); // GST is not a TDS payment
  assert.equal(r[10].status, 'exempt'); // 194Q needs turnover above ₹10 crore
  assert.equal(r[11].sec.key, '194T'); assert.equal(r[11].due, 30000); assert.equal(r[11].status, 'ok');
  assert.equal(r[12].sec.key, '194H'); assert.equal(r[12].how, 'column'); assert.equal(r[12].status, 'below');
  assert.equal(res.summary.short, 2100 + 6000);
  assert.equal(res.summary.noPan, 1);
  assert.equal(res.counts.none, 4);
  assert.equal(res.byMonth.find((m) => m.month === '2026-05').depositBy, '2026-06-07');
  // 194Q when turnover is above ₹10 crore: 0.1% only on the amount above ₹50 lakh
  const q = checkTdsPayments(pays, { asOf: '2026-12-19', buyerOver10cr: true });
  assert.equal(q.rows[10].sec.key, '194Q'); assert.equal(q.rows[10].due, 2000);
  sheetsOk(tdsPaySheets(res));
});
test('TDS: lower deduction certificate rate is used when a PAN is present', () => {
  const res = checkTdsPayments([{ i: 0, party: 'Demo Advisors', pan: 'ZZZFA1234G', date: '2026-09-01', amount: 100000, nature: 'Consultancy fees', section: '', tds: 2000, ldc: 2, ref: '' }]);
  assert.equal(res.rows[0].rate, 2); assert.equal(res.rows[0].status, 'ok');
});

// ---------- Salary TDS ----------
const emp = (o) => ({ i: 0, employee: 'Demo', pan: '', regime: 'new', age: 30, gross: 0, basic: 0, hra: 0, rent: 0, metro: false, c80: 0, d80: 0, nps1b: 0, homeLoan: 0, otherDed: 0, empNps: 0, pt: 0, tdsSoFar: 0, ...o });
test('Salary TDS: new regime rebate and marginal relief around ₹12 lakh', () => {
  assert.equal(regimeTax(emp({ gross: 1275000 }), true).total, 0);
  const t = regimeTax(emp({ gross: 1300000 }), true);
  assert.equal(t.income, 1225000); assert.equal(t.total, 26000);
});
test('Salary TDS: old regime with HRA, 80C, 80D and professional tax', () => {
  const e = emp({ gross: 1000000, basic: 400000, hra: 200000, rent: 240000, metro: true, pt: 2500, c80: 150000, d80: 25000, regime: 'old' });
  const od = regimeTax(e, false);
  assert.equal(od.income, 572500); assert.equal(od.total, 28080);
  assert.equal(regimeTax(e, true).total, 0);
  const res = salaryTds([e], { monthsLeft: 4 });
  assert.equal(res.list[0].better, 'new'); assert.equal(res.list[0].saving, 28080); assert.equal(res.list[0].monthly, 7020);
  assert.equal(res.summary.couldSave, 1);
  sheetsOk(salaryTdsSheets(res));
});
test('Salary TDS: surcharge and marginal relief above ₹50 lakh', () => {
  assert.equal(regimeTax(emp({ gross: 6075000 }), true).total, 1578720);
  const t = regimeTax(emp({ gross: 5085000 }), true);
  assert.equal(t.surcharge, 7000); assert.equal(t.total, 1133600);
});
test('Salary TDS: reads a salary sheet, monthly figures annualised', () => {
  const rows = [['Employee', 'PAN', 'Regime', 'Gross salary', 'Basic', 'HRA', 'Rent paid', 'Metro', '80C', 'TDS so far'], ['ZZZ One', 'ZZZPO1234A', 'Old', '100000', '40000', '20000', '25000', 'Y', '150000', '10000'], ['Total', '', '', '1', '', '', '', '', '', '']];
  const list = fromRows(rows, detectSalary, employeesFromRows, { monthly: true });
  assert.equal(list.length, 1); assert.equal(list[0].gross, 1200000); assert.equal(list[0].regime, 'old'); assert.equal(list[0].metro, true); assert.equal(list[0].c80, 150000);
});

// ---------- Advance tax ----------
test('Advance tax: instalments and 234C with the 12% and 36% floors', () => {
  assert.deepEqual(instalments(2026).map((x) => x.due), ['2026-06-15', '2026-09-15', '2026-12-15', '2027-03-15']);
  assert.equal(instalments(2026, true).length, 1);
  const res = advanceTax({ fyStart: 2026, tax: 100000, payments: [{ date: '2026-06-10', amount: 10000 }, { date: '2026-09-14', amount: 30000 }, { date: '2026-12-15', amount: 30000 }, { date: '2027-03-15', amount: 30000 }] });
  assert.deepEqual(res.rows.map((x) => x.interest), [150, 0, 150, 0]);
  assert.equal(res.c234, 300); assert.equal(res.b234.interest, 0); assert.equal(res.total, 300);
  sheetsOk(advTaxSheets(res, { fy: '2026-27' }));
});
test('Advance tax: 234B when less than 90% is paid by 31 March', () => {
  const res = advanceTax({ fyStart: 2026, tax: 100000, payments: [{ date: '2027-03-15', amount: 50000 }], payDate: '2027-07-20' });
  assert.deepEqual(res.rows.map((x) => x.interest), [450, 1350, 2250, 500]);
  assert.equal(res.b234.base, 50000); assert.equal(res.b234.months, 4); assert.equal(res.b234.interest, 2000);
  assert.equal(res.total, 6550);
  assert.equal(advanceTax({ fyStart: 2026, tax: 9000 }).liable, false);
  assert.equal(quickTax(1000000, 'company115BAA'), 251680);
});

// ---------- Deferred tax ----------
test('Deferred tax: assets, liabilities and unrecognised losses', () => {
  assert.equal(kindOf('', 'Provision for gratuity'), 'liability');
  assert.equal(kindOf('', 'Unabsorbed depreciation'), 'loss');
  assert.equal(kindOf('', 'Plant and machinery'), 'asset');
  const rows = [['Item', 'Book value', 'Tax base', 'Recognise'], ['Property, plant and equipment', '10,00,000', '7,00,000', ''], ['Provision for gratuity', '200000', '0', 'Y'], ['Business loss carried forward', '400000', '', 'N']];
  const items = fromRows(rows, detectDt, dtItemsFromRows);
  const res = deferredTax(items, { rate: 25.168, opening: 20000 });
  assert.deepEqual(res.rows.map((x) => x.nature), ['DTL', 'DTA', 'DTA']);
  assert.equal(res.dtl, 75504); assert.equal(res.dta, 50336); assert.equal(res.net, 25168); assert.equal(res.charge, 5168); assert.equal(res.unrecognised, 100672);
  sheetsOk(dtSheets(res));
});

// ---------- Compliance calendar ----------
test('Calendar: a company on monthly GST with TDS, PF and audit', () => {
  const res = complianceCalendar({ fyStart: 2026 }, { asOf: '2026-12-19' });
  assert.ok(res.events.every((e) => e.due >= '2026-04-01' && e.due <= '2027-03-31'));
  const find = (code, due) => res.events.find((e) => e.code === code && e.due === due);
  assert.equal(res.events.filter((e) => e.code === 'GSTR1').length, 12);
  assert.equal(find('GSTR3B', '2026-12-20').status, 'soon');
  assert.equal(find('GSTR1', '2026-04-11').period, 'Mar 2026');
  assert.ok(find('TDSDEP', '2026-04-30'));
  assert.equal(find('TDSRNS', '2026-05-31').form, 'Form 26Q');
  assert.equal(find('TDSRNS', '2026-07-31').form, 'Form 140 (was 26Q)');
  assert.equal(find('F16', '2026-06-15').form, 'Form 16');
  assert.deepEqual(res.events.filter((e) => e.code === 'ADV').map((e) => e.due), ['2026-06-15', '2026-09-15', '2026-12-15', '2027-03-15']);
  assert.ok(find('ITR', '2026-10-31')); assert.ok(find('TAR', '2026-09-30'));
  assert.ok(find('GSTR9', '2026-12-31')); assert.ok(find('GSTR9C', '2026-12-31'));
  assert.ok(find('AGM', '2026-09-30')); assert.ok(find('AOC4', '2026-10-30')); assert.ok(find('MGT7', '2026-11-29'));
  assert.ok(find('DPT3', '2026-06-30')); assert.ok(find('MSME1', '2026-04-30')); assert.ok(find('MSME1', '2026-10-31')); assert.ok(find('KYC', '2026-09-30'));
  assert.equal(find('PF', '2026-12-15').status, 'overdue');
  assert.equal(res.months.length, 12);
  const done = complianceCalendar({ fyStart: 2026 }, { asOf: '2026-12-19', done: new Set([find('PF', '2026-12-15').id]) });
  assert.equal(done.events.find((e) => e.code === 'PF' && e.due === '2026-12-15').status, 'done');
  sheetsOk(calendarSheets(res));
});
test('Calendar: QRMP, composition, a proprietor and an LLP', () => {
  const q = complianceCalendar({ fyStart: 2026, gst: 'qrmp', qrmpDay: 24 }, { asOf: '2026-04-01' });
  assert.ok(q.events.find((e) => e.code === 'GSTR3BQ' && e.due === '2027-01-24'));
  assert.ok(q.events.find((e) => e.code === 'PMT06' && e.due === '2026-05-25'));
  assert.equal(q.events.filter((e) => e.code === 'GSTR1').length, 0);
  const c = complianceCalendar({ fyStart: 2026, gst: 'composition', entity: 'proprietor', tds: false, pfEsi: false, taxAudit: false, advanceTax: 'presumptive' }, { asOf: '2026-04-01' });
  assert.equal(c.events.filter((e) => e.code === 'CMP08').length, 4);
  assert.ok(c.events.find((e) => e.code === 'GSTR4' && e.due === '2026-04-30'));
  assert.ok(c.events.find((e) => e.code === 'ITR' && e.due === '2026-08-31'));
  assert.equal(c.events.filter((e) => e.area === 'roc' || e.area === 'tds').length, 0);
  const l = complianceCalendar({ fyStart: 2026, entity: 'llp', taxAudit: false, tp: true }, { asOf: '2026-04-01' });
  assert.ok(l.events.find((e) => e.code === 'LLP11' && e.due === '2026-05-30'));
  assert.ok(l.events.find((e) => e.code === 'LLP8' && e.due === '2026-10-30'));
  assert.ok(l.events.find((e) => e.code === 'ITR' && e.due === '2026-11-30'));
  assert.ok(l.events.find((e) => e.code === 'TPR' && e.due === '2026-10-31'));
});
test('Calendar: ICS export is valid all-day events with folded lines', () => {
  const res = complianceCalendar({ fyStart: 2026 }, { asOf: '2026-12-19' });
  const ics = toIcs(res, { stamp: '2026-12-19T10:00:00.000Z' });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n')); assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, res.events.length);
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261220'));
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.equal(new Set(ics.match(/^UID:.*$/gm)).size, res.events.length);
});

// ---------- Three-way match ----------
test('Three-way match: holds over-billing, price, no-PO and duplicate lines; lists GRNI and open POs', () => {
  const pos = fromRows([['PO No', 'Item Code', 'Description', 'Qty', 'Rate', 'Vendor'], ['PO-1', 'A', 'Bolts', 100, 50, 'Demo Supplies'], ['PO-1', 'B', 'Motors', 10, 1000, 'Demo Supplies'], ['PO-2', 'C', 'Bearings', 5, 200, 'Demo Bearings'],
    ['PO-3', 'D', 'Gaskets', 4, 100, 'Demo Seals'], ['PO-3', 'E', 'Washers', 10, 30, 'Demo Seals'], ['PO-3', 'F', 'Clips', 6, 10, 'Demo Seals']], detectPo, linesFromRows);
  const grns = fromRows([['GRN No', 'PO No', 'Item Code', 'Received Qty'], ['G1', 'PO-1', 'A', 100], ['G2', 'PO-1', 'B', 8], ['G3', 'PO-2', 'C', 5], ['G4', 'PO-3', 'D', 4], ['G5', 'PO-3', 'E', 10]], detectGrn, linesFromRows);
  const invs = fromRows([['Invoice No', 'PO No', 'Item Code', 'Invoice Qty', 'Rate', 'Vendor'], ['INV-1', 'PO-1', 'A', 100, 50, 'Demo Supplies'], ['INV-2', 'PO-1', 'B', 10, 1000, 'Demo Supplies'], ['INV-3', 'PO-2', 'C', 5, 220, 'Demo Bearings'],
    ['INV-4', '', 'Z', 1, 5000, 'Demo Other'], ['INV-6', 'PO-3', 'D', 2, 100, 'Demo Seals'], ['INV-6', 'PO-3', 'D', 2, 100, 'Demo Seals']], detectInv, linesFromRows);
  const res = threeWay(pos, grns, invs);
  assert.equal(res.counts.noPo, 1); assert.equal(res.counts.overReceived, 1); assert.equal(res.counts.price, 1); assert.equal(res.counts.duplicate, 1);
  assert.equal(res.flags.find((f) => f.check === 'overReceived').amount, 2000);
  assert.equal(res.flags.find((f) => f.check === 'price').amount, 100);
  assert.equal(res.summary.grni, 300); assert.equal(res.summary.openPo, 2060);
  assert.equal(res.summary.held, 4); assert.equal(res.summary.invoiced, 21500); assert.equal(res.summary.heldValue, 16500); assert.equal(res.summary.clearValue, 5000);
  assert.equal(res.summary.overbilled, 2100); assert.equal(res.summary.matched, 1);
  sheetsOk(threeWaySheets(res));
});

// ---------- Journal entry testing ----------
test('Benford: conforming and non-conforming sets', () => {
  const good = Array.from({ length: 1000 }, (_, i) => 10 ** (1 + (i + 0.5) / 1000 * 4));
  const g = benford(good);
  assert.equal(g.n, 1000); assert.equal(g.verdict, 'close conformity'); assert.equal(g.chiFail, false);
  const flat = Array.from({ length: 900 }, (_, i) => 100 + i);
  const f = benford(flat);
  assert.equal(f.verdict, 'nonconformity'); assert.equal(f.chiFail, true);
  assert.equal(benford([12, 25]).verdict, 'too few');
});
test('Journal testing: each test fires on the entry built for it', () => {
  const rows = [['Voucher No', 'Date', 'Entered On', 'Ledger', 'Debit', 'Credit', 'Narration', 'Entered By', 'Voucher Type']];
  const L = (v, d, p, acc, dr, cr, n, u, t) => rows.push([v, d, p, acc, dr, cr, n, u, t]);
  L('V1', '29-03-2026', '25-04-2026', 'Debtors - Demo Retail', 500000, '', 'Year end sales adj', 'rare1', 'Journal');
  L('V1', '29-03-2026', '25-04-2026', 'Sales', '', 500000, 'Year end sales adj', 'rare1', 'Journal');
  L('V2', '10-03-2026', '10-03-2026', 'Rent', 49500, '', 'Rent March', 'clerk', 'Payment');
  L('V2', '10-03-2026', '10-03-2026', 'HDFC Bank', '', 49500, 'Rent March', 'clerk', 'Payment');
  L('V3', '12-03-2026', '12-03-2026', 'Cash', 10000, '', '', 'clerk', 'Journal');
  L('V3', '12-03-2026', '12-03-2026', 'Misc income', '', 10000, '', 'clerk', 'Journal');
  L('V4', '13-03-2026', '13-03-2026', 'Office expenses', 1000, '', 'test entry', 'clerk', 'Journal');
  L('V4', '13-03-2026', '13-03-2026', 'Creditors', '', 900, 'test entry', 'clerk', 'Journal');
  L('V5', '10-03-2026', '11-03-2026', 'Rent', 49500, '', 'Rent March again', 'clerk', 'Payment');
  L('V5', '10-03-2026', '11-03-2026', 'HDFC Bank', '', 49500, 'Rent March again', 'clerk', 'Payment');
  for (let k = 0; k < 120; k++) { const a = 1234 + k * 37; L(`S${k}`, '02-03-2026', '02-03-2026', 'Debtors', a, '', 'Sale', 'clerk', 'Sales'); L(`S${k}`, '02-03-2026', '02-03-2026', 'Sales', '', a, 'Sale', 'clerk', 'Sales'); }
  const lines = fromRows(rows, detectJet, glFromRows);
  assert.equal(lines.length, 250);
  const res = testJournals(lines, { periodEnd: '2026-03-31', closeDays: 15, limit: 50000 });
  assert.deepEqual(res.counts, { unbalanced: 1, afterClose: 1, revenueManual: 1, cashManual: 1, belowLimit: 2, rareUser: 1, weekend: 1, round: 1, noNarration: 1, duplicate: 2 });
  assert.equal(res.found.find((f) => f.test === 'unbalanced').voucher, 'V4');
  assert.equal(res.summary.vouchers, 125);
  assert.equal(res.users.find((u) => u.user === 'rare1').rare, true);
  sheetsOk(jetSheets(res));
});
test('Journal testing: single amount column with Dr/Cr', () => {
  const lines = fromRows([['Voucher No', 'Date', 'Account', 'Amount', 'Dr/Cr'], ['J1', '01-04-2026', 'Rent', '100', 'Dr'], ['J1', '01-04-2026', 'Cash', '100', 'Cr']], detectJet, glFromRows);
  assert.deepEqual(lines.map((x) => [x.dr, x.cr]), [[100, 0], [0, 100]]);
  assert.equal(testJournals(lines).counts.unbalanced, 0);
});

// ---------- Vendor master audit ----------
test('Vendor master: duplicates, employee bank, GSTIN and PAN checks', () => {
  const gBad = (() => { const g = G('27', 'ZZZPL6666F'); return g.slice(0, 14) + (g[14] === 'A' ? 'B' : 'A'); })();
  const rows = [['Vendor Code', 'Vendor Name', 'PAN', 'GSTIN', 'Bank Account No', 'IFSC', 'Phone', 'MSME', 'Udyam Number'],
    ['V001', 'Demo Steel Traders', 'ZZZPD1111A', G('27', 'ZZZPD1111A'), '1234567890', 'HDFC0001234', '9876543210', 'Micro', 'UDYAM-MH-12-1234567'],
    ['V002', 'Demo Steel Traders Pvt Ltd', 'ZZZCD2222B', G('27', 'ZZZCD2222B'), '99887766', 'ICIC0004321', '', '', ''],
    ['V003', 'Demo Packaging', 'ZZZPD1111A', '', '', '', '', '', ''],
    ['V004', 'Demo Freight', '', '', '001234567890', 'HDFC0009999', '', '', ''],
    ['V005', 'Demo Services', 'ZZZPS5555E', G('29', 'ZZZPX9999Z'), '55555', 'BAD', '', '', ''],
    ['V006', 'Demo Labs', 'ZZZPL6666F', gBad, '', '', '', '', ''],
    ['V007', 'Demo Repairs', 'ZZZPR7777G', '', '4444333322', 'SBIN0000001', '', '', ''],
    ['V008', 'Demo Media', 'ZZZPM8888H', '', '', '', '+91 98765 43210', 'Yes', ''],
    ['V009', 'Demo Steel Depot', 'ZZZCD2222B', G('27', 'ZZZCD2222B'), '', '', '', '', '']];
  const vendors = fromRows(rows, detectVendors, partiesFromRows);
  const employees = fromRows([['Employee Name', 'Employee Code', 'Bank Account No'], ['Demo Employee One', 'E01', '4444333322']], detectEmployees, partiesFromRows);
  const res = auditVendors(vendors, { employees });
  assert.deepEqual(res.counts, { employeeBank: 1, sameBank: 2, sameGstin: 2, badGstin: 1, panMismatch: 1, samePan: 4, similarName: 2, noPan: 1, badIfsc: 1, msmeNoUdyam: 1, sameContact: 2, noBank: 4 });
  assert.equal(res.found.find((f) => f.check === 'employeeBank').code, 'V007');
  assert.equal(res.summary.vendors, 9); assert.equal(res.summary.msme, 2);
  sheetsOk(vendorSheets(res));
});
test('Vendor master: one PAN with a GSTIN in each State is not a duplicate', () => {
  const v = (i, st) => ({ i, row: i + 2, code: `V${i}`, name: `Demo Group ${st}`, pan: 'ZZZCG1234H', gstin: G(st, 'ZZZCG1234H'), account: `${i}000`, ifsc: 'HDFC0000001', phone: '', email: '', msme: '', udyam: '', created: '', createdBy: '' });
  const res = auditVendors([v(1, '27'), v(2, '29')]);
  assert.equal(res.counts.samePan, 0);
});

// ---------- Payroll variance ----------
test('Payroll variance: joiners, leavers, changes, shared accounts and the gross bridge', () => {
  const head = ['Employee Code', 'Name', 'PAN', 'UAN', 'Bank Account No', 'Department', 'Gross Pay', 'Net Pay', 'Exit Date'];
  const prev = fromRows([head, ['E1', 'ZZZ A', 'ZZZPA1111A', '100000000001', '111', 'Sales', 50000, 45000, ''], ['E2', 'ZZZ B', 'ZZZPB2222B', '100000000002', '222', 'Sales', 40000, 36000, ''],
    ['E3', 'ZZZ C', 'ZZZPC3333C', '100000000003', '333', 'Plant', 30000, 27000, ''], ['E4', 'ZZZ D', 'ZZZPD4444D', '100000000004', '444', 'Plant', 60000, 54000, '']], detectPayroll, staffFromRows);
  const cur = fromRows([head, ['E1', 'ZZZ A', 'ZZZPA1111A', '100000000001', '111', 'Sales', 55000, 49500, ''], ['E2', 'ZZZ B', 'ZZZPB2222B', '100000000002', '222', 'Sales', 40000, 36000, ''],
    ['E4', 'ZZZ D', 'ZZZPD4444D', '100000000004', '444', 'Plant', 60000, 54000, '20-11-2026'], ['E5', 'ZZZ E', 'ZZZPE5555E', '100000000005', '111', 'Plant', 35000, 31500, ''],
    ['E6', 'ZZZ F', '', '', '', 'Plant', 20000, 25000, '']], detectPayroll, staffFromRows);
  const res = payrollVariance(prev, cur, { pct: 10, monthStart: '2026-12-01' });
  assert.deepEqual(res.counts, { sharedBank: 2, paidAfterExit: 1, dupId: 0, netOverGross: 1, change: 1, missingId: 1, joiner: 2, leaver: 1 });
  assert.deepEqual(res.bridge, { prev: 180000, joiners: 55000, leavers: -30000, changes: 5000, cur: 210000, check: 0 });
  assert.equal(res.summary.curHead, 5);
  sheetsOk(payrollVarSheets(res));
});

// ---------- Deferred revenue and prepaid expenses ----------
test('Deferrals: day-based recognition, opening balances and current portion', () => {
  const rows = [['Customer', 'Invoice No', 'Description', 'Amount', 'Period From', 'Period To', 'Type'],
    ['Demo Retail', 'S-1', 'Annual maintenance', '36500', '01-10-2026', '30-09-2027', 'Revenue'],
    ['Demo Insurance', 'P-1', 'Fire insurance', '73000', '01-07-2025', '30-06-2026', 'Prepaid'],
    ['Demo Retail', 'S-2', 'Two-year licence', '73000', '01-04-2026', '31-03-2028', 'Revenue']];
  const items = fromRows(rows, detectDeferrals, deferralsFromRows);
  assert.deepEqual(items.map((x) => x.kind), ['revenue', 'prepaid', 'revenue']);
  const res = deferralSchedule(items, { fyStart: 2026 });
  const [amc, ins, lic] = res.list;
  assert.equal(amc.inYear, 18200); assert.equal(amc.balance, 18300); assert.equal(amc.current, 18300); assert.equal(amc.byMonth[6], 3100); // October
  assert.equal(ins.opening, 18200); assert.equal(ins.inYear, 18200); assert.equal(ins.balance, 0); assert.deepEqual(ins.byMonth.slice(0, 3), [6000, 6200, 6000]);
  near(lic.inYear, 36450.07); near(lic.current, lic.balance); assert.equal(lic.nonCurrent, 0);
  const R = res.revenue;
  near(R.opening + R.additions - R.recognised, R.balance);
  assert.equal(R.additions, 109500);
  near(res.prepaid.recognised, 18200);
  const mid = deferralSchedule(items, { fyStart: 2026, asOf: '2026-12-31' });
  assert.equal(mid.list[0].balance, 36500 - 9200); // Oct to Dec: 92 days
  sheetsOk(deferralSheets(res));
});

// ---------- Stock count ----------
test('Stock count: shortages, excesses, uncounted items and tolerances', () => {
  const book = fromRows([['Item Code', 'Item Name', 'Book Qty', 'Rate'], ['A', 'Bolts', 100, 10], ['B', 'Nuts', 50, 20], ['C', 'Motors', 10, 100], ['D', 'Belts', 5, 50]], detectStock, stockFromRows);
  const count = fromRows([['Item Code', 'Counted Qty', 'Rate'], ['A', 98, ''], ['B', 50, ''], ['C', 12, ''], ['E', 3, 40]], detectStock, stockFromRows);
  const res = reconcileCount(book, count);
  const st = Object.fromEntries(res.lines.map((l) => [l.item, l.status]));
  assert.deepEqual(st, { A: 'shortage', B: 'ok', C: 'excess', D: 'notCounted', E: 'notInBooks' });
  assert.equal(res.summary.shortage, -20); assert.equal(res.summary.excess, 320); assert.equal(res.summary.net, 300); assert.equal(res.summary.uncountedValue, 250);
  near(res.summary.accuracy, 33.33); assert.equal(res.summary.bookValue, 3250); assert.equal(res.summary.countValue, 3300);
  assert.equal(reconcileCount(book, count, { tolPct: 5 }).lines.find((l) => l.item === 'A').status, 'ok');
  assert.equal(reconcileCount(book, count, { tolValue: 50 }).lines.find((l) => l.item === 'A').status, 'ok');
  assert.equal(reconcileCount(book, count, { tolPct: 1, tolValue: 50 }).lines.find((l) => l.item === 'A').status, 'shortage');
  assert.equal(reconcileCount(book, count, { tolPct: 5 }).lines.find((l) => l.item === 'C').status, 'excess');
  sheetsOk(stockCountSheets(res));
});
test('Stock count: one sheet with book and counted columns, by location', () => {
  const lines = fromRows([['Item Code', 'Location', 'Book Qty', 'Physical Qty', 'Rate'], ['A', 'Main', 10, 10, 5], ['A', 'Annex', 4, 3, 5], ['B', 'Main', 2, '', 7]], detectStock, stockFromRows);
  const res = reconcileCount(lines);
  assert.equal(res.useLoc, true); assert.equal(res.lines.length, 3);
  assert.equal(res.counts.shortage, 1); assert.equal(res.counts.notCounted, 1); assert.equal(res.counts.ok, 1);
});

// ---------- Samples ----------
import { readFileSync } from 'node:fs';
import { parseCsv } from '../public/readers.js';
const sample = (f) => parseCsv(readFileSync(new URL(`../public/samples/${f}`, import.meta.url), 'utf8'));
test('Wave 6 samples are read and give results', () => {
  const tds = checkTdsPayments(fromRows(sample('sample-tds-payments.csv'), detectTdsPay, paymentsFromRows), { asOf: '2026-12-19', buyerOver10cr: true });
  assert.ok(tds.counts.none >= 5 && tds.counts.short >= 2 && tds.counts.ok >= 20);
  const sal = salaryTds(fromRows(sample('sample-salary.csv'), detectSalary, employeesFromRows), { monthsLeft: 4 });
  assert.equal(sal.list.length, 12); assert.ok(sal.summary.couldSave >= 2);
  const dt = deferredTax(fromRows(sample('sample-deferred-tax.csv'), detectDt, dtItemsFromRows));
  assert.equal(dt.rows.length, 9); assert.ok(dt.dtl > 0 && dt.dta > 0 && dt.unrecognised > 0);
  const tw = threeWay(fromRows(sample('sample-po.csv'), detectPo, linesFromRows), fromRows(sample('sample-grn.csv'), detectGrn, linesFromRows), fromRows(sample('sample-supplier-invoices.csv'), detectInv, linesFromRows));
  for (const c of ['noPo', 'overReceived', 'price', 'duplicate', 'grni', 'openPo']) assert.ok(tw.counts[c] >= 1, c);
  const jet = testJournals(fromRows(sample('sample-gl-entries.csv'), detectJet, glFromRows), { periodEnd: '2026-03-31', closeDays: 7, limit: 100000 });
  for (const t of ['unbalanced', 'afterClose', 'revenueManual', 'cashManual', 'belowLimit', 'rareUser', 'weekend', 'round', 'noNarration', 'duplicate']) assert.ok(jet.counts[t] >= 1, t);
  assert.ok(jet.benford.n >= 300); assert.notEqual(jet.benford.verdict, 'nonconformity');
  const vm = auditVendors(fromRows(sample('sample-vendor-master.csv'), detectVendors, partiesFromRows), { employees: fromRows(sample('sample-employee-master.csv'), detectEmployees, partiesFromRows) });
  for (const c of ['employeeBank', 'sameBank', 'badGstin', 'panMismatch', 'similarName', 'noPan', 'badIfsc', 'msmeNoUdyam']) assert.ok(vm.counts[c] >= 1, c);
  assert.equal(vm.counts.samePan, 0); // V1007 and V1008: one PAN, two States
  const pv = payrollVariance(fromRows(sample('sample-payroll-nov.csv'), detectPayroll, staffFromRows), fromRows(sample('sample-payroll-dec.csv'), detectPayroll, staffFromRows), { pct: 10, monthStart: '2026-12-01' });
  assert.equal(pv.bridge.check, 0); assert.equal(pv.counts.joiner, 2); assert.equal(pv.counts.leaver, 1); assert.equal(pv.counts.paidAfterExit, 1);
  const df = deferralSchedule(fromRows(sample('sample-deferrals.csv'), detectDeferrals, deferralsFromRows), { fyStart: 2026 });
  near(df.revenue.opening + df.revenue.additions - df.revenue.recognised, df.revenue.balance, 0.2);
  near(df.prepaid.opening + df.prepaid.additions - df.prepaid.recognised, df.prepaid.balance, 0.2);
  const sc = reconcileCount(fromRows(sample('sample-book-stock.csv'), detectStock, stockFromRows), fromRows(sample('sample-stock-count.csv'), detectStock, stockFromRows), { tolPct: 1 });
  assert.equal(sc.useLoc, true); assert.equal(sc.counts.notCounted, 1); assert.equal(sc.counts.notInBooks, 1); assert.ok(sc.counts.shortage >= 3);
});
