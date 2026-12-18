// Purchase register checks: input tax credit that section 17(5) of the CGST Act blocks, and purchases on which
// the buyer pays GST under reverse charge (section 9(3)/(4) and the RCM notifications; import of services under
// section 5(3) of the IGST Act). Pure functions, no DOM.
//
// Matching is by words in the description, ledger or item and by HSN/SAC, so every hit is a pointer for review,
// not a ruling: the same word can mean an allowed purchase (food bought by a caterer, cars bought by a dealer).
// Rates and lists are the long-standing ones: check the current notifications for your period.
import { parseAmount, parseDate, r2, cleanGstin } from './recon.js';
import { detectBy } from './cols.js';

export const ITC_FIELDS = [['supplier', 'Supplier', true], ['gstin', 'Supplier GSTIN'], ['inv', 'Invoice no.'], ['date', 'Date'], ['desc', 'Description / ledger / item', true],
  ['hsn', 'HSN / SAC'], ['taxable', 'Taxable value', true], ['igst', 'IGST'], ['cgst', 'CGST'], ['sgst', 'SGST / UTGST'], ['cess', 'Cess'], ['rate', 'GST rate %'], ['rc', 'Reverse charge (Y/N)']];
const PATTERNS = {
  supplier: [[/^(supplier|supplier name|vendor|vendor name|party|party name|name of supplier|trade name|particulars)$/, 10], [/supplier|vendor|party/, 6]],
  gstin: [[/^(gstin|supplier gstin|gstin of supplier|gst no|gstin\/uin|vendor gstin|gst number)$/, 10], [/gstin|gst no/, 8]],
  inv: [[/^(invoice no|invoice number|inv no|bill no|supplier invoice no|document no|voucher no|vch no)$/, 10], [/(invoice|bill|doc|voucher).*(no|number)/, 8]],
  date: [[/^(invoice date|date|bill date|document date|voucher date)$/, 10], [/date/, 5]],
  desc: [[/^(description|item|item name|stock item|ledger|expense head|expense|purchase ledger|account|particulars|narration|nature of expense|goods ?\/ ?services|product)$/, 9], [/descri|item|ledger|expense|narration|product|service/, 6]],
  hsn: [[/^(hsn|sac|hsn ?\/ ?sac|hsn code|sac code)$/, 10], [/hsn|sac/, 8]],
  taxable: [[/^(taxable value|taxable amount|assessable value|value|basic amount|amount before tax|taxable)$/, 10], [/taxable|assessable/, 8], [/^amount$/, 5]],
  igst: [[/^(igst|integrated tax|igst amount)$/, 10], [/igst|integrated/, 8]],
  cgst: [[/^(cgst|central tax|cgst amount)$/, 10], [/cgst|central/, 8]],
  sgst: [[/^(sgst|utgst|sgst ?\/ ?utgst|state tax|state ?\/ ?ut tax|sgst amount)$/, 10], [/sgst|utgst|state tax/, 8]],
  cess: [[/^(cess|cess amount)$/, 10], [/cess/, 7]],
  rate: [[/^(rate|gst rate|tax rate|gst %|rate %|gst rate %)$/, 9], [/rate/, 5]],
  rc: [[/^(reverse charge|rcm|rc|reverse charge y ?\/ ?n|supply attract reverse charge)$/, 10], [/reverse|rcm/, 8]],
};
export const detectItc = (rows) => detectBy(rows, ITC_FIELDS, PATTERNS, { supplier: /gstin|date|amount|value|tax/, desc: /date|gstin|no\b|amount|value/ });

export function itcRowsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const supplier = String(get(r, 'supplier') ?? '').trim();
    const desc = String(get(r, 'desc') ?? '').trim();
    if ((!supplier && !desc) || /^(grand )?total\b/i.test(supplier)) continue;
    const taxable = parseAmount(get(r, 'taxable'));
    if (taxable === null || taxable === undefined || !Math.abs(taxable)) continue;
    const t = { igst: Math.abs(parseAmount(get(r, 'igst')) || 0), cgst: Math.abs(parseAmount(get(r, 'cgst')) || 0), sgst: Math.abs(parseAmount(get(r, 'sgst')) || 0), cess: Math.abs(parseAmount(get(r, 'cess')) || 0) };
    const rate = parseAmount(String(get(r, 'rate') ?? '').replace('%', ''));
    out.push({ row: i + 1, supplier, gstin: cleanGstin(get(r, 'gstin')), inv: String(get(r, 'inv') ?? '').trim(), date: parseDate(get(r, 'date')), desc, hsn: String(get(r, 'hsn') ?? '').replace(/\D/g, ''),
      taxable: r2(taxable), ...t, tax: r2(t.igst + t.cgst + t.sgst + t.cess), rate: rate === null || rate === undefined ? null : +rate, rc: /^(y|yes|true|1)$/i.test(String(get(r, 'rc') ?? '').trim()) });
  }
  return out;
}

