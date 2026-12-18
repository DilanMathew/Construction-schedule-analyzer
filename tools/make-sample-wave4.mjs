// Generates the fictitious samples for the fourth wave of apps (served at /samples/):
//   sample-gstr9-bundle.json   GSTR-1, GSTR-3B and GSTR-2B for April 2025 to March 2026 (GSTR-9 worksheet)
//   sample-26as.txt            a Form 26AS text file ('^' separated, TRACES layout) for FY 2025-26
//   sample-tds-books.csv       the TDS receivable ledger in the books for the same year
//   sample-fixed-assets.csv    a fixed asset register (depreciation)
//   sample-trial-balance.csv   a trial balance as at 31-03-2026 (financial statements)
//   sample-cash-book.csv       a cash book for April to June 2026 (audit checks)
// Every name, GSTIN, PAN and TAN is invented ("Demo ...", TANs starting ZZZ).
import { writeFileSync } from 'node:fs';

const r2 = (n) => Math.round(n * 100) / 100;
const csv = (rows) => `${rows.map((r) => r.map((v) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : v ?? '')).join(',')).join('\r\n')}\r\n`;
const out = (f, text) => writeFileSync(new URL(`../public/samples/${f}`, import.meta.url), text);
const W = (f, rows) => out(f, csv(rows));
const pad = (n) => String(n).padStart(2, '0');

