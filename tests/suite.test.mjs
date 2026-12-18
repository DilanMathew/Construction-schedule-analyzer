// Suite modules and integrations: Tally XML, accounting-software exports, sales vs GSTR-1, HSN summary,
// bulk GSTIN checks, late fee and interest. All data here is fictitious.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/recon.js';
import { readAny } from '../public/readers.js';
import { parseTallyXml } from '../public/tally.js';
import { hsnSummary, hsnSheets, normUqc } from '../public/hsn.js';
import { gstinReport, extractGstins } from '../public/gstcheck.js';
import { lateFee, gstInterest, due3b, due1 } from '../public/gstcalc.js';

const g = (st, pan, n = '1') => { const b = `${st}${pan}${n}Z`; return b + R.gstinCheckChar(b); };
const A = g('27', 'AAACA1111A'), B = g('29', 'AAACB2222B'), C = g('27', 'AAFCC3333C'), OUR = g('27', 'AAACZ9999Z');

const voucher = ({ type, ref, refDate = '20261105', date = '20261106', vno = '1', party, gstin, entries, cancelled = false }) => `
  <TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER REMOTEID="x" VCHTYPE="${type}" ACTION="Create">
   <DATE>${date}</DATE><PARTYGSTIN>${gstin}</PARTYGSTIN><VOUCHERTYPENAME>${type}</VOUCHERTYPENAME>
   <REFERENCE>${ref}</REFERENCE><REFERENCEDATE>${refDate}</REFERENCEDATE><VOUCHERNUMBER>${vno}</VOUCHERNUMBER>
   <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>${cancelled ? '<ISCANCELLED>Yes</ISCANCELLED>' : ''}
   <ALLINVENTORYENTRIES.LIST><STOCKITEMNAME>Widget</STOCKITEMNAME><AMOUNT>-999</AMOUNT>
     <ACCOUNTINGALLOCATIONS.LIST><LEDGERNAME>Purchase 18%</LEDGERNAME><AMOUNT>-999</AMOUNT></ACCOUNTINGALLOCATIONS.LIST></ALLINVENTORYENTRIES.LIST>
   ${entries.map(([n, a]) => `<LEDGERENTRIES.LIST><LEDGERNAME>${n}</LEDGERNAME><AMOUNT>${a}</AMOUNT>
     <BILLALLOCATIONS.LIST><NAME>${ref}</NAME><AMOUNT>${a}</AMOUNT></BILLALLOCATIONS.LIST></LEDGERENTRIES.LIST>`).join('')}
  </VOUCHER></TALLYMESSAGE>`;