// Blocked credits, section 17(5). sure: true = blocked unless an exception applies; false = depends on facts.
export const BLOCKED = [
  { key: 'food', label: 'Food, beverages and catering', law: '17(5)(b)(i)', re: /\b(food|meals?|lunch|dinner|breakfast|restaurant|canteen|catering|caterers?|refreshments?|snacks?|beverages?|pantry|sweets|tiffin|buffet)\b/i, hsn: /^99633/, sure: true,
    note: 'Blocked unless you supply food yourself, or a law obliges you to provide it to staff (a factory canteen, for example).' },
  { key: 'beauty', label: 'Beauty, health and cosmetic services', law: '17(5)(b)(i)', re: /\b(beauty|salon|spa|parlou?r|cosmetic|plastic surgery|health ?check|medical (services?|check|expenses)|hospital|clinic)\b/i, hsn: /^99972|^99931/, sure: true,
    note: 'Blocked unless used to supply the same services.' },
  { key: 'insurance', label: 'Life and health insurance', law: '17(5)(b)(i)', re: /\b(life insurance|health insurance|mediclaim|medical insurance|group (health|medical|life|term|mediclaim)|gmc policy|term insurance|gpa policy)\b/i, sure: true,
    note: 'Blocked unless a law obliges you to provide it to employees, or you supply insurance yourself.' },
  { key: 'car', label: 'Motor cars (up to 13 seats)', law: '17(5)(a)', re: /\b(motor ?car|car purchase|purchase of (car|vehicle)|new car|sedan|suv|hatchback)\b/i, hsn: /^8703/, sure: true,
    note: 'Blocked unless you deal in vehicles, carry passengers for hire or run a driving school.' },
  { key: 'carRunning', label: 'Repair, servicing and insurance of those cars', law: '17(5)(ab)', re: /\b((car|vehicle|motor) (repairs?|servic(e|ing)|maintenance|insurance)|motor insurance|car wash)\b/i, sure: false,
    note: 'Blocked for cars whose own credit is blocked; allowed for goods carriages and vehicles used to carry passengers for hire.' },
  { key: 'carHire', label: 'Hiring or renting of cars', law: '17(5)(b)(i)', re: /\b(car hire|car rental|cab hire|cabs?|taxi|rent a cab|vehicle hire|chauffeur|radio cab|ola|uber)\b/i, hsn: /^99660|^996601|^99641/, sure: false,
    note: 'Blocked unless you provide the same service or a law obliges you to provide transport to staff.' },
  { key: 'club', label: 'Club, gym and fitness memberships', law: '17(5)(b)(ii)', re: /\b(club( membership| fees?| subscription)?|gymnasium|gym|fitness( centre| center)?|health club|golf)\b/i, sure: true,
    note: 'Blocked. Trade and professional association fees are not covered by this item.' },
  { key: 'holiday', label: 'Holiday travel for employees', law: '17(5)(b)(iii)', re: /\b(ltc|leave travel|holiday|vacation|tour package|family trip|offsite trip)\b/i, sure: true,
    note: 'Travel benefits extended to employees on vacation are blocked.' },
  { key: 'building', label: 'Construction of buildings and civil works', law: '17(5)(c), (d)', re: /\b(construction|civil works?|building works?|works contract|cement|tmt|bricks?|sand|aggregates?|tiles|flooring|false ceiling|interior works?|renovation|compound wall|shed construction)\b/i, hsn: /^9954/, except: /\b(repairs?|maintenance|servicing|annual maintenance|amc)\b/i, sure: false,
    note: 'Blocked when it builds, extends or renovates immovable property (other than plant and machinery) on your own account and is capitalised. Repairs charged to profit and loss are allowed.' },
  { key: 'csr', label: 'CSR spending', law: '17(5)(fa)', re: /\b(csr|corporate social responsibility)\b/i, sure: true, note: 'Goods and services used for CSR obligations are blocked.' },
  { key: 'gifts', label: 'Gifts and free samples', law: '17(5)(h)', re: /\b(gifts?|diwali|festival|hampers?|free samples?|giveaways?|mementos?)\b/i, sure: true, note: 'Goods given away as gifts or free samples are blocked.' },
  { key: 'personal', label: 'Personal use', law: '17(5)(g)', re: /\b(personal|director'?s? (residence|house|home)|owner'?s? (residence|house|home))\b/i, sure: true, note: 'Goods or services for personal consumption are blocked.' },
];