// ------------------------------------------------------------ GSTR-9 bundle, FY 2025-26
const OUR = '27ZZZCD0001Z1ZM';
const C1 = '27ZZZCA1001A1Z2', C2 = '29ZZZFB1002B1ZO', C3 = '30ZZZCH1004D1ZZ';
const S1 = ['27ZZZFS1001Z1ZZ', 'Demo Steel Traders'], S2 = ['24ZZZCC1004Z1ZO', 'Demo Chemicals Ltd'], S3 = ['29ZZZCP1002Z1Z3', 'Demo Packaging Co'];
const intra = (v, rt = 18) => ({ txval: v, iamt: 0, camt: r2(v * rt / 200), samt: r2(v * rt / 200), csamt: 0 });
const inter = (v, rt = 18) => ({ txval: v, iamt: r2(v * rt / 100), camt: 0, samt: 0, csamt: 0 });
const tax = (t) => r2(t.iamt + t.camt + t.samt);
const addT = (a, t, s = 1) => { for (const k of ['txval', 'iamt', 'camt', 'samt', 'csamt']) a[k] = r2((a[k] || 0) + s * (t[k] || 0)); return a; };
const files = [];
for (let i = 0; i < 12; i++) {
  const m = ((i + 3) % 12) + 1, y = m >= 4 ? 2025 : 2026, fp = `${pad(m)}${y}`;
  const d = (day) => `${pad(day)}-${pad(m)}-${y}`;
  const inv = (no, day, ctin, t) => ({ inum: `DE/25-26/${no}`, idt: d(day), val: r2(t.txval + tax(t)), pos: ctin.slice(0, 2), rchrg: 'N', inv_typ: 'R', itms: [{ num: 1801, itm_det: { rt: 18, ...t } }] });
  const t1 = intra(400000 + 10000 * i), t2 = inter(250000 + 5000 * (i % 4)), t3 = i % 2 === 0 ? inter(150000) : null;
  const b2b = [{ ctin: C1, inv: [inv(`${i}01`, 8, C1, t1)] }, { ctin: C2, inv: [inv(`${i}02`, 15, C2, t2)] }];
  if (t3) b2b.push({ ctin: C3, inv: [inv(`${i}03`, 22, C3, t3)] });
  const b2cs = [{ sply_ty: 'INTRA', typ: 'OE', pos: '27', rt: 18, ...intra(120000 + 2000 * i) }];
  const g1 = { _note: 'FICTITIOUS sample for 2Bmatch.', gstin: OUR, fp, b2b, b2cs, nil: { inv: [{ sply_ty: 'INTRAB2C', expt_amt: 15000, nil_amt: 0, ngsup_amt: 0 }] } };
  const exp = i % 3 === 0 ? { txval: 300000, iamt: 0, camt: 0, samt: 0, csamt: 0 } : null;
  if (exp) g1.exp = [{ exp_typ: 'WOPAY', inv: [{ inum: `DE/EXP/${i}`, idt: d(25), val: 300000, sbpcode: 'INNSA1', sbnum: `90${i}0101`, sbdt: d(26), itms: [{ txval: 300000, rt: 0, iamt: 0, csamt: 0 }] }] }];
  const cn = i === 5 ? intra(20000) : null;
  if (cn) g1.cdnr = [{ ctin: C1, nt: [{ ntty: 'C', nt_num: 'DE/CN/01', nt_dt: d(28), val: r2(cn.txval + tax(cn)), pos: '27', rchrg: 'N', inv_typ: 'R', itms: [{ num: 1801, itm_det: { rt: 18, ...cn } }] }] }];
  const adv = i === 9 ? intra(50000) : null, advAdj = i === 10 ? intra(50000) : null;
  if (adv) g1.at = [{ pos: '27', sply_ty: 'INTRA', itms: [{ rt: 18, ad_amt: 50000, camt: adv.camt, samt: adv.samt, csamt: 0 }] }];
  if (advAdj) g1.txpd = [{ pos: '27', sply_ty: 'INTRA', itms: [{ rt: 18, ad_amt: 50000, camt: advAdj.camt, samt: advAdj.samt, csamt: 0 }] }];
  // GSTR-3B: what was declared and paid. November 2025 leaves out the Demo Builders invoice (a shortfall to find).
  const det = addT({}, t1); if (i !== 7) addT(det, t2); if (t3) addT(det, t3); addT(det, b2cs[0]);
  if (adv) addT(det, adv); if (advAdj) addT(det, advAdj, -1); if (cn) addT(det, cn, -1);
  // GSTR-2B: three suppliers.
  const p1 = intra(250000 + 4000 * i), p2 = inter(130000), p3 = i % 2 ? inter(60000) : null;
  const doc = (s, no, day, t) => ({ ctin: s[0], trdnm: s[1], supprd: fp, supfildt: `11-${pad(m === 12 ? 1 : m + 1)}-${m === 12 ? y + 1 : y}`, inv: [{ inum: no, typ: 'R', dt: d(day), val: r2(t.txval + tax(t)), pos: '27', rev: 'N', itcavl: 'Y', rsn: '', diffprcnt: 1, srctyp: '', irn: '', irngendate: '', txval: t.txval, igst: t.iamt, cgst: t.camt, sgst: t.samt, cess: 0 }] });
  const docs = [doc(S1, `SST/${i}01`, 5, p1), doc(S2, `CH-${i}02`, 11, p2)];
  if (p3) docs.push(doc(S3, `DPC-${i}03`, 18, p3));
  const g2 = { _note: 'FICTITIOUS sample for 2Bmatch. Every name and GSTIN is invented.', data: { gstin: OUR, rtnprd: fp, version: '1.0', gendt: `14-${pad(m === 12 ? 1 : m + 1)}-${m === 12 ? y + 1 : y}`, docdata: { b2b: docs } } };
  const itc = addT({}, p1); addT(itc, p2); if (p3) addT(itc, p3);
  if (i === 10) itc.iamt = r2(itc.iamt + 9000); // February 2026 claims ₹9,000 more than GSTR-2B shows
  const rcm = intra(30000); // legal fees under reverse charge
  const g3 = { _note: 'FICTITIOUS sample for 2Bmatch.', gstin: OUR, ret_period: fp,
    sup_details: { osup_det: det, osup_zero: exp ? { txval: 300000, iamt: 0, csamt: 0 } : { txval: 0, iamt: 0, csamt: 0 }, osup_nil_exmp: { txval: 15000 }, isup_rev: rcm, osup_nongst: { txval: 0 } },
    itc_elg: { itc_avl: [{ ty: 'IMPG', iamt: 0, camt: 0, samt: 0, csamt: 0 }, { ty: 'IMPS', iamt: 0, camt: 0, samt: 0, csamt: 0 }, { ty: 'ISRC', iamt: 0, camt: rcm.camt, samt: rcm.samt, csamt: 0 }, { ty: 'ISD', iamt: 0, camt: 0, samt: 0, csamt: 0 },
      { ty: 'OTH', iamt: itc.iamt, camt: itc.camt, samt: itc.samt, csamt: 0 }], itc_rev: [{ ty: 'RUL', iamt: 0, camt: 0, samt: 0, csamt: 0 }, { ty: 'OTH', iamt: 0, camt: 0, samt: 0, csamt: 0 }] } };
  files.push({ name: `GSTR1_${fp}.json`, json: g1 }, { name: `GSTR3B_${fp}.json`, json: g3 }, { name: `GSTR2B_${fp}.json`, json: g2 });
}
out('sample-gstr9-bundle.json', JSON.stringify({ _note: 'FICTITIOUS sample for 2Bmatch: GSTR-1, GSTR-3B and GSTR-2B for April 2025 to March 2026. Every name and GSTIN is invented. November 2025 GSTR-3B leaves out one invoice; February 2026 claims more ITC than GSTR-2B.', files }));

