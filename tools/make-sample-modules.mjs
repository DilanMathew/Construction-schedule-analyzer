// Generates the fictitious samples for the second wave of modules (served at /samples/):
//   sample-payables.csv          a Tally-style Bills Payable report (as of 15-12-2026)
//   sample-sales-series.csv      a sales register with numbering problems, for the invoice series check
//   sample-2b-092026.json ...    three months of GSTR-2B for the supplier scorecard
//   sample-returns-bundle.json   GSTR-1, GSTR-2B and GSTR-3B JSON for Jul-Sep 2026, for the return comparison
// Every name and GSTIN is invented ("Demo ..."); GSTIN check digits are computed so the format validates.
import { writeFileSync } from 'node:fs';
import { gstinCheckChar } from '../public/recon.js';

const gst = (st, pan, n = '1') => { const b = `${st}${pan}${n}Z`; return b + gstinCheckChar(b); };
const OUR = '27ZZZCD0001Z1ZM';
const S = {
  steel: ['Demo Steel Traders', gst('27', 'ZZZFS1001Z')], pack: ['Demo Packaging Co', gst('29', 'ZZZCP1002Z')],
  chem: ['Demo Chemicals Ltd', gst('24', 'ZZZCC1004Z')], office: ['Demo Office Supplies', gst('27', 'ZZZPO1005Z')],
  elec: ['Demo Electricals Pvt Ltd', gst('27', 'ZZZCE1006Z')], hard: ['Demo Hardware Mart', gst('27', 'ZZZFH1007Z')],
  cons: ['Demo Consultants', gst('07', 'ZZZFK1008Z')], furn: ['Demo Furniture House', gst('27', 'ZZZFF1009Z')],
};
const r2 = (n) => Math.round(n * 100) / 100;
const inr = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const csv = (rows) => `${rows.map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\r\n')}\r\n`;
const W = (f, s) => writeFileSync(new URL(`../public/samples/${f}`, import.meta.url), s);

// ------------------------------------------------------------ payables
const pay = [['Demo Engineering Pvt Ltd'], ['Bills Payable as on 15-12-2026'], [],
  ['Date', 'Ref. No.', "Party's Name", 'GSTIN/UIN', 'Opening Amount', 'Pending Amount', 'GST Amount', 'MSME Category']];
// [date, ref, supplier, taxable, rate, paid share, msme]
const bills = [
  ['12-04-2026', 'SST/26-27/0102', 'steel', 180000, 18, 0.5, 'Micro'],
  ['28-05-2026', 'DPC-6610', 'pack', 58500, 18, 0, ''],
  ['03-06-2026', 'CH-2105', 'chem', 210000, 18, 0.807, 'Medium'],
  ['20-06-2026', 'OS/26-27/188', 'office', 40000, 12, 0, ''],
  ['01-07-2026', 'DH-4410', 'hard', 25000, 18, 0, 'Small'],
  ['15-10-2026', 'DF/2211', 'furn', 150000, 18, 0, 'Micro'],
  ['05-11-2026', 'DE/77', 'elec', 50000, 18, 0, 'UDYAM-MH-26-0001234'],
  ['25-11-2026', 'DC/2026/131', 'cons', 150000, 18, 0, ''],
  ['02-12-2026', 'SST/26-27/0388', 'steel', 82000, 18, 0, 'Micro'],
];
let pend = 0;
for (const [d, ref, k, taxable, rate, paid, msme] of bills) {
  const gstAmt = r2((taxable * rate) / 100), total = r2(taxable + gstAmt), pending = r2(total * (1 - paid));
  pend += pending;
  pay.push([d, ref, S[k][0], S[k][1], `${inr(total)} Cr`, `${inr(pending)} Cr`, gstAmt, msme]);
}
pay.push(['10-12-2026', 'ADV/9', S.pack[0], S.pack[1], '3,000.00 Dr', '3,000.00 Dr', '', '']);
pay.push(['', '', 'Grand Total', '', '', `${inr(pend - 3000)} Cr`, '', '']);
W('sample-payables.csv', csv(pay));

