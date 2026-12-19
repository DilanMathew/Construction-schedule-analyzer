// Generates the fictitious samples for the sixth wave of apps (served at /samples/):
//   sample-tds-payments.csv        expense and purchase payments, April to November 2026, with TDS deducted
//   sample-salary.csv              annual salary and declarations of twelve employees for 2026-27
//   sample-deferred-tax.csv        carrying amounts and tax bases at 31-03-2027
//   sample-po.csv, sample-grn.csv, sample-supplier-invoices.csv   purchase orders, receipts and bills, November 2026
//   sample-gl-entries.csv          general ledger lines, January to March 2026, for journal entry testing
//   sample-vendor-master.csv, sample-employee-master.csv          vendor and employee masters
//   sample-payroll-nov.csv, sample-payroll-dec.csv                 two monthly salary registers
//   sample-deferrals.csv           AMCs, subscriptions, insurance and licences billed or paid
//   sample-book-stock.csv, sample-stock-count.csv                  book stock and the count sheet at 31-03-2026
// Every name is invented ("Demo ..."), and every PAN and GSTIN has a ZZZ prefix.
import { writeFileSync } from 'node:fs';
import { gstinCheckChar } from '../public/recon.js';

const r2 = (n) => Math.round(n * 100) / 100;
const csv = (rows) => `${rows.map((r) => r.map((v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : v ?? '')).join(',')).join('\r\n')}\r\n`;
const W = (f, rows) => writeFileSync(new URL(`../public/samples/${f}`, import.meta.url), csv(rows));
const G = (state, pan, code = '1') => { const s = `${state}${pan}${code}Z`; return s + gstinCheckChar(s); };
const pad = (n) => String(n).padStart(2, '0');
const d = (y, m, day) => `${pad(day)}-${pad(m)}-${y}`;
let seed = 20261219;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ------------------------------------------------------------ TDS on payments (FY 2026-27, a company)
{
  const rows = [['Voucher No', 'Date', 'Party', 'PAN', 'Ledger', 'Amount', 'TDS Deducted', 'Section', 'LDC Rate']];
  let v = 100;
  const P = (m, day, party, pan, ledger, amount, tds = 0, section = '', ldc = '') => rows.push([`PV/${++v}`, d(2026, m, day), party, pan, ledger, amount, tds, section, ldc]);
  [[4, 32000], [5, 18500], [6, 41000], [7, 27500], [8, 36000], [9, 22000], [10, 45000], [11, 29000]].forEach(([m, a], k) => P(m, 6, 'Demo Transport Co', 'ZZZPT1234K', 'Freight outward', a, k === 2 || k === 6 ? 0 : r2(a / 100)));
  [4, 5, 6, 7, 8].forEach((m) => P(m, 12, 'Demo Logistics Pvt Ltd', 'ZZZCL4321M', 'Transport charges', 25000, 0));
  [4, 5, 6, 7, 8, 9, 10, 11].forEach((m) => P(m, 3, 'Demo Housekeeping Services', 'ZZZFH5566N', 'Housekeeping contract', 22000, 440));
  P(6, 30, 'Demo & Associates', 'ZZZFA7788P', 'Statutory audit fees', 150000, 15000);
  P(5, 15, 'Demo Legal Chambers', 'ZZZPL8899Q', 'Legal fees', 40000, 0);
  P(9, 18, 'Demo Legal Chambers', 'ZZZPL8899Q', 'Legal fees', 30000, 3000);
  P(7, 21, 'Demo Consultants', '', 'Consultancy fees', 60000, 6000);
  [4, 5, 6, 7, 8, 9, 10, 11].forEach((m) => P(m, 10, 'Demo Software Support Pvt Ltd', 'ZZZCS9900R', 'Software support', 12000, 240));
  [4, 5, 6, 7, 8, 9, 10, 11].forEach((m) => P(m, 1, 'Demo Estates', 'ZZZPE1122S', 'Office rent', 85000, 8500));
  [4, 5, 6, 7, 8, 9, 10, 11].forEach((m) => P(m, 1, 'Demo Warehousing Pvt Ltd', 'ZZZCW2233T', 'Godown rent', 45000, 0));
  P(8, 14, 'Demo Cranes', 'ZZZPC3344U', 'Crane hire charges', 120000, 2400);
  P(6, 25, 'Demo Agents', 'ZZZPG4455V', 'Commission on sales', 18000, 0);
  P(10, 25, 'Demo Agents', 'ZZZPG4455V', 'Commission on sales', 9000, 0);
  [6, 9].forEach((m) => P(m, 30, 'Demo Finance Pvt Ltd', 'ZZZCF5566W', 'Interest on unsecured loan', 30000, 3000));
  P(5, 20, 'Demo Steel Ltd', 'ZZZCS6677X', 'Raw material purchase', 4000000, 0);
  P(8, 20, 'Demo Steel Ltd', 'ZZZCS6677X', 'Raw material purchase', 3000000, 2000);
  P(9, 5, 'Demo Advisors LLP', 'ZZZFD7788Y', 'Consultancy fees', 200000, 4000, '', 2);
  P(7, 8, 'Demo Power Distribution Ltd', 'ZZZCP8899Z', 'Electricity charges', 64000, 0);
  P(8, 31, 'Demo Bank Ltd', 'ZZZCB9900A', 'Bank charges', 2400, 0);
  P(10, 12, 'Demo Stationers', 'ZZZPS1212B', 'Printing and stationery', 8000, 0);
  P(11, 15, 'Demo Event Co', 'ZZZFE2323C', 'Advertisement', 75000, 750);
  P(11, 20, 'Demo Architects', 'ZZZPA3434D', 'Professional fees', 48000, 0, '194J');
  W('sample-tds-payments.csv', rows);
}

