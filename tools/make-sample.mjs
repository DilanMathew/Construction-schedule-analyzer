// Generates the fictitious sample files served at /samples/: a GSTR-2B JSON (in the layout of the
// portal's JSON download) and a Tally-style purchase register (.xlsx and .csv). Every name and GSTIN
// is invented ("Demo ..."); the GSTINs only have valid check digits so the validator accepts them.
import { writeFile, mkdir } from 'node:fs/promises';
import { gstinCheckChar } from '../public/recon.js';
import { buildXlsx } from '../public/xlsx.js';

const gstin = (state, pan) => { const f = `${state}${pan}1Z`; return f + gstinCheckChar(f); };
export const OUR = { name: 'Demo Engineering Pvt Ltd', gstin: gstin('27', 'ZZZCD0001Z') };
const S = {
  steel: { name: 'Demo Steel Traders', gstin: gstin('27', 'ZZZFS1001Z'), intra: true },
  pack: { name: 'Demo Packaging Co', gstin: gstin('29', 'ZZZCP1002Z') },
  logi: { name: 'Demo Logistics LLP', gstin: gstin('27', 'ZZZFL1003Z'), intra: true },
  chem: { name: 'Demo Chemicals Ltd', gstin: gstin('24', 'ZZZCC1004Z') },
  office: { name: 'Demo Office Supplies', gstin: gstin('27', 'ZZZPO1005Z'), intra: true, rate: 12 },
  elecTN: { name: 'Demo Electricals Pvt Ltd', gstin: gstin('33', 'ZZZCE1006Z') },
  elecMH: { name: 'Demo Electricals Pvt Ltd', gstin: gstin('27', 'ZZZCE1006Z'), intra: true },
  hard: { name: 'Demo Hardware Mart', gstin: gstin('27', 'ZZZFH1007Z'), intra: true },
  cons: { name: 'Demo Consultants', gstin: gstin('07', 'ZZZFK1008Z') },
  furn: { name: 'Demo Furniture House', gstin: gstin('27', 'ZZZFF1009Z'), intra: true },
};
const r2 = (n) => Math.round(n * 100) / 100;
const tax = (sup, taxable, { rate = sup.rate || 18, intra = sup.intra } = {}) => (intra
  ? { igst: 0, cgst: r2((taxable * rate) / 200), sgst: r2((taxable * rate) / 200) }
  : { igst: r2((taxable * rate) / 100), cgst: 0, sgst: 0 });

// Each document: supplier, 2B number, books number, date (Nov 2026), taxable, scenario overrides.
const D = (sup, inv, day, taxable, o = {}) => ({ sup, inv, booksInv: o.booksInv ?? inv, day, taxable, ...o });
const docs = [
  // Exact matches
  D('steel', 'SST/1041', 2, 184500), D('steel', 'SST/1047', 9, 96250), D('steel', 'SST/1062', 21, 142000),
  D('pack', 'DPC-7781', 3, 58400), D('pack', 'DPC-7802', 12, 61250), D('pack', 'DPC-7830', 26, 47900),
  D('logi', 'DLL/26-27/310', 5, 38000), D('logi', 'DLL/26-27/322', 15, 41500),
  D('chem', 'CH-2290', 4, 212000), D('chem', 'CH-2318', 18, 174500),
  D('office', 'OS/559', 7, 12850), D('office', 'OS/571', 22, 9480),
  D('cons', 'DC/2026/118', 30, 150000),
  // Invoice number written differently in books
  D('steel', 'SST/26-27/0045', 6, 73800, { booksInv: 'SST-45' }),
  D('pack', 'DPC/26-27/7815', 19, 52300, { booksInv: '7815' }),
  D('chem', 'GJ-CHEM-4512', 25, 88000, { booksInv: '4512' }),
  // Probable: books recorded the PO number, amounts and date agree
  D('steel', 'SST/1071', 27, 65500, { booksInv: 'PO-889' }),
  // Value mismatches
  D('pack', 'DPC-7851', 28, 50000, { g2bTaxable: 45000 }),
  D('office', 'OS/580', 29, 15000, { g2bTax: { cgst: 600, sgst: 600 } }),
  // Tax head mismatch: books IGST, supplier reported CGST+SGST
  D('cons', 'DC/2026/121', 30, 60000, { g2bIntra: true }),
  // Date differs
  D('logi', 'DLL/26-27/331', 20, 27500, { booksDay: 22 }),
  // Same PAN, different GSTIN (books used the Maharashtra GSTIN, supplier billed from Tamil Nadu)
  D('elecTN', 'TNE/884', 11, 99000, { booksSup: 'elecMH' }),
  // Not in GSTR-2B (supplier has not filed)
  D('hard', 'DHM/2207', 8, 22400, { only: 'books' }), D('hard', 'DHM/2219', 16, 18950, { only: 'books' }), D('hard', 'DHM/2231', 24, 31200, { only: 'books' }),
  D('chem', 'CH-2333', 29, 56000, { only: 'books' }),
  // Not in books
  D('logi', 'DLL/26-27/335', 27, 14200, { only: '2b' }),
  D('furn', 'DFH/093', 13, 46000, { only: '2b' }),
  D('chem', 'CH-2301', 10, 12000, { only: '2b', itcavl: 'N', rsn: 'P' }),
  // Reverse charge (GTA), in both
  D('logi', 'DLL/26-27/340', 14, 22000, { rev: 'Y', rate: 5 }),
];

