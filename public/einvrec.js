// Sales register against the e-invoices (IRNs) reported on the IRP and the e-way bills generated. Pure, no DOM.
// E-invoicing applies to B2B invoices, export invoices and credit/debit notes of taxpayers whose aggregate turnover
// in any year from 2017-18 exceeded ₹5 crore. From 1 April 2025 taxpayers with AATO of ₹10 crore or more must
// report an invoice to the IRP within 30 days of its date. An e-way bill is needed for movement of goods worth
// more than ₹50,000 (with exceptions); services need none.
import { parseAmount, parseDate, r2, cleanGstin, invKeys } from './recon.js';
import { detectBy } from './cols.js';

const DAY = 864e5;
export const EINV_FIELDS = [['inv', 'Document no.', true], ['date', 'Document date'], ['gstin', 'Buyer GSTIN'], ['irn', 'IRN'], ['ackNo', 'Ack no.'], ['ackDate', 'Ack date'],
  ['taxable', 'Taxable / assessable value'], ['total', 'Total invoice value'], ['status', 'Status'], ['type', 'Document type']];
const EP = {
  inv: [[/^(doc no|document no|document number|invoice no|invoice number|doc number|inv no)$/, 10], [/(doc|document|invoice).*(no|number)/, 8]],
  date: [[/^(doc date|document date|invoice date|doc dt)$/, 10], [/^(doc|document|invoice).*(date|dt)/, 7]],
  gstin: [[/^(buyer gstin|recipient gstin|gstin of buyer|gstin of recipient|customer gstin|ctin|buyer gst|bill to gstin)$/, 10], [/(buyer|recipient|customer|ctin).*(gstin|gst)/, 9], [/gstin/, 4]],
  irn: [[/^(irn|invoice reference number)$/, 10], [/\birn\b/, 9]],
  ackNo: [[/^(ack no|acknowledgement no|acknowledgment no|ack number)$/, 10], [/ack.*no/, 8]],
  ackDate: [[/^(ack date|acknowledgement date|acknowledgment date|ack dt|irn date|irn generation date)$/, 10], [/ack.*(date|dt)|irn.*date/, 8]],
  taxable: [[/^(taxable value|assessable value|total assessable value|taxable amount|ass val|assval)$/, 10], [/taxable|assessable/, 8]],
  total: [[/^(total invoice value|invoice value|total value|tot inv val|totinvval|document value)$/, 10], [/invoice value|total value/, 8]],
  status: [[/^(status|irn status|einvoice status|e invoice status)$/, 10], [/status/, 7]],
  type: [[/^(document type|doc type|type|supply type)$/, 8], [/type/, 4]],
};
export const EWB_FIELDS = [['ewb', 'E-way bill no.', true], ['ewbDate', 'E-way bill date'], ['inv', 'Document no.', true], ['date', 'Document date'], ['gstin', 'Recipient GSTIN'],
  ['value', 'Value'], ['status', 'Status'], ['validUpto', 'Valid until']];
const WP = {
  ewb: [[/^(ewb no|e way bill no|eway bill no|ewaybill no|ewb number|e way bill number|eway bill number|ewb)$/, 10], [/ewb|e ?way ?bill/, 8]],
  ewbDate: [[/^(ewb date|e way bill date|eway bill date|generated date|generation date|ewb generated date|ewb gen date)$/, 10], [/(ewb|way bill|generat).*date/, 8]],
  inv: [[/^(doc no|document no|document number|invoice no|invoice number|doc number|bill no)$/, 10], [/(doc|document|invoice|bill).*(no|number)/, 8]],
  date: [[/^(doc date|document date|invoice date|bill date)$/, 10], [/^(doc|document|invoice|bill).*date/, 7]],
  gstin: [[/^(to gstin|recipient gstin|buyer gstin|gstin of recipient|consignee gstin|to gst)$/, 10], [/(to|recipient|buyer|consignee).*gst/, 8]],
  value: [[/^(total invoice value|total value|invoice value|assessable value|value|taxable value|total inv value)$/, 10], [/value/, 6]],
  status: [[/^(status|ewb status)$/, 10], [/status/, 7]],
  validUpto: [[/^(valid upto|valid until|validity|valid till|valid up to)$/, 10], [/valid/, 7]],
};
export const detectEinv = (rows) => detectBy(rows, EINV_FIELDS, EP, { inv: /irn|ack|ewb/, date: /ack|irn|ewb/, gstin: /seller|supplier|from/ });
export const detectEwb = (rows) => detectBy(rows, EWB_FIELDS, WP, { inv: /ewb|e ?way/, date: /ewb|e ?way|generat|valid/, gstin: /from|supplier|seller/ });