// ------------------------------------------------------------ Salary TDS (annual figures, 2026-27; TDS for April to November)
W('sample-salary.csv', [['Employee', 'PAN', 'Regime', 'Age', 'Gross Salary', 'Basic + DA', 'HRA', 'Rent Paid', 'Metro', '80C', '80D', '80CCD(1B)', 'Home Loan Interest', 'Employer NPS', 'Professional Tax', 'TDS So Far'],
  ['Demo Asha Rao', 'ZZZPR1001A', 'New', 29, 720000, 288000, 144000, 180000, 'Y', 0, 0, 0, 0, 0, 2500, 0],
  ['Demo Vikram Shah', 'ZZZPS1002B', 'New', 34, 1275000, 510000, 255000, 300000, 'Y', 150000, 25000, 0, 0, 0, 2500, 0],
  ['Demo Neha Iyer', 'ZZZPI1003C', 'New', 31, 1450000, 580000, 290000, 360000, 'Y', 150000, 25000, 50000, 0, 0, 2500, 32000],
  ['Demo Arjun Menon', 'ZZZPM1004D', 'Old', 38, 1800000, 720000, 360000, 420000, 'Y', 150000, 50000, 50000, 200000, 0, 2500, 98000],
  ['Demo Kavita Joshi', 'ZZZPJ1005E', 'Old', 45, 1100000, 440000, 176000, 0, 'N', 150000, 25000, 0, 0, 0, 2500, 30000],
  ['Demo Rahul Gupta', 'ZZZPG1006F', 'New', 41, 2600000, 1040000, 520000, 600000, 'Y', 150000, 25000, 0, 0, 104000, 2500, 210000],
  ['Demo Sunita Das', 'ZZZPD1007G', 'Old', 61, 950000, 380000, 0, 0, 'N', 150000, 50000, 0, 0, 0, 2500, 8000],
  ['Demo Imran Khan', 'ZZZPK1008H', 'New', 27, 560000, 224000, 112000, 120000, 'N', 0, 0, 0, 0, 0, 2500, 0],
  ['Demo Priya Nair', 'ZZZPN1009J', 'New', 36, 3800000, 1520000, 760000, 900000, 'Y', 150000, 25000, 50000, 0, 212800, 2500, 520000],
  ['Demo Anil Kapoor', 'ZZZPK1010K', 'Old', 52, 6200000, 2480000, 1240000, 1500000, 'Y', 150000, 75000, 50000, 200000, 0, 2500, 1100000],
  ['Demo Meera Pillai', 'ZZZPP1011L', 'New', 33, 1650000, 660000, 330000, 0, 'Y', 0, 0, 0, 0, 92400, 2500, 54000],
  ['Demo Rohan Verma', '', 'New', 25, 480000, 192000, 96000, 96000, 'N', 0, 0, 0, 0, 0, 2500, 0],
]);

