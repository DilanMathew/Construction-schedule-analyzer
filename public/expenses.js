// Employee expense claims: policy limits, duplicates, missing bills, weekend and late claims, self-approval,
// and GST input tax credit lost when a bill does not carry the company's GSTIN. Pure functions, no DOM.
import { parseAmount, parseDate, r2, cleanGstin } from './recon.js';
import { detectBy } from './cols.js';
import { BLOCKED } from './itccheck.js';

export const EXP_FIELDS = [['employee', 'Employee', true], ['grade', 'Grade / band'], ['date', 'Expense date', true], ['category', 'Category', true], ['amount', 'Amount', true],
  ['desc', 'Purpose / description'], ['billNo', 'Bill / receipt no.'], ['vendor', 'Vendor'], ['gstin', 'GSTIN on bill (ours)'], ['gst', 'GST on bill'], ['approver', 'Approver'], ['submitted', 'Submitted on'], ['city', 'City']];
const PATTERNS = {
  employee: [[/^(employee|employee name|name|emp name|claimant|staff|staff name)$/, 10], [/employee|claimant|staff/, 7]],
  grade: [[/^(grade|band|level|designation|cadre)$/, 10], [/grade|band|level/, 7]],
  date: [[/^(date|expense date|bill date|transaction date|date of expense)$/, 10], [/date/, 4]],
  category: [[/^(category|expense type|type|expense category|head|nature|expense head)$/, 10], [/category|type|head/, 6]],
  amount: [[/^(amount|claim amount|claimed|amount claimed|total|bill amount|value)$/, 10], [/amount|claim/, 6]],
  desc: [[/^(purpose|description|details|remarks|narration|particulars)$/, 9], [/purpose|descri|remark/, 6]],
  billNo: [[/^(bill no|receipt no|invoice no|bill number|receipt number|invoice number|ref no)$/, 10], [/(bill|receipt|invoice) ?(no|number)/, 8]],
  vendor: [[/^(vendor|merchant|supplier|hotel|airline|paid to)$/, 9], [/vendor|merchant|supplier/, 6]],
  gstin: [[/^(gstin|gstin on bill|company gstin on bill|our gstin|billed gstin|gst no)$/, 10], [/gstin|gst no/, 8]],
  gst: [[/^(gst|gst amount|tax|tax amount|gst on bill|cgst ?\+ ?sgst ?\+ ?igst)$/, 10], [/gst amount|tax amount/, 8]],
  approver: [[/^(approver|approved by|manager|approving manager|approval by)$/, 10], [/approv|manager/, 7]],
  submitted: [[/^(submitted|submitted on|submission date|claim date|date submitted|filed on)$/, 10], [/submi|claim date/, 8]],
  city: [[/^(city|location|place)$/, 9], [/city|location/, 6]],
};
export const detectExpenses = (rows) => detectBy(rows, EXP_FIELDS, PATTERNS, { employee: /approv|manager|vendor/, date: /submi|claim/, category: /grade/, gstin: /amount/ });

export function claimsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const employee = String(get(r, 'employee') ?? '').trim();
    const amount = parseAmount(get(r, 'amount'));
    if (!employee || !amount || /^(grand )?total\b/i.test(employee)) continue;
    out.push({ i: out.length, row: i + 1, employee, grade: String(get(r, 'grade') ?? '').trim(), date: parseDate(get(r, 'date')), category: String(get(r, 'category') ?? '').trim(),
      amount: r2(Math.abs(amount)), desc: String(get(r, 'desc') ?? '').trim(), billNo: String(get(r, 'billNo') ?? '').trim(), vendor: String(get(r, 'vendor') ?? '').trim(),
      gstin: cleanGstin(get(r, 'gstin')), gst: Math.abs(parseAmount(get(r, 'gst')) || 0), approver: String(get(r, 'approver') ?? '').trim(), submitted: parseDate(get(r, 'submitted')), city: String(get(r, 'city') ?? '').trim() });
  }
  return out;
}

