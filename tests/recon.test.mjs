import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import * as R from '../public/recon.js';
import { readXlsx, readAny, parseCsv, unzip } from '../public/readers.js';
import { buildXlsx } from '../public/xlsx.js';
import { gstr2b, head, regRows, title, S } from '../tools/make-sample.mjs';

const xlsxBytes = async (sheets) => new Uint8Array(await buildXlsx(sheets).arrayBuffer());

test('value parsing', () => {
  assert.equal(R.parseAmount('1,23,456.50'), 123456.5);
  assert.equal(R.parseAmount('₹ 2,500'), 2500);
  assert.equal(R.parseAmount('(500)'), -500);
  assert.equal(R.parseAmount('1,000.00 Cr'), 1000);
  assert.equal(R.parseAmount('-'), null);
  assert.equal(R.parseDate('1-Apr-24'), '2024-04-01');
  assert.equal(R.parseDate('05/11/2024'), '2024-11-05');
  assert.equal(R.parseDate('13-11-2024'), '2024-11-13');
  assert.equal(R.parseDate('2024-11-05'), '2024-11-05');
  assert.equal(R.parseDate(45600), '2024-11-04');
  assert.equal(R.parseDate('31-02-2024'), null);
});

test('GSTIN validation', () => {
  for (const s of Object.values(S)) assert.ok(R.validateGstin(s.gstin).ok, s.gstin);
  const g = S.steel.gstin;
  const bad = g.slice(0, 14) + (g[14] === 'A' ? 'B' : 'A');
  assert.equal(R.validateGstin(bad).ok, false);
  assert.match(R.validateGstin('27ABC').reason, /15/);
});

test('invoice number keys', () => {
  assert.equal(R.invKeys('INV/24-25/0012').n2, 'INV12');
  assert.equal(R.invKeys('0012/2024-25').n2, '12');
  assert.equal(R.invKeys('0012/2024-25').n3, '12');
  assert.equal(R.invKeys('SST/26-27/0045').n2, R.invKeys('SST-45').n2);
  assert.equal(R.invKeys(1187).n1, '1187');
});

test('csv parsing with quotes and semicolons', () => {
  const rows = parseCsv('\uFEFFa;b;c\n"x;1";"he said ""hi""";3\r\n');
  assert.deepEqual(rows[0], ['a', 'b', 'c']);
  assert.deepEqual(rows[1], ['x;1', 'he said "hi"', '3']);
});

