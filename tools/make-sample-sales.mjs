// Generates the fictitious sales sample: public/samples/sample-gstr1.json and sample-sales-register.csv.
// Every name and GSTIN is invented (check digits are computed so the format validates).
import { writeFileSync } from 'node:fs';
import { gstinCheckChar } from '../public/recon.js';

const gst = (st, pan, n = '1') => { const b = `${st}${pan}${n}Z`; return b + gstinCheckChar(b); };
const OUR = '27ZZZCD0001Z1ZM';
const C = {
  a: ['Demo Retail Pvt Ltd', gst('27', 'ZZZCA1001A')], b: ['Demo Builders LLP', gst('29', 'ZZZFB1002B')], c: ['Demo Foods', gst('27', 'ZZZPC1003C')],
  d: ['Demo Motors Ltd', gst('24', 'ZZZCD1004D')], e: ['Demo Pharma Ltd', gst('27', 'ZZZCE1005E')], f: ['Demo Textiles', gst('33', 'ZZZPF1006F')],
};
const fGst2 = gst('27', 'ZZZPF1006F', '2'); // same PAN as Demo Textiles, another state
// [customer, invoice, date, taxable, rate, books override, in GSTR-1?, kind]
const docs = [
  ['a', 'MH/1001', '02-11-2026', 120000, 18], ['b', 'MH/1002', '03-11-2026', 85000, 18], ['c', 'MH/1003', '04-11-2026', 42000, 5],
  ['d', 'MH/1004', '06-11-2026', 230000, 28], ['e', 'MH/1005', '07-11-2026', 64000, 12], ['a', 'MH/1006', '10-11-2026', 51000, 18],
  ['b', 'MH/1007', '12-11-2026', 99000, 18, { taxable: 95000 }], ['c', 'MH/1008', '14-11-2026', 18000, 5, null, false],
  ['f', 'MH/1009', '16-11-2026', 76000, 12, { gstin: fGst2 }], ['d', 'MH/1010', '18-11-2026', 12000, 28, null, true, 'INV', false],
  ['a', 'CN/21', '20-11-2026', 10000, 18, null, true, 'CN'], ['e', 'MH/1011', '22-11-2026', 33000, 12],
];
const st = (g) => g.slice(0, 2);
const tax = (gstin, taxable, rate) => {
  const t = Math.round(taxable * rate) / 100;
  return st(gstin) === '27' ? { iamt: 0, camt: t / 2, samt: t / 2 } : { iamt: t, camt: 0, samt: 0 };
};
const b2b = new Map(), cdnr = new Map();
const reg = [['Date', 'Particulars', 'Voucher Type', 'Voucher No.', 'GSTIN/UIN', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Gross Total']];
for (const [k, inv, date, taxable, rate, over, in1 = true, kind = 'INV', inBooks = true] of docs) {
  const [name, gstin0] = C[k];
  const t = tax(gstin0, taxable, rate);
  const val = taxable + t.iamt + t.camt + t.samt;
  if (in1) {
    const g1g = over?.gstin || gstin0;
    const itm = { num: 1, itm_det: { rt: rate, txval: taxable, ...t, csamt: 0 } };
    if (kind === 'CN') (cdnr.get(g1g) || cdnr.set(g1g, []).get(g1g)).push({ ntty: 'C', nt_num: inv, nt_dt: date, val, itms: [itm] });
    else (b2b.get(g1g) || b2b.set(g1g, []).get(g1g)).push({ inum: inv, idt: date, val, pos: st(g1g), rchrg: 'N', inv_typ: 'R', itms: [itm] });
  }
  if (inBooks) {
    const bt = over?.taxable ?? taxable;
    const bx = tax(gstin0, bt, rate);
    reg.push([date, name, kind === 'CN' ? 'Credit Note' : 'Sales', inv, gstin0, bt, bx.iamt, bx.camt, bx.samt, bt + bx.iamt + bx.camt + bx.samt]);
  }
}
reg.push(['24-11-2026', 'Cash Sales', 'Sales', 'MH/1012', '', 8000, 0, 720, 720, 9440]);
const gstr1 = { _note: 'FICTITIOUS sample data for 2Bmatch. Not a real return.', gstin: OUR, fp: '112026',
  b2b: [...b2b].map(([ctin, inv]) => ({ ctin, inv })), cdnr: [...cdnr].map(([ctin, nt]) => ({ ctin, nt })) };
writeFileSync('public/samples/sample-gstr1.json', JSON.stringify(gstr1, null, 1));
writeFileSync('public/samples/sample-sales-register.csv', reg.map((r) => r.map((v) => (/[",]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(',')).join('\n') + '\n');
console.log('sales sample written:', reg.length - 1, 'register rows');

// Item-wise sales register for the HSN summary sample (one row per line, some deliberate issues).
const items = [['Invoice Date', 'Invoice No', 'Customer Name', 'Customer GSTIN', 'Item Name', 'HSN/SAC', 'Quantity', 'Unit', 'GST Rate', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Type']];
const line = (date, inv, k, item, hsn, qty, unit, rate, taxable, kind = 'Invoice') => {
  const [name, gstin] = k ? C[k] : ['Walk-in customer', ''];
  const t = Math.round(taxable * rate) / 100;
  const inter = gstin && st(gstin) !== '27';
  items.push([date, inv, name, gstin, item, hsn, qty, unit, rate, taxable, inter ? t : 0, inter ? 0 : t / 2, inter ? 0 : t / 2, kind]);
};
line('02-11-2026', 'MH/1001', 'a', 'Steel bolts M10', '73181500', 400, 'nos', 18, 60000); line('02-11-2026', 'MH/1001', 'a', 'Steel nuts M10', '73181600', 400, 'nos', 18, 60000);
line('03-11-2026', 'MH/1002', 'b', 'Steel bolts M10', '73181500', 560, 'Nos', 18, 85000);
line('04-11-2026', 'MH/1003', 'c', 'Packaged rice', '1006', 1200, 'kg', 5, 42000);
line('06-11-2026', 'MH/1004', 'd', 'Air compressor', '841480', 4, 'pcs', 28, 230000);
line('07-11-2026', 'MH/1005', 'e', 'Installation service', '998719', 1, '', 18, 64000);
line('10-11-2026', 'MH/1006', 'a', 'Welding rods', '', 150, 'box', 18, 51000);
line('20-11-2026', 'CN/21', 'a', 'Steel bolts M10', '73181500', 60, 'nos', 18, 10000, 'Credit Note');
line('24-11-2026', 'MH/1012', null, 'Steel bolts M10', '73181500', 50, 'nos', 18, 8000);
line('25-11-2026', 'MH/1013', null, 'Packaged rice', '1006', 100, 'kg', 5, 3500);
writeFileSync('public/samples/sample-sales-items.csv', items.map((r) => r.join(',')).join('\n') + '\n');
console.log('HSN sample written:', items.length - 1, 'lines');