// ------------------------------------------------------------ Form 26AS text and the TDS ledger, FY 2025-26
const Q = [['30-Jun-2025', '31-Jul-2025'], ['30-Sep-2025', '31-Oct-2025'], ['31-Dec-2025', '31-Jan-2026'], ['31-Mar-2026', '31-May-2026']];
const ded = [
  ['DEMO RETAIL PRIVATE LIMITED', 'ZZZR99001A', '194Q', 5600000, 0.001, 4, 'F'],
  ['DEMO BUILDERS LLP', 'ZZZB99002B', '194C', 3000000, 0.02, 3, 'F'], // the fourth quarter's return is not filed
  ['DEMO HOTELS AND RESORTS', 'ZZZH99003C', '194J', 300000, 0.1, 4, 'U'], // one entry unmatched
  ['DEMO HOSPITAL TRUST', 'ZZZT99004D', '194C', 500000, 0.02, 4, 'F'], // not booked in the books
  ['DEMO BANK LIMITED', 'ZZZB99005E', '194A', 120000, 0.1, 4, 'F'],
];
const L = ['Sample Form 26AS text file for 2Bmatch - FICTITIOUS: every name and PAN and TAN is invented',
  'File Creation Date^Permanent Account Number (PAN)^Current Status of PAN^Financial Year^Assessment Year^Name of Assessee',
  '18-12-2026^ZZZCD0001Z^Active^2025-2026^2026-2027^DEMO ENGINEERING PRIVATE LIMITED', '',
  'PART-I - Details of Tax Deducted at Source',
  'Sr. No.^Name of Deductor^TAN of Deductor^^^^^Total Amount Paid / Credited(Rs.)^Total Tax Deducted(Rs.)^Total TDS Deposited(Rs.)'];
ded.forEach(([name, tan, sec, amount, rate, q, st], k) => {
  const per = amount / 4, t = r2(per * rate);
  L.push(`${k + 1}^${name}^${tan}^^^^^${(per * q).toFixed(2)}^${(t * q).toFixed(2)}^${(t * q).toFixed(2)}`);
  L.push('^Sr. No.^Section^Transaction Date^Status of Booking^Date of Booking^Remarks^Amount Paid / Credited(Rs.)^Tax Deducted(Rs.)^TDS Deposited(Rs.)');
  for (let j = 0; j < q; j++) L.push(`^${j + 1}^${sec}^${Q[j][0]}^${j === 1 && st === 'U' ? 'U' : 'F'}^${Q[j][1]}^-^${per.toFixed(2)}^${t.toFixed(2)}^${t.toFixed(2)}`);
});
L.push('', 'PART-II - Details of Tax Deducted at Source for 15G / 15H', 'No Transactions Present', '', 'PART-VI - Details of Tax Collected at Source', 'No Transactions Present', '');
out('sample-26as.txt', `${L.join('\r\n')}\r\n`);
W('sample-tds-books.csv', [['Demo Engineering Pvt Ltd'], ['TDS Receivable - FY 2025-26'], [], ['Party', 'TAN', 'Section', 'Income Booked', 'TDS'],
  ['Demo Retail Pvt Ltd', 'ZZZR99001A', '194Q', 5600000, 5600], ['Demo Builders LLP', 'ZZZB99002B', '194C', 3000000, 60000], ['Demo Hotels & Resorts', 'ZZZH99003C', '194J', 300000, 30000],
  ['Demo Mart', '', '194Q', 2000000, 2000], ['Demo Bank Ltd - FD interest', '', '194A', 120000, 12000], ['Total', '', '', 11020000, 109600]]);

// ------------------------------------------------------------ fixed asset register
W('sample-fixed-assets.csv', [['Asset Code', 'Asset', 'Category', 'Date Put to Use', 'Cost', 'Location', 'Sale Date', 'Sale Value'],
  ['FA001', 'Factory shed, Plot 12', 'Factory building', '01-04-2018', 2500000, 'Plant', '', ''],
  ['FA002', 'CNC lathe', 'Plant and machinery', '15-07-2021', 1850000, 'Plant', '', ''],
  ['FA003', 'Air compressor', 'Plant and machinery', '10-10-2026', 240000, 'Plant', '', ''],
  ['FA004', 'Office furniture', 'Furniture and fittings', '01-06-2022', 320000, 'Office', '', ''],
  ['FA005', 'Laptops (5 nos)', 'Computers', '05-05-2025', 375000, 'Office', '', ''],
  ['FA006', 'File server and network', 'Servers and networks', '20-12-2023', 410000, 'Office', '', ''],
  ['FA007', 'MUV car (old)', 'Motor car', '12-08-2020', 1650000, 'Office', '30-09-2026', 700000],
  ['FA008', 'SUV car', 'Motor car', '01-10-2026', 1450000, 'Office', '', ''],
  ['FA009', 'Air conditioners (6 nos)', 'Office equipment', '01-04-2024', 180000, 'Office', '', ''],
  ['FA010', 'Accounting software licence', 'Computer software', '01-04-2025', 54000, 'Office', '', ''],
  ['FA011', 'Land, Plot 12', 'Land', '01-04-2018', 3000000, 'Plant', '', '']]);