/** Category families for limits and GST: matched on the category and description. */
export const CATS = [
  { key: 'hotel', label: 'Hotel stay', re: /\b(hotels?|lodg\w*|accommodation|stay|guest ?house)\b/i, gst: true },
  { key: 'meals', label: 'Meals and food', re: /\b(meals?|food|lunch|dinner|breakfast|restaurant|refreshments?|per diem|da|daily allowance)\b/i, gst: false },
  { key: 'air', label: 'Air and rail travel', re: /\b(air|air ?fare|air ?ticket|flights?|trains?|train ticket|rail|railway|irctc)\b/i, gst: true },
  { key: 'local', label: 'Local travel', re: /\b(cabs?|taxi|local( travel| conveyance)?|conveyance|uber|ola|auto|fuel|petrol|diesel|tolls?|parking|mileage)\b/i, gst: false },
  { key: 'phone', label: 'Phone and internet', re: /\b(phone|mobile|internet|broadband|data card|telephone)\b/i, gst: true },
  { key: 'client', label: 'Client entertainment and gifts', re: /entertain|\bclients?\b|\bgifts?\b|\bhampers?\b/i, gst: false },
  { key: 'other', label: 'Other', re: /./, gst: true },
];
export const catOf = (x) => CATS.find((c) => c.re.test(x.category || x.desc)) || CATS[CATS.length - 1];
export const DEFAULT_LIMITS = { hotel: 6000, meals: 1200, local: 1500, phone: 1500, client: 5000 };

/** "grade,category,limit" lines into { 'grade|category': limit }. */
export function parseOverrides(text) {
  const out = {};
  for (const line of String(text || '').split(/\n+/)) {
    const [g, c, l] = line.split(/[,;\t]/).map((s) => s && s.trim());
    if (g && c && +l) out[`${g.toLowerCase()}|${c.toLowerCase()}`] = +l;
  }
  return out;
}

export const EXP_CHECKS = {
  overLimit: { label: 'Over the daily limit for the category', tone: 'fail' },
  duplicate: { label: 'Possible duplicate claim', tone: 'fail' },
  selfApproved: { label: 'Approved by the claimant', tone: 'fail' },
  noBill: { label: 'No bill number above the bill limit', tone: 'warn' },
  late: { label: 'Submitted late', tone: 'warn' },
  weekend: { label: 'Expense on a Sunday', tone: 'info' },
  round: { label: 'Round amount', tone: 'info' },
  gstLost: { label: 'GST bill without our GSTIN (ITC lost)', tone: 'warn' },
};

/**
 * claims: claimsFromRows. opts: { limits (by category key), overrides (parseOverrides), billLimit, lateDays,
 * ourGstins (list), itcMin (count GST loss on bills from this amount) }.
 */
