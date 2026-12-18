// 2Bmatch reconciliation engine: GSTR-2B (or 2A) vs purchase register. Pure functions, no DOM,
// so the same code runs in the browser and in Node tests. Nothing here sends data anywhere.

// ---------------------------------------------------------------- value parsing
export const r2 = (n) => Math.round((+n || 0) * 100) / 100;

export function parseAmount(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim();
  if (!s || s === '-') return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/\s*(dr|cr)\.?$/i, '');
  s = s.replace(/₹|rs\.?|inr|,|\s/gi, '');
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -Math.abs(n) : n;
}

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => {
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? `${y}-${pad(m)}-${pad(d)}` : null;
};
/** Returns ISO yyyy-mm-dd or null. Indian day-first order is assumed for ambiguous dates. */
export function parseDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    if (v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5); return d.toISOString().slice(0, 10); }
    if (v > 19000101 && v < 21001231) { const s = String(v); return iso(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8)); }
    return null;
  }
  const s = String(v).trim().toLowerCase();
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/. ]([a-z]{3,4})[a-z]*[-/. ,]+(\d{2,4})/))) return MON[m[2]] ? iso(+m[3], MON[m[2]], +m[1]) : null;
  if ((m = s.match(/^([a-z]{3,4})[a-z]*[ -](\d{1,2}),?[ -](\d{2,4})/))) return MON[m[1]] ? iso(+m[3], MON[m[1]], +m[2]) : null;
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    const a = +m[1], b = +m[2];
    return a > 12 || b <= 12 ? iso(+m[3], b, a) : iso(+m[3], a, b);
  }
  if ((m = s.match(/^(\d{8})$/))) return iso(+s.slice(4, 8), +s.slice(2, 4), +s.slice(0, 2)) || iso(+s.slice(0, 4), +s.slice(4, 6), +s.slice(6, 8));
  return null;
}
export const fmtDate = (d) => (d ? `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(0, 4)}` : '');

// ---------------------------------------------------------------- GSTIN
const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function gstinCheckChar(first14) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GST_CHARS.indexOf(first14[i]);
    if (v < 0) return null;
    const p = v * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36];
}
export function cleanGstin(v) { return String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, ''); }
/** { ok, reason } for a 15-character GSTIN, checking structure and the check digit. */
export function validateGstin(v) {
  const g = cleanGstin(v);
  if (g.length !== 15) return { ok: false, reason: g ? `has ${g.length} characters, expected 15` : 'empty' };
  if (!/^\d{2}[0-9A-Z]{10}[0-9A-Z][Z0-9A-Z][0-9A-Z]$/.test(g)) return { ok: false, reason: 'invalid characters' };
  const st = +g.slice(0, 2);
  if (!(st >= 1 && st <= 38) && st !== 97 && st !== 99) return { ok: false, reason: `unknown state code ${g.slice(0, 2)}` };
  const c = gstinCheckChar(g.slice(0, 14));
  if (c !== g[14]) return { ok: false, reason: `check digit should be ${c}` };
  return { ok: true };
}
export const STATES = { '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 25: 'Daman & Diu', 26: 'Dadra & Nagar Haveli and Daman & Diu', 27: 'Maharashtra', 28: 'Andhra Pradesh (old)', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman & Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh', 97: 'Other Territory', 99: 'Centre Jurisdiction' };

// ---------------------------------------------------------------- invoice numbers
/** n1: alphanumerics only. n2: financial-year tags and zero padding removed. n3: last digit group, no leading zeros. */
export function invKeys(v) {
  const s = (typeof v === 'number' ? String(Math.round(v)) : String(v ?? '')).toUpperCase().trim();
  const n1 = s.replace(/[^0-9A-Z]/g, '');
  const toks = s.replace(/\bF\.?Y\.?\s*/g, ' ').split(/[^0-9A-Z]+/).filter(Boolean);
  const yy = (t) => (/^\d{2}$/.test(t) ? +t : /^20\d{2}$/.test(t) ? +t.slice(2) : null);
  const kept = [];
  for (let i = 0; i < toks.length; i++) {
    const a = yy(toks[i]), b = toks[i + 1] !== undefined ? yy(toks[i + 1]) : null;
    if (a !== null && b !== null && b === (a + 1) % 100 && toks.length > 2) { i++; continue; } // 2024-25, 24-25, 2024/2025
    kept.push(toks[i]);
  }
  const n2 = kept.map((t) => t.replace(/^0+(?=\d)/, '')).join('');
  const digits = kept.join(' ').match(/\d+/g) || [];
  const n3 = digits.length ? digits[digits.length - 1].replace(/^0+(?=\d)/, '') : '';
  return { n1, n2: n2 || n1, n3 };
}

