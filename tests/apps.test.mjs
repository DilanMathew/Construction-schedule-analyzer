// Tests for the third wave of modules: set-off, rule 42, invoices, bank and ledger reconciliation, receivables,
// Tally XML, payroll, stock valuation, drawing power and the compliance calendar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setOff } from '../public/setoff.js';
import { rule42, rule42Annual } from '../public/rule42.js';
import { computeInvoice, amountInWords, numberInWords, nextNumber, eInvoiceJson, gstSplit, fyTag, registerRows } from '../public/invoice.js';
import { detectLedger, ledgerEntries, matchTwo } from '../public/match2.js';
import { bankRec, ledgerRec, confirmationText } from '../public/bankrec.js';
import { detectReceivables, receivablesFromRows, ageReceivables, reminderText, whatsappLink } from '../public/receivables.js';
import { bankVouchers, vouchersXml, checkVouchers, detectVoucherSheet, sheetVouchers, detectRegister, registerVouchers, ledgersFor, registerParents, mastersXml, ledgerFor, guessGroup, guessParents } from '../public/tallyxml.js';
import { detectEmployees, employeesFromRows, runPayroll, ecrText } from '../public/payroll.js';
import { detectStock, movementsFromRows, valueStock } from '../public/stockval.js';
import { drawingPower } from '../public/drawingpower.js';
import { tasksFor, monthBoard, qrmp3bDay } from '../public/compliance.js';

test('set-off follows rule 88A and keeps cash to the minimum', () => {
  const r = setOff({ liability: { igst: 100, cgst: 50, sgst: 50 }, itc: { igst: 150, cgst: 0, sgst: 20 } });
  assert.equal(r.use.igst.igst, 100);
  assert.equal(r.use.igst.cgst + r.use.igst.sgst, 50); // all IGST credit used before SGST credit
  assert.equal(r.totals.cash, 30);
  assert.equal(r.carry.igst, 0);
  // CGST credit never pays SGST; it pays IGST only after IGST credit is gone
  const r2 = setOff({ liability: { igst: 100, cgst: 10, sgst: 40 }, itc: { igst: 20, cgst: 100, sgst: 0 } });
  assert.equal(r2.use.cgst.sgst, 0);
  assert.equal(r2.use.cgst.igst, 80);
  assert.equal(r2.cash.sgst, 40);
  assert.equal(r2.carry.cgst, 10);
  // reverse charge is paid in cash; cash ledger balance reduces the deposit
  const r3 = setOff({ liability: { cgst: 10, sgst: 10 }, itc: { cgst: 50, sgst: 50 }, rcm: { cgst: 5, sgst: 5 }, cashBal: { cgst: 3 } });
  assert.deepEqual([r3.cash.cgst, r3.cash.sgst, r3.deposit.cgst], [5, 5, 2]);
  assert.equal(r3.carry.cgst, 40);
});

test('rule 42 common credit reversal and annual true-up', () => {
  const t = { T: { cgst: 10000, sgst: 10000 }, T1: { cgst: 500, sgst: 500 }, T2: { cgst: 1000, sgst: 1000 }, T3: { cgst: 500, sgst: 500 }, T4: { cgst: 4000, sgst: 4000 } };
  const r = rule42({ t, E: 200000, F: 1000000 });
  assert.deepEqual(r.heads.cgst, { C1: 8000, C2: 4000, D1: 800, D2: 0, C3: 3200, reverse: 800 });
  const nb = rule42({ t, E: 200000, F: 1000000, nonBusiness: true });
  assert.equal(nb.heads.sgst.D2, 200);
  assert.equal(nb.total.reverse, 2000);
  const a = rule42Annual({ t, E: 300000, F: 1000000 }, { cgst: 800, sgst: 800 });
  assert.equal(a.diff.cgst, 400);
  assert.ok(rule42({ t, E: 0, F: 0 }).warnings.length);
});

