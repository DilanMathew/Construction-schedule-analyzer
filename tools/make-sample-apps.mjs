// Generates the fictitious samples for the third wave of apps (served at /samples/):
//   sample-bank-book.csv + sample-bank-statement.csv   bank book and bank statement for Nov 2026 (bank reconciliation, Excel to Tally)
//   sample-ledger-ours.csv + sample-ledger-theirs.csv  a supplier's ledger in our books and their ledger of our account
//   sample-receivables.csv                             a Bills Receivable report as of 15-12-2026 (receivables, drawing power)
//   sample-journal.csv                                 journal vouchers for Excel to Tally
//   sample-purchase-tally.csv                          a simple purchase register for Excel to Tally
//   sample-payroll.csv                                 a salary sheet for December 2026
//   sample-stock.csv                                   a stock movement register, April to December 2026
// Every name, GSTIN, UAN and ESI number is invented ("Demo ...", numbers starting 9999); emails use example.com.
import { writeFileSync } from 'node:fs';
import { gstinCheckChar } from '../public/recon.js';

const gst = (st, pan, n = '1') => { const b = `${st}${pan}${n}Z`; return b + gstinCheckChar(b); };
const r2 = (n) => Math.round(n * 100) / 100;
const csv = (rows) => `${rows.map((r) => r.map((v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : v ?? '')).join(',')).join('\r\n')}\r\n`;
const W = (f, rows) => writeFileSync(new URL(`../public/samples/${f}`, import.meta.url), csv(rows));

// ------------------------------------------------------------ bank book and bank statement (HDFC-style layout, invented)
// [book date, bank date or null, particulars, reference, amount (+ receipt, - payment), bank narration]
const OPEN = 500000;
const bank = [
  ['02-11-2026', '02-11-2026', 'Demo Retail Pvt Ltd', 'NEFT N306261101', 141600, 'NEFT CR-N306261101-DEMO RETAIL PVT LTD'],
  ['04-11-2026', '07-11-2026', 'Demo Steel Traders', '100231', -95000, 'CHQ PAID-100231-DEMO STEEL TRADERS'],
  ['06-11-2026', '06-11-2026', 'Demo Packaging Co', 'RTGS R311262207', -69030, 'RTGS DR-R311262207-DEMO PACKAGING CO'],
  ['10-11-2026', '12-11-2026', 'Demo Builders LLP', '445512', 100300, 'CLG CHQ DEP-445512-DEMO BUILDERS LLP'],
  ['12-11-2026', '12-11-2026', 'Salaries for October 2026', 'BULK 2026110012', -285000, 'BULK SALARY UPLOAD-2026110012'],
  ['14-11-2026', '14-11-2026', 'GST Payable (CPIN 26112700012345)', 'CPIN 26112700012345', -48600, 'GST PAYMENT-CPIN 26112700012345'],
  ['18-11-2026', '18-11-2026', 'Demo Mart', 'UPI 631822104455', 59000, 'UPI-DEMO MART-631822104455'],
  ['20-11-2026', '24-11-2026', 'Demo Office Supplies', '100232', -44800, 'CHQ PAID-100232-DEMO OFFICE SUPPLIES'],
  ['24-11-2026', '27-11-2026', 'Demo Electricals Pvt Ltd', '100233', -59000, 'CHQ PAID-100233-DEMO ELECTRICALS'],
  ['26-11-2026', null, 'Demo Hotels & Resorts', '778812', 70800, ''],
  ['28-11-2026', null, 'Demo Furniture House', '100234', -88500, ''],
  [null, '21-11-2026', '', '', 23600, 'NEFT CR-N325260981-DEMO MART'],
  [null, '25-11-2026', '', '', -12500, 'ACH D- DEMO INSURANCE CO-PREMIUM 9930021'],
  [null, '30-11-2026', '', '', -590, 'CHGS FOR NEFT/RTGS NOV 2026 INCL GST'],
  [null, '30-11-2026', '', '', 1245, 'CREDIT INTEREST CAPITALISED'],
];
// one receipt in the books that the bank shows as two credits
const split = ['16-11-2026', 'Demo Builders LLP', 'NEFT N320261655', 200000, [['17-11-2026', 120000, 'NEFT CR-N321261701-DEMO BUILDERS LLP'], ['17-11-2026', 80000, 'NEFT CR-N321261702-DEMO BUILDERS LLP']]];