export function auditClaims(claims, { limits = DEFAULT_LIMITS, overrides = {}, billLimit = 500, lateDays = 60, ourGstins = [], itcMin = 0 } = {}) {
  const ours = new Set(ourGstins.map(cleanGstin).filter(Boolean));
  const flags = [];
  const flag = (check, x, extra = {}) => flags.push({ check, ...x, ...extra });
  const limitFor = (x, cat) => overrides[`${x.grade.toLowerCase()}|${cat.key}`] ?? overrides[`${x.grade.toLowerCase()}|${cat.label.toLowerCase()}`] ?? limits[cat.key];
  // Daily limits: sum per employee, day and category.
  const day = new Map();
  for (const x of claims) { const c = catOf(x); const k = `${x.employee}|${x.date}|${c.key}`; if (!day.has(k)) day.set(k, { c, xs: [] }); day.get(k).xs.push(x); }
  for (const { c, xs } of day.values()) {
    const lim = limitFor(xs[0], c);
    const sum = r2(xs.reduce((s, x) => s + x.amount, 0));
    if (lim && sum > lim) xs.forEach((x, k) => flag('overLimit', x, { limit: lim, excess: k === 0 ? r2(sum - lim) : 0, note: `${c.label}: ₹${sum.toLocaleString('en-IN')} on the day against ₹${lim.toLocaleString('en-IN')}` }));
  }
  // Duplicates: same employee, date, amount and category; or the same bill number twice.
  const seen = new Map(), bills = new Map();
  for (const x of claims) {
    const k = `${x.employee}|${x.date}|${x.amount}|${catOf(x).key}`;
    const twin = seen.get(k);
    if (twin) flag('duplicate', x, { note: `Same as row ${twin.row}` }); else seen.set(k, x);
    if (x.billNo) {
      const b = `${x.vendor.toLowerCase()}|${x.billNo.toLowerCase()}`;
      const prev = bills.get(b);
      if (!prev) bills.set(b, x);
      else if (!twin) flag('duplicate', x, { note: `Bill ${x.billNo} also on row ${prev.row}${prev.employee !== x.employee ? ` (${prev.employee})` : ''}` });
    }
    if (x.approver && x.approver.toLowerCase() === x.employee.toLowerCase()) flag('selfApproved', x);
    if (!x.billNo && x.amount >= billLimit) flag('noBill', x);
    if (x.submitted && x.date) { const late = Math.round((Date.parse(x.submitted) - Date.parse(x.date)) / 864e5); if (late > lateDays) flag('late', x, { note: `${late} days after the expense` }); }
    if (x.date && new Date(x.date + 'T00:00:00Z').getUTCDay() === 0) flag('weekend', x);
    if (x.amount >= 2000 && x.amount % 500 === 0) flag('round', x);
  }
  // GST: a bill with GST but without one of our GSTINs loses the credit; blocked categories never had it.
  let itcOk = 0, itcLost = 0, itcBlocked = 0;
  for (const x of claims) {
    if (!x.gst || x.amount < itcMin) continue;
    const blocked = BLOCKED.some((b) => b.sure && b.re.test(`${x.category} ${x.desc}`)) || !catOf(x).gst;
    if (blocked) { itcBlocked = r2(itcBlocked + x.gst); continue; }
    const ourBill = x.gstin && (ours.size ? ours.has(x.gstin) : true);
    if (ourBill) itcOk = r2(itcOk + x.gst); else { itcLost = r2(itcLost + x.gst); flag('gstLost', x, { note: `₹${x.gst.toLocaleString('en-IN')} GST${x.gstin ? ` billed to ${x.gstin}` : ' with no GSTIN on the bill'}` }); }
  }
  const counts = Object.fromEntries(Object.keys(EXP_CHECKS).map((k) => [k, flags.filter((f) => f.check === k).length]));
  const flaggedIds = new Set(flags.filter((f) => EXP_CHECKS[f.check].tone !== 'info').map((f) => f.i));
  const people = [...new Set(claims.map((x) => x.employee))].map((e) => {
    const xs = claims.filter((x) => x.employee === e);
    return { employee: e, grade: xs[0].grade, claims: xs.length, amount: r2(xs.reduce((s, x) => s + x.amount, 0)), flagged: xs.filter((x) => flaggedIds.has(x.i)).length,
      flaggedAmount: r2(xs.filter((x) => flaggedIds.has(x.i)).reduce((s, x) => s + x.amount, 0)) };
  }).sort((a, b) => b.flaggedAmount - a.flaggedAmount);
  const byCat = CATS.map((c) => ({ key: c.key, label: c.label, count: claims.filter((x) => catOf(x) === c).length, amount: r2(claims.filter((x) => catOf(x) === c).reduce((s, x) => s + x.amount, 0)) })).filter((c) => c.count);
  return { flags, counts, people, byCat, summary: { claims: claims.length, amount: r2(claims.reduce((s, x) => s + x.amount, 0)), flagged: flaggedIds.size,
    flaggedAmount: r2(claims.filter((x) => flaggedIds.has(x.i)).reduce((s, x) => s + x.amount, 0)), excess: r2(flags.filter((f) => f.check === 'overLimit').reduce((s, f) => s + (f.excess || 0), 0)),
    itcOk, itcLost, itcBlocked, employees: people.length } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function expenseSheets(res) {
  return [
    { name: 'Findings', rows: [['Check', 'Employee', 'Grade', 'Date', 'Category', 'Amount', 'Bill no.', 'Vendor', 'Approver', 'Note'],
      ...res.flags.map((f) => [EXP_CHECKS[f.check].label, f.employee, f.grade, d(f.date), f.category, f.amount, f.billNo, f.vendor, f.approver, f.note || ''])] },
    { name: 'By employee', rows: [['Employee', 'Grade', 'Claims', 'Amount', 'Flagged claims', 'Flagged amount'], ...res.people.map((p) => [p.employee, p.grade, p.claims, p.amount, p.flagged, p.flaggedAmount])] },
    { name: 'GST', rows: [['GST credit on bills with our GSTIN', res.summary.itcOk], ['GST lost: bills without our GSTIN', res.summary.itcLost], ['GST on blocked categories (food, entertainment and the like)', res.summary.itcBlocked],
      [], ['Ask hotels and airlines to bill the company GSTIN of the State where the service is received; the credit then shows in GSTR-2B. Not advice.']] },
  ];
}