// ---------------------------------------------------------------- column detection
export const FIELDS = [
  ['gstin', 'Supplier GSTIN', true], ['name', 'Supplier name'], ['inv', 'Invoice / note number', true], ['date', 'Invoice date'],
  ['type', 'Document type'], ['taxable', 'Taxable value'], ['igst', 'IGST'], ['cgst', 'CGST'], ['sgst', 'SGST / UTGST'], ['cess', 'Cess'],
  ['totaltax', 'Total tax (if not split)'], ['total', 'Invoice value'], ['pos', 'Place of supply'], ['rc', 'Reverse charge'],
  ['itcavl', 'ITC availability'], ['reason', 'Reason'], ['period', 'Filing period'], ['filed', 'Supplier filing date'],
  // Line-item columns (Zoho, Odoo, ERPNext item exports, GSTR-1 templates): rows are summed per document.
  ['rate', 'GST rate %'], ['hsn', 'HSN / SAC'], ['qty', 'Quantity'], ['uqc', 'Unit (UQC)'], ['desc', 'Item / description'],
];
export const LINE_FIELDS = ['rate', 'hsn', 'qty', 'uqc', 'desc'];
const AMOUNT_FIELDS = new Set(['taxable', 'igst', 'cgst', 'sgst', 'cess', 'totaltax', 'total']);
export const GST_RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 14, 18, 28, 40];
// Header names used by Tally, Busy, Marg, Vyapar, Zoho Books, Odoo, ERPNext, SAP Business One and the GST portal.
const PATTERNS = {
  gstin: [[/\b(gstin|gstn|uin)\b|gst ?(no|num|number|regn?|registration|id)\b|gstin ?uin/, 10], [/\btax ?id\b|^vat$|\bvat ?(no|number|id)\b|federal tax id/, 8]],
  inv: [[/(supplier|vendor|party) s? ?(invoice|inv|bill) ?(no|num|number)/, 12], [/(vendor|supplier|party) ?(ref|reference)/, 11], [/\b(invoice|inv|bill|note|document|doc) ?(no|num|number)\b/, 10], [/^(invoice|bill|inv|document) ?#$/, 9],
    [/^(bill )?reference$|^ref$/, 8], [/\b(ref|reference) ?(no|num|number)\b/, 6], [/^(invoice|bill|inv)$/, 5], [/\b(voucher|vch) ?(no|num|number)\b/, 3], [/^(number|no|num)$/, 2]],
  date: [[/(supplier|vendor|party) s? ?(invoice|inv|bill) ?date/, 12], [/\b(invoice|inv|bill|note|document|doc) ?(date|dt)\b/, 10], [/\b(ref|reference) ?date/, 6], [/^date$/, 5], [/\b(voucher|vch|posting|entry) ?date/, 3]],
  type: [[/\b(invoice|document|doc|voucher|vch|note) ?type\b/, 8], [/^type$/, 6]],
  taxable: [[/taxable|assessable/, 10], [/untaxed|tax ?excluded|before ?tax|net ?total|(item|line) ?(total|amount)/, 7], [/\b(net|basic) ?(amount|value)\b|value of supply/, 5], [/sub ?total/, 5], [/^value$/, 4]],
  igst: [[/\bigst\b|integrated ?tax/, 10]],
  cgst: [[/\bcgst\b|central ?tax/, 10]],
  sgst: [[/\b(sgst|utgst)\b|state ?(ut)? ?tax|\but ?tax/, 10]],
  cess: [[/\bcess\b/, 10]],
  totaltax: [[/total ?(tax|gst)|\b(tax|gst) ?(amount|amt)\b/, 6], [/^(tax|taxes|gst)$/, 5]],
  total: [[/\b(invoice|inv|bill|note|document|doc) ?(value|amount|amt|total)\b/, 10], [/gross ?(amount|total|value)|grand ?total|total ?(amount|value)|^total$/, 6]],
  pos: [[/place ?of ?supply|\bpos\b/, 8]],
  rc: [[/reverse ?charge|\brcm\b/, 8]],
  itcavl: [[/itc ?avail/, 9]],
  reason: [[/^reason$/, 7]],
  period: [[/\bperiod\b/, 5]],
  filed: [[/filing ?date|date of filing|filed ?on/, 9]],
  name: [[/trade.*name|legal ?name|(supplier|party|vendor|customer|buyer|receiver|recipient|partner|bp) ?name|name of (the )?(supplier|party|vendor|customer|buyer|recipient)/, 10],
    [/^(party|vendor|supplier|particulars|ledger|party ledger|account|customer|buyer|partner|business partner)$/, 7], [/\bname\b/, 4]],
  rate: [[/(gst|tax|igst) ?(rate|percentage)|(gst|tax) ?%|rate of tax|^rate ?%$/, 9], [/^rate$/, 4]],
  hsn: [[/\bhsn\b|\bsac\b/, 10]],
  qty: [[/\bqty\b|quantity/, 9]],
  uqc: [[/\buqc\b|\buom\b|^unit$|unit of measure/, 8]],
  desc: [[/description|item ?(name|details)|product ?name|^(item|product|goods)$/, 6]],
};
const normHead = (h) => String(h ?? '').toLowerCase().replace(/₹|\(rs\.?\)|\(inr\)/g, ' ').replace(/[^a-z0-9%]+/g, ' ').trim();

function fieldScore(field, label, mode = 'purchase') {
  if (!label) return 0;
  if (AMOUNT_FIELDS.has(field) && (/\brate\b|percent/.test(label) || /^(igst|cgst|sgst|utgst|cess|tax|gst) ?%$/.test(label))) return 0;
  // The counterparty's GSTIN: the supplier's in purchase mode, the customer's in sales mode.
  if (field === 'gstin' && /\b(our|own|company|branch|ecom|eco|commerce|operator)\b/.test(label)) return 0;
  if (field === 'gstin' && (mode === 'sales' ? /\b(supplier|seller)\b/ : /\b(recipient|buyer)\b/).test(label)) return 0;
  if (field === 'rate' && /applicable|cess|unit|price/.test(label)) return 0;
  if (field !== 'rc' && /reverse charge/.test(label)) return 0;
  if (field === 'name' && /\b(gstin|gstn|number|no|date|value|amount|tax|type)\b/.test(label)) return 0;
  // In a sales register the voucher number and date are the invoice number and date.
  if (mode === 'sales' && field === 'inv' && /\b(voucher|vch) ?(no|num|number)\b/.test(label)) return 9;
  if (mode === 'sales' && field === 'date' && /\b(voucher|vch) ?date/.test(label)) return 8;
  let best = 0;
  for (const [re, w] of PATTERNS[field]) if (re.test(label)) best = Math.max(best, w);
  if (best && /\boriginal\b/.test(label)) best = Math.max(1, best - 6);
  if (best && /\brevised\b/.test(label)) best += 2;
  return best;
}

function headerLabels(rows, r) {
  const row = rows[r] || [], parent = rows[r - 1] || [];
  const width = Math.max(row.length, parent.length);
  const labels = []; let carry = '';
  for (let c = 0; c < width; c++) {
    const p = normHead(parent[c]);
    if (p) carry = p;
    const ch = normHead(row[c]);
    labels.push(ch ? { main: ch, alt: carry && carry !== ch ? `${carry} ${ch}` : ch, parent: carry } : { main: p, alt: p, parent: '' });
  }
  return labels;
}

function assign(labels, mode) {
  const cand = [];
  labels.forEach((l, c) => {
    for (const [f] of FIELDS) {
      let s = Math.max(fieldScore(f, l.main, mode), fieldScore(f, l.alt, mode) - 1);
      // Amendment sheets (B2BA, CDNRA) have "Original details" and "Revised details": use the revised document.
      if (s > 0 && /\boriginal\b/.test(l.parent)) s = Math.max(1, s - 6);
      else if (s > 0 && /\brevised\b/.test(l.parent)) s += 2;
      if (s > 0) cand.push([s, f, c]);
    }
  });
  cand.sort((a, b) => b[0] - a[0] || a[2] - b[2]);
  const map = {}, used = new Set(); let score = 0;
  for (const [s, f, c] of cand) {
    if (f in map || used.has(c)) continue;
    map[f] = c; used.add(c); score += s;
  }
  // Registers often split tax by rate (e.g. "Input CGST 9%", "Input CGST 6%"): sum every such column.
  for (const f of ['igst', 'cgst', 'sgst', 'cess']) {
    if (!(f in map)) continue;
    const extra = [];
    labels.forEach((l, c) => { if (!used.has(c) && Math.max(fieldScore(f, l.main, mode), fieldScore(f, l.alt, mode) - 1) >= 9) { extra.push(c); used.add(c); } });
    if (extra.length) map[f] = [map[f], ...extra];
  }
  return { map, score };
}

/** Finds the header row and maps columns to fields. Returns { headerRow, map, score, labels, missing }. */
export function detectColumns(rows, { mode = 'purchase' } = {}) {
  let best = { headerRow: -1, map: {}, score: 0 };
  const lim = Math.min(rows.length, 40);
  for (let r = 0; r < lim; r++) {
    const nonEmpty = (rows[r] || []).filter((v) => v !== undefined && v !== null && String(v).trim() !== '').length;
    if (nonEmpty < 2) continue;
    const labels = headerLabels(rows, r);
    const a = assign(labels, mode);
    const bonus = ('gstin' in a.map ? 15 : 0) + ('inv' in a.map ? 15 : 0);
    if (a.score + bonus > best.score) best = { headerRow: r, map: a.map, score: a.score + bonus, labels };
  }
  const missing = FIELDS.filter(([f, , req]) => req && !(f in best.map)).map(([f]) => f);
  const hasTax = ['igst', 'cgst', 'sgst', 'totaltax'].some((f) => f in best.map);
  return { ...best, missing, hasTax, ok: !missing.length && hasTax };
}

// ---------------------------------------------------------------- records
function kindOf(typeVal, sheetName = '') {
  const t = String(typeVal ?? '').toLowerCase();
  if (/credit|\bcn\b|c\/n|\bcr\b ?note|return|\bc\b/.test(t)) return 'CN';
  if (/debit|\bdn\b|d\/n|\bdr\b ?note|\bd\b/.test(t)) return 'DN';
  if (!t && /cdn/i.test(sheetName)) return 'CN';
  return 'INV';
}

export function makeRecord(src, o, lines = null) {
  const k = invKeys(o.inv);
  const gstin = cleanGstin(o.gstin);
  const heads = ['igst', 'cgst', 'sgst'].some((f) => o[f] !== null && o[f] !== undefined);
  const igst = Math.abs(o.igst || 0), cgst = Math.abs(o.cgst || 0), sgst = Math.abs(o.sgst || 0), cess = Math.abs(o.cess || 0);
  let tax = heads ? igst + cgst + sgst : Math.abs(o.totaltax || 0);
  let taxable = o.taxable !== null && o.taxable !== undefined ? Math.abs(o.taxable) : null;
  const total = o.total !== null && o.total !== undefined ? Math.abs(o.total) : null;
  if (taxable === null && total !== null) taxable = Math.max(0, total - tax - cess);
  const kind = o.kind || 'INV';
  // In books, a buyer's "Debit Note" is usually a purchase return (Tally convention), so it reduces ITC.
  // When it matches a 2B document, the 2B document type decides the sign.
  const sign = kind === 'CN' || (src === 'books' && kind === 'DN' && o.mode !== 'sales') ? -1 : 1;
  return {
    src, gstin, gstinOk: validateGstin(gstin).ok, pan: gstin.length === 15 ? gstin.slice(2, 12) : '',
    name: String(o.name ?? '').trim(), inv: String(o.inv ?? '').trim(), ...k,
    date: parseDate(o.date), kind, sign,
    taxable: r2(taxable || 0), igst: r2(igst), cgst: r2(cgst), sgst: r2(sgst), cess: r2(cess), tax: r2(tax), total: total === null ? null : r2(total),
    itc: r2(tax + cess), heads,
    pos: o.pos ?? '', rc: /^(y|yes|true|1)$/i.test(String(o.rc ?? '').trim()), itcavl: o.itcavl ?? '', reason: o.reason ?? '', period: o.period ?? '',
    ...(o.filed ? { filed: parseDate(o.filed) } : {}),
    section: o.section || '', file: o.file || '', row: o.row ?? null, orig: o.orig || '', mode: o.mode || 'purchase',
    ...(lines ? { lines } : {}),
  };
}

/** Purchase register / any table -> records, using a column map from detectColumns (possibly edited by the user). */
export function tableToRecords(rows, { headerRow, map }, { src = 'books', file = '', sheet = '', mode = 'purchase', withLines = false } = {}) {
  const out = [];
  const get = (row, f) => (f in map ? row[Array.isArray(map[f]) ? map[f][0] : map[f]] : undefined);
  const amt = (row, f) => {
    if (!(f in map)) return null;
    const cs = Array.isArray(map[f]) ? map[f] : [map[f]];
    let total = null;
    for (const c of cs) { const v = parseAmount(row[c]); if (v !== null) total = (total || 0) + v; }
    return total;
  };
  const noTaxCols = !['igst', 'cgst', 'sgst', 'totaltax'].some((f) => f in map);
  // Item-level exports repeat the document on every line: sum the lines into one document.
  const lineLevel = ['hsn', 'qty', 'desc'].some((f) => f in map) || ('rate' in map && src === '2b');
  const groups = new Map();
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const inv = get(row, 'inv'), gstin = get(row, 'gstin');
    const invS = inv === undefined || inv === null ? '' : String(inv).trim();
    const gS = cleanGstin(gstin);
    if (!invS && !gS) continue;
    if (!invS && /total/i.test(row.slice(0, 4).join(' '))) continue;
    if (/^(grand )?total\b/i.test(invS) || /^(grand )?total\b/i.test(String(gstin ?? ''))) continue;
    if (!invS || /gstin|invoice|number/i.test(String(gstin ?? '')) ) continue; // repeated header rows
    const vals = {};
    for (const f of ['igst', 'cgst', 'sgst', 'cess', 'totaltax', 'taxable', 'total']) vals[f] = amt(row, f);
    if (Object.values(vals).every((v) => v === null)) continue;
    const rate = parseAmount(get(row, 'rate'));
    const rateOk = rate !== null && GST_RATES.includes(Math.abs(rate));
    // GSTR-1 templates and some item exports carry only the rate and taxable value.
    if (noTaxCols && rateOk && vals.taxable !== null) vals.totaltax = r2((vals.taxable * Math.abs(rate)) / 100);
    let kind = kindOf(get(row, 'type'), sheet);
    if (kind === 'INV' && !('type' in map) && ((vals.total ?? vals.taxable ?? 0) < 0 || (vals.taxable ?? 0) < 0)) kind = 'CN';
    const itcavl = get(row, 'itcavl');
    const rec = {
      gstin, name: get(row, 'name'), inv: typeof inv === 'number' ? String(inv) : inv, date: get(row, 'date'), kind, ...vals,
      pos: get(row, 'pos'), rc: get(row, 'rc'), itcavl: itcavl === undefined ? '' : String(itcavl), reason: get(row, 'reason') ?? '', period: get(row, 'period') ?? '', filed: get(row, 'filed'),
      section: sheet, file, row: r + 1, mode,
    };
    const line = withLines || lineLevel ? { hsn: String(get(row, 'hsn') ?? '').trim(), qty: parseAmount(get(row, 'qty')), uqc: String(get(row, 'uqc') ?? '').trim(),
      desc: String(get(row, 'desc') ?? '').trim(), rate: rateOk ? Math.abs(rate) : null, ...vals } : null;
    if (!lineLevel) { out.push(makeRecord(src, rec, line && [line])); continue; }
    const key = `${gS}|${invS.toUpperCase()}|${parseDate(rec.date) || ''}|${kind}`;
    const g = groups.get(key);
    if (!g) { groups.set(key, { rec, lines: [line], totals: [vals.total] }); continue; }
    for (const f of ['igst', 'cgst', 'sgst', 'cess', 'totaltax', 'taxable']) if (vals[f] !== null) g.rec[f] = r2((g.rec[f] || 0) + vals[f]);
    g.lines.push(line); g.totals.push(vals.total);
  }
  for (const { rec, lines, totals } of groups.values()) {
    // The invoice value is usually repeated on every line; sum it only when lines differ.
    const t = totals.filter((v) => v !== null);
    if (t.length > 1 && !t.every((v) => v === t[0])) rec.total = r2(t.reduce((a, b) => a + b, 0));
    out.push(makeRecord(src, rec, lines));
  }
  return out;
}