// ------------------------------------------------------------ Deferred tax (31 March 2027)
W('sample-deferred-tax.csv', [['Item', 'Type', 'Carrying amount', 'Tax base', 'Recognise'],
  ['Property, plant and equipment', 'Asset', 48500000, 41200000, ''],
  ['Intangible assets (software)', 'Asset', 3200000, 3850000, ''],
  ['Right-of-use assets', 'Asset', 6400000, 0, ''],
  ['Lease liabilities', 'Liability', 6850000, 0, 'Y'],
  ['Provision for gratuity', 'Liability', 1840000, 0, 'Y'],
  ['Provision for leave encashment', 'Liability', 960000, 0, 'Y'],
  ['Bonus payable (section 43B, unpaid by the due date)', 'Liability', 620000, 0, 'Y'],
  ['Trade receivables (net of expected credit loss)', 'Asset', 24000000, 25200000, ''],
  ['Capital loss carried forward', 'Loss', 1500000, '', 'N'],
]);

// ------------------------------------------------------------ Three-way match (November 2026)
{
  const items = [['RM-101', 'MS sheet 2 mm', 'kg', 82], ['RM-102', 'MS sheet 3 mm', 'kg', 84], ['RM-205', 'Bearing 6205', 'nos', 145], ['RM-310', 'Hex bolt M12', 'nos', 9.5], ['RM-311', 'Hex nut M12', 'nos', 3.2],
    ['PK-001', 'Carton 5-ply', 'nos', 38], ['PK-002', 'Stretch film', 'roll', 420], ['CS-050', 'Cutting oil', 'litre', 165], ['CS-051', 'Welding rod 3.15', 'kg', 210], ['SP-900', 'Motor 2 HP', 'nos', 11800]];
  const V = { RM: 'Demo Steel Traders', PK: 'Demo Packaging Co', CS: 'Demo Consumables', SP: 'Demo Motors Pvt Ltd' };
  const po = [['PO No', 'PO Date', 'Vendor', 'Item Code', 'Description', 'Ordered Qty', 'PO Rate']];
  const grn = [['GRN No', 'GRN Date', 'PO No', 'Item Code', 'Received Qty']];
  const inv = [['Invoice No', 'Invoice Date', 'Vendor', 'PO No', 'Item Code', 'Invoice Qty', 'Invoice Rate']];
  let g = 5000, n = 0;
  const plan = [
    // [PO, item index, ordered, received, invoiced, invoice rate factor]
    ['PO/26/1101', 0, 5000, 5000, 5000, 1], ['PO/26/1101', 1, 3000, 3000, 3000, 1], ['PO/26/1102', 2, 400, 400, 400, 1], ['PO/26/1102', 3, 10000, 10000, 10000, 1],
    ['PO/26/1102', 4, 10000, 9500, 10000, 1], // invoiced more than received
    ['PO/26/1103', 5, 2000, 2000, 2000, 1.08], // price above PO
    ['PO/26/1103', 6, 50, 50, 50, 1], ['PO/26/1104', 7, 200, 200, 0, 1], // GRNI
    ['PO/26/1104', 8, 300, 120, 120, 1], // open PO
    ['PO/26/1105', 9, 4, 5, 5, 1], // received and invoiced more than ordered
    ['PO/26/1106', 0, 2500, 2500, 2500, 1.005], // within the price tolerance
    ['PO/26/1106', 2, 200, 0, 0, 1], // not received yet
  ];
  for (const [p, k, o, r, i, f] of plan) {
    const [code, desc, , rate] = items[k], vendor = V[code.slice(0, 2)];
    po.push([p, d(2026, 11, 2 + (n % 5)), vendor, code, desc, o, rate]);
    if (r) grn.push([`GRN/${++g}`, d(2026, 11, 8 + (n % 7)), p, code, r]);
    if (i) inv.push([`${code.slice(0, 2)}/INV/${740 + n}`, d(2026, 11, 12 + (n % 9)), vendor, p, code, i, r2(rate * f)]);
    n++;
  }
  inv.push(['CS/INV/790', d(2026, 11, 22), 'Demo Consumables', '', 'CS-099', 20, 650]); // no PO at all
  inv.push(['RM/INV/741', d(2026, 11, 23), 'Demo Steel Traders', 'PO/26/1101', 'RM-102', 3000, 84]); // same bill entered twice
  W('sample-po.csv', po); W('sample-grn.csv', grn); W('sample-supplier-invoices.csv', inv);
}

