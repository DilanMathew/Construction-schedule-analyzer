// Second wave of suite modules: payables ageing (rule 37, MSME limit), return comparison, invoice series and
// Table 13, supplier filing scorecard, e-way bill validity. All data here is fictitious.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/recon.js';
import { parseTallyXml } from '../public/tally.js';
import { detectPayables, payablesFromRows, agePayables, payablesSheets, msmeClass } from '../public/payables.js';
import { gstr1Liability, gstr2bItc, gstr3bFigures, compareReturns, fyMonths, fyOf, returnKind, fpToMonth } from '../public/returns.js';
import { seriesReport, table13, seriesSheets } from '../public/docseries.js';
import { supplierScorecard, periodKey } from '../public/scorecard.js';
import { ewbValidity, validityDays } from '../public/ewaybill.js';

const g = (st, pan, n = '1') => { const b = `${st}${pan}${n}Z`; return b + R.gstinCheckChar(b); };
const A = g('27', 'AAACA1111A'), B = g('29', 'AAACB2222B'), C = g('27', 'AAFCC3333C');

test('payables: Tally Bills Payable layout, rule 37 reversal and the MSME limit', () => {
  const rows = [
    ['Demo Co', '', '', '', '', '', '', ''],
    ['Bills Payable', '', '', '', '', '', '', ''],
    ['Date', 'Ref. No.', "Party's Name", 'GSTIN/UIN', 'Opening Amount', 'Pending Amount', 'GST Amount', 'MSME Category'],
    ['01-04-2026', 'A-1', 'Alpha Steel', A, '1,18,000.00 Cr', '59,000.00 Cr', '18000', 'Micro'],   // 258 days: half unpaid
    ['10-06-2026', 'B-7', 'Beta Tools', B, '23,600.00 Cr', '23,600.00 Cr', '3600', 'Medium'],        // 188 days, medium
    ['20-11-2026', 'C-3', 'Gamma Traders', C, '11,800.00 Cr', '11,800.00 Cr', '1800', 'Small'],      // 25 days, MSME
    ['01-07-2026', 'D-2', 'Delta Services', '', '5,900.00 Cr', '5,900.00 Cr', '', ''],              // 167 days: soon
    ['05-12-2026', 'E-1', 'Echo Ltd', '', '2,000.00 Dr', '2,000.00 Dr', '', ''],                    // advance: skipped
    ['Grand Total', '', '', '', '', '1,00,300.00 Cr', '', ''],
  ];
  const det = detectPayables(rows);
  assert.equal(det.ok, true); assert.equal(det.headerRow, 2);
  for (const f of ['party', 'gstin', 'inv', 'date', 'amount', 'pending', 'tax', 'msme']) assert.ok(f in det.map, f);
  const bills = payablesFromRows(rows, det);
  assert.equal(bills.length, 5);
  const res = agePayables(bills, { asOf: '2026-12-15', creditDays: 45, rate: 18, msmeList: ['Delta Services'] });
  assert.equal(res.rows.length, 4); // the advance is left out
  const a = res.rows.find((x) => x.inv === 'A-1');
  assert.equal(a.r37, 'reverse'); assert.equal(a.share, 0.5); assert.equal(a.itc, 9000); assert.equal(a.day180, '2026-09-28'); assert.equal(a.reverseIn, '2026-09');
  assert.equal(a.msmeStatus, 'overdue'); assert.equal(a.deadline, '2026-05-16');
  const b = res.rows.find((x) => x.inv === 'B-7');
  assert.equal(b.r37, 'reverse'); assert.equal(b.mse, false); assert.equal(b.itc, 3600);
  const c = res.rows.find((x) => x.inv === 'C-3');
  assert.equal(c.r37, ''); assert.equal(c.msmeStatus, 'ok'); assert.equal(c.deadline, '2027-01-04');
  assert.equal(agePayables(bills, { asOf: '2026-12-25' }).rows.find((x) => x.inv === 'C-3').msmeStatus, 'soon');
  const d = res.rows.find((x) => x.inv === 'D-2');
  assert.equal(d.r37, 'soon'); assert.equal(d.itcEstimated, true); assert.equal(d.itc, 900); assert.equal(d.msmeType, 'listed'); assert.equal(d.msmeStatus, 'overdue');
  assert.equal(res.summary.r37.count, 2); assert.equal(res.summary.r37.itc, 12600);
  assert.equal(res.summary.msme.overdue, 2); assert.equal(res.summary.msme.medium, 1);
  const strict = agePayables(bills, { asOf: '2026-12-15', creditDays: 15 });
  assert.equal(strict.rows.find((x) => x.inv === 'C-3').msmeStatus, 'overdue');
  assert.equal(strict.rows.find((x) => x.inv === 'D-2').itc, null);
  const sheets = payablesSheets(res);
  assert.deepEqual(sheets.map((s) => s.name), ['Summary', 'Rule 37 reversal', 'Reaching 180 days', 'MSME past limit', 'MSME due soon', 'All bills']);
  assert.equal(sheets[1].rows.length, 3);
  assert.equal(msmeClass('UDYAM-MH-26-0012345'), 'unknown'); assert.equal(msmeClass('Non-MSME'), ''); assert.equal(msmeClass('Not registered'), '');
});

