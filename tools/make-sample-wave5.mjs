// Generates the fictitious samples for the fifth wave of apps (served at /samples/):
//   sample-isd-invoices.csv       input-service invoices received by an ISD in April 2026
//   sample-isd-recipients.csv     the company's registrations and their turnover in 2025-26
//   sample-itc-purchases.csv      a purchase register with blocked-credit and reverse-charge items
//   sample-einv-books.csv         a sales register for April 2026
//   sample-einv-irn.csv           the e-invoices (IRNs) reported for the same month
//   sample-ewb.csv                the e-way bills generated for the same month
//   sample-intercompany.csv       intercompany ledgers of three group companies
//   sample-tb-holdings.csv, sample-tb-steel.csv, sample-tb-logistics.csv   trial balances at 31-03-2026
//   sample-leases.csv             a lease register
//   sample-receivables-ageing.csv open invoices at 31-03-2026 with remarks
//   sample-forex-items.csv        open foreign-currency items at 31-03-2026
//   sample-budget.csv, sample-actuals.csv   FY 2026-27 budget and actuals to November
//   sample-expense-claims.csv     employee expense claims for June 2026
// Every name is invented ("Demo ..."), and every GSTIN has a ZZZ PAN.
import { writeFileSync } from 'node:fs';
import { gstinCheckChar } from '../public/recon.js';

const r2 = (n) => Math.round(n * 100) / 100;
const csv = (rows) => `${rows.map((r) => r.map((v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : v ?? '')).join(',')).join('\r\n')}\r\n`;
const W = (f, rows) => writeFileSync(new URL(`../public/samples/${f}`, import.meta.url), csv(rows));
const G = (state, pan, code = '1') => { const s = `${state}${pan}${code}Z`; return s + gstinCheckChar(s); };
const pad = (n) => String(n).padStart(2, '0');
const d = (y, m, day) => `${pad(day)}-${pad(m)}-${y}`;

// ------------------------------------------------------------ ISD
const PAN = 'ZZZDG1234Q';
const ISD = G('27', PAN, '9');
const REC = [[G('27', PAN), 'Demo Industries - Pune plant', 420000000], [G('29', PAN), 'Demo Industries - Bengaluru office', 180000000],
  [G('33', PAN), 'Demo Industries - Chennai depot', 90000000], [G('07', PAN), 'Demo Industries - Delhi sales office', 60000000], [G('24', PAN), 'Demo Industries - Sanand unit (new)', 0]];
W('sample-isd-recipients.csv', [['GSTIN', 'Name', 'Turnover 2025-26'], ...REC]);
const intra = (v, rt = 18) => ['', r2(v * rt / 200), r2(v * rt / 200)];
const inter = (v, rt = 18) => [r2(v * rt / 100), '', ''];
W('sample-isd-invoices.csv', [['Supplier', 'Supplier GSTIN', 'Invoice No', 'Invoice Date', 'Service', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'For', 'Type', 'Ineligible'],
  ['Demo Audit & Co LLP', G('27', 'ZZZDA1001A'), 'DA/26/014', d(2026, 4, 3), 'Statutory audit fees', 1200000, ...intra(1200000), 'All', 'Invoice', ''],
  ['Demo ERP Solutions Pvt Ltd', G('29', 'ZZZDE1002B'), 'DE/2026/0412', d(2026, 4, 5), 'ERP licence and support (annual)', 2500000, ...inter(2500000), 'All', 'Invoice', ''],
  ['Demo Media House Ltd', G('27', 'ZZZDM1003C'), 'MH-118', d(2026, 4, 8), 'Brand advertising campaign', 800000, ...intra(800000), 'All', 'Invoice', ''],
  ['Demo Legal Advisors LLP', G('33', 'ZZZDL1004D'), 'DLA/45', d(2026, 4, 10), 'Legal opinion on Chennai land lease', 150000, ...inter(150000), G('33', PAN), 'Invoice', ''],
  ['Demo Management Consultants', G('27', 'ZZZDC1005E'), 'MC/2026/07', d(2026, 4, 12), 'Plant efficiency study (Pune and Bengaluru)', 600000, ...intra(600000), `${G('27', PAN)}; ${G('29', PAN)}`, 'Invoice', ''],
  ['Demo Recruiters Pvt Ltd', G('07', 'ZZZDR1006F'), 'DR/0091', d(2026, 4, 14), 'Hiring for the Sanand unit', 300000, ...inter(300000), 'Gujarat', 'Invoice', ''],
  ['Demo Country Club', G('27', 'ZZZDK1007G'), 'CC/556', d(2026, 4, 15), 'Corporate club membership', 200000, ...intra(200000), 'All', 'Invoice', 'Yes'],
  ['Demo ERP Solutions Pvt Ltd', G('29', 'ZZZDE1002B'), 'DE/CN/0031', d(2026, 4, 20), 'Credit for service downtime', 100000, ...inter(100000), 'All', 'Credit note', ''],
  ['Demo Telecom Ltd', G('27', 'ZZZDT1008H'), 'TEL/APR/2201', d(2026, 4, 25), 'Leased line and MPLS network', 400000, ...intra(400000), 'All', 'Invoice', ''],
  ['Demo Training Institute', G('29', 'ZZZDI1009J'), 'TI/88', d(2026, 4, 28), 'Sales training for the Delhi team', 120000, ...inter(120000), 'Delhi', 'Invoice', ''],
]);