// ------------------------------------------------------------ General ledger for journal entry testing (Jan to Mar 2026)
{
  const rows = [['Voucher No', 'Voucher Date', 'Entered On', 'Voucher Type', 'Ledger', 'Debit', 'Credit', 'Narration', 'Entered By']];
  const users = ['priya.a', 'rahul.k', 'meena.s', 'arun.p'];
  const workdays = [];
  for (let t = Date.UTC(2026, 0, 2); t <= Date.UTC(2026, 2, 31); t += 864e5) { const dt = new Date(t); if (dt.getUTCDay() !== 0) workdays.push(dt.toISOString().slice(0, 10)); }
  const dmy = (iso) => iso.split('-').reverse().join('-');
  // log-uniform amounts between ₹100 and ₹10 lakh follow Benford's law
  const amt = () => { let a = r2(10 ** (2 + rnd() * 4)); if (a % 1000 === 0) a += 7; return a; };
  const kinds = [
    ['Sales', 'Debtors - Demo Retail', 'Sales - domestic', 'Sale invoice'], ['Sales', 'Debtors - Demo Traders', 'Sales - domestic', 'Sale invoice'],
    ['Purchase', 'Raw material purchases', 'Creditors - Demo Steel', 'Purchase bill'], ['Purchase', 'Consumables', 'Creditors - Demo Consumables', 'Purchase bill'],
    ['Payment', 'Creditors - Demo Steel', 'HDFC Bank current a/c', 'Payment to supplier'], ['Receipt', 'HDFC Bank current a/c', 'Debtors - Demo Retail', 'Receipt from customer'],
    ['Payment', 'Power and fuel', 'HDFC Bank current a/c', 'Electricity bill'], ['Journal', 'Depreciation', 'Accumulated depreciation', 'Monthly depreciation'],
    ['Payment', 'Travelling expenses', 'HDFC Bank current a/c', 'Staff travel reimbursement'], ['Journal', 'Rent', 'Rent payable', 'Rent provision for the month'],
  ];
  let no = 0;
  const vch = (type, date, entered, lines, narr, user) => { const v = `${type.slice(0, 2).toUpperCase()}/${pad(Math.floor(no / 100))}${pad(no % 100)}`; no++; for (const [led, dr, cr] of lines) rows.push([v, dmy(date), dmy(entered), type, led, dr || '', cr || '', narr, user]); };
  for (let k = 0; k < 290; k++) {
    const [type, dr, cr, narr] = kinds[Math.floor(rnd() * kinds.length)];
    const date = workdays[Math.floor(rnd() * workdays.length)], a = amt();
    vch(type, date, date, [[dr, a, 0], [cr, 0, a]], `${narr} ${k + 1}`, users[Math.floor(rnd() * users.length)]);
  }
  // Planted entries
  vch('Journal', '2026-03-31', '2026-04-24', [['Debtors - Demo Retail', 1850000, 0], ['Sales - domestic', 0, 1850000]], 'Year end sales accrual', 'cfo.office');
  vch('Journal', '2026-03-29', '2026-03-29', [['Cash in hand', 45000, 0], ['Sales - domestic', 0, 45000]], 'Cash sales booked', 'meena.s');
  vch('Payment', '2026-02-17', '2026-02-17', [['Professional fees', 98500, 0], ['HDFC Bank current a/c', 0, 98500]], 'Consultancy - market study', 'rahul.k');
  vch('Payment', '2026-03-09', '2026-03-09', [['Repairs and maintenance', 99000, 0], ['HDFC Bank current a/c', 0, 99000]], 'Factory roof repairs', 'arun.p');
  vch('Journal', '2026-03-16', '2026-03-16', [['Miscellaneous expenses', 500000, 0], ['Creditors - Demo Consumables', 0, 500000]], '', 'priya.a');
  vch('Journal', '2026-03-20', '2026-03-20', [['Office expenses', 12500, 0], ['Rent payable', 0, 12000]], 'Office expenses provision', 'meena.s');
  vch('Payment', '2026-02-11', '2026-02-11', [['Travelling expenses', 23456, 0], ['HDFC Bank current a/c', 0, 23456]], 'Staff travel - Pune visit', 'arun.p');
  vch('Payment', '2026-02-11', '2026-02-12', [['Travelling expenses', 23456, 0], ['HDFC Bank current a/c', 0, 23456]], 'Staff travel - Pune trip', 'arun.p');
  vch('Journal', '2026-03-31', '2026-04-09', [['Provision for doubtful debts', 260000, 0], ['Allowance for credit loss', 0, 260000]], 'ECL provision for the year', 'priya.a');
  W('sample-gl-entries.csv', rows);
}