test('xlsx round trip (stored) and deflated entries', async () => {
  const bytes = await xlsxBytes([{ name: 'One', rows: [['a', 'b'], [1, 'x & y']] }, { name: 'Two', rows: [['z']] }]);
  const sheets = await readXlsx(bytes);
  assert.equal(sheets.length, 2);
  assert.deepEqual(sheets[0].rows[1], [1, 'x & y']);
  // Re-pack every entry with deflate to exercise the inflate path.
  const z = unzip(bytes); const files = [];
  for (const [name, read] of z) files.push([name, await read()]);
  const parts = []; const central = []; let off = 0;
  const enc = new TextEncoder();
  for (const [name, data] of files) {
    const nb = enc.encode(name), comp = deflateRawSync(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    parts.push(h, nb, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, nb); off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  const again = await readXlsx(Buffer.concat([...parts, cd, end]));
  assert.deepEqual(again[0].rows, sheets[0].rows);
});

test('old .xls files get a clear message', async () => {
  await assert.rejects(readAny('x.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])), /Save As/);
});

test('detects a Tally-style register with a title block and tax split by rate', async () => {
  const det = R.detectColumns([...title, head, ...regRows]);
  assert.equal(det.headerRow, 3);
  assert.ok(det.ok);
  assert.equal(det.map.inv, 4, 'prefers Supplier Invoice No. over Voucher No.');
  assert.equal(det.map.date, 5);
  assert.deepEqual(det.map.cgst, [8, 10, 12]);
  assert.deepEqual(det.map.igst, [14, 15]);
});

test('detects a two-row GSTR-2B style Excel header', () => {
  const rows = [
    ['Goods and Services Tax - GSTR-2B'], [], ['Taxable inward supplies received from registered persons'],
    ['GSTIN of supplier', 'Trade/Legal name', 'Invoice details', '', '', '', 'Place of supply', 'Supply Attract Reverse Charge', 'Taxable Value (₹)', 'Tax Amount', '', '', '', 'GSTR-1/IFF/GSTR-1A/5 Period', 'GSTR-1/IFF/GSTR-1A/5 Filing Date', 'ITC Availability', 'Reason', 'Applicable % of Tax Rate'],
    ['', '', 'Invoice number', 'Invoice type', 'Invoice Date', 'Invoice Value (₹)', '', '', '', 'Integrated Tax(₹)', 'Central Tax(₹)', 'State/UT Tax(₹)', 'Cess(₹)'],
    [S.pack.gstin, 'DEMO PACKAGING CO', 'DPC-1', 'Regular', '03-11-2026', 11800, 'Maharashtra', 'No', 10000, 1800, 0, 0, 0, 'Nov-2026', '11-12-2026', 'Yes', '', ''],
  ];
  const det = R.detectColumns(rows);
  assert.equal(det.headerRow, 4);
  assert.deepEqual([det.map.gstin, det.map.name, det.map.inv, det.map.type, det.map.date, det.map.total, det.map.taxable, det.map.igst, det.map.cgst, det.map.sgst, det.map.cess, det.map.rc, det.map.itcavl],
    [0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 7, 15]);
  const recs = R.tableToRecords(rows, det, { src: '2b', sheet: 'B2B' });
  assert.equal(recs.length, 1);
  assert.equal(recs[0].igst, 1800);
  assert.equal(recs[0].date, '2026-11-03');
});

test('amendment sheets use the revised document number', () => {
  const rows = [
    ['Original details', '', 'Revised details'],
    ['Invoice number', 'Invoice date', 'GSTIN of supplier', 'Trade/Legal name', 'Invoice number', 'Invoice type', 'Invoice date', 'Invoice value', 'Taxable value', 'Integrated Tax'],
  ];
  const det = R.detectColumns(rows);
  assert.equal(det.map.inv, 4);
  assert.equal(det.map.date, 6);
});

test('GSTR-2A style JSON (itms/itm_det) is read', () => {
  const j = { b2b: [{ ctin: S.chem.gstin, cfs: 'Y', inv: [{ inum: 'A1', idt: '04-11-2026', val: 1180, pos: '27', rchrg: 'N', itms: [{ num: 1, itm_det: { rt: 18, txval: 1000, iamt: 180, csamt: 0 } }] }] }],
    cdn: [{ ctin: S.chem.gstin, nt: [{ ntty: 'C', nt_num: 'C9', nt_dt: '09-11-2026', val: 118, itms: [{ num: 1, itm_det: { rt: 18, txval: 100, iamt: 18 } }] }] }] };
  const { records } = R.parseGstrJson(j);
  assert.equal(records.length, 2);
  assert.deepEqual([records[0].taxable, records[0].igst, records[0].date], [1000, 180, '2026-11-04']);
  assert.deepEqual([records[1].kind, records[1].sign, records[1].igst], ['CN', -1, 18]);
});

test('reconciles the sample: every scenario lands in the right bucket', async () => {
  const sheet = (await readAny('r.xlsx', await readFile(new URL('../public/samples/sample-purchase-register.xlsx', import.meta.url))))[0].sheets[0];
  const det = R.detectColumns(sheet.rows);
  const books = R.tableToRecords(sheet.rows, det);
  const { records, meta } = R.parseGstrJson(gstr2b);
  assert.equal(meta.period, '112026');
  const res = R.reconcile(books, records);
  const by = (st) => res.rows.filter((r) => r.status === st);
  assert.deepEqual(res.summary.counts, { matched: 19, probable: 1, mismatch: 3, gstin: 1, missing2b: 4, missingbooks: 3, dup: 1, nogstin: 1 });
  assert.deepEqual(by('missing2b').map((r) => r.inv).sort(), ['CH-2333', 'DHM/2207', 'DHM/2219', 'DHM/2231']);
  assert.equal(by('probable')[0].g.inv, 'SST/1071');
  assert.ok(by('mismatch').some((r) => /place of supply/.test(r.note)));
  assert.ok(res.rows.some((r) => r.status === 'matched' && r.b.inv === '4512' && r.g.inv === 'GJ-CHEM-4512'));
  const cn = res.rows.find((r) => r.b?.inv === 'CN-0310');
  assert.equal(cn.status, 'matched'); assert.ok(cn.itcBooks < 0);
  // Totals tie out: books ITC = claimable + at risk for books-side rows.
  const booksRows = res.rows.filter((r) => r.b);
  const sum = (f) => Math.round(booksRows.reduce((s, r) => s + r[f], 0) * 100) / 100;
  assert.equal(sum('itcBooks'), res.summary.itcBooks);
  assert.ok(Math.abs(sum('claimable') + sum('atRisk') - sum('itcBooks')) < 1);
  // CSV version of the register gives the same answer.
  const csv = (await readAny('r.csv', await readFile(new URL('../public/samples/sample-purchase-register.csv', import.meta.url))))[0].sheets[0];
  const res2 = R.reconcile(R.tableToRecords(csv.rows, R.detectColumns(csv.rows)), records);
  assert.deepEqual(res2.summary.counts, res.summary.counts);
  // Follow-ups and export.
  const fu = R.followUps(res, { ourGstin: meta.gstin });
  assert.equal(fu.length, 6);
  assert.match(fu.find((f) => f.gstin === S.hard.gstin).body, /DHM\/2207/);
  const sheets = R.exportSheets(res, { followups: fu });
  const back = await readXlsx(await xlsxBytes(sheets));
  assert.equal(back.length, 7);
  assert.equal(back[1].rows.length, res.rows.length + 1);
});

test('tolerance absorbs rounding differences', () => {
  const g = S.steel.gstin;
  const mk = (src, cgst) => R.tableToRecords([['GSTIN', 'Invoice No', 'Taxable', 'CGST', 'SGST'], [g, 'X1', 1000, cgst, 90]], R.detectColumns([['GSTIN', 'Invoice No', 'Taxable', 'CGST', 'SGST']]), { src })[0];
  assert.equal(R.reconcile([mk('books', 90.4)], [mk('2b', 90)]).rows[0].status, 'matched');
  assert.equal(R.reconcile([mk('books', 95)], [mk('2b', 90)]).rows[0].status, 'mismatch');
  assert.equal(R.reconcile([mk('books', 95)], [mk('2b', 90)], { tolerance: 10 }).rows[0].status, 'matched');
});