// Reverse charge. body: true means RCM applies only when the supplier is not a body corporate.
export const RCM = [
  { key: 'gta', label: 'Goods transport agency (GTA)', re: /\b(gta|goods transport|transport(ation)? charges|freight|lorry|truck (hire|freight)|cartage|carriage (inwards?|outwards?)|transporters?)\b/i, hsn: /^99654|^996791/, rate: 5,
    note: 'Reverse charge at 5% unless the GTA has opted to charge GST itself under forward charge. A courier is not a GTA.' },
  { key: 'legal', label: 'Legal services by an advocate or firm of advocates', re: /\b(legal|advocates?|lawyers?|law firm|counsel|solicitors?|attorneys?|legal fees?)\b/i, hsn: /^9982/, rate: 18,
    note: 'Reverse charge for a business entity. An advocate should not charge GST on the bill.' },
  { key: 'security', label: 'Security services', re: /\b(security (services?|guards?|agency|charges|personnel)|watch ?(and|&) ?ward|guards?)\b/i, hsn: /^998525/, rate: 18, body: true,
    note: 'Reverse charge when the supplier is not a body corporate and you are registered.' },
  { key: 'director', label: "Directors' sitting fees and commission", re: /\b(sitting fees?|director'?s? (fees?|commission)|independent director)\b/i, rate: 18,
    note: 'Reverse charge on services by a director to the company (not salary under employment).' },
  { key: 'sponsorship', label: 'Sponsorship', re: /\bsponsor(ship)?\b/i, hsn: /^998397/, rate: 18, body: true,
    note: 'Reverse charge for a body corporate or firm receiving it from a person other than a body corporate (sponsorship by a body corporate moved to forward charge from 16 January 2025).' },
  { key: 'rentRes', label: 'Renting of a residential dwelling', re: /\b((residential|flat|house|guest ?house|accommodation) (rent|lease)|(rent|lease) (of|for) (residential|flat|house|guest ?house))\b/i, rate: 18, unreg: true,
    note: 'Reverse charge when an unregistered landlord lets a residential dwelling to a registered person.' },
  { key: 'rentCom', label: 'Renting of commercial property by an unregistered landlord', re: /\b(rent|rental|lease rent|leave and licen[cs]e|office rent|shop rent|godown rent|warehouse rent)\b/i, hsn: /^99721/, rate: 18, unreg: true,
    note: 'Reverse charge from 10 October 2024 when an unregistered person lets commercial property to a registered person (not under composition).' },
  { key: 'scrap', label: 'Metal scrap from an unregistered supplier', re: /\bscrap\b/i, hsn: /^7[2-9]|^8[01]/, rate: 18, unreg: true, note: 'Reverse charge from 10 October 2024 on metal scrap bought from an unregistered person.' },
  { key: 'import', label: 'Import of services', re: /\b(import of services?|overseas (services?|vendor)|foreign (services?|vendor)|imported services?)\b/i, rate: 18, foreign: true,
    note: 'IGST under reverse charge on services from a supplier outside India (section 5(3) of the IGST Act).' },
];
const BODY_CORP = /\b(pvt\.?|private|ltd\.?|limited|llp|corporation|co-?operative society)\b/i;
const FOREIGN = /\b(inc\.?|llc|gmbh|pte\.? ?ltd|b\.? ?v\.?|s\.? ?a\.? ?r\.? ?l|plc|ag)\b|\((usa|uk|singapore|ireland|germany|netherlands)\)/i;

const hit = (rule, x) => !(rule.except && rule.except.test(x.desc)) && (rule.re.test(`${x.desc} ${x.supplier}`) || (rule.hsn && x.hsn && rule.hsn.test(x.hsn)));

/** ourGstin decides CGST+SGST vs IGST for reverse-charge tax. Returns flagged rows, totals by category and a summary. */
export function checkItc(rows, { ourGstin = '' } = {}) {
  const ourState = cleanGstin(ourGstin).slice(0, 2);
  const blocked = [], rcm = [];
  for (const x of rows) {
    const b = BLOCKED.find((r) => hit(r, x));
    if (b && x.tax > 0) blocked.push({ ...x, cat: b.key, label: b.label, law: b.law, sure: b.sure, note: b.note, itc: x.tax });
    const r = RCM.find((rule) => (rule.key === 'rentCom' ? hit(rule, x) && !RCM.find((q) => q.key === 'rentRes' && hit(q, x)) : hit(rule, x)));
    if (!r) continue;
    const unreg = !x.gstin;
    const foreign = !x.gstin && FOREIGN.test(x.supplier);
    if (r.unreg && !unreg) continue;
    if (r.body && BODY_CORP.test(x.supplier)) continue;
    if (r.key === 'import' && x.gstin) continue;
    const imp = r.key === 'import' || foreign;
    const rate = x.rc && x.rate ? x.rate : r.rate;
    const due = r2(x.taxable * rate / 100);
    let status;
    if (x.rc) status = 'booked';
    else if (x.tax > 0 && r.key === 'gta') status = 'forward';
    else if (x.tax > 0) status = 'charged';
    else status = 'due';
    const igst = imp || (x.gstin && ourState && x.gstin.slice(0, 2) !== ourState);
    rcm.push({ ...x, cat: imp && r.key !== 'import' ? 'import' : r.key, label: imp && r.key !== 'import' ? RCM.find((q) => q.key === 'import').label : r.label, note: r.note, rateUsed: rate, due: status === 'forward' ? 0 : due,
      split: igst ? { igst: due, cgst: 0, sgst: 0 } : { igst: 0, cgst: r2(due / 2), sgst: r2(due - r2(due / 2)) }, status, selfInvoice: unreg && status !== 'forward' && status !== 'charged' });
  }
  const sum = (xs, k) => r2(xs.reduce((s, x) => s + (x[k] || 0), 0));
  const byCat = (xs, list, k) => list.map((c) => ({ key: c.key, label: c.label, law: c.law || '', count: xs.filter((x) => x.cat === c.key).length, amount: sum(xs.filter((x) => x.cat === c.key), k) })).filter((c) => c.count);
  const open = rcm.filter((x) => x.status === 'due');
  return { blocked, rcm, blockedBy: byCat(blocked, BLOCKED, 'itc'), rcmBy: byCat(rcm, RCM, 'due'),
    summary: { rows: rows.length, itcClaimed: sum(rows, 'tax'), blockedSure: sum(blocked.filter((x) => x.sure), 'itc'), blockedCheck: sum(blocked.filter((x) => !x.sure), 'itc'), blockedRows: blocked.length,
      rcmDue: sum(open, 'due'), rcmRows: open.length, rcmBooked: sum(rcm.filter((x) => x.status === 'booked'), 'due'), charged: rcm.filter((x) => x.status === 'charged').length,
      selfInvoices: rcm.filter((x) => x.selfInvoice && x.status === 'due').length } };
}

export const RCM_STATUS = { due: 'Pay under RCM', booked: 'RCM already booked', charged: 'Supplier charged GST: check', forward: 'GTA charged GST (forward charge)' };
const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function itcSheets(res) {
  return [
    { name: 'Blocked ITC', rows: [['Supplier', 'GSTIN', 'Invoice', 'Date', 'Description', 'HSN/SAC', 'Taxable', 'GST', 'Category', 'Section', 'Likely blocked', 'Note'],
      ...res.blocked.map((x) => [x.supplier, x.gstin, x.inv, d(x.date), x.desc, x.hsn, x.taxable, x.itc, x.label, x.law, x.sure ? 'Yes' : 'Check', x.note])] },
    { name: 'Reverse charge', rows: [['Supplier', 'GSTIN', 'Invoice', 'Date', 'Description', 'Taxable', 'GST on bill', 'Category', 'Status', 'Rate %', 'RCM tax', 'IGST', 'CGST', 'SGST', 'Self-invoice needed', 'Note'],
      ...res.rcm.map((x) => [x.supplier, x.gstin, x.inv, d(x.date), x.desc, x.taxable, x.tax, x.label, RCM_STATUS[x.status], x.rateUsed, x.due, x.split.igst, x.split.cgst, x.split.sgst, x.selfInvoice ? 'Yes' : '', x.note])] },
    { name: 'Notes', rows: [['Hits are found by words and HSN/SAC: review each one. Rates and lists are the long-standing ones; check the current notifications.'],
      ['Reverse-charge tax is paid in cash in GSTR-3B (table 3.1(d)) and its credit claimed in table 4A(3), unless the purchase is itself blocked. A self-invoice is needed for purchases from unregistered suppliers.'],
      ['An aid, not legal advice.']] },
  ];
}