test('payables: Zoho and ERPNext column names, negative balances', () => {
  const zoho = [['Date', 'Transaction#', 'Vendor Name', 'Amount', 'Balance Due'], ['2026-05-01', 'BILL-9', 'Alpha Steel', 11800, 11800]];
  const dz = detectPayables(zoho);
  assert.equal(dz.ok, true); assert.equal(dz.map.pending, 4); assert.equal(dz.map.amount, 3); assert.equal(dz.map.inv, 1);
  const erp = [['Posting Date', 'Party', 'Voucher No', 'Bill No', 'Bill Date', 'Invoiced Amount', 'Paid Amount', 'Outstanding Amount'], ['2026-06-02', 'Beta Tools', 'ACC-PINV-1', 'BT/55', '2026-06-01', 5900, 0, 5900]];
  const de = detectPayables(erp);
  assert.equal(de.map.inv, 3); assert.equal(de.map.date, 4); assert.equal(de.map.pending, 7); assert.equal(de.map.amount, 5);
  const neg = [['Date', 'Party', 'Pending'], ['2026-01-01', 'X', -500], ['2026-01-02', 'Y', -700]];
  const bills = payablesFromRows(neg, detectPayables(neg));
  assert.deepEqual(bills.map((x) => x.pending), [500, 700]);
});

test('returns: GSTR-1 liability, GSTR-2B ITC, GSTR-3B figures and the comparison', () => {
  const g1 = { gstin: A, fp: '102026',
    b2b: [{ ctin: B, inv: [{ inum: '1', rchrg: 'N', itms: [{ itm_det: { txval: 1000, iamt: 180 } }] }, { inum: '2', rchrg: 'Y', itms: [{ itm_det: { txval: 500, iamt: 90 } }] }] }],
    b2cs: [{ txval: 2000, camt: 180, samt: 180 }],
    exp: [{ exp_typ: 'WPAY', inv: [{ inum: 'E1', itms: [{ txval: 1000, iamt: 180 }] }] }],
    cdnr: [{ ctin: B, nt: [{ ntty: 'C', nt_num: 'CN1', itms: [{ itm_det: { txval: 100, iamt: 18 } }] }] }],
    at: [{ itms: [{ ad_amt: 1000, iamt: 180 }] }], txpd: [{ itms: [{ ad_amt: 500, iamt: 90 }] }],
    b2ba: [{ ctin: B, inv: [{ inum: '1' }] }] };
  assert.equal(returnKind(g1), 'gstr1');
  const l = gstr1Liability(g1);
  assert.equal(l.month, '2026-10'); assert.equal(l.total, 180 + 360 + 180 - 18 + 180 - 90); assert.equal(l.rcm, 1); assert.equal(l.amendments, 1);
  const g2b = { data: { gstin: A, rtnprd: '102026', docdata: {
    b2b: [{ ctin: B, trdnm: 'Beta', supprd: '102026', inv: [{ inum: 'X1', dt: '02-10-2026', val: 1180, txval: 1000, igst: 180, cgst: 0, sgst: 0, cess: 0, itcavl: 'Y' }, { inum: 'X2', dt: '03-10-2026', txval: 100, igst: 18, itcavl: 'N' }] }],
    cdnr: [{ ctin: B, trdnm: 'Beta', supprd: '102026', nt: [{ ntnum: 'C1', typ: 'C', dt: '05-10-2026', txval: 50, igst: 9, itcavl: 'Y' }] }],
    b2ba: [{ ctin: B, inv: [{ inum: 'X0', oinum: 'X00', dt: '01-09-2026', txval: 10, igst: 1.8 }] }] } } };
  assert.equal(returnKind(g2b), 'gstr2b');
  const i = gstr2bItc(g2b);
  assert.equal(i.month, '2026-10'); assert.equal(i.total, 171); assert.equal(i.unavailable, 1); assert.equal(i.amended, 1);
  const b3 = { gstin: A, ret_period: '102026', sup_details: { osup_det: { txval: 4000, iamt: 360, camt: 180, samt: 180, csamt: 0 }, osup_zero: { txval: 1000, iamt: 180 } }, itc_elg: { itc_avl: [{ ty: 'IMPG', iamt: 0 }, { ty: 'OTH', iamt: 200, camt: 10, samt: 10 }] } };
  assert.equal(returnKind(b3), 'gstr3b');
  const f = gstr3bFigures(b3);
  assert.equal(f.outTotal, 900); assert.equal(f.itcTotal, 220); assert.equal(f.month, '2026-10');
  assert.equal(fpToMonth('032027'), '2027-03'); assert.equal(fyOf('2027-03-31'), '2026-27');
  const months = fyMonths('2026-27');
  assert.equal(months[0], '2026-04'); assert.equal(months[11], '2027-03');
  const res = compareReturns(months, { '2026-10': { g1: l.total, b3out: 700, g2b: i.total, b3itc: 220 }, '2026-11': { g1: 1000, b3out: 1000, g2b: 500, b3itc: 400 } });
  const oct = res.rows.find((r) => r.month === '2026-10');
  assert.equal(oct.liab, 92); assert.equal(oct.liabFlag, 'short'); assert.equal(oct.itc, 49); assert.equal(oct.itcFlag, 'excess');
  const nov = res.rows.find((r) => r.month === '2026-11');
  assert.equal(nov.liabFlag, 'ok'); assert.equal(nov.itcFlag, 'unclaimed');
  assert.deepEqual(res.flagged, { short: 1, excess: 1, unclaimed: 1, overpaid: 0 }); assert.equal(res.filled, 2);
});