const books = []; const b2b = new Map(); const cdnr = new Map();
const date2b = (d) => `${String(d).padStart(2, '0')}-11-2026`;
const dateBooks = (d) => `${d}-Nov-2026`;
let vno = 100;
for (const d of docs) {
  const sup = S[d.sup];
  const t = tax(sup, d.taxable, { rate: d.rate });
  if (d.only !== 'books') {
    const tx = d.g2bTaxable ?? d.taxable;
    const g = { ...tax(sup, tx, { rate: d.rate, intra: d.g2bIntra ?? sup.intra }), ...(d.g2bTax || {}) };
    const val = r2(tx + g.igst + g.cgst + g.sgst);
    if (!b2b.has(sup.gstin)) b2b.set(sup.gstin, { ctin: sup.gstin, trdnm: sup.name.toUpperCase(), supfildt: '11-12-2026', supprd: '112026', inv: [] });
    b2b.get(sup.gstin).inv.push({
      inum: d.inv, typ: 'R', dt: date2b(d.day), val, pos: '27', rev: d.rev || 'N', itcavl: d.itcavl || 'Y', rsn: d.rsn || '', diffprcnt: 1, srctyp: '', irn: '', irngendate: '',
      txval: tx, ...g, cess: 0, items: [{ num: 1, rt: d.rate || sup.rate || 18, txval: tx, ...g, cess: 0 }],
    });
  }
  if (d.only !== '2b') {
    const bs = S[d.booksSup || d.sup];
    books.push({ date: dateBooks(d.booksDay || d.day), name: bs.name, type: 'Purchase', vno: `P/${++vno}`, inv: d.booksInv, invDate: dateBooks(d.booksDay || d.day), gstin: bs.gstin, taxable: d.taxable, ...t, rate: d.rate || bs.rate || 18 });
  }
}
// Credit note from Demo Packaging (2B: CDNR) booked as a Debit Note voucher (purchase return) in books.
{
  const sup = S.pack; const t = tax(sup, 8000);
  cdnr.set(sup.gstin, { ctin: sup.gstin, trdnm: sup.name.toUpperCase(), supfildt: '11-12-2026', supprd: '112026', nt: [{ ntnum: 'CN-0310', typ: 'C', suptyp: 'R', dt: '23-11-2026', val: r2(8000 + t.igst), pos: '27', rev: 'N', itcavl: 'Y', rsn: '', diffprcnt: 1, srctyp: '', irn: '', irngendate: '', txval: 8000, ...t, cess: 0, items: [{ num: 1, rt: 18, txval: 8000, ...t, cess: 0 }] }] });
  books.push({ date: '23-Nov-2026', name: sup.name, type: 'Debit Note', vno: `DN/${++vno}`, inv: 'CN-0310', invDate: '23-Nov-2026', gstin: sup.gstin, taxable: 8000, ...t, rate: 18 });
}
// Duplicate entry in books and an unregistered purchase without GSTIN.
books.push({ ...books.find((b) => b.inv === 'OS/559'), vno: `P/${++vno}` });
books.push({ date: '17-Nov-2026', name: 'Local Hardware Shop (cash)', type: 'Purchase', vno: `P/${++vno}`, inv: '1187', invDate: '17-Nov-2026', gstin: '', taxable: 3200, igst: 0, cgst: 288, sgst: 288, rate: 18 });
books.sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.vno.localeCompare(b.vno));

const gstr2b = {
  _note: 'FICTITIOUS SAMPLE generated by 2Bmatch for demonstration. Same layout as a GSTR-2B JSON download; not a real return.',
  chksum: 'sample',
  data: { gstin: OUR.gstin, rtnprd: '112026', version: '1.0', gendt: '14-12-2026', itcsumm: {}, docdata: { b2b: [...b2b.values()], cdnr: [...cdnr.values()] } },
};

const head = ['Date', 'Particulars', 'Voucher Type', 'Voucher No.', 'Supplier Invoice No.', 'Supplier Invoice Date', 'GSTIN/UIN', 'Taxable Value', 'Input CGST 9%', 'Input SGST 9%', 'Input CGST 6%', 'Input SGST 6%', 'Input CGST 2.5%', 'Input SGST 2.5%', 'Input IGST 18%', 'Input IGST 5%', 'Gross Total'];
const at = (b, r, h) => (b.rate === r ? h : '');
const regRows = books.map((b) => [b.date, b.name, b.type, b.vno, b.inv, b.invDate, b.gstin, b.taxable,
  at(b, 18, b.cgst || ''), at(b, 18, b.sgst || ''), at(b, 12, b.cgst || ''), at(b, 12, b.sgst || ''), at(b, 5, b.cgst || ''), at(b, 5, b.sgst || ''),
  at(b, 18, b.igst || ''), at(b, 5, b.igst || ''), r2(b.taxable + b.igst + b.cgst + b.sgst)]);
const title = [[`${OUR.name} (fictitious sample)`], ['Purchase Register: 1-Nov-2026 to 30-Nov-2026'], []];

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  await mkdir('public/samples', { recursive: true });
  await writeFile('public/samples/sample-gstr2b.json', JSON.stringify(gstr2b, null, 1));
  const blob = buildXlsx([{ name: 'Purchase Register', rows: [...title, head, ...regRows] }]);
  await writeFile('public/samples/sample-purchase-register.xlsx', Buffer.from(await blob.arrayBuffer()));
  const csv = [head, ...regRows].map((r) => r.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n');
  await writeFile('public/samples/sample-purchase-register.csv', csv + '\n');
  console.log(`books ${books.length}, 2B b2b ${[...b2b.values()].reduce((s, x) => s + x.inv.length, 0)} + cdnr 1`);
}
export { gstr2b, head, regRows, title, S };