const book = [['Demo Engineering Pvt Ltd'], ['Demo Bank A/c (current account) - Ledger', '1-Nov-2026 to 30-Nov-2026'], [],
  ['Date', 'Particulars', 'Vch Type', 'Chq./Ref. No.', 'Debit', 'Credit'],
  ['01-11-2026', 'Opening Balance', '', '', OPEN, '']];
const bookLines = [...bank.filter((b) => b[0]).map((b) => [b[0], b[2], b[3], b[4]]), [split[0], split[1], split[2], split[3]]]
  .sort((a, b) => a[0].split('-').reverse().join('').localeCompare(b[0].split('-').reverse().join('')));
let bookBal = OPEN;
for (const [d, p, ref, a] of bookLines) { book.push([d, p, a > 0 ? 'Receipt' : 'Payment', ref, a > 0 ? a : '', a < 0 ? -a : '']); bookBal = r2(bookBal + a); }
book.push(['', 'Closing Balance', '', '', bookBal, '']);
W('sample-bank-book.csv', book);

const stmtLines = [...bank.filter((b) => b[1]).map((b) => [b[1], b[5], b[3], b[4]]), ...split[4].map(([d, a, n]) => [d, n, '', a])]
  .sort((a, b) => a[0].split('-').reverse().join('').localeCompare(b[0].split('-').reverse().join('')));