test('invoice maths, place of supply and words', () => {
  const inv = { type: 'tax', no: 'INV/26-27/0009', date: '2026-12-10', seller: { gstin: '27ZZZFD2001Z1ZC', name: 'Demo Seller', city: 'Pune', pin: '411001' },
    buyer: { gstin: '29ZZZCB2002Z1ZF', name: 'Demo Buyer', city: 'Bengaluru', pin: '560001' },
    items: [{ desc: 'Steel bracket', hsn: '7326', qty: 10, unit: 'NOS', rate: 1250, disc: 10, gst: 18 }, { desc: 'Installation', hsn: '998719', qty: 1, rate: 2000, gst: 18 }] };
  const r = computeInvoice(inv);
  assert.equal(r.inter, true);
  assert.equal(r.pos, '29');
  assert.equal(r.totals.value, 13250);
  assert.equal(r.totals.igst, 2385);
  assert.equal(r.totals.total, 15635);
  assert.equal(r.words, 'Rupees Fifteen Thousand Six Hundred Thirty Five Only');
  const intra = computeInvoice({ ...inv, buyer: { gstin: '27AAACR5055K1Z7' } });
  assert.equal(intra.totals.cgst, 1192.5);
  assert.equal(intra.totals.sgst, 1192.5);
  assert.equal(numberInWords(12050000), 'One Crore Twenty Lakh Fifty Thousand');
  assert.equal(amountInWords(1001.5), 'Rupees One Thousand One and Fifty Paise Only');
  assert.equal(nextNumber('INV/26-27/0099'), 'INV/26-27/0100');
  assert.equal(fyTag('2027-03-31'), '26-27');
  assert.deepEqual(gstSplit(118, 18, { inclusive: true }), { base: 100, rate: 18, tax: 18, igst: 0, cgst: 9, sgst: 9, total: 118 });
  const e = eInvoiceJson(inv, r);
  assert.deepEqual(e.errors, []);
  assert.equal(e.json.DocDtls.Dt, '10/12/2026');
  assert.equal(e.json.ItemList[1].IsServc, 'Y');
  assert.equal(e.json.ValDtls.TotInvVal, 15635);
  assert.ok(computeInvoice({ ...inv, no: 'INVOICE/2026-27/000001' }).warnings.some((w) => /16 characters/.test(w)));
  assert.equal(registerRows([inv]).length, 2);
});

const bookRows = [['Date', 'Particulars', 'Vch Type', 'Vch No.', 'Debit', 'Credit'], ['01-12-2026', 'Opening Balance', '', '', 50000, ''],
  ['02-12-2026', 'Demo Traders (chq 104512)', 'Payment', '1', '', 12000], ['05-12-2026', 'Demo Retail', 'Receipt', '2', 30000, ''],
  ['20-12-2026', 'Demo Supplies chq 104513', 'Payment', '3', '', 8000], ['30-12-2026', 'Demo Buyer cheque deposited', 'Receipt', '4', 15000, '']];