// ------------------------------------------------------------ trial balance as at 31-03-2026 (Tally-style groups)
const tb = [
  ['Share Capital', 'Capital Account', 0, 1000000], ['General Reserve', 'Reserves & Surplus', 0, 600000], ['Profit & Loss A/c', 'Reserves & Surplus', 0, null],
  ['Demo Bank Term Loan', 'Secured Loans', 0, 1800000], ['Demo Bank Cash Credit', 'Bank OCC A/c', 0, 900000],
  ['Demo Steel Traders', 'Sundry Creditors', 0, 420000], ['Demo Chemicals Ltd', 'Sundry Creditors', 0, 260000], ['Demo Packaging Co', 'Sundry Creditors', 0, 95000],
  ['Output CGST', 'Duties & Taxes', 0, 42000], ['Output SGST', 'Duties & Taxes', 0, 42000], ['Output IGST', 'Duties & Taxes', 0, 61000], ['TDS Payable', 'Duties & Taxes', 0, 18500],
  ['Audit Fees Payable', 'Provisions', 0, 60000], ['Provision for Income Tax', 'Provisions', 0, 310000], ['Salary Payable', 'Current Liabilities', 0, 285000],
  ['Sales - Domestic', 'Sales Accounts', 0, 18400000], ['Export Sales', 'Sales Accounts', 0, 2100000], ['Scrap Sales', 'Direct Incomes', 0, 85000], ['Interest on FD', 'Indirect Incomes', 0, 48000],
  ['Accumulated Depreciation', 'Fixed Assets', 0, 3150000],
  ['Land', 'Fixed Assets', 3000000, 0], ['Factory Building', 'Fixed Assets', 2500000, 0], ['Plant & Machinery', 'Fixed Assets', 4200000, 0], ['Furniture & Fittings', 'Fixed Assets', 320000, 0],
  ['Computers', 'Fixed Assets', 785000, 0], ['Motor Cars', 'Fixed Assets', 1650000, 0], ['Fixed Deposit - Demo Bank', 'Investments', 600000, 0],
  ['Demo Retail Pvt Ltd', 'Sundry Debtors', 1240000, 0], ['Demo Builders LLP', 'Sundry Debtors', 980000, 0], ['Demo Hotels & Resorts', 'Sundry Debtors', 177000, 0],
  ['Cash', 'Cash-in-Hand', 48000, 0], ['Demo Bank Current A/c', 'Bank Accounts', 412000, 0], ['Electricity Deposit', 'Deposits (Asset)', 85000, 0],
  ['Staff Advance', 'Loans & Advances (Asset)', 40000, 0], ['Advance Tax', 'Loans & Advances (Asset)', 250000, 0], ['TDS Receivable', 'Current Assets', 120000, 0], ['Input IGST', 'Duties & Taxes', 35000, 0],
  ['Opening Stock', 'Stock-in-Hand', 1350000, 0], ['Purchases - Raw Material', 'Purchase Accounts', 9800000, 0],
  ['Wages', 'Direct Expenses', 1650000, 0], ['Power and Fuel', 'Direct Expenses', 720000, 0], ['Freight Inward', 'Direct Expenses', 210000, 0],
  ['Salaries', 'Indirect Expenses', 1850000, 0], ["Directors' Remuneration", 'Indirect Expenses', 1200000, 0], ['Staff Welfare', 'Indirect Expenses', 95000, 0], ['Rent', 'Indirect Expenses', 360000, 0],
  ['Interest on Term Loan', 'Indirect Expenses', 198000, 0], ['Interest on Cash Credit', 'Indirect Expenses', 92000, 0], ['Bank Charges', 'Indirect Expenses', 14500, 0], ['Depreciation', 'Indirect Expenses', 820000, 0],
  ['Audit Fees', 'Indirect Expenses', 60000, 0], ['Professional Fees', 'Indirect Expenses', 145000, 0], ['Repairs and Maintenance', 'Indirect Expenses', 132000, 0], ['Insurance', 'Indirect Expenses', 88000, 0],
  ['Travelling', 'Indirect Expenses', 176000, 0], ['Printing and Stationery', 'Indirect Expenses', 41000, 0], ['Telephone and Internet', 'Indirect Expenses', 36000, 0], ['Income Tax', 'Indirect Expenses', 310000, 0],
  ['Miscellaneous Expenses', 'Indirect Expenses', 22000, 0],
];
const dr = tb.reduce((s, x) => s + x[2], 0), cr = tb.reduce((s, x) => s + (x[3] || 0), 0);
tb.find((x) => x[3] === null)[3] = dr - cr; // the opening surplus balances it
if (dr - cr <= 0) throw new Error('trial balance sample: surplus would be negative');
W('sample-trial-balance.csv', [['Demo Engineering Pvt Ltd'], ['Trial Balance as at 31-03-2026'], [], ['Particulars', 'Group', 'Debit', 'Credit'],
  ...tb.map(([n, g, d, c]) => [n, g, d || '', c || '']), ['Grand Total', '', dr, dr]]);