// ------------------------------------------------------------ Vendor and employee masters
{
  const V = [['Vendor Code', 'Vendor Name', 'PAN', 'GSTIN', 'Bank Account No', 'IFSC', 'Phone', 'Email', 'MSME', 'Udyam Number', 'Created On', 'Created By']];
  const add = (code, name, pan, gstin, acct, ifsc, phone, email, msme, udyam, created, by) => V.push([code, name, pan, gstin, acct, ifsc, phone, email, msme, udyam, created, by]);
  add('V1001', 'Demo Steel Traders', 'ZZZPS2001A', G('27', 'ZZZPS2001A'), '50100234567811', 'HDFC0000123', '9820011111', 'accounts@demosteel.example', 'Small', 'UDYAM-MH-18-0012345', '04-04-2024', 'priya.a');
  add('V1002', 'Demo Packaging Co', 'ZZZFP2002B', G('29', 'ZZZFP2002B'), '33401122334', 'SBIN0004567', '9845022222', 'billing@demopack.example', 'Micro', 'UDYAM-KA-03-0023456', '12-05-2024', 'priya.a');
  add('V1003', 'Demo Consumables', 'ZZZPC2003C', G('27', 'ZZZPC2003C'), '920020012345', 'UTIB0000789', '9820033333', 'sales@democons.example', 'Micro', '', '02-06-2024', 'rahul.k');
  add('V1004', 'Demo Motors Pvt Ltd', 'ZZZCM2004D', G('27', 'ZZZCM2004D'), '00071234567', 'ICIC0000071', '2266004444', 'ar@demomotors.example', 'No', '', '15-07-2024', 'priya.a');
  add('V1005', 'Demo Steel Traders Pvt Ltd', 'ZZZCS2005E', G('27', 'ZZZCS2005E'), '61234500987', 'KKBK0000611', '9820055555', 'info@demosteelpl.example', 'No', '', '20-01-2026', 'arun.p');
  add('V1006', 'Demo Logistics Pvt Ltd', 'ZZZCL2006F', G('27', 'ZZZCL2006F'), '50100234567811', 'HDFC0000456', '9820066666', 'ops@demologistics.example', 'No', '', '03-02-2026', 'arun.p');
  add('V1007', 'Demo Engineering Works', 'ZZZPE2007G', G('24', 'ZZZPE2007G'), '43210987654', 'SBIN0001234', '9820077777', 'demo.eng@example.com', 'Medium', 'UDYAM-GJ-01-0034567', '11-08-2024', 'meena.s');
  add('V1008', 'Demo Engineering Works', 'ZZZPE2007G', G('27', 'ZZZPE2007G'), '43210987654', 'SBIN0001234', '9820077777', 'demo.eng@example.com', 'Medium', 'UDYAM-GJ-01-0034567', '11-08-2024', 'meena.s');
  add('V1009', 'Demo Facility Services', 'ZZZFF2009H', G('27', 'ZZZFF2009H'), '112233445566', 'YESB0000112', '9820099999', 'admin@demofacility.example', 'No', '', '19-09-2024', 'rahul.k');
  add('V1010', 'Demo Office Supplies', '', '', '7788990011', 'IDIB00O123', '9820010101', '', 'Yes', '', '05-10-2024', 'meena.s');
  add('V1011', 'Demo IT Services LLP', 'ZZZFI2011K', G('27', 'ZZZFX9999K'), '98765012345', 'HDFC0000999', '9820012121', 'billing@demoit.example', 'No', '', '23-11-2024', 'priya.a');
  add('V1012', 'Demo Caterers', 'ZZZPC2012L', '27ZZZPC2012L1ZA', '30405060708', 'BARB0DEMOXX', '9820013131', '', 'Micro', 'UDYAM-MH-18-0045678', '14-12-2024', 'rahul.k');
  add('V1013', 'Demo Consulting', 'ZZZPN2013M', '', '20202020202', 'SBIN0009876', '9876501234', 'demo.consult@example.com', 'No', '', '28-02-2026', 'arun.p');
  add('V1014', 'Demo Security Agency', 'ZZZFS2014N', G('27', 'ZZZFS2014N'), '', '', '9820014141', 'ops@demosecurity.example', 'No', '', '09-01-2025', 'meena.s');
  add('V1015', 'Demo Transport Co', 'ZZZPT2015P', '', '66778899001', 'PUNB0123400', '9820033333', '', 'No', '', '17-03-2025', 'rahul.k');
  add('V1016', 'Demo Printers', 'ZZZPR2016Q', G('27', 'ZZZPR2016Q'), '55443322110', 'CNRB0004455', '9820016161', 'print@demoprinters.example', 'Small', 'UDYAM-MH-18-0056789', '22-04-2025', 'priya.a');
  add('V1017', 'Demo Packaging Company', 'ZZZFP2017R', G('27', 'ZZZFP2017R'), '33401122999', 'SBIN0004567', '9845099999', '', 'No', '', '30-01-2026', 'arun.p');
  add('V1018', 'Demo Electricals', 'ZZZPE2018S', G('27', 'ZZZPE2018S'), '81818181818', 'HDFC0000818', '9820018181', 'demo.elec@example.com', 'Micro', 'UDYAM-MH-18-006789', '06-06-2025', 'meena.s');
  W('sample-vendor-master.csv', V);
  W('sample-employee-master.csv', [['Employee Code', 'Employee Name', 'PAN', 'Bank Account No', 'Phone'],
    ['E101', 'Demo Arun Patil', 'ZZZPP3001A', '20202020202', '9876501234'], ['E102', 'Demo Priya Apte', 'ZZZPA3002B', '10101010101', '9876502345'],
    ['E103', 'Demo Rahul Kulkarni', 'ZZZPK3003C', '30303030303', '9876503456'], ['E104', 'Demo Meena Shah', 'ZZZPS3004D', '40404040404', '9876504567'],
    ['E105', 'Demo Sanjay Rane', 'ZZZPR3005E', '50505050505', '9876505678']]);
}