// ------------------------------------------------------------ Blocked ITC and reverse charge
const OUR = G('27', 'ZZZDP1234R');
const U = ''; // unregistered supplier
const pr = (sup, gstin, inv, day, desc, hsn, val, rt, { rc = 'N', igst = false, charge = true } = {}) => {
  const t = !charge ? ['', '', ''] : igst ? [r2(val * rt / 100), '', ''] : ['', r2(val * rt / 200), r2(val * rt / 200)];
  return [sup, gstin, inv, d(2026, 4, day), desc, hsn, val, ...t, charge || rc === 'Y' ? rt : '', rc];
};
W('sample-itc-purchases.csv', [['Supplier', 'GSTIN', 'Invoice No', 'Invoice Date', 'Description', 'HSN/SAC', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'GST Rate', 'Reverse Charge'],
  pr('Demo Steel Traders', G('27', 'ZZZFS1001Z'), 'ST/1021', 2, 'HR coils', '7208', 1850000, 18),
  pr('Demo Packaging Co', G('29', 'ZZZCP1002Z'), 'PK/553', 3, 'Corrugated boxes', '4819', 240000, 5, { igst: true }),
  pr('Demo Caterers', G('27', 'ZZZDC2001K'), 'CAT/77', 4, 'Canteen catering for staff', '996334', 180000, 5),
  pr('Demo Insurance Co Ltd', G('27', 'ZZZDI2002L'), 'GMC/2026', 5, 'Group mediclaim policy', '997133', 450000, 18),
  pr('Demo Motors Pvt Ltd', G('27', 'ZZZDM2003M'), 'DM/INV/310', 6, 'Purchase of motor car for director', '8703', 1600000, 18),
  pr('Demo Motors Pvt Ltd', G('27', 'ZZZDM2003M'), 'DM/SV/88', 18, 'Car servicing', '998714', 18000, 18),
  pr('Demo Country Club', G('27', 'ZZZDK1007G'), 'CC/601', 7, 'Club membership fees', '999652', 90000, 18),
  pr('Demo Gift Gallery', G('27', 'ZZZDG2004N'), 'GG/45', 8, 'Diwali gift hampers for dealers', '9505', 150000, 18),
  pr('Demo Builders', G('27', 'ZZZDB2005P'), 'DB/12', 9, 'Construction of new office floor', '995411', 2200000, 18),
  pr('Demo Cabs', G('27', 'ZZZDC2006Q'), 'CB/391', 10, 'Cab hire for visitors', '996601', 35000, 5),
  pr('Demo Roadways', U, 'DR/551', 11, 'Freight inward - coils from Raigad', '996511', 85000, 5, { charge: false }),
  pr('Demo Logistics Pvt Ltd', G('27', 'ZZZDL2007R'), 'DLP/220', 12, 'Freight outward', '996511', 60000, 18, { charge: true }),
  pr('Adv. Demo Sharma', U, 'AS/26/4', 13, 'Legal fees for recovery suit', '998212', 75000, 18, { charge: false }),
  pr('Demo Security Services Pvt Ltd', G('27', 'ZZZDS2008S'), 'SS/APR', 14, 'Security services April', '998525', 120000, 18),
  pr('Demo Guards (proprietor)', G('27', 'ZZZDG2009T'), 'G/104', 14, 'Security guards for warehouse', '998525', 48000, 18, { charge: false }),
  pr('Mr Demo Director', U, 'SF/1', 15, 'Sitting fees for board meeting', '998399', 40000, 18, { charge: false }),
  pr('Demo Cloud Inc (USA)', U, 'INV-88812', 16, 'Import of services - cloud hosting', '998315', 520000, 18, { charge: false }),
  pr('Mrs Demo Landlord', U, 'RENT/APR', 1, 'Office rent April - Andheri', '997212', 300000, 18, { charge: false }),
  pr('Demo Scrap Dealer', U, 'SC/12', 17, 'Purchase of metal scrap', '7204', 95000, 18, { charge: false }),
  pr('Adv. Demo Mehta', U, 'AM/31', 19, 'Legal fees - contract review', '998212', 50000, 18, { rc: 'Y', charge: false }),
  pr('Demo Event Managers', G('27', 'ZZZDE2010U'), 'EV/9', 20, 'Sponsorship of trade fair stall', '998397', 200000, 18, { charge: false }),
  pr('Demo Office Supplies', G('27', 'ZZZDO2011V'), 'OS/301', 21, 'Stationery and toner', '4820', 22000, 18),
  pr('Demo Electricals', G('27', 'ZZZDE2012W'), 'DE/88', 22, 'Repairs to factory wiring', '995461', 65000, 18),
  pr('Demo Hotels Ltd', G('07', 'ZZZDH2013X'), 'DH/7781', 23, 'Hotel stay for Delhi dealer meet', '996311', 140000, 18, { igst: true }),
]);

