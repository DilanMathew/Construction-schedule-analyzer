// Excel to Tally: builds Tally import XML (vouchers and ledger masters) from a bank statement, a voucher sheet or
// a sales/purchase register. Pure functions, no DOM. Import in TallyPrime with Import > Transactions (masters with
// Import > Masters); in Tally.ERP 9 with Import of Data. Debits are negative amounts with ISDEEMEDPOSITIVE Yes.
import { r2, parseAmount, parseDate, cleanGstin } from './recon.js';
import { detectBy } from './cols.js';

export const xmlEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const tDate = (iso) => iso.replace(/-/g, '');
const amt = (n) => r2(n).toFixed(2);

/** A voucher: { type, date, no, ref, refDate, party, narration, lines: [{ ledger, amount (+ debit, - credit), party, bill }] } */
export function voucherXml(v) {
  const accView = v.type === 'Sales' || v.type === 'Purchase' || v.type === 'Credit Note' || v.type === 'Debit Note';
  const tag = accView ? 'LEDGERENTRIES.LIST' : 'ALLLEDGERENTRIES.LIST';
  const lines = v.lines.map((l) => {
    const dr = l.amount > 0;
    const bill = l.bill ? `<BILLALLOCATIONS.LIST><NAME>${xmlEsc(l.bill)}</NAME><BILLTYPE>New Ref</BILLTYPE><AMOUNT>${amt(-l.amount)}</AMOUNT></BILLALLOCATIONS.LIST>` : '';
    return `<${tag}><LEDGERNAME>${xmlEsc(l.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${dr ? 'Yes' : 'No'}</ISDEEMEDPOSITIVE>${l.party ? '<ISPARTYLEDGER>Yes</ISPARTYLEDGER>' : ''}<AMOUNT>${amt(-l.amount)}</AMOUNT>${bill}</${tag}>`;
  }).join('');
  return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${xmlEsc(v.type)}" ACTION="Create"${accView ? ' OBJVIEW="Accounting Voucher View"' : ''}>`
    + `<DATE>${tDate(v.date)}</DATE><VOUCHERTYPENAME>${xmlEsc(v.type)}</VOUCHERTYPENAME>`
    + (v.no ? `<VOUCHERNUMBER>${xmlEsc(v.no)}</VOUCHERNUMBER>` : '')
    + (v.ref ? `<REFERENCE>${xmlEsc(v.ref)}</REFERENCE>` : '') + (v.refDate ? `<REFERENCEDATE>${tDate(v.refDate)}</REFERENCEDATE>` : '')
    + (v.party ? `<PARTYLEDGERNAME>${xmlEsc(v.party)}</PARTYLEDGERNAME>` : '')
    + (accView ? '<PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>' : '')
    + (v.narration ? `<NARRATION>${xmlEsc(v.narration)}</NARRATION>` : '')
    + `${lines}</VOUCHER></TALLYMESSAGE>`;
}

const envelope = (report, body, company) => `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME>`
  + `${company ? `<STATICVARIABLES><SVCURRENTCOMPANY>${xmlEsc(company)}</SVCURRENTCOMPANY></STATICVARIABLES>` : ''}</REQUESTDESC><REQUESTDATA>\n${body}\n</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>\n`;

export const vouchersXml = (vouchers, company = '') => envelope('Vouchers', vouchers.map(voucherXml).join('\n'), company);

/** Ledger masters: [{ name, parent, gstin, billwise }] */
export function mastersXml(ledgers, company = '') {
  const body = ledgers.map((l) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${xmlEsc(l.name)}" ACTION="Create"><NAME.LIST><NAME>${xmlEsc(l.name)}</NAME></NAME.LIST>`
    + `<PARENT>${xmlEsc(l.parent)}</PARENT>${l.billwise ? '<ISBILLWISEON>Yes</ISBILLWISEON>' : ''}${l.gstin ? `<PARTYGSTIN>${xmlEsc(l.gstin)}</PARTYGSTIN>` : ''}</LEDGER></TALLYMESSAGE>`).join('\n');
  return envelope('All Masters', body, company);
}