// GSTR-2B / 2A JSON -------------------------------------------------------------
const sum = (arr, f) => (arr || []).reduce((s, x) => s + (+f(x) || 0), 0);
function amounts(d) {
  const items = d.items || d.itms || [];
  const det = (x) => x.itm_det || x;
  const pick = (top, ...keys) => {
    for (const k of [top, ...keys]) if (d[k] !== undefined && d[k] !== null) return +d[k];
    if (!items.length) return null;
    return sum(items, (x) => { const y = det(x); for (const k of [top, ...keys]) if (y[k] !== undefined) return y[k]; return 0; });
  };
  return { taxable: pick('txval'), igst: pick('igst', 'iamt'), cgst: pick('cgst', 'camt'), sgst: pick('sgst', 'samt'), cess: pick('cess', 'csamt'), total: d.val !== undefined ? +d.val : null };
}
function findSections(node, out = {}, path = '') {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((x) => findSections(x, out, path)); return out; }
  for (const [k, v] of Object.entries(node)) {
    const key = k.toLowerCase();
    if (Array.isArray(v) && ['b2b', 'b2ba', 'cdnr', 'cdnra', 'cdn', 'cdna'].includes(key) && v.some((x) => x && typeof x === 'object' && 'ctin' in x)) {
      const sec = (path.includes('rej') ? 'REJ-' : '') + key.toUpperCase();
      (out[sec] ||= []).push(...v);
    } else if (v && typeof v === 'object' && !/summ$/i.test(k)) findSections(v, out, `${path}/${key}`);
  }
  return out;
}
/** Returns { records, meta: { gstin, period, sections } } from a GSTR-2B (or GSTR-2A) JSON download. */
export function parseGstrJson(json, file = '') {
  const data = json?.data || json;
  const meta = { gstin: cleanGstin(data?.gstin || json?.gstin || ''), period: String(data?.rtnprd || json?.fp || data?.fp || ''), sections: {} };
  const secs = findSections(data);
  const records = [];
  for (const [sec, suppliers] of Object.entries(secs)) {
    const isNote = /CDN/.test(sec);
    for (const s of suppliers) {
      const docs = isNote ? s.nt || [] : s.inv || [];
      for (const d of docs) {
        const typ = String(d.typ ?? d.ntty ?? '').toUpperCase();
        const kind = isNote ? (typ === 'D' ? 'DN' : 'CN') : 'INV';
        records.push(makeRecord('2b', {
          gstin: s.ctin, name: s.trdnm || s.lglnm || '', inv: isNote ? d.ntnum ?? d.nt_num : d.inum, date: isNote ? d.dt ?? d.nt_dt : d.dt ?? d.idt,
          kind, ...amounts(d), pos: d.pos ?? '', rc: d.rev ?? d.rchrg ?? '', itcavl: d.itcavl ?? '', reason: d.rsn ?? '', period: s.supprd ?? meta.period, filed: s.supfildt,
          section: sec, file, orig: d.oinum || d.ontnum || '',
        }));
      }
      meta.sections[sec] = (meta.sections[sec] || 0) + docs.length;
    }
  }
  return { records, meta };
}

