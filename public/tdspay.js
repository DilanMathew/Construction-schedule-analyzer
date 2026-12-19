// TDS on payments: which section applies to each expense or purchase, whether the threshold is crossed,
// the TDS due at the right rate (higher rate without PAN), what was short deducted, the monthly deposit
// and interest under section 201(1A). Thresholds and rates are editable. Pure functions, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

/**
 * Sections, as amended by the Finance Act 2025 (from 1 April 2025). From 1 April 2026 the same payments sit in the
 * table of section 393 of the Income-tax Act, 2025; the familiar 1961 codes are kept as labels because ledgers use them. `basis`: 'year' = aggregate per payee in the
 * financial year; 'single' also deducts on any one payment above `single`; 'month' = per payee per month (rent);
 * 'excess' = only on the amount above the threshold (194Q). rateInd applies to individuals and HUFs.
 */
export const SECTIONS = [
  { key: '194C', label: '194C Contractors', rateInd: 1, rate: 2, single: 30000, limit: 100000, basis: 'single', re: /contract|labou?r|job ?work|transport|freight|carriage|cartage|courier|catering|advertis|manpower|security (service|agency|charges)|housekeeping|printing|repairs? (contract|work)|civil work|works contract|loading|unloading/i },
  { key: '194J(b)', label: '194J Professional fees', rate: 10, limit: 50000, basis: 'year', re: /professional|legal|audit|consult|advocate|lawyer|architect|chartered accountant|\bca fees|doctor|medical fees|retainer|director'?s? (sitting )?fees|sitting fees|royalty/i },
  { key: '194J(a)', label: '194J Technical services', rate: 2, limit: 50000, basis: 'year', re: /technical (service|fees|support)|call cent(er|re)|software (support|maintenance)|\bamc\b|annual maintenance/i },
  { key: '194I(b)', label: '194I Rent: land, building, furniture', rate: 10, limit: 50000, basis: 'month', re: /\brent\b|rental|lease rent|office rent|godown|warehouse rent|premises/i },
  { key: '194I(a)', label: '194I Rent: plant and machinery', rate: 2, limit: 50000, basis: 'month', re: /(machinery|equipment|crane|vehicle|generator|dg set) (hire|rent)|hire charges|equipment rental/i },
  { key: '194H', label: '194H Commission and brokerage', rate: 2, limit: 20000, basis: 'year', re: /commission|brokerage/i },
  { key: '194A', label: '194A Interest (other than bank)', rate: 10, limit: 10000, basis: 'year', re: /interest on (loan|unsecured|deposit|ica|inter.?corporate)|interest paid|loan interest/i },
  { key: '194T', label: '194T Partner remuneration and interest', rate: 10, limit: 20000, basis: 'year', re: /partner'?s? (remuneration|salary|interest|commission)|remuneration to partner/i },
  { key: '194Q', label: '194Q Purchase of goods', rate: 0.1, limit: 5000000, basis: 'excess', noPan: 5, re: /purchase|raw material|goods|stock in trade|materials?/i },
];
export const NOT_TDS = /\b(gst|igst|cgst|sgst|reimburse|electricity|power|water charges|bank charges|(?<!partner'?s?'?\s)salary|wages to employees|stamp duty|government|municipal|tds payable|insurance premium|freight inward by own vehicle)\b/i;
export const NO_PAN_RATE = 20;
export const secOf = (key, sections = SECTIONS) => sections.find((s) => s.key === key);
const normSec = (v) => { const s = String(v ?? '').toUpperCase().replace(/[^0-9A-Z()]/g, ''); if (!s) return ''; const m = s.match(/194[A-Z]*(\([AB]\))?/); if (!m) return ''; if (m[0] === '194J') return '194J(b)'; if (m[0] === '194I') return '194I(b)'; return m[0]; };
export const panType = (pan) => ({ P: 'Individual', H: 'HUF', C: 'Company', F: 'Firm / LLP', T: 'Trust', A: 'AOP', B: 'BOI', G: 'Government', J: 'Artificial person', L: 'Local authority' }[String(pan || '')[3]] || '');
export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;

export const TDSP_FIELDS = [['party', 'Party / payee', true], ['pan', 'PAN'], ['date', 'Date of payment or credit', true], ['amount', 'Amount (before GST)', true], ['nature', 'Ledger / nature / description'],
  ['section', 'TDS section'], ['tds', 'TDS deducted'], ['ldc', 'Lower deduction rate %'], ['ref', 'Voucher / bill no.']];
const PATTERNS = {
  party: [[/^(party|party name|payee|vendor|supplier|name|deductee|deductee name|ledger name)$/, 10], [/party|payee|vendor|supplier|deductee/, 7]],
  pan: [[/^(pan|pan no|pan number|deductee pan|pan of deductee)$/, 10], [/\bpan\b/, 8]],
  date: [[/^(date|payment date|date of payment|credit date|bill date|voucher date|invoice date)$/, 10], [/date/, 4]],
  amount: [[/^(amount|taxable value|taxable amount|amount paid|amount credited|gross amount|basic amount|value)$/, 10], [/taxable|amount|value/, 5]],
  nature: [[/^(nature|nature of payment|ledger|expense head|account|particulars|description|narration|expense)$/, 9], [/nature|ledger|particular|descri|head/, 6]],
  section: [[/^(section|tds section|sec|section code)$/, 10], [/section/, 8]],
  tds: [[/^(tds|tds deducted|tds amount|tax deducted|tds deducted amount)$/, 10], [/tds|tax deducted/, 8]],
  ldc: [[/^(ldc rate|lower deduction rate|lower rate|certificate rate|197 rate)$/, 10], [/lower|ldc|197/, 7]],
  ref: [[/^(voucher no|bill no|invoice no|ref|reference|voucher number|bill number)$/, 9], [/voucher|bill no|invoice no|ref/, 5]],
};
export const detectTdsPay = (rows) => detectBy(rows, TDSP_FIELDS, PATTERNS, { party: /pan|section|amount|date|tds/, amount: /tds|tax deducted|rate/, nature: /section|pan/, tds: /rate|section/ });

export function paymentsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const party = String(get(r, 'party') ?? '').trim();
    const amount = parseAmount(get(r, 'amount'));
    if (!party || !amount || /^(grand )?total\b/i.test(party)) continue;
    const ldc = parseAmount(get(r, 'ldc'));
    out.push({ i: out.length, row: i + 1, party, pan: String(get(r, 'pan') ?? '').toUpperCase().replace(/[^0-9A-Z]/g, ''), date: parseDate(get(r, 'date')), amount: r2(amount),
      nature: String(get(r, 'nature') ?? '').trim(), section: normSec(get(r, 'section')), tds: r2(Math.abs(parseAmount(get(r, 'tds')) || 0)), ldc: Number.isFinite(ldc) && String(get(r, 'ldc') ?? '').trim() !== '' ? ldc : null,
      ref: String(get(r, 'ref') ?? '').trim() });
  }
  return out;
}