// ------------------------------------------------------------ Payroll registers (November and December 2026)
{
  const head = ['Employee Code', 'Name', 'Department', 'PAN', 'UAN', 'Bank Account No', 'Gross Pay', 'Net Pay', 'Exit Date'];
  const depts = ['Production', 'Production', 'Production', 'Quality', 'Stores', 'Sales', 'Sales', 'Accounts', 'HR', 'Maintenance'];
  const staff = Array.from({ length: 24 }, (_, k) => {
    const gross = Math.round((22000 + rnd() * 98000) / 100) * 100;
    return { id: `E${201 + k}`, name: `Demo Staff ${String.fromCharCode(65 + k)}`, dept: depts[k % depts.length], pan: `ZZZP${String.fromCharCode(65 + (k % 26))}${4000 + k}${String.fromCharCode(65 + ((k * 7) % 26))}`,
      uan: String(100900000000 + k * 137), acct: String(60000000000 + k * 7919), gross };
  });
  const row = (s, gross = s.gross, extra = {}) => { const x = { ...s, ...extra }; return [x.id, x.name, x.dept, x.pan, x.uan, x.acct, gross, extra.net ?? Math.round(gross * 0.87), x.exit || '']; };
  const nov = staff.map((s) => row(s));
  const dec = [];
  staff.forEach((s, k) => {
    if (k === 5) return; // left in November
    if (k === 2) { dec.push(row(s, Math.round(s.gross * 1.25))); return; } // promotion
    if (k === 9) { dec.push(row(s, Math.round(s.gross * 0.8))); return; } // loss of pay
    if (k === 14) { dec.push(row(s, s.gross, { exit: '25-11-2026' })); return; } // exited in November, still paid
    if (k === 17) { dec.push(row(s, s.gross, { pan: '', uan: '' })); return; }
    dec.push(row(s));
  });
  dec.push(row({ id: 'E231', name: 'Demo Staff New One', dept: 'Sales', pan: 'ZZZPN4031N', uan: '100900009999', acct: String(60000000000 + 3 * 7919), gross: 45000 })); // shares E204's bank account
  dec.push(row({ id: 'E232', name: 'Demo Staff New Two', dept: 'Production', pan: 'ZZZPN4032P', uan: '100900010000', acct: '61111111111', gross: 26000 }, 26000, { net: 28500 }));
  W('sample-payroll-nov.csv', [head, ...nov]);
  W('sample-payroll-dec.csv', [head, ...dec]);
}