/** Picks the GSTR-2B sheets out of a portal Excel download (B2B, B2BA, B2B-CDNR, B2B-CDNRA). */
export function gstrSheets(sheets) {
  return sheets.filter((s) => /b2b|cdnr/i.test(s.name) && !/read ?me|summary|itc ?(avail|not)/i.test(s.name));
}

// ---------------------------------------------------------------- reconciliation
export const STATUS = {
  matched: { label: 'Matched', tone: 'pass', action: 'OK to claim' },
  probable: { label: 'Probable match', tone: 'info', action: 'Invoice number differs: confirm it is the same document' },
  mismatch: { label: 'Value mismatch', tone: 'warn', action: 'Ask supplier to amend, or claim the lower amount' },
  gstin: { label: 'GSTIN differs', tone: 'warn', action: 'Check supplier GSTIN in books, or ask supplier to correct GSTR-1' },
  missing2b: { label: 'Not in GSTR-2B', tone: 'fail', action: 'Follow up with supplier: ITC not available until reported' },
  missingbooks: { label: 'Not in books', tone: 'info', action: 'Book it if it is your purchase; otherwise reject in IMS' },
  dup: { label: 'Duplicate in books', tone: 'fail', action: 'Remove the duplicate entry to avoid double ITC' },
  nogstin: { label: 'No GSTIN in books', tone: 'warn', action: 'Add supplier GSTIN, or confirm it is an unregistered purchase' },
};
const SALES_STATUS = {
  matched: { label: 'Matched', tone: 'pass', action: 'Reported correctly' },
  probable: { label: 'Probable match', tone: 'info', action: 'Invoice number differs: confirm it is the same document' },
  mismatch: { label: 'Value mismatch', tone: 'warn', action: 'Correct the books, or amend the document in GSTR-1 (B2BA / CDNRA)' },
  gstin: { label: 'Customer GSTIN differs', tone: 'warn', action: 'Amend the GSTIN in GSTR-1 so the right customer gets the credit' },
  missing2b: { label: 'Not in GSTR-1', tone: 'fail', action: 'Report it in the next GSTR-1 / IFF: the customer cannot claim ITC until you do' },
  missingbooks: { label: 'Not in books', tone: 'warn', action: 'Reported in GSTR-1 but not in sales books: book it, or amend it in GSTR-1' },
  dup: { label: 'Duplicate in books', tone: 'fail', action: 'Remove the duplicate entry' },
  nogstin: { label: 'No GSTIN in books', tone: 'warn', action: 'B2C sale, or add the customer GSTIN and report it as B2B' },
};
/** Status labels and actions for 'purchase' (GSTR-2B) or 'sales' (GSTR-1) reconciliation. */
export const statusText = (mode) => (mode === 'sales' ? SALES_STATUS : STATUS);
export const STATUS_ORDER = ['missing2b', 'mismatch', 'gstin', 'dup', 'probable', 'missingbooks', 'nogstin', 'matched'];