test('invoice series: rule 46 checks, gaps, date order and GSTR-1 Table 13', () => {
  const docs = [];
  for (let n = 1; n <= 12; n++) if (n !== 5) docs.push({ inv: `INV/26-27/${String(n).padStart(4, '0')}`, date: `2026-${n <= 8 ? '10' : '11'}-${String(n + 1).padStart(2, '0')}`, kind: 'INV' });
  docs.push({ inv: 'INV/26-27/0007', date: '2026-10-08', kind: 'INV' });            // duplicate
  docs.push({ inv: 'INV/26-27/0013', date: '2026-11-01', kind: 'INV' });            // dated before 0012 (13-11)
  docs.push({ inv: 'EXPORT/2026-27/00001', date: '2026-11-05', kind: 'INV' });      // 20 characters
  docs.push({ inv: 'INV 77', date: '2026-11-06', kind: 'INV' });                    // space
  docs.push({ inv: 'CN/1', date: '2026-10-20', kind: 'CN' }, { inv: 'CN/2', date: '2026-11-03', kind: 'CN' }, { inv: 'CN/3', date: '2026-11-04', kind: 'CN', cancelled: true });
  const rep = seriesReport(docs);
  const texts = rep.issues.map((x) => `${x.inv}: ${x.text}`).join('\n');
  assert.match(texts, /INV\/26-27\/0007: Used 2 times/);
  assert.match(texts, /EXPORT\/2026-27\/00001: 20 characters/);
  assert.match(texts, /INV 77: Has a space/);
  assert.match(texts, /INV\/26-27\/0005: 1 number missing/);
  assert.match(texts, /INV\/26-27\/0013: Dated 01-11-2026 but numbered after INV\/26-27\/0012 \(13-11-2026\)/);
  const main = rep.series.find((s) => s.tpl === 'INV/26-27/{n}');
  assert.ok(main); assert.equal(main.width, 4); assert.deepEqual(main.missing, [5]); assert.equal(main.min, 1); assert.equal(main.max, 13);
  assert.deepEqual(rep.months, ['2026-10', '2026-11']);
  const oct = table13(rep, '2026-10');
  const octInv = oct.find((r) => r.nature === 'Invoices for outward supply' && r.from.startsWith('INV/'));
  assert.equal(octInv.from, 'INV/26-27/0001'); assert.equal(octInv.to, 'INV/26-27/0008'); assert.equal(octInv.total, 8); assert.equal(octInv.cancelled, 1); assert.equal(octInv.net, 7);
  const novCn = table13(rep, '2026-11').find((r) => r.nature === 'Credit Note');
  assert.equal(novCn.from, 'CN/2'); assert.equal(novCn.to, 'CN/3'); assert.equal(novCn.total, 2); assert.equal(novCn.cancelled, 1); assert.equal(novCn.net, 1);
  assert.deepEqual(seriesSheets(rep).map((s) => s.name), ['Table 13', 'Number checks', 'Series', 'Missing numbers']);
});