/** Checks each voucher balances. Returns a list of problems. */
export function checkVouchers(vouchers) {
  const errs = [];
  vouchers.forEach((v, i) => {
    const s = r2(v.lines.reduce((a, l) => a + l.amount, 0));
    if (Math.abs(s) > 0.009) errs.push(`Voucher ${v.no || i + 1} (${v.date}) does not balance: debit minus credit is ${s}.`);
    if (v.lines.some((l) => !l.ledger)) errs.push(`Voucher ${v.no || i + 1} has a line with no ledger.`);
  });
  return errs;
}

// ---------------------------------------------------------------- bank statement
/** rules: [{ match: 'text or /regex/', ledger }]; the first rule whose text is in the narration wins. */
export function ledgerFor(desc, rules, fallback) {
  const d = String(desc || '').toLowerCase();
  for (const r of rules) {
    const m = String(r.match || '').trim();
    if (!m || !r.ledger) continue;
    if (m.length > 2 && m.startsWith('/') && m.endsWith('/')) { try { if (new RegExp(m.slice(1, -1), 'i').test(desc)) return r.ledger; } catch { /* bad pattern: skip */ } }
    else if (m.toLowerCase().split('|').map((x) => x.trim()).filter(Boolean).some((x) => d.includes(x))) return r.ledger;
  }
  return fallback;
}

/** entries: deposits positive (as read with flip). Deposits become Receipts, withdrawals Payments. */
export function bankVouchers(entries, { bank = 'Bank', rules = [], fallback = 'Suspense', contra = [] } = {}) {
  return entries.map((e) => {
    const ledger = ledgerFor(e.desc, rules, fallback);
    const isContra = contra.includes(ledger);
    const type = isContra ? 'Contra' : e.amt > 0 ? 'Receipt' : 'Payment';
    const a = Math.abs(e.amt);
    const lines = e.amt > 0 ? [{ ledger: bank, amount: a }, { ledger, amount: -a }] : [{ ledger, amount: a }, { ledger: bank, amount: -a }];
    return { type, date: e.date, narration: [e.desc, e.ref && !String(e.desc).includes(e.ref) ? `Ref ${e.ref}` : ''].filter(Boolean).join(' · '), lines, ledger };
  });
}