// ------------------------------------------------------------ sales register with numbering problems
const cust = [['Demo Retail Pvt Ltd', gst('27', 'ZZZCA1001A')], ['Demo Builders LLP', gst('29', 'ZZZFB1002B')], ['Cash Sales', ''], ['Demo Foods', gst('27', 'ZZZPC1003C')]];
const reg = [['Date', 'Particulars', 'Voucher Type', 'Voucher No.', 'GSTIN/UIN', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Gross Total']];
const line = (date, no, type, ci, taxable) => {
  const [name, g] = cust[ci];
  const inter = g && g.slice(0, 2) !== '27';
  const t = r2(taxable * 0.18);
  reg.push([date, name, type, no, g, taxable, inter ? t : 0, inter ? 0 : r2(t / 2), inter ? 0 : r2(t / 2), r2(taxable + t)]);
};
const dd = (day, month) => `${String(day).padStart(2, '0')}-${month}-2026`;
for (let n = 1; n <= 40; n++) {
  if (n === 17 || n === 31) continue; // missing numbers
  const month = n <= 22 ? '10' : '11';
  const day = n <= 22 ? Math.ceil(n * 1.3) : Math.ceil((n - 22) * 1.5);
  line(dd(n === 35 ? 2 : day, month), `MH/26-27/${String(n).padStart(4, '0')}`, 'Sales', n % 4, 10000 + n * 1250);
}
line(dd(19, '11'), 'MH/26-27/0023', 'Sales', 1, 8800); // number used twice
line(dd(25, '11'), 'MH/26-27/EXPORT/0007', 'Sales', 1, 64000); // over 16 characters
line(dd(26, '11'), 'MH 26-27 0041', 'Sales', 0, 12000); // spaces
for (let n = 1; n <= 4; n++) line(dd(3 + n * 6, n <= 2 ? '10' : '11'), `CN/26-27/${String(n).padStart(3, '0')}`, 'Credit Note', n % 2, 2000 * n);
W('sample-sales-series.csv', csv(reg));

// ------------------------------------------------------------ GSTR-2B for three months
const fmtD = (y, m, d) => `${String(d).padStart(2, '0')}-${String(m).padStart(2, '0')}-${y}`;
const g2b = (m, docs) => {
  const by = new Map();
  for (const { k, supM, filed, inv, day, taxable, rate = 18 } of docs) {
    const key = `${k}|${supM}`;
    const [name, g] = S[k];
    const intra = g.slice(0, 2) === '27';
    const t = r2((taxable * rate) / 100);
    const e = by.get(key) || { ctin: g, trdnm: name, supprd: `${String(supM).padStart(2, '0')}2026`, supfildt: filed, inv: [] };
    e.inv.push({ inum: inv, typ: 'R', dt: fmtD(2026, supM, day), val: r2(taxable + t), pos: '27', rev: 'N', itcavl: 'Y', rsn: '', diffprcnt: 1, srctyp: '', irn: '', irngendate: '',
      txval: taxable, igst: intra ? 0 : t, cgst: intra ? r2(t / 2) : 0, sgst: intra ? r2(t / 2) : 0, cess: 0 });
    by.set(key, e);
  }
  return { _note: 'FICTITIOUS sample for 2Bmatch. Every name and GSTIN is invented.', data: { gstin: OUR, rtnprd: `${String(m).padStart(2, '0')}2026`, version: '1.0', gendt: fmtD(2026, m + 1, 14), docdata: { b2b: [...by.values()] } } };
};
const D = (k, supM, filedDay, inv, day, taxable, extra = {}) => ({ k, supM, filed: fmtD(2026, supM + 1, filedDay), inv, day, taxable, ...extra });
const months = {
  9: [D('steel', 9, 10, 'SST/0921', 4, 120000), D('steel', 9, 10, 'SST/0944', 19, 86000), D('chem', 9, 11, 'CH-1880', 8, 140000), D('office', 9, 9, 'OS/402', 12, 18000),
    D('hard', 9, 10, 'DH-3902', 15, 22000), D('cons', 9, 11, 'DC/2026/96', 30, 150000), D('furn', 9, 7, 'DF/1980', 21, 64000), D('pack', 8, 25, 'DPC-6011', 28, 48000)],
  10: [D('steel', 10, 10, 'SST/1012', 3, 132000), D('chem', 10, 11, 'CH-1931', 9, 126000), D('office', 10, 9, 'OS/419', 13, 21000), D('hard', 10, 10, 'DH-3988', 20, 19500),
    D('cons', 10, 11, 'DC/2026/108', 31, 150000), D('furn', 10, 8, 'DF/2040', 17, 72000), D('pack', 9, 22, 'DPC-6188', 16, 51000), D('pack', 9, 22, 'DPC-6230', 27, 47500),
    D('elec', 9, 28, 'DE/51', 26, 38000)],
  11: [D('steel', 11, 10, 'SST/1101', 6, 145000), D('steel', 11, 10, 'SST/1133', 24, 99000), D('chem', 11, 11, 'CH-1990', 7, 133000), D('chem', 10, 18, 'CH-1962', 28, 41000),
    D('office', 11, 9, 'OS/433', 14, 16500), D('hard', 11, 10, 'DH-4071', 18, 24500), D('cons', 11, 11, 'DC/2026/121', 30, 150000), D('furn', 11, 9, 'DF/2101', 12, 58000),
    D('pack', 10, 24, 'DPC-6402', 11, 56000), D('elec', 11, 11, 'DE/66', 10, 42000)],
};
for (const [m, docs] of Object.entries(months)) W(`sample-2b-${String(m).padStart(2, '0')}2026.json`, JSON.stringify(g2b(+m, docs), null, 1));

// ------------------------------------------------------------ return comparison bundle (Jul-Sep 2026)
const files = [];
const tx = (taxable, inter) => { const t = r2(taxable * 0.18); return inter ? { iamt: t, camt: 0, samt: 0, csamt: 0 } : { iamt: 0, camt: r2(t / 2), samt: r2(t / 2), csamt: 0 }; };
const tot = (t) => r2(t.iamt + t.camt + t.samt + t.csamt);
for (const m of [7, 8, 9]) {
  const fp = `${String(m).padStart(2, '0')}2026`;
  const sales = [[cust[0][1], 400000 + m * 10000], [cust[1][1], 250000 + m * 5000], [cust[3][1], 180000]];
  const b2b = sales.map(([g, v], i) => ({ ctin: g, inv: [{ inum: `MH/26-27/${m}${i}`, idt: fmtD(2026, m, 10 + i), val: v * 1.18, pos: g.slice(0, 2), rchrg: 'N', inv_typ: 'R', itms: [{ num: 1, itm_det: { rt: 18, txval: v, ...tx(v, g.slice(0, 2) !== '27') } }] }] }));
  const b2cs = [{ sply_ty: 'INTRA', rt: 18, typ: 'OE', pos: '27', txval: 150000, ...tx(150000, false) }];
  const g1 = { _note: 'FICTITIOUS sample for 2Bmatch.', gstin: OUR, fp, b2b, b2cs };
  const g1Tax = r2(b2b.reduce((s, c) => s + tot(c.inv[0].itms[0].itm_det), 0) + tot(b2cs[0]));
  const buys = [['steel', 220000 + m * 4000], ['chem', 130000], ['office', 20000]];
  const g2 = g2b(m, buys.map(([k, v], i) => D(k, m, 10, `${k.toUpperCase()}/${m}${i}`, 5 + i * 6, v)));
  const itc = r2(buys.reduce((s, [k, v]) => s + r2(v * 0.18), 0));
  // August: GSTR-3B pays ₹18,000 less than GSTR-1 shows. September: GSTR-3B claims ₹9,500 more ITC than GSTR-2B.
  const out = r2(g1Tax - (m === 8 ? 18000 : 0)), claim = r2(itc + (m === 9 ? 9500 : 0));
  const g3 = { _note: 'FICTITIOUS sample for 2Bmatch.', gstin: OUR, ret_period: fp,
    sup_details: { osup_det: { txval: r2(out / 0.18), iamt: r2(out * 0.4), camt: r2(out * 0.3), samt: r2(out * 0.3), csamt: 0 }, osup_zero: { txval: 0, iamt: 0, csamt: 0 }, osup_nil_exmp: { txval: 0 }, isup_rev: { txval: 0, iamt: 0, camt: 0, samt: 0, csamt: 0 }, osup_nongst: { txval: 0 } },
    itc_elg: { itc_avl: [{ ty: 'IMPG', iamt: 0, camt: 0, samt: 0, csamt: 0 }, { ty: 'IMPS', iamt: 0, camt: 0, samt: 0, csamt: 0 }, { ty: 'ISRC', iamt: 0, camt: 0, samt: 0, csamt: 0 }, { ty: 'ISD', iamt: 0, camt: 0, samt: 0, csamt: 0 },
      { ty: 'OTH', iamt: r2(claim * 0.5), camt: r2(claim * 0.25), samt: r2(claim * 0.25), csamt: 0 }] } };
  files.push({ name: `GSTR1_${fp}.json`, json: g1 }, { name: `GSTR2B_${fp}.json`, json: g2 }, { name: `GSTR3B_${fp}.json`, json: g3 });
}
W('sample-returns-bundle.json', JSON.stringify({ _note: 'FICTITIOUS sample for 2Bmatch: GSTR-1, GSTR-2B and GSTR-3B JSON for Jul-Sep 2026. Every name and GSTIN is invented.', files }, null, 1));
console.log('written: payables', bills.length, 'bills; series', reg.length - 1, 'rows; 2B months', Object.keys(months).length, '; returns files', files.length);