// ------------------------------------------------------------ Deferred revenue and prepaid expenses (FY 2026-27)
W('sample-deferrals.csv', [['Type', 'Party', 'Invoice No', 'Description', 'Amount', 'Period From', 'Period To'],
  ['Revenue', 'Demo Retail Ltd', 'S/26/0412', 'Annual maintenance contract - 40 machines', 480000, d(2026, 7, 1), d(2027, 6, 30)],
  ['Revenue', 'Demo Hospital Trust', 'S/26/0588', 'Two-year service plan', 900000, d(2026, 10, 1), d(2028, 9, 30)],
  ['Revenue', 'Demo Schools', 'S/25/1190', 'Software subscription', 240000, d(2026, 1, 1), d(2026, 12, 31)],
  ['Revenue', 'Demo Foods Pvt Ltd', 'S/26/0701', 'Extended warranty', 150000, d(2026, 12, 1), d(2027, 11, 30)],
  ['Revenue', 'Demo Pharma Ltd', 'S/27/0015', 'Calibration services - quarterly', 120000, d(2027, 1, 1), d(2027, 12, 31)],
  ['Prepaid', 'Demo General Insurance', 'POL/7781', 'Fire and burglary insurance', 365000, d(2026, 8, 1), d(2027, 7, 31)],
  ['Prepaid', 'Demo Health Insurance', 'GMC/2026', 'Group mediclaim', 730000, d(2026, 2, 1), d(2027, 1, 31)],
  ['Prepaid', 'Demo Software Inc', 'INV-2209', 'ERP licence - annual', 1200000, d(2026, 4, 1), d(2027, 3, 31)],
  ['Prepaid', 'Demo Estates', 'RENT/ADV', 'Advance rent - warehouse', 600000, d(2026, 11, 1), d(2027, 10, 31)],
  ['Prepaid', 'Demo Expo Pvt Ltd', 'EXP/55', 'Trade fair stall (event in May 2027)', 180000, d(2027, 5, 10), d(2027, 5, 14)],
  ['Prepaid', 'Demo Telecom Ltd', 'TEL/ANN', 'Leased line - annual plan', 96000, d(2025, 10, 1), d(2026, 9, 30)],
]);