const str = (v) => String(v ?? '').trim();
export function einvFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const inv = str(get(r, 'inv'));
    if (!inv || /^total\b/i.test(inv)) continue;
    const ackDate = parseDate(get(r, 'ackDate'));
    out.push({ row: i + 1, inv, ...invKeys(inv), date: parseDate(get(r, 'date')), gstin: cleanGstin(get(r, 'gstin')), irn: str(get(r, 'irn')), ackNo: str(get(r, 'ackNo')), ackDate,
      taxable: parseAmount(get(r, 'taxable')), total: parseAmount(get(r, 'total')), cancelled: /cnl|cancel/i.test(str(get(r, 'status'))), type: str(get(r, 'type')) });
  }
  return out;
}
export function ewbFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const ewb = str(get(r, 'ewb')).replace(/\.0+$/, '');
    const inv = str(get(r, 'inv'));
    if (!ewb || !inv) continue;
    out.push({ row: i + 1, ewb, ewbDate: parseDate(get(r, 'ewbDate')), inv, ...invKeys(inv), date: parseDate(get(r, 'date')), gstin: cleanGstin(get(r, 'gstin')),
      value: parseAmount(get(r, 'value')), cancelled: /cnl|cancel|rejected/i.test(str(get(r, 'status'))), validUpto: parseDate(get(r, 'validUpto')) });
  }
  return out;
}

export const EINV_CHECKS = {
  noIrn: { label: 'B2B invoice in the books with no IRN', tone: 'fail', note: 'Without an IRN the invoice is not valid for an e-invoicing taxpayer, and the buyer cannot claim ITC on it. Report it to the IRP.' },
  cancelledIrn: { label: 'IRN cancelled, invoice still in the books', tone: 'fail', note: 'Cancel the invoice in the books, or report it again with a new number.' },
  irnOnly: { label: 'IRN on the IRP, not in the books', tone: 'fail', note: 'It flows to GSTR-1 and the buyer\'s GSTR-2B: book it, or cancel the IRN (within 24 hours) or issue a credit note.' },
  gstinDiff: { label: 'Buyer GSTIN differs', tone: 'fail', note: 'The buyer\'s ITC goes to the GSTIN on the IRN. Correct it through a credit note and a fresh invoice.' },
  valueDiff: { label: 'Value differs from the books', tone: 'warn', note: 'Book the IRN\'s values, or issue a credit or debit note.' },
  late: { label: 'Reported more than 30 days after the invoice date', tone: 'warn', note: 'From 1 April 2025 the IRP refuses invoices older than 30 days for taxpayers with AATO of ₹10 crore or more.' },
  b2cIrn: { label: 'IRN for an invoice with no buyer GSTIN in the books', tone: 'info', note: 'B2C invoices need no IRN. Check whether the books miss the buyer\'s GSTIN.' },
  noEwb: { label: 'Invoice over ₹50,000 with no e-way bill', tone: 'warn', note: 'Needed if goods moved (limits and exemptions vary by State and goods). Ignore it for services.' },
  ewbValueDiff: { label: 'E-way bill value differs from the invoice', tone: 'warn', note: 'The goods may be detained if the documents disagree. Update or regenerate the e-way bill.' },
  ewbOnly: { label: 'E-way bill for a document not in the books', tone: 'warn', note: 'Goods moved without a booked invoice: book it, or cancel the e-way bill if no goods moved (within 24 hours).' },
};

/**
 * books: records from the sales register (recon tableToRecords, mode 'sales'): { inv, n1, n2, gstin, date, taxable, tax, total, sign, kind }.
 * einv, ewb: lists from einvFromRows / ewbFromRows. opts: { tolerance, ewbLimit, late (days) }.
 */