const bankRows = [['Txn Date', 'Narration', 'Chq./Ref.No.', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'],
  ['03-12-2026', 'CHQ PAID 104512 DEMO TRADERS', '104512', 12000, '', 38000], ['06-12-2026', 'NEFT DEMO RETAIL', 'N12345', '', 30000, 68000],
  ['31-12-2026', 'SMS CHARGES', '', 59, '', 67941], ['31-12-2026', 'INTEREST CREDIT', '', '', 412, 68353]];

test('bank reconciliation statement', () => {
  const dBook = detectLedger(bookRows), dBank = detectLedger(bankRows);
  assert.ok(dBook.ok && dBank.ok);
  const book = ledgerEntries(bookRows, dBook), bank = ledgerEntries(bankRows, dBank, { flip: true });
  assert.equal(book.opening, 50000);
  assert.equal(bank.closingBalance, 68353);
  const r = bankRec(book, bank);
  assert.equal(r.pairs.length, 2);
  assert.equal(r.totals.issued, 8000);
  assert.equal(r.totals.deposited, 15000);
  assert.equal(r.totals.debits, 59);
  assert.equal(r.totals.credits, 412);
  assert.equal(r.bookBal, 75000);
  assert.equal(r.computed, 68353);
  assert.equal(r.diff, 0);
});

test('two entries against one, and party ledger reconciliation', () => {
  const A = [{ id: 0, date: '2026-12-01', amt: 1000, keys: new Set() }], B = [{ id: 0, date: '2026-12-02', amt: 600, keys: new Set() }, { id: 1, date: '2026-12-02', amt: 400, keys: new Set() }];
  assert.equal(matchTwo(A, B).groups.length, 1);
  const ours = [['Date', 'Particulars', 'Vch Type', 'Vch No.', 'Debit', 'Credit'], ['01-04-2026', 'Opening Balance', '', '', '', 20000],
    ['10-05-2026', 'Purchase', 'Purchase', 'DS/101', '', 59000], ['15-05-2026', 'Bank', 'Payment', 'P1', 20000, ''],
    ['20-06-2026', 'Purchase', 'Purchase', 'DS/115', '', 23600], ['30-06-2026', 'TDS on purchase', 'Journal', 'J4', 59, '']];
  const theirs = [['Date', 'Particulars', 'Ref No', 'Debit', 'Credit'], ['01-04-2026', 'Opening Balance', '', 20000, ''], ['10-05-2026', 'Sales', 'DS/101', 59000, ''],
    ['16-05-2026', 'Receipt NEFT', 'UTR998877', '', 20000], ['20-06-2026', 'Sales', 'DS/115', 23900, ''], ['28-06-2026', 'Sales', 'DS/121', 11800, '']];
  const o = ledgerEntries(ours, detectLedger(ours), { docs: true }), t = ledgerEntries(theirs, detectLedger(theirs), { flip: true, docs: true });
  const r = ledgerRec(o, t);
  assert.equal(r.ourBal, -82541);
  assert.equal(r.theirBal, -94700);
  assert.equal(r.diffs.length, 1);
  assert.equal(r.diffs[0].diff, -300);
  assert.equal(r.onlyA.length, 1); // TDS
  assert.equal(r.onlyB.length, 1); // DS/121
  assert.equal(r.unexplained, 0);
  assert.match(confirmationText(r, { party: 'Demo Steel', asOf: '2026-06-30' }), /payable by us to you/);
});

test('receivables ageing and reminders', () => {
  const rows = [['Party', 'Bill No', 'Date', 'Due on', 'Pending', 'Mobile'], ['Demo Retail', 'S/1', '01-08-2026', '', '11800', '98765 43210'],
    ['Demo Retail', 'S/9', '20-11-2026', '20-12-2026', '5900', ''], ['Demo Mart', 'S/4', '10-10-2026', '', '23600', ''], ['Grand Total', '', '', '', '41300', '']];
  const det = detectReceivables(rows);
  assert.ok(det.ok);
  const r = ageReceivables(receivablesFromRows(rows, det), { asOf: '2026-12-15', creditDays: 30 });
  assert.equal(r.total, 41300);
  assert.equal(r.buckets[0], 5900);
  assert.equal(r.customers[0].party, 'Demo Mart'); // most overdue first
  const retail = r.customers.find((c) => c.party === 'Demo Retail');
  assert.equal(retail.oldest, 106);
  const text = reminderText(retail, { ourName: 'Demo Seller', asOf: '2026-12-15' });
  assert.match(text, /S\/1/);
  assert.doesNotMatch(text, /S\/9/);
  assert.match(whatsappLink(retail.phone, 'hi'), /^https:\/\/wa\.me\/919876543210\?text=hi$/);
});

test('Tally XML from bank lines, a voucher sheet and a register', () => {
  const bank = ledgerEntries(bankRows, detectLedger(bankRows), { flip: true });
  const v = bankVouchers(bank.entries, { bank: 'HDFC Bank', rules: [{ match: 'charges', ledger: 'Bank Charges' }, { match: '/interest/', ledger: 'Interest Received' }] });
  assert.equal(v[2].type, 'Payment');
  assert.equal(v[2].lines[0].ledger, 'Bank Charges');
  assert.equal(v[3].lines[1].ledger, 'Interest Received');
  assert.equal(ledgerFor('x', [], 'Suspense'), 'Suspense');
  assert.equal(ledgerFor('ATM CASH WDL 1234', [{ match: 'atm|cash wdl', ledger: 'Cash' }], 'Suspense'), 'Cash');
  assert.equal(ledgerFor('CHGS FOR NEFT', [{ match: 'charges | chgs', ledger: 'Bank Charges' }], 'Suspense'), 'Bank Charges');
  assert.deepEqual(checkVouchers(v), []);
  const xml = vouchersXml(v, 'Demo & Co');
  assert.match(xml, /<SVCURRENTCOMPANY>Demo &amp; Co<\/SVCURRENTCOMPANY>/);
  assert.match(xml, /<VOUCHER VCHTYPE="Payment" ACTION="Create"><DATE>20261231<\/DATE>/);
  assert.match(xml, /<LEDGERNAME>Bank Charges<\/LEDGERNAME><ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE><AMOUNT>-59.00<\/AMOUNT>/);
  const js = [['Date', 'Voucher Type', 'Ledger', 'Debit', 'Credit', 'Narration'], ['31-12-2026', 'Journal', 'Depreciation', 5000, '', 'Q3 depreciation'], ['', '', 'Plant & Machinery', '', 5000, ''],
    ['31-12-2026', 'Journal', 'Rent', 20000, '', ''], ['', '', 'Rent Payable', '', 18000, ''], ['', '', 'TDS Payable', '', 2000, '']];
  const sv = sheetVouchers(js, detectVoucherSheet(js));
  assert.equal(sv.length, 2);
  assert.equal(sv[1].lines.length, 3);
  assert.deepEqual(checkVouchers(sv), []);
  const reg = [['Invoice Date', 'Invoice No', 'Customer Name', 'GSTIN', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Invoice Value'],
    ['05-12-2026', 'S/101', 'Demo Retail', '27AAACR5055K1Z7', 10000, 900, 900, '', 11800], ['05-12-2026', 'S/101', 'Demo Retail', '27AAACR5055K1Z7', 333, 29.97, 29.97, '', 393],
    ['06-12-2026', 'S/102', 'Demo Mart', '', 999.5, '', '', 179.91, 1179]];
  const rv = registerVouchers(reg, detectRegister(reg), { kind: 'sales' });
  assert.equal(rv.vouchers.length, 2);
  assert.deepEqual(checkVouchers(rv.vouchers), []);
  assert.equal(rv.vouchers[0].lines[0].amount, 12193); // party debited
  assert.match(vouchersXml(rv.vouchers), /<LEDGERNAME>Demo Retail<\/LEDGERNAME><ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE><ISPARTYLEDGER>Yes<\/ISPARTYLEDGER><AMOUNT>-12193.00<\/AMOUNT><BILLALLOCATIONS.LIST><NAME>S\/101<\/NAME><BILLTYPE>New Ref<\/BILLTYPE><AMOUNT>-12193.00/);
  assert.ok(rv.vouchers[1].lines.some((l) => l.ledger === 'Round Off'));
  const masters = ledgersFor(rv.vouchers, { parents: registerParents(rv.ledgers) });
  assert.equal(masters.find((m) => m.name === 'Output CGST').parent, 'Duties & Taxes');
  assert.match(mastersXml(masters), /<LEDGER NAME="Demo Retail" ACTION="Create">.*<PARENT>Sundry Debtors<\/PARENT><ISBILLWISEON>Yes<\/ISBILLWISEON><PARTYGSTIN>27AAACR5055K1Z7/);
  const pv = registerVouchers(reg, detectRegister(reg), { kind: 'purchase' });
  assert.equal(pv.vouchers[0].type, 'Purchase');
  assert.equal(pv.vouchers[0].lines[0].amount, -12193); // party credited
  assert.equal(pv.vouchers[0].ref, 'S/101');
});

test('payroll: PF, ESI, net pay and ECR', () => {
  const rows = [['Emp Code', 'Employee Name', 'UAN', 'ESI IP No', 'Basic', 'DA', 'Gross', 'LOP Days', 'PT'],
    ['E1', 'Demo Kumar', '100200300400', '1234567890', 12000, 0, 20000, 0, 200], ['E2', 'Demo Shah', '100200300401', '', 30000, 5000, 60000, 2, 200]];
  const det = detectEmployees(rows);
  assert.ok(det.ok);
  const r = runPayroll(employeesFromRows(rows, det));
  const [a, b] = r.rows;
  assert.deepEqual([a.ee, a.eps, a.erDiff, a.esiEE, a.esiER, a.net], [1440, 1000, 440, 150, 650, 18210]);
  assert.deepEqual([b.epfWages, b.ee, b.eps, b.esiEE], [15000, 1800, 1250, 0]);
  assert.equal(r.totals.admin, 500);
  assert.equal(ecrText(r).split('\n')[1], '100200300401#~#DEMO SHAH#~#60000#~#15000#~#15000#~#15000#~#1800#~#1250#~#550#~#2#~#0');
  const uncapped = runPayroll(employeesFromRows(rows, det), { capEE: false });
  assert.equal(uncapped.rows[1].ee, 4200);
  assert.equal(uncapped.rows[1].eps, 1250);
});

test('stock valuation: FIFO, weighted average and ageing', () => {
  const rows = [['Date', 'Item', 'Type', 'Qty', 'Rate'], ['01-04-2026', 'Demo Bolt', 'Opening', 100, 10], ['10-05-2026', 'Demo Bolt', 'Purchase', 100, 12],
    ['01-06-2026', 'Demo Bolt', 'Sales', 150, ''], ['01-11-2026', 'Demo Bolt', 'Purchase', 50, 14], ['01-04-2026', 'Demo Nut', 'Opening', 40, 5]];
  const det = detectStock(rows);
  assert.ok(det.ok);
  const r = valueStock(movementsFromRows(rows, det), { asOf: '2026-12-31' });
  const bolt = r.items.find((x) => x.item === 'Demo Bolt');
  assert.equal(bolt.qty, 100);
  assert.equal(bolt.fifo, 1300); // 50 @ 12 + 50 @ 14
  assert.equal(bolt.cogsFifo, 1600);
  assert.equal(bolt.avg, 1250); // 50 @ 11 + 50 @ 14
  assert.deepEqual(bolt.ages, [700, 0, 600, 0]);
  const nut = r.items.find((x) => x.item === 'Demo Nut');
  assert.equal(nut.slow, true);
});

test('drawing power', () => {
  const r = drawingPower({ stock: [{ label: 'Raw material', value: 800000 }, { label: 'Finished goods', value: 400000 }], creditors: 200000, stockMargin: 25, debtors: 500000, debtorMargin: 40, limit: 1000000, outstanding: 900000 });
  assert.deepEqual([r.paid, r.stockDp, r.debtorDp, r.dp, r.available, r.headroom], [1000000, 750000, 300000, 1050000, 1000000, 100000]);
  assert.equal(r.limitBinds, true);
});

test('compliance calendar due dates', () => {
  const monthly = { id: 'a', name: 'Demo A', gstin: '27ZZZFD2001Z1ZC', gst: 'monthly' };
  assert.deepEqual(tasksFor(monthly, '2026-11').map((t) => [t.form, t.due]), [['GSTR-1', '2026-11-11'], ['GSTR-3B', '2026-11-20']]);
  const q = { id: 'b', name: 'Demo B', gstin: '09ZZZFS2004Z1ZS', gst: 'qrmp' };
  assert.deepEqual(tasksFor(q, '2027-01').map((t) => [t.form, t.due]), [['GSTR-1 (quarterly)', '2027-01-13'], ['GSTR-3B (quarterly)', '2027-01-24']]);
  assert.deepEqual(tasksFor(q, '2026-11').map((t) => t.form), ['IFF (optional)', 'PMT-06 tax payment']);
  assert.equal(qrmp3bDay('27ZZZFD2001Z1ZC'), 22);
  const c = { id: 'c', name: 'Demo C', gst: 'composition' };
  assert.deepEqual(tasksFor(c, '2026-04').map((t) => [t.form, t.due]), [['CMP-08', '2026-04-18'], ['GSTR-4 (annual)', '2026-04-30']]);
  assert.equal(tasksFor(monthly, '2026-12').find((t) => t.form === 'GSTR-9').due, '2026-12-31');
  const b = monthBoard([monthly], '2026-11', { 'a|gstr1|Nov 2026': {}, 'a|gstr1|Oct 2026': { status: 'done', on: '2026-11-12' } }, '2026-11-25');
  assert.equal(b.done, 1);
  assert.equal(b.late, 1);
  assert.equal(b.rows[0].lateFiled, true);
});

test('wave 3 samples reconcile and are detected', async () => {
  const { readFileSync } = await import('node:fs');
  const { parseCsv } = await import('../public/readers.js');
  const { detectStock, movementsFromRows, valueStock } = await import('../public/stockval.js');
  const rows = (f) => parseCsv(readFileSync(new URL(`../public/samples/${f}`, import.meta.url), 'utf8'));
  const L = (f, flip, docs) => { const r = rows(f); const d = detectLedger(r); assert.ok(d.ok, f); return ledgerEntries(r, d, { flip, docs }); };
  const br = bankRec(L('sample-bank-book.csv', false), L('sample-bank-statement.csv', true));
  assert.equal(br.diff, 0); assert.equal(br.groups.length, 1); assert.equal(br.counts.matched, 10);
  const lr = ledgerRec(L('sample-ledger-ours.csv', false, true), L('sample-ledger-theirs.csv', true, true));
  assert.equal(lr.unexplained, 0); assert.deepEqual(lr.diffs.map((d) => d.diff), [-590]);
  const rr = rows('sample-receivables.csv'); const rd = detectReceivables(rr); assert.ok(rd.ok);
  assert.equal(receivablesFromRows(rr, rd).length, 12);
  for (const [f, kind] of [['sample-sales-register.csv', 'sales'], ['sample-purchase-tally.csv', 'purchase']]) {
    const r = rows(f); const d = detectRegister(r); assert.ok(d.ok, f);
    assert.deepEqual(checkVouchers(registerVouchers(r, d, { kind }).vouchers), []);
  }
  const jr = rows('sample-journal.csv'); assert.equal(sheetVouchers(jr, detectVoucherSheet(jr)).length, 4);
  const pr = rows('sample-payroll.csv'); assert.equal(employeesFromRows(pr, detectEmployees(pr)).length, 8);
  const sr = rows('sample-stock.csv'); const sd = detectStock(sr); assert.ok(sd.ok);
  assert.equal(valueStock(movementsFromRows(sr, sd), { asOf: '2026-12-31' }).totals.slow, 1);
});

test('Tally group guesses for bank and journal ledgers', () => {
  assert.equal(guessGroup('Bank Charges'), 'Indirect Expenses');
  assert.equal(guessGroup('Interest Received'), 'Indirect Incomes');
  assert.equal(guessGroup('TDS on Rent Payable'), 'Duties & Taxes');
  assert.equal(guessGroup('Salary Payable'), 'Current Liabilities');
  assert.equal(guessGroup('Provision for Expenses'), 'Provisions');
  assert.equal(guessGroup('Demo Properties LLP'), 'Suspense A/c');
  const v = [{ type: 'Payment', date: '2026-11-30', lines: [{ ledger: 'Bank Charges', amount: 590 }, { ledger: 'HDFC Bank', amount: -590 }] }];
  const m = ledgersFor(v, { parents: guessParents(v, { 'HDFC Bank': 'Bank Accounts' }) });
  assert.deepEqual(m.map((l) => [l.name, l.parent]), [['Bank Charges', 'Indirect Expenses'], ['HDFC Bank', 'Bank Accounts']]);
  assert.match(mastersXml(m, 'Demo'), /<LEDGER NAME="HDFC Bank" ACTION="Create">.*<PARENT>Bank Accounts<\/PARENT>/s);
});