export function reconcile(books, g2b, opts = {}) {
  const tol = opts.tolerance ?? 1;
  const dateDays = opts.dateDays ?? 5;
  const crossPan = opts.crossPan ?? true;
  const pairs = []; const rows = [];
  const usedB = new Set(), usedG = new Set();

  // Duplicates in books (same supplier, same document number, same kind).
  const seen = new Map();
  books.forEach((b, i) => {
    if (!b.n1) return;
    const k = `${b.gstin}|${b.sign}|${b.n1}`;
    if (seen.has(k)) { usedB.add(i); rows.push(row('dup', b, null, { note: `Same number as books row ${books[seen.get(k)].row ?? ''}`.trim() })); }
    else seen.set(k, i);
  });

  const index = (keyFn) => {
    const m = new Map();
    g2b.forEach((g, j) => { if (usedG.has(j)) return; const k = keyFn(g); if (!k) return; (m.get(k) || m.set(k, []).get(k)).push(j); });
    return m;
  };
  const near = (a, b) => Math.abs(a - b) <= tol;
  const amountsClose = (b, g) => near(b.tax + b.cess, g.tax + g.cess) && (!b.taxable || !g.taxable || near(b.taxable, g.taxable));
  const days = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : null);

  function pass(method, keyB, keyG, { unique = false, accept = null } = {}) {
    const idx = index(keyG);
    books.forEach((b, i) => {
      if (usedB.has(i)) return;
      const k = keyB(b); if (!k) return;
      let cands = (idx.get(k) || []).filter((j) => !usedG.has(j) && compat(b, g2b[j]));
      if (accept) cands = cands.filter((j) => accept(b, g2b[j]));
      if (!cands.length || (unique && cands.length > 1)) return;
      // Prefer the candidate with the closest amounts.
      cands.sort((x, y) => Math.abs(g2b[x].itc - b.itc) - Math.abs(g2b[y].itc - b.itc) || Math.abs(g2b[x].taxable - b.taxable) - Math.abs(g2b[y].taxable - b.taxable));
      const j = cands[0];
      usedB.add(i); usedG.add(j); pairs.push([i, j, method]);
    });
  }
  // A books document and a 2B document can pair if both add ITC, both reduce it, or the books side is a debit note.
  const sales = opts.mode === 'sales';
  const P = sales ? 'GSTR-1' : '2B';
  const compat = (b, g) => b.sign === g.sign || (!sales && b.kind === 'DN');
  const valid = (r) => r.gstin.length === 15;
  pass('exact', (b) => valid(b) && b.n1 && `${b.gstin}|${b.n1}`, (g) => g.n1 && `${g.gstin}|${g.n1}`);
  pass('format', (b) => valid(b) && b.n2 && `${b.gstin}|${b.n2}`, (g) => g.n2 && `${g.gstin}|${g.n2}`);
  pass('digits', (b) => valid(b) && b.n3 && b.n3 !== '0' && `${b.gstin}|${b.n3}`, (g) => g.n3 && `${g.gstin}|${g.n3}`,
    { unique: true, accept: (b, g) => b.n3.length >= 3 || amountsClose(b, g) });
  pass('amount', (b) => valid(b) && b.gstin, (g) => g.gstin,
    { unique: true, accept: (b, g) => amountsClose(b, g) && (days(b.date, g.date) ?? 0) <= dateDays && (b.itc > 0 || b.taxable > 0) });
  if (crossPan) {
    pass('pan', (b) => b.pan && `${b.pan}|${b.n2}`, (g) => g.pan && `${g.pan}|${g.n2}`, { accept: (b, g) => b.gstin !== g.gstin });
  }
  pass('nogstin', (b) => !valid(b) && b.n2, (g) => g.n2, { unique: true, accept: amountsClose });

  for (const [i, j, method] of pairs) {
    const b = books[i], g = g2b[j];
    const d = {
      taxable: r2(b.taxable - g.taxable), igst: r2(b.igst - g.igst), cgst: r2(b.cgst - g.cgst), sgst: r2(b.sgst - g.sgst),
      cess: r2(b.cess - g.cess), tax: r2(b.tax - g.tax), itc: r2(b.itc - g.itc),
    };
    const notes = [];
    let status = 'matched';
    if (method === 'format' || method === 'digits') notes.push('Invoice number written differently');
    if (method === 'amount') { status = 'probable'; notes.push('Matched on supplier, amount and date'); }
    if (method === 'pan') { status = 'gstin'; notes.push(`Books GSTIN ${b.gstin}, ${P} GSTIN ${g.gstin} (same PAN)`); }
    if (method === 'nogstin') { status = 'gstin'; notes.push(b.gstin ? `Books GSTIN ${b.gstin} is invalid; ${P} has ${g.gstin}` : `GSTIN missing in books; ${P} has ${g.gstin}`); }
    const valueOff = Math.abs(d.itc) > tol || (b.taxable && g.taxable && Math.abs(d.taxable) > tol);
    const headOff = b.heads && g.heads && Math.abs(d.tax) <= tol && (Math.abs(d.igst) > tol || Math.abs(d.cgst + d.sgst) > tol);
    if (headOff) notes.push(b.igst > g.igst ? `Books: IGST, ${P}: CGST+SGST (check place of supply)` : `Books: CGST+SGST, ${P}: IGST (check place of supply)`);
    if (valueOff) {
      if (Math.abs(d.taxable) > tol) notes.push(`Taxable value differs by ${fmtINR(d.taxable)}`);
      if (Math.abs(d.itc) > tol) notes.push(`Tax differs by ${fmtINR(d.itc)}`);
    }
    if ((valueOff || headOff) && status === 'matched') status = 'mismatch';
    const dd = days(b.date, g.date);
    if (dd) notes.push(`Date differs (${fmtDate(b.date)} vs ${fmtDate(g.date)})`);
    if (/^n/i.test(g.itcavl)) notes.push(`ITC not available as per 2B${g.reason ? ` (${g.reason})` : ''}`);
    if (g.rc) notes.push('Reverse charge');
    if (/REJ/.test(g.section)) notes.push('Rejected in IMS');
    rows.push(row(status, b, g, { method, diff: d, note: notes.join('; ') }));
  }
  books.forEach((b, i) => {
    if (usedB.has(i)) return;
    rows.push(row(valid(b) ? 'missing2b' : 'nogstin', b, null, { note: valid(b) ? '' : (b.gstin ? 'GSTIN in books is not 15 characters' : sales ? 'No customer GSTIN (B2C?)' : 'No supplier GSTIN') }));
  });
  g2b.forEach((g, j) => {
    if (usedG.has(j)) return;
    const notes = [];
    if (/^n/i.test(g.itcavl)) notes.push(`ITC not available as per 2B${g.reason ? ` (${g.reason})` : ''}`);
    if (g.rc) notes.push('Reverse charge');
    if (/REJ/.test(g.section)) notes.push('Rejected in IMS');
    rows.push(row('missingbooks', null, g, { note: notes.join('; ') }));
  });
  rows.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || (a.gstin < b.gstin ? -1 : a.gstin > b.gstin ? 1 : 0) || (a.inv < b.inv ? -1 : 1));
  return { rows, summary: summarize(rows, books, g2b), suppliers: supplierSummary(rows) };
}