// ------------------------------------------------------------ E-invoice and e-way bill
const SELLER = OUR;
const BUY = [[G('29', 'ZZZCB2002Z'), 'Demo Buildcon Pvt Ltd'], [G('27', 'ZZZCA1001A'), 'Demo Auto Components Ltd'], [G('24', 'ZZZCG1003C'), 'Demo Gujarat Fabricators'], [G('33', 'ZZZCT1004D'), 'Demo Tamil Engineering']];
const books = [['Invoice No', 'Invoice Date', 'Customer GSTIN', 'Customer Name', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value', 'Voucher Type']];
const irn = [['Doc No', 'Doc Date', 'Buyer GSTIN', 'IRN', 'Ack No', 'Ack Date', 'Assessable Value', 'Total Invoice Value', 'Status']];
const ewb = [['EWB No', 'EWB Date', 'Doc No', 'Doc Date', 'To GSTIN', 'Total Invoice Value', 'Status', 'Valid Upto']];
const hex = (n) => (n * 2654435761 % 4294967296).toString(16).padStart(8, '0');
for (let i = 1; i <= 24; i++) {
  const day = Math.min(28, 1 + i);
  const [g, name] = i % 7 === 0 ? ['', 'Cash sales - counter'] : BUY[i % BUY.length];
  const val = 30000 + ((i * 37) % 11) * 15000;
  const inter2 = g && g.slice(0, 2) !== '27';
  const tx = r2(val * 0.18);
  const total = r2(val + tx);
  const no = `DP/26-27/${pad(i + 100)}`;
  books.push([no, d(2026, 4, day), g, name, val, inter2 ? tx : '', inter2 ? '' : r2(tx / 2), inter2 ? '' : r2(tx / 2), total, 'Sales']);
  const id = `${hex(i)}${hex(i + 50)}${hex(i + 99)}${hex(i + 7)}${hex(i + 3)}${hex(i + 11)}${hex(i + 21)}${hex(i + 31)}`;
  if (g && i !== 9) { // invoice 9 was never reported to the IRP
    let tval = val, ack = d(2026, 4, day), st = 'ACT', buyer = g;
    if (i === 5) tval = val + 5000; // value differs
    if (i === 12) ack = d(2026, 5, 30); // reported late
    if (i === 16) st = 'CNL'; // cancelled on the IRP, still in the books
    if (i === 18) buyer = BUY[(i + 1) % BUY.length][0]; // wrong buyer GSTIN
    irn.push([no, d(2026, 4, day), buyer, id, `11262${pad(i)}0000${i}`, ack, tval, r2(tval * 1.18), st]);
  }
  if (total > 50000 && i !== 10 && i !== 20) ewb.push([`3410${pad(i)}5566${pad(i)}`, d(2026, 4, day), no, d(2026, 4, day), g || 'URP', i === 14 ? total - 20000 : total, 'Active', d(2026, 4, Math.min(30, day + 2))]);
}
books.push(['DP/CN/26-27/01', d(2026, 4, 27), BUY[0][0], BUY[0][1], -20000, -3600, '', '', -23600, 'Credit Note']);
irn.push(['DP/CN/26-27/01', d(2026, 4, 27), BUY[0][0], 'c'.repeat(64), '112627000099', d(2026, 4, 27), 20000, 23600, 'ACT']);
irn.push(['DP/26-27/199', d(2026, 4, 29), BUY[1][0], 'f'.repeat(64), '112629000199', d(2026, 4, 29), 75000, 88500, 'ACT']); // IRN not in the books
ewb.push(['341099556699', d(2026, 4, 30), 'DC/26-27/07', d(2026, 4, 30), BUY[2][0], 140000, 'Active', d(2026, 5, 3)]); // stock transfer challan not in the sales register
W('sample-einv-books.csv', books);
W('sample-einv-irn.csv', irn);
W('sample-ewb.csv', ewb);
void SELLER;

// ------------------------------------------------------------ Intercompany
const HO = 'Demo Holdings Ltd', ST = 'Demo Steel Pvt Ltd', LG = 'Demo Logistics Pvt Ltd';
const ic = [['Entity', 'Counterparty', 'Date', 'Reference', 'Narration', 'Debit', 'Credit']];
const e = (ent, party, date, ref, desc, dr, cr) => ic.push([ent, party, date, ref, desc, dr || '', cr || '']);
// Holdings sells steel sheets to Steel and lends it money; Logistics carries goods for both.
e(HO, ST, d(2026, 1, 10), 'HO/INV/501', 'Sale of sheets', 1180000); e(ST, 'Demo Holdings Limited', d(2026, 1, 11), 'HO/INV/501', 'Purchase of sheets', 0, 1180000);
e(HO, ST, d(2026, 2, 12), 'HO/INV/522', 'Sale of sheets', 944000); e(ST, 'Demo Holdings Limited', d(2026, 2, 14), 'HO/INV/522', 'Purchase of sheets', 0, 944000);
e(HO, ST, d(2026, 3, 28), 'HO/INV/547', 'Sale of coils', 590000); // in transit at year end: not in Steel's books
e(HO, ST, d(2026, 2, 20), 'UTR 7788123401', 'Receipt from Steel', 0, 1180000); e(ST, 'Demo Holdings Limited', d(2026, 2, 19), 'UTR 7788123401', 'Payment to Holdings', 1180000);
e(HO, ST, d(2026, 3, 15), 'LOAN-01', 'Loan given', 2500000); e(ST, 'Demo Holdings Limited', d(2026, 3, 15), 'LOAN-01', 'Loan received', 0, 2500000);
e(HO, ST, d(2026, 3, 31), 'INT-Q4', 'Interest on loan', 25000); e(ST, 'Demo Holdings Limited', d(2026, 3, 31), 'INT-Q4', 'Interest on loan', 0, 22500); // TDS booked net
e(LG, HO, d(2026, 1, 31), 'LG/FRT/104', 'Freight for January', 236000); e(HO, LG, d(2026, 2, 2), 'LG/FRT/104', 'Freight for January', 0, 236000);
e(LG, HO, d(2026, 2, 28), 'LG/FRT/131', 'Freight for February', 177000); e(HO, LG, d(2026, 3, 3), 'LG/FRT/131', 'Freight for February', 0, 177000);
e(LG, HO, d(2026, 3, 31), 'LG/FRT/158', 'Freight for March', 212400); // not yet booked by Holdings
e(HO, LG, d(2026, 3, 10), 'UTR 7788129912', 'Payment to Logistics', 413000); e(LG, HO, d(2026, 3, 11), 'UTR 7788129912', 'Receipt from Holdings', 0, 413000);
e(LG, 'Demo Steel Private Limited', d(2026, 2, 15), 'LG/FRT/140', 'Freight for coils', 118000); e(ST, LG, d(2026, 2, 16), 'LG/FRT/140', 'Freight for coils', 0, 118000);
e(LG, 'Demo Steel Private Limited', d(2026, 3, 20), 'LG/FRT/151', 'Freight for coils', 94400); e(ST, LG, d(2026, 3, 21), 'LG/FRT/151', 'Freight for coils', 0, 94400);
e(ST, LG, d(2026, 3, 25), 'UTR 7788130077', 'Payment to Logistics', 118000); e(LG, 'Demo Steel Private Limited', d(2026, 3, 26), 'UTR 7788130077', 'Receipt from Steel', 0, 118000);
e(HO, 'Demo Bank Charges', d(2026, 3, 31), '', 'Bank charges', 1500);
W('sample-intercompany.csv', ic);

// ------------------------------------------------------------ Trial balances for consolidation (31-03-2026)
// Holdings owns 80% of Steel (bought when Steel's equity was ₹3.5 crore) and 60% of Logistics (bought when its
// equity was ₹1.15 crore). At the year end an invoice from Holdings to Steel is in transit and Holdings has not
// booked Logistics' March freight bill: the intercompany figures do not quite cancel, as in real life.
const TBH = ['Particulars', 'Group', 'Debit', 'Credit'];
const row = ([name, group, bal]) => [name, group, bal > 0 ? bal : '', bal < 0 ? -bal : ''];
const tbFile = (f, list) => {
  const close = list.filter((x) => /closing stock/i.test(x[0])).reduce((a, x) => a + x[2], 0);
  const s = r2(list.reduce((a, x) => a + x[2], 0) - close);
  if (Math.abs(s) > 0.01) throw new Error(`${f} is out by ${s}`);
  W(f, [TBH, ...list.map(row)]);
};
const bank = (list) => { const s = r2(list.filter((x) => !/closing stock/i.test(x[0])).reduce((a, x) => a + x[2], 0)); return [...list, ['Demo Bank Current Account', 'Bank Accounts', -s]]; };
tbFile('sample-tb-holdings.csv', bank([
  ['Share Capital', 'Capital Account', -50000000], ['General Reserve', 'Reserves & Surplus', -30000000], ['Term Loan - Demo Bank', 'Secured Loans', -20000000],
  ['Investment in Demo Steel Pvt Ltd', 'Investments', 32000000], ['Investment in Demo Logistics Pvt Ltd', 'Investments', 6000000],
  ['Loan to Demo Steel Pvt Ltd', 'Loans & Advances (Asset)', 2500000], ['Demo Steel Pvt Ltd', 'Sundry Debtors', 2950000],
  ['Plant & Machinery', 'Fixed Assets', 60000000], ['Accumulated Depreciation', 'Fixed Assets', -14000000],
  ['Other Debtors', 'Sundry Debtors', 18500000], ['Other Creditors', 'Sundry Creditors', -12000000], ['GST Payable', 'Duties & Taxes', -1450000],
  ['Opening Stock', 'Stock-in-Hand', 9000000], ['Closing Stock', 'Stock-in-Hand', 11000000],
  ['Sales', 'Sales Accounts', -120000000], ['Sales to Demo Steel Pvt Ltd', 'Sales Accounts', -23000000], ['Interest from Demo Steel Pvt Ltd', 'Indirect Incomes', -250000],
  ['Purchases', 'Purchase Accounts', 98000000], ['Freight - Demo Logistics Pvt Ltd', 'Direct Expenses', 3420000],
  ['Salaries and Wages', 'Indirect Expenses', 12000000], ['Interest on Term Loan', 'Indirect Expenses', 1900000], ['Depreciation', 'Indirect Expenses', 4800000],
  ['Other Expenses', 'Indirect Expenses', 5400000], ['Current Tax', 'Indirect Expenses', 2500000], ['Provision for Tax', 'Provisions', -2500000],
]));
tbFile('sample-tb-steel.csv', bank([
  ['Share Capital', 'Capital Account', -25000000], ['Reserves & Surplus', 'Reserves & Surplus', -14000000],
  ['Loan from Demo Holdings Ltd', 'Unsecured Loans', -2500000], ['Demo Holdings Ltd', 'Sundry Creditors', -2360000], ['Demo Logistics Pvt Ltd', 'Sundry Creditors', -94400],
  ['Plant & Machinery', 'Fixed Assets', 30000000], ['Accumulated Depreciation', 'Fixed Assets', -6000000],
  ['Other Debtors', 'Sundry Debtors', 15600000], ['Other Creditors', 'Sundry Creditors', -5200000],
  ['Opening Stock', 'Stock-in-Hand', 4200000], ['Closing Stock', 'Stock-in-Hand', 5000000],
  ['Sales', 'Sales Accounts', -72000000], ['Purchases', 'Purchase Accounts', 30000000], ['Purchases from Demo Holdings Ltd', 'Purchase Accounts', 22500000],
  ['Freight - Demo Logistics Pvt Ltd', 'Direct Expenses', 1800000], ['Wages', 'Direct Expenses', 6200000], ['Interest on loan - Demo Holdings Ltd', 'Indirect Expenses', 250000],
  ['Depreciation', 'Indirect Expenses', 2400000], ['Other Expenses', 'Indirect Expenses', 3800000], ['Current Tax', 'Indirect Expenses', 1100000], ['Provision for Tax', 'Provisions', -1100000],
]));
tbFile('sample-tb-logistics.csv', bank([
  ['Share Capital', 'Capital Account', -10000000], ['Reserves & Surplus', 'Reserves & Surplus', -2600000],
  ['Demo Holdings Ltd', 'Sundry Debtors', 212400], ['Demo Steel Pvt Ltd', 'Sundry Debtors', 94400],
  ['Vehicles', 'Fixed Assets', 14000000], ['Accumulated Depreciation', 'Fixed Assets', -3500000],
  ['Other Debtors', 'Sundry Debtors', 2600000], ['Other Creditors', 'Sundry Creditors', -1800000],
  ['Freight Income', 'Sales Accounts', -9000000], ['Freight from Demo Holdings Ltd', 'Sales Accounts', -3600000], ['Freight from Demo Steel Pvt Ltd', 'Sales Accounts', -1800000],
  ['Fuel and Tolls', 'Direct Expenses', 7200000], ['Driver Salaries', 'Direct Expenses', 3100000], ['Depreciation', 'Indirect Expenses', 1400000],
  ['Other Expenses', 'Indirect Expenses', 1093200], ['Current Tax', 'Indirect Expenses', 450000], ['Provision for Tax', 'Provisions', -450000],
]));

// ------------------------------------------------------------ Leases
W('sample-leases.csv', [['Premises', 'Start Date', 'Term (months)', 'Monthly Rent', 'Frequency', 'Payable', 'Escalation %', 'Escalation every (months)', 'IBR %', 'Initial Direct Costs'],
  ['Head office, Andheri (Mumbai)', d(2025, 4, 1), 60, 450000, 'Monthly', 'In advance', 5, 12, 9.5, 300000],
  ['Warehouse, Bhiwandi', d(2024, 10, 1), 36, 600000, 'Quarterly', 'In arrears', 0, 12, 9.5, 0],
  ['Factory land, Chakan', d(2022, 4, 1), 240, 2400000, 'Yearly', 'In advance', 10, 36, 8.75, 500000],
  ['Sales office, Bengaluru', d(2026, 1, 1), 36, 180000, 'Monthly', 'In advance', 5, 12, 9.5, 0],
  ['Guest house, Pune', d(2025, 6, 1), 11, 60000, 'Monthly', 'In advance', 0, 12, 9.5, 0],
  ['Showroom, Delhi', d(2026, 7, 1), 48, 250000, 'Monthly', 'In advance', 6, 12, 10, 150000],
]);

// ------------------------------------------------------------ Receivables ageing at 31-03-2026
const CUST = ['Demo Buildcon Pvt Ltd', 'Demo Auto Components Ltd', 'Demo Gujarat Fabricators', 'Demo Tamil Engineering', 'Demo Infra Projects', 'Demo Rail Systems', 'Demo Kitchens', 'Demo Pumps Ltd'];
const ag = [['Customer', 'Invoice No', 'Invoice Date', 'Due Date', 'Outstanding', 'Remarks']];
const days = [5, 12, 20, 28, 35, 41, 48, 55, 66, 72, 85, 95, 110, 130, 160, 200, 240, 280, 330, 400, 460, 30, 15, 8];
days.forEach((k, i) => {
  const inv = new Date(Date.UTC(2026, 2, 31) - k * 864e5);
  const due = new Date(inv.getTime() + (i % 3 === 0 ? 45 : 30) * 864e5);
  const f = (x) => `${pad(x.getUTCDate())}-${pad(x.getUTCMonth() + 1)}-${x.getUTCFullYear()}`;
  ag.push([CUST[i % CUST.length], `DP/${i < 18 ? '25-26' : '24-25'}/${pad(300 + i)}`, f(inv), f(due), 50000 + ((i * 53) % 17) * 25000, '']);
});
ag.push(['Demo Infra Projects', 'DP/24-25/188', d(2024, 9, 12), d(2024, 10, 27), 450000, 'Under dispute - quality claim, legal notice sent']);
ag.push(['Demo Realty Pvt Ltd', 'DP/24-25/102', d(2024, 6, 3), d(2024, 7, 3), 320000, 'Customer admitted to insolvency (NCLT)']);
ag.push(['Demo Kitchens', 'ADV/25-26/09', d(2026, 3, 20), '', -150000, 'Advance received, not yet adjusted']);
W('sample-receivables-ageing.csv', ag);

// ------------------------------------------------------------ Forex items at 31-03-2026
W('sample-forex-items.csv', [['Party', 'Type', 'Currency', 'Amount in FC', 'Booked Rate', 'INR Amount', 'Date', 'Reference'],
  ['Demo Machinery GmbH', 'Payable', 'EUR', 120000, 92.4, '', d(2026, 2, 14), 'IMP/EU/221'],
  ['Demo Components Inc', 'Payable', 'USD', 85000, 86.1, '', d(2026, 3, 2), 'IMP/US/078'],
  ['Demo Retail LLC', 'Receivable', 'USD', 140000, 85.6, '', d(2026, 1, 25), 'EXP/US/310'],
  ['Demo Trading FZE', 'Receivable', 'AED', 220000, 23.4, '', d(2026, 3, 10), 'EXP/AE/044'],
  ['Demo Retail UK Ltd', 'Receivable', 'GBP', 30000, 109.2, '', d(2026, 2, 28), 'EXP/UK/019'],
  ['Demo Bank - ECB', 'ECB loan', 'USD', 1000000, 83.2, '', d(2024, 7, 1), 'ECB-2024-01'],
  ['EEFC account', 'Bank', 'USD', 45000, '', 3850000, d(2026, 3, 31), 'EEFC'],
  ['Demo Tools Japan KK', 'Advance paid to supplier', 'JPY', 4000000, 0.57, '', d(2026, 3, 18), 'ADV/JP/03'],
  ['Demo Retail LLC', 'Advance received from customer', 'USD', 20000, 86.4, '', d(2026, 3, 25), 'ADV/US/11'],
]);

// ------------------------------------------------------------ Budget and actuals, FY 2026-27
const MONTHS = ['Apr-26', 'May-26', 'Jun-26', 'Jul-26', 'Aug-26', 'Sep-26', 'Oct-26', 'Nov-26', 'Dec-26', 'Jan-27', 'Feb-27', 'Mar-27'];
const LINES = [['Revenue from operations', 'Sales', 25000000, 0.03], ['Other income', 'Finance', 300000, 0], ['Raw materials', 'Production', 14000000, 0.03], ['Power and fuel', 'Production', 1500000, 0.01],
  ['Salaries and wages', 'HR', 3200000, 0], ['Freight outward', 'Sales', 900000, 0.03], ['Advertising', 'Marketing', 400000, 0], ['Travel', 'Sales', 250000, 0],
  ['Repairs and maintenance', 'Production', 350000, 0], ['Rent', 'Admin', 520000, 0], ['Legal and professional', 'Admin', 200000, 0], ['IT and software', 'Admin', 180000, 0], ['Interest', 'Finance', 600000, -0.01]];
const bud = [['Account', 'Department', ...MONTHS, 'Total']];
const act = [['Account', 'Department', ...MONTHS.slice(0, 8)]];
const drift = { 'Revenue from operations': [0.97, 1.02, 0.95, 0.9, 1.01, 1.04, 0.93, 0.96], 'Raw materials': [1.0, 1.06, 1.04, 1.03, 1.08, 1.1, 1.05, 1.07], 'Power and fuel': [1.1, 1.12, 1.15, 1.2, 1.18, 1.22, 1.19, 1.21],
  Advertising: [0.4, 1.8, 0.5, 2.1, 0.6, 1.9, 2.4, 0.8], Travel: [1.3, 1.1, 1.4, 1.2, 1.5, 1.3, 1.6, 1.4], 'Legal and professional': [0.5, 0.6, 3.1, 0.4, 0.5, 0.7, 0.6, 0.5] };
for (const [name, dept, base, g] of LINES) {
  const ms = MONTHS.map((_, k) => Math.round(base * (1 + g) ** k / 1000) * 1000);
  bud.push([name, dept, ...ms, ms.reduce((a, b) => a + b, 0)]);
  act.push([name, dept, ...ms.slice(0, 8).map((v, k) => Math.round(v * (drift[name]?.[k] ?? (0.97 + ((k * 7 + name.length) % 7) / 100)) / 100) * 100)]);
}
act.push(['Bank charges', 'Finance', 12000, 9500, 14200, 11800, 10400, 13100, 12600, 11900]);
bud.push(['Total', '', ...MONTHS.map((_, k) => bud.slice(1).reduce((s, r) => s + r[2 + k], 0)), '']);
W('sample-budget.csv', bud);
W('sample-actuals.csv', act);

// ------------------------------------------------------------ Expense claims, June 2026
const OURG = [G('27', 'ZZZDP1234R'), G('29', 'ZZZDP1234R')];
const cl = [['Employee', 'Grade', 'Expense Date', 'Category', 'Purpose', 'Amount', 'Bill No', 'Vendor', 'GSTIN', 'GST Amount', 'Approved By', 'Submitted On', 'City']];
const c = (emp, grade, day, cat, purpose, amt, bill, vendor, gstin, gst, appr, sub, city) => cl.push([emp, grade, d(2026, 6, day), cat, purpose, amt, bill, vendor, gstin, gst, appr, sub, city]);
c('Asha Kulkarni', 'M1', 2, 'Hotel', 'Dealer visit', 7450, 'H-2231', 'Demo Residency', OURG[1], 894, 'Rohan Mehta', d(2026, 6, 8), 'Bengaluru');
c('Asha Kulkarni', 'M1', 2, 'Meals', 'Dealer visit', 1650, 'R-901', 'Demo Cafe', '', '', 'Rohan Mehta', d(2026, 6, 8), 'Bengaluru');
c('Asha Kulkarni', 'M1', 3, 'Local conveyance', 'Airport to dealer', 1240, '', '', '', '', 'Rohan Mehta', d(2026, 6, 8), 'Bengaluru');
c('Asha Kulkarni', 'M1', 2, 'Air fare', 'Mumbai-Bengaluru', 8900, 'AI-55120', 'Demo Airlines', OURG[0], 445, 'Rohan Mehta', d(2026, 6, 8), 'Mumbai');
c('Vikram Rao', 'M2', 4, 'Hotel', 'Plant audit', 5200, 'H-77', 'Demo Inn', '', 624, 'Rohan Mehta', d(2026, 6, 10), 'Chennai');
c('Vikram Rao', 'M2', 4, 'Meals', 'Plant audit', 950, 'R-12', 'Demo Dhaba', '', '', 'Rohan Mehta', d(2026, 6, 10), 'Chennai');
c('Vikram Rao', 'M2', 5, 'Meals', 'Plant audit', 950, 'R-12', 'Demo Dhaba', '', '', 'Rohan Mehta', d(2026, 6, 10), 'Chennai');
c('Vikram Rao', 'M2', 7, 'Local conveyance', 'Site visit', 1800, '', '', '', '', 'Rohan Mehta', d(2026, 6, 10), 'Chennai');
c('Rohan Mehta', 'M3', 9, 'Client entertainment', 'Dinner with Demo Buildcon', 12500, 'BAR-33', 'Demo Grill', OURG[0], 2250, 'Rohan Mehta', d(2026, 6, 12), 'Mumbai');
c('Rohan Mehta', 'M3', 10, 'Mobile', 'June bill', 1499, 'MOB-6', 'Demo Telecom', OURG[0], 229, 'Sunita Iyer', d(2026, 7, 2), 'Mumbai');
c('Neha Joshi', 'E1', 11, 'Local conveyance', 'Bank visits', 600, 'UB-1', 'Uber', '', '', 'Vikram Rao', d(2026, 6, 15), 'Pune');
c('Neha Joshi', 'E1', 11, 'Local conveyance', 'Bank visits', 600, 'UB-1', 'Uber', '', '', 'Vikram Rao', d(2026, 6, 15), 'Pune');
c('Neha Joshi', 'E1', 12, 'Meals', 'Overtime dinner', 1400, 'SW-9', 'Demo Foods', '', '', 'Vikram Rao', d(2026, 6, 15), 'Pune');
c('Karan Shah', 'M1', 14, 'Hotel', 'Trade fair', 6000, 'H-2231', 'Demo Residency', OURG[1], 720, 'Rohan Mehta', d(2026, 6, 20), 'Bengaluru');
c('Karan Shah', 'M1', 14, 'Air fare', 'Mumbai-Bengaluru', 7600, 'AI-55901', 'Demo Airlines', '', 380, 'Rohan Mehta', d(2026, 6, 20), 'Mumbai');
c('Karan Shah', 'M1', 21, 'Gifts', 'Gift for dealer', 5000, 'GF-4', 'Demo Gifts', OURG[0], 900, 'Rohan Mehta', d(2026, 6, 23), 'Mumbai');
c('Priya Nair', 'E2', 3, 'Hotel', 'Training at Delhi', 4800, 'DL-88', 'Demo Stay Delhi', '07ZZZHS1234A1Z5', 576, 'Sunita Iyer', d(2026, 9, 10), 'Delhi');
c('Priya Nair', 'E2', 3, 'Train', 'Pune-Delhi', 3450, 'PNR4412', 'IRCTC', '', '', 'Sunita Iyer', d(2026, 9, 10), 'Pune');
c('Priya Nair', 'E2', 4, 'Meals', 'Training at Delhi', 1100, '', '', '', '', 'Sunita Iyer', d(2026, 9, 10), 'Delhi');
c('Sunita Iyer', 'M3', 15, 'Hotel', 'Board meeting', 9800, 'TJ-1', 'Demo Palace', OURG[0], 1764, 'Managing Director', d(2026, 6, 18), 'Mumbai');
c('Sunita Iyer', 'M3', 16, 'Fuel', 'Own car to plant', 2500, '', '', '', '', 'Managing Director', d(2026, 6, 18), 'Pune');
c('Arjun Das', 'E1', 18, 'Local conveyance', 'Courier pickup', 350, '', '', '', '', 'Vikram Rao', d(2026, 6, 22), 'Pune');
c('Arjun Das', 'E1', 19, 'Stationery', 'Printer cartridges', 2200, 'ST-72', 'Demo Office Supplies', OURG[0], 336, 'Vikram Rao', d(2026, 6, 22), 'Pune');
c('Arjun Das', 'E1', 20, 'Internet', 'Dongle recharge', 699, 'JIO-3', 'Demo Telecom', '', 107, 'Vikram Rao', d(2026, 6, 22), 'Pune');
W('sample-expense-claims.csv', cl);
console.log('wave 5 samples written');