// ---------------------------------------------------------------- voucher sheet (journal style)
export const VCH_FIELDS = [['date', 'Date', true], ['type', 'Voucher type'], ['no', 'Voucher no.'], ['ledger', 'Ledger', true], ['debit', 'Debit'], ['credit', 'Credit'], ['amount', 'Amount (+ Dr, - Cr)'], ['narration', 'Narration']];
const VCH_PATTERNS = {
  date: [[/^(voucher |vch |entry |posting )?date$/, 10], [/date/, 5]], type: [[/^(voucher|vch|entry)? ?type$/, 10]],
  no: [[/^(voucher|vch|entry|journal|jv|doc|document)\.? ?(no|num|number|#)\.?$/, 10], [/\b(no|number)\b/, 4]],
  ledger: [[/^(ledger|ledger name|account|account name|particulars|head|account head|gl|gl account)$/, 10], [/ledger|account/, 6]],
  debit: [[/^(debit|dr|debit amount|dr amount)$/, 10]], credit: [[/^(credit|cr|credit amount|cr amount)$/, 10]], amount: [[/^amount$/, 8]],
  narration: [[/narration|remarks|description|memo/, 9]],
};
export const detectVoucherSheet = (rows) => detectBy(rows, VCH_FIELDS, VCH_PATTERNS, { ledger: /type|date/ });

/** Rows to vouchers: rows with the same voucher number form a voucher; with no number, rows run until they balance. */
export function sheetVouchers(rows, { headerRow, map }, { defaultType = 'Journal' } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = []; let cur = null; let lastDate = null;
  const close = () => { if (cur && cur.lines.length) out.push(cur); cur = null; };
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const ledger = String(get(r, 'ledger') ?? '').trim();
    if (!ledger) continue;
    const date = parseDate(get(r, 'date')) || lastDate;
    lastDate = date;
    let a = null;
    const dr = parseAmount(get(r, 'debit')), cr = parseAmount(get(r, 'credit'));
    if (dr !== null || cr !== null) a = (dr || 0) - (cr || 0); else a = parseAmount(get(r, 'amount'));
    if (!date || !a) continue;
    const no = String(get(r, 'no') ?? '').trim();
    const type = String(get(r, 'type') ?? '').trim() || defaultType;
    if (cur && ('no' in map ? no && no !== cur.no : Math.abs(r2(cur.lines.reduce((s, l) => s + l.amount, 0))) < 0.009)) close();
    if (!cur) cur = { type, date, no, narration: String(get(r, 'narration') ?? '').trim(), lines: [] };
    cur.lines.push({ ledger, amount: r2(a) });
    if (!cur.narration) cur.narration = String(get(r, 'narration') ?? '').trim();
  }
  close();
  return out;
}

// ---------------------------------------------------------------- sales / purchase register
export const REG_FIELDS = [['date', 'Invoice date', true], ['inv', 'Invoice no.', true], ['party', 'Party', true], ['gstin', 'GSTIN'], ['taxable', 'Taxable value', true],
  ['igst', 'IGST'], ['cgst', 'CGST'], ['sgst', 'SGST/UTGST'], ['cess', 'Cess'], ['total', 'Invoice total'], ['narration', 'Narration']];
const REG_PATTERNS = {
  date: [[/^(invoice|inv|bill|voucher|vch|document|doc)? ?date$/, 10], [/^(supplier|party|vendor) ?(invoice|inv|bill) ?date$/, 9]], inv: [[/^(invoice|inv|bill|voucher|vch|document|doc|supplier invoice)\.? ?(no|num|number|#)\.?$/, 10], [/invoice|bill/, 5]],
  party: [[/^(party|customer|supplier|vendor|buyer|name|party name|customer name|supplier name|ledger|particulars)$/, 10], [/name|party|customer|supplier/, 6]],
  gstin: [[/gstin|gstn|gst ?no/, 10]], taxable: [[/taxable|assessable|net amount|basic amount|value before tax/, 10]],
  igst: [[/\bigst\b|integrated/, 10]], cgst: [[/\bcgst\b|central tax/, 10]], sgst: [[/\b(sgst|utgst)\b|state tax|ut tax/, 10]], cess: [[/\bcess\b/, 10]],
  total: [[/invoice (value|total|amount)|grand total|^total$|total amount|bill amount/, 9]], narration: [[/narration|remarks/, 9]],
};
export const detectRegister = (rows) => detectBy(rows, REG_FIELDS, REG_PATTERNS, { taxable: /rate|%/, igst: /rate|%/, cgst: /rate|%/, sgst: /rate|%/, cess: /rate|%/, party: /gstin|date|no\b/, inv: /date/ });

/**
 * Register rows to Sales or Purchase vouchers (lines of the same invoice are added up).
 * names: { main: 'Sales' ledger, igst, cgst, sgst, cess: tax ledgers, roundOff }
 */
export function registerVouchers(rows, { headerRow, map }, { kind = 'sales', names = {} } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const n = (v) => parseAmount(v) || 0;
  const invs = new Map();
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const inv = String(get(r, 'inv') ?? '').trim(), party = String(get(r, 'party') ?? '').trim(), date = parseDate(get(r, 'date'));
    if (!inv || !party || !date || /total/i.test(party)) continue;
    const k = `${party.toLowerCase()}|${inv}`;
    if (!invs.has(k)) invs.set(k, { inv, party, date, gstin: cleanGstin(get(r, 'gstin')), taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, total: 0, hasTotal: false, narration: String(get(r, 'narration') ?? '').trim() });
    const x = invs.get(k);
    for (const f of ['taxable', 'igst', 'cgst', 'sgst', 'cess']) x[f] = r2(x[f] + n(get(r, f)));
    if ('total' in map && parseAmount(get(r, 'total')) !== null) { x.total = r2(x.total + n(get(r, 'total'))); x.hasTotal = true; }
  }
  const sales = kind === 'sales', s = sales ? -1 : 1; // sales: party debit, income and output tax credit
  const L = { main: names.main || (sales ? 'Sales' : 'Purchase'), igst: names.igst || (sales ? 'Output IGST' : 'Input IGST'), cgst: names.cgst || (sales ? 'Output CGST' : 'Input CGST'),
    sgst: names.sgst || (sales ? 'Output SGST' : 'Input SGST'), cess: names.cess || (sales ? 'Output Cess' : 'Input Cess'), roundOff: names.roundOff || 'Round Off' };
  const vouchers = [];
  for (const x of invs.values()) {
    const exact = r2(x.taxable + x.igst + x.cgst + x.sgst + x.cess);
    let total = x.hasTotal && Math.abs(x.total - exact) < 1 ? x.total : exact;
    if (x.hasTotal && x.total > exact && x.total - exact < 1) total = x.total;
    const lines = [{ ledger: x.party, amount: r2(-s * total), party: true, bill: x.inv }, { ledger: L.main, amount: r2(s * x.taxable) }];
    for (const f of ['igst', 'cgst', 'sgst', 'cess']) if (x[f]) lines.push({ ledger: L[f], amount: r2(s * x[f]) });
    const ro = r2(total - exact);
    if (ro) lines.push({ ledger: L.roundOff, amount: r2(s * ro) });
    vouchers.push(sales ? { type: 'Sales', date: x.date, no: x.inv, party: x.party, narration: x.narration, lines, gstin: x.gstin }
      : { type: 'Purchase', date: x.date, ref: x.inv, refDate: x.date, party: x.party, narration: x.narration || `Supplier invoice ${x.inv}`, lines, gstin: x.gstin });
  }
  return { vouchers, ledgers: L };
}

/**
 * Ledger masters for every ledger the vouchers use: parties under Sundry Debtors/Creditors, ledgers named in
 * `parents` under their group, the rest under `otherParent`.
 */
export function ledgersFor(vouchers, { partyParent = 'Sundry Debtors', otherParent = 'Suspense A/c', parents = {}, skip = [] } = {}) {
  const seen = new Map();
  for (const v of vouchers) for (const l of v.lines) {
    if (skip.includes(l.ledger) || seen.has(l.ledger)) continue;
    seen.set(l.ledger, l.party ? { name: l.ledger, parent: partyParent, billwise: true, gstin: v.gstin || '' } : { name: l.ledger, parent: parents[l.ledger] || otherParent });
  }
  return [...seen.values()];
}

/** A best guess at the Tally group from a ledger's name (the user checks it before importing). */
const GROUP_GUESS = [
  [/accumulated depreciation|plant|machinery|furniture|computers?$|vehicles?$|building/i, 'Fixed Assets'],
  [/\b(gst|cgst|sgst|igst|utgst|cess|tds|tcs)\b|professional tax|\b(pf|esi|epf)\b/i, 'Duties & Taxes'],
  [/^provision/i, 'Provisions'],
  [/payable|outstanding|creditors? for/i, 'Current Liabilities'],
  [/^cash$|cash in hand|petty cash/i, 'Cash-in-Hand'],
  [/suspense/i, 'Suspense A/c'],
  [/(interest|discount|commission|dividend|rent) received|income|gain/i, 'Indirect Incomes'],
  [/salar|wages|bonus|rent|charges|depreciation|fees|insurance|electricity|power|telephone|internet|printing|stationery|repairs|travel|conveyance|audit|advertis|interest paid|bank charges|freight|postage|office|expenses?$/i, 'Indirect Expenses'],
  [/\bsales\b/i, 'Sales Accounts'], [/\bpurchases?\b/i, 'Purchase Accounts'],
];
export const guessGroup = (name, fallback = 'Suspense A/c') => (GROUP_GUESS.find(([re]) => re.test(name)) || [null, fallback])[1];
export function guessParents(vouchers, fixed = {}) {
  const out = { ...fixed };
  for (const v of vouchers) for (const l of v.lines) if (!(l.ledger in out)) out[l.ledger] = guessGroup(l.ledger);
  return out;
}

/** The usual Tally groups for the ledgers registerVouchers uses. */
export function registerParents(ledgers, kind = 'sales') {
  return { [ledgers.main]: kind === 'sales' ? 'Sales Accounts' : 'Purchase Accounts', [ledgers.igst]: 'Duties & Taxes', [ledgers.cgst]: 'Duties & Taxes',
    [ledgers.sgst]: 'Duties & Taxes', [ledgers.cess]: 'Duties & Taxes', [ledgers.roundOff]: 'Indirect Expenses' };
}