export function reconcileEinv(books, einv, ewb, { tolerance = 1, ewbLimit = 50000, late = 30 } = {}) {
  const key = (x) => x.n2 || x.n1;
  const irnBy = new Map(), ewbBy = new Map();
  for (const e of einv) { const k = key(e); if (!irnBy.has(k)) irnBy.set(k, []); irnBy.get(k).push(e); }
  for (const w of ewb) { const k = key(w); if (!ewbBy.has(k)) ewbBy.set(k, []); ewbBy.get(k).push(w); }
  const findings = [];
  const add = (check, x) => findings.push({ check, ...x });
  const usedIrn = new Set(), usedEwb = new Set();
  const haveEwb = ewb.length > 0, haveIrn = einv.length > 0;
  for (const b of books) {
    const k = key(b);
    const total = b.total ?? r2((b.taxable || 0) + (b.tax || 0) + (b.cess || 0));
    const base = { inv: b.inv, date: b.date, gstin: b.gstin, name: b.name || '', bookTaxable: b.taxable, bookTotal: total };
    if (haveIrn) {
      const list = (irnBy.get(k) || []).filter((e) => !b.gstin || !e.gstin || e.gstin === b.gstin || (irnBy.get(k) || []).length === 1);
      list.forEach((e) => usedIrn.add(e));
      const active = list.filter((e) => !e.cancelled);
      if (!active.length) {
        if (list.length) add('cancelledIrn', { ...base, irn: list[0].irn, ackDate: list[0].ackDate });
        else if (b.gstin) add('noIrn', base);
      } else {
        const e = active[0];
        const x = { ...base, irn: e.irn, ackDate: e.ackDate, irnTaxable: e.taxable, irnTotal: e.total };
        if (b.gstin && e.gstin && e.gstin !== b.gstin) add('gstinDiff', { ...x, irnGstin: e.gstin });
        const dv = e.taxable !== null && e.taxable !== undefined ? r2(Math.abs(e.taxable) - Math.abs(b.taxable || 0)) : e.total !== null && e.total !== undefined ? r2(Math.abs(e.total) - Math.abs(total)) : 0;
        if (Math.abs(dv) > tolerance) add('valueDiff', { ...x, diff: dv });
        const dd = e.ackDate && (e.date || b.date) ? Math.round((Date.parse(e.ackDate) - Date.parse(e.date || b.date)) / DAY) : 0;
        if (dd > late) add('late', { ...x, days: dd });
        if (!b.gstin) add('b2cIrn', x);
      }
    }
    if (haveEwb) {
      const ws = (ewbBy.get(k) || []);
      ws.forEach((w) => usedEwb.add(w));
      const live = ws.filter((w) => !w.cancelled);
      if (!live.length && b.sign !== -1 && total > ewbLimit) add('noEwb', base);
      else if (live.length) {
        const w = live[0];
        const dv = w.value !== null && w.value !== undefined ? r2(Math.abs(w.value) - Math.abs(total)) : 0;
        const dt = w.value !== null && w.value !== undefined ? r2(Math.abs(w.value) - Math.abs(b.taxable || 0)) : 0;
        if (Math.abs(dv) > tolerance && Math.abs(dt) > tolerance) add('ewbValueDiff', { ...base, ewb: w.ewb, ewbValue: w.value, diff: dv });
      }
    }
  }
  for (const e of einv) if (!usedIrn.has(e) && !e.cancelled) add('irnOnly', { inv: e.inv, date: e.date, gstin: e.gstin, irn: e.irn, ackDate: e.ackDate, irnTaxable: e.taxable, irnTotal: e.total });
  for (const w of ewb) if (!usedEwb.has(w) && !w.cancelled) add('ewbOnly', { inv: w.inv, date: w.date, gstin: w.gstin, ewb: w.ewb, ewbValue: w.value });
  const counts = Object.fromEntries(Object.keys(EINV_CHECKS).map((k) => [k, findings.filter((f) => f.check === k).length]));
  const b2b = books.filter((b) => b.gstin).length; // credit notes to registered buyers need an IRN too
  return { findings, counts, summary: { books: books.length, b2b, irns: einv.length, irnActive: einv.filter((e) => !e.cancelled).length, ewbs: ewb.length,
    fail: findings.filter((f) => EINV_CHECKS[f.check].tone === 'fail').length, warn: findings.filter((f) => EINV_CHECKS[f.check].tone === 'warn').length,
    covered: b2b ? r2((b2b - counts.noIrn - counts.cancelledIrn) / b2b * 100) : null } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function einvSheets(res) {
  return [
    { name: 'Findings', rows: [['Check', 'Document', 'Date', 'Buyer GSTIN', 'Books taxable', 'Books total', 'IRN', 'Ack date', 'IRN taxable', 'E-way bill', 'E-way bill value', 'Difference / days', 'What to do'],
      ...res.findings.map((f) => [EINV_CHECKS[f.check].label, f.inv, d(f.date), f.gstin, f.bookTaxable ?? '', f.bookTotal ?? '', f.irn || '', d(f.ackDate || ''), f.irnTaxable ?? '', f.ewb || '', f.ewbValue ?? '', f.diff ?? f.days ?? '', EINV_CHECKS[f.check].note])] },
    { name: 'Summary', rows: [['Check', 'Count'], ...Object.entries(res.counts).map(([k, n]) => [EINV_CHECKS[k].label, n])] },
  ];
}
