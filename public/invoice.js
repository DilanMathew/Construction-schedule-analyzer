// GST invoice maths: line tax, place of supply, totals, amount in words, and the e-invoice JSON for the IRP.
// Pure functions, no DOM.
import { r2, STATES, cleanGstin, validateGstin } from './recon.js';

export const DOC_TYPES = {
  tax: { title: 'Tax Invoice', tax: true, irp: 'INV', prefix: 'INV' },
  supply: { title: 'Bill of Supply', tax: false, prefix: 'BOS' },
  credit: { title: 'Credit Note', tax: true, irp: 'CRN', prefix: 'CN' },
  debit: { title: 'Debit Note', tax: true, irp: 'DBN', prefix: 'DN' },
  proforma: { title: 'Proforma Invoice', tax: true, prefix: 'PI' },
  quote: { title: 'Quotation', tax: true, prefix: 'QT' },
  challan: { title: 'Delivery Challan', tax: true, prefix: 'DC' },
};

export const stateCode = (v) => {
  const s = String(v ?? '').trim();
  if (/^\d{1,2}$/.test(s)) return s.padStart(2, '0');
  const g = cleanGstin(s);
  if (/^\d{2}[A-Z]/.test(g)) return g.slice(0, 2);
  const hit = Object.entries(STATES).find(([, name]) => name.toLowerCase() === s.toLowerCase());
  return hit ? String(hit[0]).padStart(2, '0') : '';
};
export const stateName = (code) => STATES[code] || STATES[+code] || '';

/** GST on an amount. inclusive: the amount includes tax. inter: IGST, else CGST + SGST halves. */
export function gstSplit(amount, rate, { inclusive = false, inter = false } = {}) {
  const a = +amount || 0, r = +rate || 0;
  const base = inclusive ? r2(a * 100 / (100 + r)) : r2(a);
  const tax = r2(inclusive ? a - base : a * r / 100);
  const half = r2(tax / 2);
  return { base, rate: r, tax, igst: inter ? tax : 0, cgst: inter ? 0 : half, sgst: inter ? 0 : r2(tax - half), total: r2(base + tax) };
}

/**
 * inv: { type, seller: { gstin, state }, buyer: { gstin, state }, pos, items: [{ desc, hsn, qty, unit, rate, disc, gst, cess }],
 *        charges: [{ label, amount, gst }], roundOff: true }
 * Returns lines, per-rate tax summary, totals and warnings.
 */