// ------------------------------------------------------------ Book stock and physical count (31 March 2026)
{
  const items = [['RM-101', 'MS sheet 2 mm', 'kg', 82], ['RM-102', 'MS sheet 3 mm', 'kg', 84], ['RM-205', 'Bearing 6205', 'nos', 145], ['RM-310', 'Hex bolt M12', 'nos', 9.5], ['RM-311', 'Hex nut M12', 'nos', 3.2],
    ['PK-001', 'Carton 5-ply', 'nos', 38], ['PK-002', 'Stretch film', 'roll', 420], ['CS-050', 'Cutting oil', 'litre', 165], ['CS-051', 'Welding rod 3.15', 'kg', 210], ['SP-900', 'Motor 2 HP', 'nos', 11800],
    ['FG-001', 'Pump assembly PA-1', 'nos', 6400], ['FG-002', 'Pump assembly PA-2', 'nos', 8900], ['FG-010', 'Control panel CP-3', 'nos', 15200], ['WIP-01', 'Pump casing (machined)', 'nos', 1450], ['SP-905', 'Impeller 150 mm', 'nos', 980]];
  const book = [['Item Code', 'Item Name', 'Location', 'Unit', 'Book Qty', 'Rate', 'Book Value']];
  const count = [['Item Code', 'Location', 'Counted Qty', 'Counted By']];
  const loc = (code) => (code.startsWith('FG') ? 'FG store' : code.startsWith('WIP') ? 'Shop floor' : 'Main store');
  const q = { 'RM-101': [6200, 6185], 'RM-102': [4100, 4100], 'RM-205': [520, 498], 'RM-310': [18000, 18240], 'RM-311': [21000, 20100], 'PK-001': [3400, 3400], 'PK-002': [64, 61], 'CS-050': [380, 380], 'CS-051': [240, 222],
    'SP-900': [12, 11], 'FG-001': [85, 85], 'FG-002': [42, 44], 'FG-010': [16, null], 'WIP-01': [130, 126], 'SP-905': [60, 60] };
  for (const [code, name, unit, rate] of items) {
    const [b, c] = q[code];
    book.push([code, name, loc(code), unit, b, rate, r2(b * rate)]);
    if (c !== null) count.push([code, loc(code), c, code.startsWith('FG') ? 'Team B' : 'Team A']);
  }
  book.push(['RM-101', 'MS sheet 2 mm', 'Yard', 'kg', 900, 82, 73800]);
  count.push(['RM-101', 'Yard', 860, 'Team C']);
  count.push(['SP-990', 'Main store', 7, 'Team A']); // not in the books
  W('sample-book-stock.csv', book);
  W('sample-stock-count.csv', count);
}
console.log('wave 6 samples written');