test('Tally XML lists cancelled sales vouchers for the series check', () => {
  const v = (no, cancelled = '') => `<VOUCHER VCHTYPE="Sales"><DATE>20261105</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>${no}</VOUCHERNUMBER><PARTYLEDGERNAME>Gamma</PARTYLEDGERNAME>${cancelled}
    <LEDGERENTRIES.LIST><LEDGERNAME>Gamma</LEDGERNAME><AMOUNT>-1180</AMOUNT></LEDGERENTRIES.LIST><LEDGERENTRIES.LIST><LEDGERNAME>Output IGST</LEDGERNAME><AMOUNT>180</AMOUNT></LEDGERENTRIES.LIST></VOUCHER>`;
  const xml = `<ENVELOPE><BODY>${v('S/1')}${v('S/2', '<ISCANCELLED>Yes</ISCANCELLED>')}${v('S/3')}</BODY></ENVELOPE>`;
  const t = parseTallyXml(xml, { mode: 'sales' });
  assert.equal(t.records.length, 2); assert.equal(t.cancelled.length, 1); assert.equal(t.cancelled[0].inv, 'S/2');
  const rep = seriesReport([...t.records.map((r) => ({ inv: r.inv, date: r.date, kind: r.kind })), ...t.cancelled.map((c) => ({ ...c, date: R.parseDate(c.date), cancelled: true }))]);
  const row = table13(rep, '2026-11')[0];
  assert.deepEqual([row.from, row.to, row.total, row.cancelled, row.net], ['S/1', 'S/3', 3, 1, 2]);
});

test('supplier scorecard: late ITC across GSTR-2B months', () => {
  assert.equal(periodKey('112026'), '2026-11'); assert.equal(periodKey("Nov'26"), '2026-11'); assert.equal(periodKey('Nov-2026'), '2026-11');
  assert.equal(periodKey('11-2026'), '2026-11'); assert.equal(periodKey('2026-11'), '2026-11'); assert.equal(periodKey('November 2026'), '2026-11'); assert.equal(periodKey('x'), '');
  const sup = (ctin, supprd, supfildt, inv) => ({ ctin, trdnm: ctin === B ? 'Beta' : 'Gamma', supprd, supfildt, inv });
  const d = (inum, igst) => ({ inum, dt: '05-10-2026', txval: igst * 5, igst, itcavl: 'Y' });
  const oct = { data: { gstin: A, rtnprd: '102026', docdata: { b2b: [sup(B, '102026', '09-11-2026', [d('B1', 900)]), sup(C, '102026', '11-11-2026', [d('C1', 500)])] } } };
  const nov = { data: { gstin: A, rtnprd: '112026', docdata: { b2b: [sup(B, '102026', '20-11-2026', [d('B2', 300)]), sup(B, '112026', '10-12-2026', [d('B3', 600)]), sup(C, '112026', '11-12-2026', [d('C2', 500)])] } } };
  const files = [oct, nov].map((j) => { const { records, meta } = R.parseGstrJson(j); return { records, period: meta.period }; });
  files.push(files[1]); // the same month dropped twice is counted once
  const res = supplierScorecard(files);
  assert.deepEqual(res.months, ['2026-10', '2026-11']); assert.equal(res.docs, 5); assert.equal(res.dupes, 3);
  const beta = res.suppliers.find((s) => s.gstin === B);
  assert.equal(beta.itc, 1800); assert.equal(beta.lateItc, 300); assert.equal(beta.lateDocs, 1); assert.equal(beta.maxLag, 1);
  assert.equal(beta.onTime, 83.33); assert.equal(beta.grade, 'C'); assert.equal(beta.avgDay, 13);
  assert.equal(res.suppliers[0].gstin, B);
  assert.equal(res.suppliers.find((s) => s.gstin === C).grade, 'A');
});

test('e-way bill validity: 200 km a day, 20 km for over dimensional cargo', () => {
  assert.equal(validityDays(200), 1); assert.equal(validityDays(201), 2); assert.equal(validityDays(368), 2); assert.equal(validityDays(368, 'odc'), 19); assert.equal(validityDays(0), null);
  const v = ewbValidity({ km: 450, from: '2026-12-10T15:30' });
  assert.equal(v.days, 3); assert.equal(v.until, '2026-12-13T23:59'); assert.equal(v.extendFrom, '2026-12-13T15:59'); assert.equal(v.extendTo, '2026-12-14T07:59');
  assert.equal(ewbValidity({ km: 10, from: '2026-12-31T23:00' }).until, '2027-01-01T23:59');
  assert.equal(ewbValidity({ km: 'x', from: '2026-12-10T10:00' }), null);
});