export function computeInvoice(inv) {
  const type = DOC_TYPES[inv.type] ? inv.type : 'tax';
  const taxable = DOC_TYPES[type].tax;
  const sellerState = stateCode(inv.seller?.state || inv.seller?.gstin);
  const pos = stateCode(inv.pos || inv.buyer?.state || inv.buyer?.gstin || sellerState);
  const inter = !!(sellerState && pos && sellerState !== pos);
  const lines = [];
  for (const it of inv.items || []) {
    const qty = +it.qty || 0, rate = +it.rate || 0;
    if (!it.desc && !qty && !rate) continue;
    const gross = r2(qty * rate);
    const disc = r2(gross * (+it.disc || 0) / 100);
    const value = r2(gross - disc);
    const gst = taxable ? +it.gst || 0 : 0;
    const t = gstSplit(value, gst, { inter });
    const cess = taxable ? r2(value * (+it.cess || 0) / 100) : 0;
    lines.push({ desc: it.desc || '', hsn: String(it.hsn || '').trim(), qty, unit: it.unit || '', rate, gross, disc, value, gst, cessRate: +it.cess || 0, cess, igst: t.igst, cgst: t.cgst, sgst: t.sgst, total: r2(value + t.tax + cess) });
  }
  for (const ch of inv.charges || []) {
    const amt = +ch.amount || 0;
    if (!amt) continue;
    const gst = taxable ? +ch.gst || 0 : 0;
    const t = gstSplit(amt, gst, { inter });
    lines.push({ charge: true, desc: ch.label || 'Other charges', hsn: ch.hsn || '', qty: 0, unit: '', rate: 0, gross: amt, disc: 0, value: r2(amt), gst, cessRate: 0, cess: 0, igst: t.igst, cgst: t.cgst, sgst: t.sgst, total: r2(amt + t.tax) });
  }
  const sum = (k) => r2(lines.reduce((s, l) => s + l[k], 0));
  const byRate = {};
  for (const l of lines) {
    const k = `${l.hsn}|${l.gst}`;
    const b = (byRate[k] ||= { hsn: l.hsn, gst: l.gst, value: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 });
    for (const f of ['value', 'igst', 'cgst', 'sgst', 'cess']) b[f] = r2(b[f] + l[f]);
  }
  const exact = r2(sum('value') + sum('igst') + sum('cgst') + sum('sgst') + sum('cess'));
  const total = inv.roundOff === false ? exact : Math.round(exact);
  const warnings = [];
  const no = String(inv.no || '');
  if (no.length > 16) warnings.push('The document number is longer than 16 characters (rule 46(b)).');
  if (/[^A-Za-z0-9/-]/.test(no)) warnings.push('The document number may contain only letters, digits, hyphen (-) and slash (/) (rule 46(b)).');
  if (inv.seller?.gstin && !validateGstin(inv.seller.gstin).ok) warnings.push('Your GSTIN does not pass the check-digit test.');
  if (inv.buyer?.gstin && !validateGstin(inv.buyer.gstin).ok) warnings.push('The customer GSTIN does not pass the check-digit test.');
  if (taxable && lines.some((l) => !l.charge && !l.hsn)) warnings.push('Some lines have no HSN or SAC code.');
  if (type === 'tax' && !inv.buyer?.gstin && total >= 50000 && !(inv.buyer?.name && inv.buyer?.address)) warnings.push('For an unregistered customer and a value of ₹50,000 or more, the invoice must show the customer\'s name and address (rule 46).');
  if (inter && !pos) warnings.push('Choose the place of supply.');
  return { type, title: DOC_TYPES[type].title, inter, sellerState, pos, posName: stateName(pos), lines, byRate: Object.values(byRate),
    totals: { value: sum('value'), disc: sum('disc'), igst: sum('igst'), cgst: sum('cgst'), sgst: sum('sgst'), cess: sum('cess'), tax: r2(sum('igst') + sum('cgst') + sum('sgst') + sum('cess')), exact, roundOff: r2(total - exact), total },
    words: amountInWords(total), warnings };
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const three = (n) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', two(n % 100)].filter(Boolean).join(' ');

/** Indian numbering: 1,20,50,000 = One Crore Twenty Lakh Fifty Thousand. */
export function numberInWords(n) {
  n = Math.floor(Math.abs(+n || 0));
  if (!n) return 'Zero';
  const parts = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  if (crore) parts.push(`${numberInWords(crore)} Crore`);
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  const th = Math.floor(n / 1000); n %= 1000;
  if (th) parts.push(`${two(th)} Thousand`);
  if (n) parts.push(three(n));
  return parts.join(' ');
}

export function amountInWords(amount) {
  const a = Math.abs(+amount || 0);
  let rupees = Math.floor(a), paise = Math.round((a - rupees) * 100);
  if (paise === 100) { rupees += 1; paise = 0; }
  return `${(+amount || 0) < 0 ? 'Minus ' : ''}Rupees ${numberInWords(rupees)}${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}

/** Next number in a series: INV/26-27/0009 -> INV/26-27/0010. */
export function nextNumber(last, fallback = 'INV/0001') {
  const s = String(last || '');
  const m = s.match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return fallback;
  return `${m[1]}${String(+m[2] + 1).padStart(m[2].length, '0')}${m[3]}`;
}

/** Financial-year tag for a date: 2026-05-02 -> 26-27. */
export const fyTag = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${String(s).slice(2)}-${String(s + 1).slice(2)}`; };

const pin = (v) => { const p = String(v || '').replace(/\D/g, ''); return p.length === 6 ? +p : null; };
const ddmmyyyy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

/**
 * The e-invoice JSON (schema version 1.1) for a B2B tax invoice, credit note or debit note, as the IRP's
 * bulk generation tools take it. Returns { json, errors }.
 */
export function eInvoiceJson(inv, res = computeInvoice(inv)) {
  const errors = [];
  const typ = DOC_TYPES[res.type].irp;
  if (!typ) errors.push(`${res.title} is not reported to the IRP: only tax invoices, credit notes and debit notes are.`);
  if (!inv.seller?.gstin || !validateGstin(inv.seller.gstin).ok) errors.push('A valid seller GSTIN is needed.');
  if (!inv.buyer?.gstin || !validateGstin(inv.buyer.gstin).ok) errors.push('E-invoices are for B2B supplies: a valid customer GSTIN is needed.');
  if (!pin(inv.seller?.pin) || !pin(inv.buyer?.pin)) errors.push('Both PIN codes (6 digits) are needed.');
  if (!inv.seller?.city || !inv.buyer?.city) errors.push('Both cities (location) are needed.');
  if (res.lines.some((l) => !l.hsn)) errors.push('Every line needs an HSN or SAC code.');
  const items = res.lines.map((l, i) => ({
    SlNo: String(i + 1), PrdDesc: l.desc || undefined, IsServc: /^99/.test(l.hsn) ? 'Y' : 'N', HsnCd: l.hsn,
    Qty: l.charge ? undefined : l.qty, Unit: l.charge ? undefined : (l.unit || 'OTH').toUpperCase().slice(0, 8),
    UnitPrice: l.charge ? l.value : l.rate, TotAmt: l.gross, Discount: l.disc, AssAmt: l.value, GstRt: l.gst,
    IgstAmt: l.igst, CgstAmt: l.cgst, SgstAmt: l.sgst, CesRt: l.cessRate, CesAmt: l.cess, TotItemVal: l.total,
  }));
  const json = {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: inv.reverseCharge ? 'Y' : 'N', IgstOnIntra: 'N' },
    DocDtls: { Typ: typ || 'INV', No: String(inv.no || ''), Dt: ddmmyyyy(inv.date) },
    SellerDtls: { Gstin: cleanGstin(inv.seller?.gstin), LglNm: inv.seller?.name || '', Addr1: (inv.seller?.address || '').slice(0, 100) || undefined, Loc: inv.seller?.city || '', Pin: pin(inv.seller?.pin), Stcd: res.sellerState },
    BuyerDtls: { Gstin: cleanGstin(inv.buyer?.gstin), LglNm: inv.buyer?.name || '', Pos: res.pos, Addr1: (inv.buyer?.address || '').slice(0, 100) || undefined, Loc: inv.buyer?.city || '', Pin: pin(inv.buyer?.pin), Stcd: stateCode(inv.buyer?.gstin) },
    ItemList: items,
    ValDtls: { AssVal: res.totals.value, CgstVal: res.totals.cgst, SgstVal: res.totals.sgst, IgstVal: res.totals.igst, CesVal: res.totals.cess, RndOffAmt: res.totals.roundOff, TotInvVal: res.totals.total },
  };
  return { json: JSON.parse(JSON.stringify(json)), errors };
}

/** One row per line for a sales register (feeds the HSN summary and Sales vs GSTR-1). */
export const REGISTER_HEAD = ['Invoice No', 'Invoice Date', 'Document Type', 'Customer', 'GSTIN of Customer', 'Place of Supply', 'Description', 'HSN', 'Qty', 'UQC', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Cess', 'Line Total', 'Invoice Value'];
export function registerRows(saved) {
  const rows = [];
  for (const inv of saved) {
    const res = computeInvoice(inv);
    for (const l of res.lines) rows.push([inv.no, ddmmyyyy(inv.date).replace(/\//g, '-'), res.title, inv.buyer?.name || '', cleanGstin(inv.buyer?.gstin), res.pos ? `${res.pos}-${res.posName}` : '', l.desc, l.hsn, l.qty || '', l.unit, l.gst, l.value, l.igst, l.cgst, l.sgst, l.cess, l.total, res.totals.total]);
  }
  return rows;
}