// ------------------------------------------------------------ cash book, April to June 2026
W('sample-cash-book.csv', [['Demo Engineering Pvt Ltd'], ['Cash Book: 1-Apr-2026 to 30-Jun-2026'], [], ['Date', 'Voucher Type', 'Voucher No', 'Particulars', 'Narration', 'Receipt', 'Payment'],
  ['01-04-2026', '', '', 'Opening Balance', '', 35000, ''],
  ['02-04-2026', 'Payment', 'CP/001', 'Demo Transport Co', 'Freight on GRN 4410', '', 7500],
  ['02-04-2026', 'Payment', 'CP/002', 'Demo Transport Co', 'Freight on GRN 4412', '', 6000],
  ['04-04-2026', 'Receipt', 'CR/001', 'Demo Interiors', 'Against bill MH/0712', 64900, ''],
  ['05-04-2026', 'Payment', 'CP/003', 'Petty expenses', 'Tea and refreshments', '', 1850],
  ['08-04-2026', 'Payment', 'CP/004', 'Demo Office Supplies', 'Stationery', '', 4200],
  ['08-04-2026', 'Payment', 'CP/005', 'Demo Office Supplies', 'Stationery', '', 4200],
  ['10-04-2026', 'Payment', 'CP/006', 'Demo Hardware Mart', 'Tools', '', 9800],
  ['15-04-2026', 'Receipt', 'CR/002', 'Demo Director (loan)', 'Loan from director', 50000, ''],
  ['20-04-2026', 'Payment', 'CP/007', 'Rent - Godown', '', '', 100000],
  ['22-04-2026', 'Payment', 'CP/009', 'Demo Electricals Pvt Ltd', 'Repairs to panel', '', 12500],
  ['28-04-2026', 'Contra', 'CT/001', 'Demo Bank Current A/c', 'Cash deposited', '', 20000],
  ['02-05-2026', 'Receipt', 'CR/003', 'Demo Mart', 'Scrap sale', 250000, ''],
  ['04-05-2026', 'Payment', 'CP/010', 'Salary advance - Demo Employee C', 'Advance against salary', '', 15000],
  ['11-05-2026', 'Payment', 'CP/011', 'Demo Transport Co', 'Freight on GRN 4520', '', 9000],
  ['16-05-2026', 'Payment', 'CP/012', 'Petty expenses', 'Courier', '', 640],
  ['25-05-2026', 'Payment', 'CP/013', 'Demo Packaging Co', 'Cartons', '', 18000],
  ['30-05-2026', 'Contra', 'CT/002', 'Demo Bank Current A/c', 'Cash deposited', '', 150000],
  ['02-06-2026', 'Payment', 'CP/014', 'Demo Hardware Mart', 'Fasteners', '', 7600],
  ['06-06-2026', 'Payment', 'CP/015', 'Demo Furniture House', 'Chairs for office', '', 42000],
  ['06-06-2026', 'Receipt', 'CR/004', 'Demo Bank Current A/c', 'Cash withdrawn', 25000, ''],
  ['15-06-2026', 'Payment', 'CP/016', 'Petty expenses', '', '', 1200],
  ['22-06-2026', 'Receipt', 'CR/005', 'Demo Retail Pvt Ltd', 'Against bill MH/0788', 20000, ''],
  ['27-06-2026', 'Payment', 'CP/017', 'Demo Transport Co', 'Freight on GRN 4601', '', 4500],
  ['30-06-2026', 'Payment', 'CP/018', 'Demo Director (loan)', 'Loan repaid', '', 25000]]);

console.log(`wrote 6 samples; trial balance totals ${dr.toLocaleString('en-IN')}`);