function row(status, b, g, { method = '', diff = null, note = '' } = {}) {
  const ref = b || g;
  const sign = g ? g.sign : b.sign;
  const itcB = b ? sign * b.itc : 0, itcG = g ? g.sign * g.itc : 0;
  const notAvail = g && (/^n/i.test(g.itcavl) || /REJ/.test(g.section));
  let claimable = 0;
  if (b && g && ['matched', 'probable', 'mismatch', 'gstin'].includes(status) && !notAvail) claimable = sign > 0 ? Math.min(b.itc, g.itc) : -Math.max(b.itc, g.itc);
  const atRisk = status === 'missing2b' || status === 'nogstin' || status === 'dup' ? Math.max(0, itcB) : b && g ? Math.max(0, itcB - claimable) : 0;
  return {
    status, method, note, b, g, diff,
    gstin: ref.gstin, name: (g && g.name) || (b && b.name) || '', inv: ref.inv, kind: g ? g.kind : b.kind,
    itcBooks: r2(itcB), itc2b: r2(itcG), claimable: r2(claimable), atRisk: r2(atRisk),
  };
}

export function summarize(rows, books, g2b) {
  const s = { counts: {}, itc: {}, books: books.length, g2b: g2b.length };
  for (const k of Object.keys(STATUS)) { s.counts[k] = 0; s.itc[k] = 0; }
  let itcBooks = 0, itc2b = 0, claimable = 0, atRisk = 0, unclaimed = 0;
  for (const r of rows) {
    s.counts[r.status]++;
    s.itc[r.status] = r2(s.itc[r.status] + (r.status === 'missingbooks' ? r.itc2b : r.itcBooks));
    itcBooks += r.itcBooks; itc2b += r.itc2b; claimable += r.claimable; atRisk += r.atRisk;
    if (r.status === 'missingbooks' && !/^n/i.test(r.g.itcavl) && !/REJ/.test(r.g.section)) unclaimed += r.itc2b;
  }
  Object.assign(s, { itcBooks: r2(itcBooks), itc2b: r2(itc2b), claimable: r2(claimable), atRisk: r2(atRisk), unclaimed: r2(unclaimed) });
  const matched = s.counts.matched + s.counts.probable + s.counts.mismatch + s.counts.gstin;
  s.matchRate = books.length ? Math.round((100 * matched) / books.length) : 0;
  return s;
}