const ym = (iso) => iso.slice(0, 7);
/** Due date to deposit TDS deducted in a month: the 7th of the next month, and 30 April for March. */
export function depositDue(iso) {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7);
  if (m === 3) return `${y}-04-30`;
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, '0')}-07`;
}
/** Months or part months from one date to another, counting both end months (the usual 201(1A) count). */
export const monthsPart = (from, to) => (from && to && to >= from ? (+to.slice(0, 4) * 12 + +to.slice(5, 7)) - (+from.slice(0, 4) * 12 + +from.slice(5, 7)) + 1 : 0);
export const fyOfDate = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };

export const TDSP_STATUS = {
  ok: { label: 'Deducted correctly', tone: 'pass' },
  none: { label: 'TDS not deducted', tone: 'fail' },
  short: { label: 'Short deducted', tone: 'fail' },
  excess: { label: 'More than needed', tone: 'warn' },
  below: { label: 'Below the threshold', tone: 'info' },
  nosec: { label: 'No TDS section found', tone: 'info' },
  exempt: { label: 'Not a TDS payment', tone: 'info' },
};

/**
 * Works out TDS for every payment. opts: { sections, asOf (ISO, for interest), buyerOver10cr (194Q), tolerance (₹) }.
 * Returns { rows, bySection, byMonth, byParty, summary }.
 */
export function checkTdsPayments(payments, { sections = SECTIONS, asOf = '', buyerOver10cr = false, tolerance = 1 } = {}) {
  const rows = payments.map((p) => {
    let sec = p.section ? secOf(p.section, sections) : null;
    let how = sec ? 'column' : '';
    if (!sec && !p.section) {
      if (NOT_TDS.test(`${p.nature} ${p.party}`)) return { ...p, sec: null, status: 'exempt', due: 0, rate: 0, how: '' };
      sec = sections.find((s) => s.re.test(p.nature)) || null; how = sec ? 'guessed' : '';
    }
    if (sec && sec.key === '194Q' && !buyerOver10cr) return { ...p, sec: null, status: 'exempt', due: 0, rate: 0, how, note: '194Q applies only if your turnover last year was over ₹10 crore' };
    return { ...p, sec, how };
  });
  // Thresholds: aggregate per payee (PAN, else name) and section in the financial year (or month for rent).
  const key = (x, extra = '') => `${(x.pan || x.party).toLowerCase()}|${x.sec.key}|${fyOfDate(x.date || '2000-04-01')}${extra}`;
  const agg = new Map();
  for (const x of rows) if (x.sec) { const k = key(x, x.sec.basis === 'month' ? `|${ym(x.date || '2000-01')}` : ''); agg.set(k, r2((agg.get(k) || 0) + x.amount)); }
  const cum = new Map();
  const sorted = rows.filter((x) => x.sec).sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.i - b.i);
  for (const x of sorted) {
    const s = x.sec, k = key(x, s.basis === 'month' ? `|${ym(x.date || '2000-01')}` : ''), total = agg.get(k);
    const noPan = !PAN_RE.test(x.pan);
    const base = (s.rateInd !== undefined && /[PH]/.test(x.pan[3] || '')) ? s.rateInd : s.rate;
    let rate = x.ldc !== null && x.ldc !== undefined && !noPan ? x.ldc : base;
    if (noPan) rate = Math.max(rate, s.noPan ?? NO_PAN_RATE);
    let liable = 0;
    if (s.basis === 'excess') { const before = cum.get(k) || 0; const after = r2(before + x.amount); cum.set(k, after); liable = Math.max(0, after - Math.max(before, s.limit)); }
    else if (total > s.limit || (s.basis === 'single' && x.amount > s.single)) liable = x.amount;
    x.rate = rate; x.noPan = noPan; x.base = r2(liable); x.due = r2(liable * rate / 100); x.total = total;
    const diff = r2(x.due - x.tds);
    x.short = Math.max(0, diff);
    x.status = !liable ? (x.tds ? 'excess' : 'below') : x.tds <= tolerance ? 'none' : diff > tolerance ? 'short' : diff < -tolerance ? 'excess' : 'ok';
    if (x.short > 0 && x.date) { x.depositBy = depositDue(x.date); x.interest = r2(x.short * monthsPart(x.date, asOf || x.date) / 100); } else x.interest = 0;
  }
  for (const x of rows) if (!x.sec && !x.status) x.status = 'nosec';
  for (const x of rows) { x.due ??= 0; x.short ??= 0; x.interest ??= 0; }
  const bySection = sections.map((s) => { const xs = rows.filter((x) => x.sec === s); return { key: s.key, label: s.label, count: xs.length, amount: r2(xs.reduce((a, x) => a + x.amount, 0)), due: r2(xs.reduce((a, x) => a + x.due, 0)), deducted: r2(xs.reduce((a, x) => a + x.tds, 0)), short: r2(xs.reduce((a, x) => a + x.short, 0)) }; }).filter((s) => s.count);
  const months = [...new Set(rows.filter((x) => x.sec && x.date).map((x) => ym(x.date)))].sort();
  const byMonth = months.map((m) => { const xs = rows.filter((x) => x.sec && x.date && ym(x.date) === m); return { month: m, depositBy: depositDue(`${m}-01`), deducted: r2(xs.reduce((a, x) => a + x.tds, 0)), due: r2(xs.reduce((a, x) => a + x.due, 0)) }; });
  const parties = new Map();
  for (const x of rows) if (x.sec) { const k = (x.pan || x.party).toLowerCase(); const p = parties.get(k) || { party: x.party, pan: x.pan, type: panType(x.pan), sections: new Set(), amount: 0, due: 0, deducted: 0, short: 0 }; p.sections.add(x.sec.key); p.amount = r2(p.amount + x.amount); p.due = r2(p.due + x.due); p.deducted = r2(p.deducted + x.tds); p.short = r2(p.short + x.short); parties.set(k, p); }
  const byParty = [...parties.values()].map((p) => ({ ...p, sections: [...p.sections].join(', ') })).sort((a, b) => b.short - a.short || b.amount - a.amount);
  const counts = Object.fromEntries(Object.keys(TDSP_STATUS).map((k) => [k, rows.filter((x) => x.status === k).length]));
  return { rows, bySection, byMonth, byParty, counts, summary: { payments: rows.length, due: r2(rows.reduce((a, x) => a + x.due, 0)), deducted: r2(rows.reduce((a, x) => a + x.tds, 0)), short: r2(rows.reduce((a, x) => a + x.short, 0)),
    interest: r2(rows.reduce((a, x) => a + x.interest, 0)), noPan: new Set(rows.filter((x) => x.sec && x.noPan && x.due).map((x) => x.party)).size, guessed: rows.filter((x) => x.how === 'guessed').length } };
}

export function tdsPaySheets(res) {
  const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
  return [
    { name: 'Payments', rows: [['Party', 'PAN', 'Date', 'Ref', 'Nature', 'Amount', 'Section', 'How', 'Rate %', 'Liable amount', 'TDS due', 'TDS deducted', 'Short', 'Deposit by', 'Interest 201(1A)', 'Status'],
      ...res.rows.map((x) => [x.party, x.pan, d(x.date), x.ref, x.nature, x.amount, x.sec?.key || '', x.how, x.rate ?? '', x.base ?? '', x.due, x.tds, x.short, d(x.depositBy), x.interest, TDSP_STATUS[x.status].label])] },
    { name: 'By section', rows: [['Section', 'Payments', 'Amount', 'TDS due', 'Deducted', 'Short'], ...res.bySection.map((s) => [s.label, s.count, s.amount, s.due, s.deducted, s.short])] },
    { name: 'By month', rows: [['Month', 'Deposit by', 'TDS due', 'TDS deducted'], ...res.byMonth.map((m) => [m.month, d(m.depositBy), m.due, m.deducted])] },
    { name: 'By party', rows: [['Party', 'PAN', 'Type', 'Sections', 'Amount', 'TDS due', 'Deducted', 'Short'], ...res.byParty.map((p) => [p.party, p.pan, p.type, p.sections, p.amount, p.due, p.deducted, p.short])] },
  ];
}