const stmt = [['DEMO BANK LTD - Statement of account'], ['Account: DEMO ENGINEERING PVT LTD  A/c no. XXXXXXXX4321', 'From 01/11/2026 to 30/11/2026'], [],
  ['Date', 'Narration', 'Chq./Ref.No.', 'Value Dt', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance']];
let bankBal = OPEN;
for (const [d, n, ref, a] of stmtLines) {
  bankBal = r2(bankBal + a);
  const chq = /^\d{6}$/.test(ref) ? ref : (n.match(/[NR]\d{9}|\d{12}|CPIN \d+|\d{10}/)?.[0] || '');
  stmt.push([d.replace(/-/g, '/'), n, chq, d.replace(/-/g, '/'), a < 0 ? -a : '', a > 0 ? a : '', bankBal]);
}
W('sample-bank-statement.csv', stmt);

// ------------------------------------------------------------ party ledger: ours and theirs (Demo Steel Traders)
const ours = [['Demo Engineering Pvt Ltd'], ['Ledger: Demo Steel Traders', '1-Oct-2026 to 15-Dec-2026'], [],
  ['Date', 'Particulars', 'Vch Type', 'Ref. No.', 'Debit', 'Credit'],
  ['01-10-2026', 'Opening Balance', '', '', '', 120000],
  ['05-10-2026', 'Purchase', 'Purchase', 'SST/26-27/0251', '', 212400],
  ['15-10-2026', 'Demo Bank A/c', 'Payment', 'NEFT N288261544', 120000, ''],
  ['02-11-2026', 'Purchase', 'Purchase', 'SST/26-27/0298', '', 141600],
  ['10-11-2026', 'Demo Bank A/c', 'Payment', 'NEFT N314260921', 212400, ''],
  ['20-11-2026', 'Purchase', 'Purchase', 'SST/26-27/0333', '', 94400],
  ['28-11-2026', 'Purchase returns (10 plates rejected)', 'Debit Note', 'DN/26-27/014', 11800, ''],
  ['05-12-2026', 'Demo Bank A/c', 'Payment', 'NEFT N339260412', 141600, ''],
];
W('sample-ledger-ours.csv', ours);
const theirs = [['Demo Steel Traders'], ['Ledger account: Demo Engineering Pvt Ltd', 'Period 01/10/2026 - 15/12/2026'], [],
  ['Date', 'Particulars', 'Voucher No.', 'Debit', 'Credit', 'Balance']];
let tb = 120000;
theirs.push(['01-10-2026', 'Opening Balance', '', tb, '', `${tb} Dr`]);
for (const [d, p, ref, dr, cr] of [
  ['05-10-2026', 'Sales', 'SST/26-27/0251', 212400, ''],
  ['16-10-2026', 'Receipt - NEFT N288261544', 'RV/26-27/0611', '', 120000],
  ['02-11-2026', 'Sales', 'SST/26-27/0298', 141600, ''],
  ['11-11-2026', 'Receipt - NEFT N314260921', 'RV/26-27/0702', '', 212400],
  ['20-11-2026', 'Sales', 'SST/26-27/0333', 94990, ''],
  ['07-12-2026', 'Receipt - NEFT N339260412', 'RV/26-27/0788', '', 141600],
  ['10-12-2026', 'Sales', 'SST/26-27/0388', 96760, ''],
  ['14-12-2026', 'Credit note - rate difference', 'CN/26-27/112', '', 1180],
]) { tb = r2(tb + (dr || 0) - (cr || 0)); theirs.push([d, p, ref, dr, cr, `${Math.abs(tb)} ${tb >= 0 ? 'Dr' : 'Cr'}`]); }
W('sample-ledger-theirs.csv', theirs);

// ------------------------------------------------------------ receivables (as of 15-12-2026)
const C = {
  retail: ['Demo Retail Pvt Ltd', gst('27', 'ZZZCA1001A'), 'accounts@demo-retail.example.com'],
  build: ['Demo Builders LLP', gst('29', 'ZZZFB1002B'), 'payables@demo-builders.example.com'],
  mart: ['Demo Mart', gst('27', 'ZZZPM1003C'), ''],
  hotel: ['Demo Hotels & Resorts', gst('30', 'ZZZCH1004D'), 'finance@demo-hotels.example.com'],
  hosp: ['Demo Hospital Trust', gst('27', 'ZZZTH1005E'), 'purchase@demo-hospital.example.com'],
  inter: ['Demo Interiors', '', ''],
};
const rec = [['Demo Engineering Pvt Ltd'], ['Bills Receivable as on 15-12-2026'], [],
  ['Date', 'Ref. No.', "Party's Name", 'GSTIN/UIN', 'Opening Amount', 'Pending Amount', 'Due on', 'Email']];
const addDays = (dmy, n) => { const [d, m, y] = dmy.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${String(t.getUTCDate()).padStart(2, '0')}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${t.getUTCFullYear()}`; };
// [date, ref, customer, amount, pending, credit days]
for (const [d, ref, k, amt, pend, days] of [
  ['18-06-2026', 'MH/0712', 'inter', 64900, 64900, 30],
  ['22-07-2026', 'MH/0788', 'retail', 236000, 86000, 30],
  ['14-08-2026', 'MH/0841', 'hotel', 177000, 177000, 45],
  ['05-09-2026', 'MH/0903', 'build', 312700, 312700, 60],
  ['29-09-2026', 'MH/0955', 'mart', 47200, 22200, 15],
  ['15-10-2026', 'MH/1004', 'hosp', 141600, 141600, 30],
  ['03-11-2026', 'MH/1002', 'build', 100300, 100300, 60],
  ['12-11-2026', 'MH/1031', 'retail', 141600, 141600, 30],
  ['20-11-2026', 'MH/1046', 'hotel', 70800, 70800, 45],
  ['01-12-2026', 'MH/1077', 'mart', 59000, 59000, 15],
  ['09-12-2026', 'MH/1093', 'hosp', 94400, 94400, 30],
  ['12-12-2026', 'MH/1101', 'retail', 118000, 118000, 30],
]) rec.push([d, ref, C[k][0], C[k][1], amt, pend, addDays(d, days), C[k][2]]);
W('sample-receivables.csv', rec);

// ------------------------------------------------------------ journal vouchers
W('sample-journal.csv', [['Date', 'Voucher Type', 'Voucher No.', 'Ledger', 'Debit', 'Credit', 'Narration'],
  ['30-11-2026', 'Journal', 'JV/26-27/041', 'Depreciation', 42500, '', 'Depreciation for November 2026 on written-down value'],
  ['30-11-2026', 'Journal', 'JV/26-27/041', 'Accumulated Depreciation - Plant and Machinery', '', 31200, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/041', 'Accumulated Depreciation - Computers', '', 11300, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/042', 'Salaries', 312000, '', 'Salary for November 2026 payable'],
  ['30-11-2026', 'Journal', 'JV/26-27/042', 'Salary Payable', '', 271400, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/042', 'PF Payable', '', 27800, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/042', 'ESI Payable', '', 1200, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/042', 'Professional Tax Payable', '', 2400, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/042', 'TDS on Salary Payable', '', 9200, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/043', 'Audit Fees', 75000, '', 'Provision for statutory audit fees FY 2026-27'],
  ['30-11-2026', 'Journal', 'JV/26-27/043', 'Provision for Expenses', '', 75000, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/044', 'Rent', 90000, '', 'Rent for November 2026, TDS under section 194-I'],
  ['30-11-2026', 'Journal', 'JV/26-27/044', 'Demo Properties LLP', '', 81000, ''],
  ['30-11-2026', 'Journal', 'JV/26-27/044', 'TDS on Rent Payable', '', 9000, ''],
]);

// ------------------------------------------------------------ purchase register for Tally
const SUP = { steel: ['Demo Steel Traders', gst('27', 'ZZZFS1001Z')], pack: ['Demo Packaging Co', gst('29', 'ZZZCP1002Z')], elec: ['Demo Electricals Pvt Ltd', gst('27', 'ZZZCE1006Z')],
  cons: ['Demo Consultants', gst('07', 'ZZZFK1008Z')], office: ['Demo Office Supplies', gst('27', 'ZZZPO1005Z')] };
const pr = [['Supplier Invoice Date', 'Supplier Invoice No.', 'Supplier Name', 'GSTIN', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value', 'Narration']];
for (const [d, inv, k, taxable, rate, narr] of [
  ['02-11-2026', 'SST/26-27/0298', 'steel', 120000, 18, 'MS plates 10 mm, 2 t'],
  ['03-11-2026', 'DPC-7781', 'pack', 58400, 18, 'Corrugated boxes'],
  ['20-11-2026', 'SST/26-27/0333', 'steel', 80000, 18, 'MS angles'],
  ['22-11-2026', 'DE/91', 'elec', 42372.88, 18, 'Cables and switchgear'],
  ['25-11-2026', 'DC/2026/144', 'cons', 75000, 18, 'Consultancy for November'],
  ['27-11-2026', 'OS/26-27/207', 'office', 8928.57, 12, 'Stationery'],
]) {
  const inter = SUP[k][1].slice(0, 2) !== '27';
  const tax = r2((taxable * rate) / 100), half = r2(tax / 2);
  const total = Math.round(taxable + (inter ? tax : half * 2));
  pr.push([d, inv, SUP[k][0], SUP[k][1], taxable, inter ? tax : '', inter ? '' : half, inter ? '' : half, total, narr]);
}
W('sample-purchase-tally.csv', pr);

// ------------------------------------------------------------ payroll (December 2026)
const pay = [['Employee Code', 'Employee Name', 'UAN', 'ESI IP No.', 'Basic', 'DA', 'HRA', 'Other Allowances', 'Gross', 'LOP Days', 'Professional Tax', 'TDS', 'Advance Recovery', 'EPS Member']];
for (const [code, name, basic, da, hra, oth, lop, pt, tds, adv, eps] of [
  ['E001', 'Demo Employee A (Plant Manager)', 45000, 0, 18000, 12000, 0, 200, 4200, 0, 'Y'],
  ['E002', 'Demo Employee B (Accountant)', 18000, 2000, 8000, 4000, 0, 200, 0, 2000, 'Y'],
  ['E003', 'Demo Employee C (Supervisor)', 14000, 1000, 5000, 2500, 0, 200, 0, 0, 'Y'],
  ['E004', 'Demo Employee D (Machine Operator)', 10500, 1500, 3000, 2000, 2, 200, 0, 0, 'Y'],
  ['E005', 'Demo Employee E (Helper)', 9000, 1000, 2000, 1500, 0, 175, 0, 0, 'Y'],
  ['E006', 'Demo Employee F (Helper)', 9000, 1000, 2000, 1500, 4, 175, 0, 500, 'Y'],
  ['E007', 'Demo Employee G (Store Keeper)', 12500, 1500, 4000, 2000, 0, 200, 0, 0, 'Y'],
  ['E008', 'Demo Employee H (Security, joined at 60)', 11000, 1000, 3000, 1000, 0, 200, 0, 0, 'N'],
]) {
  const i = Number(code.slice(1));
  const full = basic + da + hra + oth;
  const gross = lop ? Math.round((full * (31 - lop)) / 31) : full;
  const f = lop ? (31 - lop) / 31 : 1;
  pay.push([code, name, `9999000000${String(i).padStart(2, '0')}`, gross <= 21000 ? `99990000${String(i).padStart(2, '0')}` : '',
    Math.round(basic * f), Math.round(da * f), Math.round(hra * f), Math.round(oth * f), gross, lop, pt, tds, adv, eps]);
}
W('sample-payroll.csv', pay);

// ------------------------------------------------------------ stock movements (April to December 2026)
const st = [['Date', 'Voucher Type', 'Item', 'Inward Qty', 'Outward Qty', 'Unit', 'Rate', 'Value']];
const mv = (d, t, item, unit, qin, qout, rate) => st.push([d, t, item, qin || '', qout || '', unit, qin ? rate : '', qin ? r2(qin * rate) : '']);
mv('01-04-2026', 'Opening Balance', 'MS Plate 10 mm', 'kg', 4000, 0, 62);
mv('01-04-2026', 'Opening Balance', 'MS Angle 50x50', 'kg', 2500, 0, 58);
mv('01-04-2026', 'Opening Balance', 'Welding Rod 3.15 mm', 'pkt', 120, 0, 410);
mv('01-04-2026', 'Opening Balance', 'Hydraulic Pump HP-20', 'nos', 6, 0, 18500);
mv('01-04-2026', 'Opening Balance', 'Paint Primer Grey', 'ltr', 300, 0, 240);
mv('18-04-2026', 'Purchase', 'MS Plate 10 mm', 'kg', 6000, 0, 64.5);
mv('25-04-2026', 'Stock Journal (issue)', 'MS Plate 10 mm', 'kg', 0, 5200);
mv('02-05-2026', 'Sales', 'Hydraulic Pump HP-20', 'nos', 0, 1);
mv('10-05-2026', 'Stock Journal (issue)', 'MS Angle 50x50', 'kg', 0, 1800);
mv('22-05-2026', 'Material Out', 'Welding Rod 3.15 mm', 'pkt', 0, 60);
mv('04-06-2026', 'Purchase', 'MS Angle 50x50', 'kg', 3000, 0, 59.75);
mv('19-06-2026', 'Purchase', 'Paint Primer Grey', 'ltr', 200, 0, 255);
mv('12-07-2026', 'Purchase', 'MS Plate 10 mm', 'kg', 5000, 0, 66);
mv('28-07-2026', 'Stock Journal (issue)', 'MS Plate 10 mm', 'kg', 0, 6400);
mv('06-08-2026', 'Material Out', 'Paint Primer Grey', 'ltr', 0, 180);
mv('21-08-2026', 'Purchase', 'Welding Rod 3.15 mm', 'pkt', 100, 0, 425);
mv('09-09-2026', 'Stock Journal (issue)', 'MS Angle 50x50', 'kg', 0, 2100);
mv('30-09-2026', 'Material Out', 'Welding Rod 3.15 mm', 'pkt', 0, 90);
mv('14-10-2026', 'Purchase', 'MS Plate 10 mm', 'kg', 4500, 0, 63);
mv('03-11-2026', 'Stock Journal (issue)', 'MS Plate 10 mm', 'kg', 0, 4100);
mv('17-11-2026', 'Purchase', 'MS Angle 50x50', 'kg', 2000, 0, 61);
mv('26-11-2026', 'Material Out', 'Paint Primer Grey', 'ltr', 0, 140);
mv('08-12-2026', 'Purchase', 'Welding Rod 3.15 mm', 'pkt', 80, 0, 432);
mv('15-12-2026', 'Stock Journal (issue)', 'MS Plate 10 mm', 'kg', 0, 2300);
mv('22-12-2026', 'Material Out', 'Welding Rod 3.15 mm', 'pkt', 0, 70);
W('sample-stock.csv', st);

console.log('bank book closing', bookBal, 'bank closing', bankBal);