const tallyXml = (vs) => `<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDATA>${vs.join('')}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;

test('Tally XML (UTF-16) gives purchase documents from ledger entries', async () => {
  const xml = tallyXml([
    voucher({ type: 'Purchase', ref: 'AB/101', party: 'Alpha &amp; Co', gstin: A, entries: [['Alpha &amp; Co', '11800.40'], ['Input CGST 9%', '-900.00'], ['Input SGST 9%', '-900.00'], ['Round Off', '-0.40']] }),
    voucher({ type: 'Purchase', ref: 'BX-7', party: 'Beta Ltd', gstin: B, entries: [['Beta Ltd', '5900'], ['Input IGST 18%', '-900']] }),
    voucher({ type: 'Debit Note', ref: 'DN-3', party: 'Beta Ltd', gstin: B, entries: [['Beta Ltd', '-1180'], ['Input IGST 18%', '180']] }),
    voucher({ type: 'Journal', ref: 'J1', party: 'Rent', gstin: '', entries: [['Rent', '5000']] }),
    voucher({ type: 'Purchase', ref: 'X-9', party: 'Beta Ltd', gstin: B, cancelled: true, entries: [['Beta Ltd', '100']] }),
    voucher({ type: 'Sales', ref: '', vno: 'S-1', party: 'Gamma', gstin: C, entries: [['Gamma', '-1180'], ['Output CGST', '90'], ['Output SGST', '90']] }),
  ]);
  const u16 = Buffer.from('\ufeff' + xml, 'utf16le');
  const [item] = await readAny('daybook.xml', u16);
  assert.equal(item.kind, 'tallyxml');
  const { records, skipped } = parseTallyXml(item.text, { mode: 'purchase' });
  assert.equal(records.length, 3); assert.equal(skipped, 3);
  const [a, b, dn] = records;
  assert.equal(a.name, 'Alpha & Co'); assert.equal(a.inv, 'AB/101'); assert.equal(a.date, '2026-11-05');
  assert.equal(a.cgst, 900); assert.equal(a.sgst, 900); assert.equal(a.taxable, 10000); assert.equal(a.total, 11800.4);
  assert.equal(b.igst, 900); assert.equal(b.taxable, 5000);
  assert.equal(dn.kind, 'DN'); assert.equal(dn.sign, -1); assert.equal(dn.igst, 180);
  const sales = parseTallyXml(item.text, { mode: 'sales' });
  assert.equal(sales.records.length, 1); assert.equal(sales.records[0].inv, 'S-1'); assert.equal(sales.records[0].taxable, 1000);
});

test('Odoo, ERPNext, SAP Business One and Busy headers are recognised', () => {
  const odoo = R.detectColumns([['Number', 'Partner', 'Partner/Tax ID', 'Reference', 'Invoice/Bill Date', 'Untaxed Amount', 'Tax', 'Total']]);
  assert.deepEqual([odoo.map.gstin, odoo.map.inv, odoo.map.date, odoo.map.taxable, odoo.map.totaltax, odoo.map.total, odoo.map.name], [2, 3, 4, 5, 6, 7, 1]);
  assert.ok(odoo.ok);
  const erp = R.detectColumns([['Invoice', 'Posting Date', 'Supplier', 'Supplier Name', 'Tax Id', 'Bill No', 'Bill Date', 'Net Total', 'Input Tax CGST - DC', 'Input Tax SGST - DC', 'Total Tax', 'Grand Total']]);
  assert.deepEqual([erp.map.gstin, erp.map.inv, erp.map.date, erp.map.taxable, erp.map.cgst, erp.map.sgst, erp.map.total, erp.map.name], [4, 5, 6, 7, 8, 9, 11, 3]);
  const sap = R.detectColumns([['Doc. No.', 'Posting Date', 'BP Name', 'GSTIN', "Vendor Ref. No.", 'Document Date', 'Total Before Tax', 'IGST', 'CGST', 'SGST', 'Doc. Total']]);
  assert.equal(sap.map.inv, 4); assert.equal(sap.map.name, 2); assert.equal(sap.map.taxable, 6); assert.equal(sap.map.total, 10);
  const busy = R.detectColumns([['Date', 'Vch/Bill No', 'Party Name', 'GSTIN', 'Taxable Amt', 'IGST', 'CGST', 'SGST', 'Bill Amount']]);
  assert.deepEqual([busy.map.inv, busy.map.taxable, busy.map.total], [1, 4, 8]);
});

test('Item-level exports (Zoho style) are summed per bill', () => {
  const rows = [
    ['Bill Date', 'Bill Number', 'Vendor Name', 'GST Identification Number (GSTIN)', 'Item Name', 'HSN/SAC', 'Quantity', 'Rate', 'Tax Percentage', 'Item Total', 'CGST', 'SGST', 'IGST', 'Total'],
    ['05/11/2026', 'ZB-1', 'Alpha', A, 'Bolt', '7318', 10, 50, 18, 500, 45, 45, '', 1770],
    ['05/11/2026', 'ZB-1', 'Alpha', A, 'Nut', '7318', 20, 50, 18, 1000, 90, 90, '', 1770],
    ['06/11/2026', 'ZB-2', 'Beta', B, 'Service', '998313', 1, 2000, 18, 2000, '', '', 360, 2360],
  ];
  const det = R.detectColumns(rows);
  assert.equal(det.map.taxable, 9); assert.equal(det.map.rate, 8); assert.equal(det.map.hsn, 5);
  const recs = R.tableToRecords(rows, det, { src: 'books' });
  assert.equal(recs.length, 2);
  assert.equal(recs[0].taxable, 1500); assert.equal(recs[0].cgst, 135); assert.equal(recs[0].total, 1770); assert.equal(recs[0].lines.length, 2);
  assert.equal(recs[1].igst, 360);
});

test('GSTR-1 template sheet: recipient GSTIN, tax from rate, one document per invoice', () => {
  const rows = [
    ['Summary For B2B(4)'], [], [],
    ['GSTIN/UIN of Recipient', 'Receiver Name', 'Invoice Number', 'Invoice date', 'Invoice Value', 'Place Of Supply', 'Reverse Charge', 'Applicable % of Tax Rate', 'Invoice Type', 'E-Commerce GSTIN', 'Rate', 'Taxable Value', 'Cess Amount'],
    [B, 'Beta', 'S-10', '05-Nov-2026', 17200, '29-Karnataka', 'N', '', 'Regular B2B', '', 18, 10000, 0],
    [B, 'Beta', 'S-10', '05-Nov-2026', 17200, '29-Karnataka', 'N', '', 'Regular B2B', '', 12, 5000, 0],
  ];
  const det = R.detectColumns(rows, { mode: 'sales' });
  assert.equal(det.headerRow, 3); assert.equal(det.map.gstin, 0); assert.equal(det.map.rate, 10);
  const recs = R.tableToRecords(rows, det, { src: '2b', mode: 'sales', sheet: 'b2b' });
  assert.equal(recs.length, 1); assert.equal(recs[0].taxable, 15000); assert.equal(recs[0].tax, 2400); assert.equal(recs[0].total, 17200);
});

test('Sales vs GSTR-1: not reported, value mismatch, debit note sign and labels', () => {
  const gstr1 = { gstin: OUR, fp: '112026', b2b: [
    { ctin: B, inv: [{ inum: 'S-1', idt: '02-11-2026', val: 11800, pos: '29', rchrg: 'N', itms: [{ num: 1, itm_det: { rt: 18, txval: 10000, iamt: 1800, csamt: 0 } }] },
      { inum: 'S-2', idt: '03-11-2026', val: 5900, pos: '29', rchrg: 'N', itms: [{ num: 1, itm_det: { rt: 18, txval: 5000, iamt: 900 } }] }] }],
    cdnr: [{ ctin: B, nt: [{ ntty: 'D', nt_num: 'DN-1', nt_dt: '10-11-2026', val: 1180, itms: [{ num: 1, itm_det: { rt: 18, txval: 1000, iamt: 180 } }] }] }] };
  const { records: g1 } = R.parseGstrJson(gstr1);
  assert.equal(g1.length, 3);
  const rows = [['Date', 'Particulars', 'Voucher Type', 'Voucher No.', 'GSTIN/UIN', 'Taxable Value', 'IGST', 'Gross Total'],
    ['02-11-2026', 'Beta', 'Sales', 'S-1', B, 10000, 1800, 11800],
    ['03-11-2026', 'Beta', 'Sales', 'S-2', B, 5500, 990, 6490],
    ['04-11-2026', 'Beta', 'Sales', 'S-3', B, 2000, 360, 2360],
    ['10-11-2026', 'Beta', 'Debit Note', 'DN-1', B, 1000, 180, 1180]];
  const det = R.detectColumns(rows, { mode: 'sales' });
  assert.equal(det.map.inv, 3);
  const books = R.tableToRecords(rows, det, { src: 'books', mode: 'sales' });
  assert.equal(books[3].sign, 1);
  const res = R.reconcile(books, g1, { mode: 'sales' });
  const by = Object.fromEntries(res.rows.map((r) => [r.inv, r.status]));
  assert.deepEqual(by, { 'S-1': 'matched', 'S-2': 'mismatch', 'S-3': 'missing2b', 'DN-1': 'matched' });
  assert.equal(R.statusText('sales').missing2b.label, 'Not in GSTR-1');
  const sheets = R.exportSheets(res, { mode: 'sales' });
  assert.deepEqual(sheets.map((s) => s.name), ['Summary', 'Reconciliation', 'Not in GSTR-1', 'Mismatches', 'Not in books', 'Customers']);
  assert.ok(sheets[1].rows[0].includes('Customer GSTIN') && sheets[1].rows[0].includes('Doc no. (GSTR-1)'));
});

test('HSN summary: B2B/B2C split, signs, UQC mapping, checks', () => {
  const rows = [['Invoice Date', 'Invoice No', 'Customer Name', 'GSTIN', 'Item', 'HSN', 'Qty', 'Unit', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Type'],
    ['01-11-2026', 'S-1', 'Beta', B, 'Bolt', 7318, 10, 'nos', 1000, 180, '', '', 'Invoice'],
    ['01-11-2026', 'S-1', 'Beta', B, 'Nut', '7318', 5, 'Nos', 500, 90, '', '', 'Invoice'],
    ['02-11-2026', 'S-2', 'Cash', '', 'Bolt', '7318', 2, 'pcs', 200, '', 18, 18, 'Invoice'],
    ['03-11-2026', 'CN-1', 'Beta', B, 'Bolt', '7318', 1, 'nos', 100, 18, '', '', 'Credit Note'],
    ['04-11-2026', 'S-3', 'Gamma', C, 'Repair', '998714', 1, 'hrs', 3000, '', 270, 270, 'Invoice'],
    ['05-11-2026', 'S-4', 'Gamma', C, 'Misc', '', 1, 'box', 100, '', 9, 9, 'Invoice']];
  const det = R.detectColumns(rows, { mode: 'sales' });
  const recs = R.tableToRecords(rows, det, { src: 'books', mode: 'sales', withLines: true });
  const res = hsnSummary(recs, { aato: 'upto5', ourGstin: OUR });
  const b2b = res.rows.filter((r) => r.table === 'B2B');
  const bolt = b2b.find((r) => r.hsn === '7318');
  assert.equal(bolt.qty, 14); assert.equal(bolt.taxable, 1400); assert.equal(bolt.igst, 252); assert.equal(bolt.uqc, 'NOS'); assert.equal(bolt.rate, 18);
  const svc = b2b.find((r) => r.hsn === '998714');
  assert.equal(svc.uqc, 'NA'); assert.equal(svc.qty, 0);
  const b2c = res.rows.filter((r) => r.table === 'B2C');
  assert.equal(b2c.length, 1); assert.equal(b2c[0].uqc, 'PCS'); assert.equal(b2c[0].cgst, 18);
  assert.ok(res.checks.some(([l, t]) => l === 'error' && /no HSN/.test(t)));
  assert.equal(normUqc('Kgs').uqc, 'KGS');
  assert.deepEqual(hsnSheets(res).map((s) => s.name), ['HSN B2B', 'HSN B2C', 'Checks']);
});

test('Bulk GSTIN report: invalid, repeats, entity type, several GSTINs under one PAN', () => {
  const A2 = g('29', 'AAACA1111A');
  const list = extractGstins(`Vendor,GSTIN\nAlpha,${A}\nAlpha KA,${A2}\nAlpha again,${A}\nTypo,${A.slice(0, 14)}X\nShort,27AAACA1111A1Z`);
  assert.equal(list.length, 5);
  const { rows, summary } = gstinReport(list);
  assert.equal(rows[0].entity, 'Company'); assert.equal(rows[0].state, 'Maharashtra'); assert.equal(rows[0].samePan, 2);
  assert.equal(rows[2].repeat, true);
  assert.equal(rows[3].ok, false); assert.match(rows[3].reason, /check digit/);
  assert.deepEqual([summary.total, summary.unique, summary.valid, summary.invalid, summary.repeats, summary.multiPan], [5, 4, 2, 2, 1, 1]);
});

test('Late fee caps and interest', () => {
  assert.deepEqual(lateFee({ dueDate: '20-12-2026', filedDate: '30-12-2026' }), { days: 10, perDay: 50, cap: 2000, fee: 500, cgst: 250, sgst: 250, capped: false });
  assert.equal(lateFee({ dueDate: '20-12-2026', filedDate: '20-03-2027' }).fee, 2000);
  assert.equal(lateFee({ dueDate: '20-12-2026', filedDate: '20-03-2027', aato: 'above5' }).fee, 4500);
  assert.equal(lateFee({ dueDate: '20-12-2026', filedDate: '20-03-2027', nil: true }).fee, 500);
  assert.equal(lateFee({ dueDate: '20-12-2026', filedDate: '15-12-2026' }).fee, 0);
  assert.deepEqual(gstInterest({ amount: 100000, dueDate: '20-12-2026', paidDate: '19-01-2027' }), { days: 30, rate: 18, amount: 100000, interest: 1479.45 });
  assert.equal(due3b('2026-12'), '2027-01-20'); assert.equal(due1('2026-11'), '2026-12-11');
});

test('sales sample: every status bucket appears', async () => {
  const fs = await import('node:fs');
  const g = R.parseGstrJson(JSON.parse(fs.readFileSync(new URL('../public/samples/sample-gstr1.json', import.meta.url), 'utf8')));
  const [it] = await readAny('s.csv', fs.readFileSync(new URL('../public/samples/sample-sales-register.csv', import.meta.url)));
  const det = R.detectColumns(it.sheets[0].rows, { mode: 'sales' });
  const res = R.reconcile(R.tableToRecords(it.sheets[0].rows, det, { src: 'books', mode: 'sales' }), g.records, { mode: 'sales' });
  assert.deepEqual(res.summary.counts, { matched: 8, probable: 0, mismatch: 1, gstin: 1, missing2b: 1, missingbooks: 1, dup: 0, nogstin: 1 });
});