export function supplierSummary(rows) {
  const m = new Map();
  for (const r of rows) {
    const k = r.gstin || '(no GSTIN)';
    if (!m.has(k)) m.set(k, { gstin: k, name: r.name, docs: 0, issues: 0, itcBooks: 0, itc2b: 0, atRisk: 0, missing2b: 0, mismatch: 0, missingbooks: 0 });
    const s = m.get(k);
    if (!s.name && r.name) s.name = r.name;
    s.docs++; if (r.status !== 'matched') s.issues++;
    s.itcBooks = r2(s.itcBooks + r.itcBooks); s.itc2b = r2(s.itc2b + r.itc2b); s.atRisk = r2(s.atRisk + r.atRisk);
    if (r.status in s) s[r.status]++;
    if (r.status === 'gstin') s.mismatch++;
  }
  return [...m.values()].sort((a, b) => b.atRisk - a.atRisk || b.issues - a.issues);
}

// ---------------------------------------------------------------- outputs
export function fmtINR(n, dec = 0) {
  const v = +n || 0;
  return `${v < 0 ? '-' : ''}₹${Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
}

/** Supplier follow-up messages for invoices missing from 2B or reported with different values. */
export function followUps(result, { ourGstin = '', ourName = '', period = '' } = {}) {
  const by = new Map();
  for (const r of result.rows) {
    if (!['missing2b', 'mismatch', 'gstin'].includes(r.status) || !r.b) continue;
    const k = r.status === 'gstin' && r.g ? r.g.gstin : r.gstin;
    if (!by.has(k)) by.set(k, { gstin: k, name: r.name, rows: [], atRisk: 0 });
    const e = by.get(k); e.rows.push(r); e.atRisk = r2(e.atRisk + r.atRisk);
  }
  return [...by.values()].sort((a, b) => b.atRisk - a.atRisk).map((e) => {
    const lines = e.rows.map((r) => {
      const what = r.status === 'missing2b' ? 'not reported in your GSTR-1/IFF' : r.status === 'gstin' ? 'reported under a different GSTIN'
        : /place of supply/.test(r.note) ? `reported as ${r.g.igst > 0 ? 'IGST' : 'CGST+SGST'} but billed to us as ${r.b.igst > 0 ? 'IGST' : 'CGST+SGST'}` : 'reported with different values';
      const doc = r.kind === 'CN' ? 'Credit note' : r.kind === 'DN' ? 'Debit note' : 'Invoice';
      return `- ${doc} ${r.b.inv}${r.b.date ? ` dated ${fmtDate(r.b.date)}` : ''}: taxable ${fmtINR(r.b.taxable, 2)}, GST ${fmtINR(r.b.itc, 2)}, ${what}${r.status === 'mismatch' && r.g && !/place of supply/.test(r.note) ? ` (GSTR-2B shows taxable ${fmtINR(r.g.taxable, 2)}, GST ${fmtINR(r.g.itc, 2)})` : ''}`;
    });
    const subject = `GST: ${e.rows.length} document${e.rows.length > 1 ? 's' : ''} to correct in your GSTR-1${period ? ` (${period})` : ''}`;
    const body = `Dear ${e.name || 'Sir/Madam'},

While reconciling our purchase records with GSTR-2B${period ? ` for ${period}` : ''}, we found the following documents issued by you (GSTIN ${e.gstin}) to us${ourName ? `, ${ourName}` : ''}${ourGstin ? ` (GSTIN ${ourGstin})` : ''} that need your attention:

${lines.join('\n')}

Please report or amend these in your next GSTR-1/IFF so that the input tax credit reflects in our GSTR-2B. Total GST involved: ${fmtINR(e.atRisk, 2)}.

If you have already filed them, please share the filing period so we can check.

Thank you.`;
    return { ...e, subject, body };
  });
}

const colsFor = (ST) => [
  ['Status', (r) => ST[r.status].label], ['Notes', (r) => r.note], ['Suggested action', (r) => ST[r.status].action],
  ['Supplier GSTIN', (r) => r.gstin], ['Supplier name', (r) => r.name], ['Document', (r) => ({ INV: 'Invoice', CN: 'Credit note', DN: 'Debit note' })[r.kind]],
  ['Doc no. (books)', (r) => r.b?.inv ?? ''], ['Doc no. (2B)', (r) => r.g?.inv ?? ''], ['Date (books)', (r) => fmtDate(r.b?.date)], ['Date (2B)', (r) => fmtDate(r.g?.date)],
  ['Taxable (books)', (r) => r.b?.taxable ?? ''], ['Taxable (2B)', (r) => r.g?.taxable ?? ''],
  ['IGST (books)', (r) => r.b?.igst ?? ''], ['IGST (2B)', (r) => r.g?.igst ?? ''], ['CGST (books)', (r) => r.b?.cgst ?? ''], ['CGST (2B)', (r) => r.g?.cgst ?? ''],
  ['SGST (books)', (r) => r.b?.sgst ?? ''], ['SGST (2B)', (r) => r.g?.sgst ?? ''], ['Cess (books)', (r) => r.b?.cess ?? ''], ['Cess (2B)', (r) => r.g?.cess ?? ''],
  ['ITC (books)', (r) => r.itcBooks], ['ITC (2B)', (r) => r.itc2b], ['ITC difference', (r) => r2(r.itcBooks - r.itc2b)], ['ITC claimable', (r) => r.claimable], ['ITC at risk', (r) => r.atRisk],
  ['2B period', (r) => r.g?.period ?? ''], ['ITC available (2B)', (r) => r.g?.itcavl ?? ''], ['Reason (2B)', (r) => r.g?.reason ?? ''], ['2B section', (r) => r.g?.section ?? ''],
  ['Books row', (r) => r.b?.row ?? ''], ['Books file', (r) => r.b?.file ?? ''],
];
const cols = colsFor(STATUS);
export const tableColumns = cols;
// Sales mode: the portal side is GSTR-1, the counterparty is the customer, and the amounts are output tax.
const salesWords = (t) => String(t).replace(/GSTR-2B|\b2B\b/g, 'GSTR-1').replace(/Supplier/g, 'Customer').replace(/supplier/g, 'customer').replace(/\bITC\b/g, 'Tax').replace(/Tax claimable/g, 'Tax matched').replace(/Tax at risk/g, 'Tax not reported');

/** Sheets for the Excel export. */
export function exportSheets(result, { followups = [], meta = {}, mode = 'purchase' } = {}) {
  const s = result.summary;
  const ST = statusText(mode);
  const cols = colsFor(ST);
  const W = mode === 'sales' ? salesWords : (t) => t;
  const head = cols.map((c) => W(c[0]));
  const rowsOf = (pred) => [head, ...result.rows.filter(pred).map((r) => cols.map((c) => c[1](r)))];
  const summary = [
    ['2Bmatch reconciliation', ''], ['Generated', new Date().toISOString().slice(0, 16).replace('T', ' ')],
    ['Your GSTIN', meta.gstin || ''], ['2B period(s)', meta.periods || ''], ['Tolerance (₹)', meta.tolerance ?? 1], ['', ''],
    ['Measure', 'Value'], ['Documents in books', s.books], ['Documents in GSTR-2B', s.g2b], ['Books documents matched (%)', s.matchRate],
    ['ITC as per books', s.itcBooks], ['ITC as per GSTR-2B', s.itc2b], ['ITC claimable (lower of books and 2B, matched docs)', s.claimable],
    ['ITC at risk (not in 2B, excess over 2B, duplicates)', s.atRisk], ['ITC in 2B not in books', s.unclaimed], ['', ''],
    ['Status', 'Documents', 'ITC'], ...STATUS_ORDER.map((k) => [ST[k].label, s.counts[k], s.itc[k]]), ['', ''],
    ['This report is an aid to reconciliation. Check results before filing returns or claiming ITC.', ''],
  ];
  const sup = [['Supplier GSTIN', 'Supplier name', 'Documents', 'With issues', 'Not in 2B', 'Mismatch', 'Not in books', 'ITC (books)', 'ITC (2B)', 'ITC at risk'],
    ...result.suppliers.map((x) => [x.gstin, x.name, x.docs, x.issues, x.missing2b, x.mismatch, x.missingbooks, x.itcBooks, x.itc2b, x.atRisk])];
  const fu = [['Supplier GSTIN', 'Supplier name', 'Documents', 'GST at risk', 'Subject', 'Message'], ...followups.map((f) => [f.gstin, f.name, f.rows.length, f.atRisk, f.subject, f.body])];
  if (mode === 'sales') {
    return [
      { name: 'Summary', rows: summary.map((r) => r.map((c, i) => (i === 0 && typeof c === 'string' && !STATUS_ORDER.some((k) => ST[k].label === c) ? W(c).replace('2Bmatch reconciliation', '2Bmatch sales reconciliation') : c))) },
      { name: 'Reconciliation', rows: rowsOf(() => true) },
      { name: 'Not in GSTR-1', rows: rowsOf((r) => r.status === 'missing2b' || r.status === 'nogstin') },
      { name: 'Mismatches', rows: rowsOf((r) => ['mismatch', 'gstin', 'probable', 'dup'].includes(r.status)) },
      { name: 'Not in books', rows: rowsOf((r) => r.status === 'missingbooks') },
      { name: 'Customers', rows: sup.map((r, i) => (i ? r : r.map(W))) },
    ];
  }
  return [
    { name: 'Summary', rows: summary },
    { name: 'Reconciliation', rows: rowsOf(() => true) },
    { name: 'Not in 2B', rows: rowsOf((r) => r.status === 'missing2b' || r.status === 'nogstin') },
    { name: 'Mismatches', rows: rowsOf((r) => ['mismatch', 'gstin', 'probable', 'dup'].includes(r.status)) },
    { name: 'Not in books', rows: rowsOf((r) => r.status === 'missingbooks') },
    { name: 'Suppliers', rows: sup },
    { name: 'Supplier follow-ups', rows: fu },
  ];
}
