// Vendor master audit: duplicate vendors (same PAN, GSTIN, bank account, phone or email, or near-identical names),
// vendors paid into an employee's bank account, GSTINs that fail the check digit or do not carry the vendor's PAN,
// missing PAN (higher TDS under section 206AA), bad IFSC codes and MSME vendors without an Udyam number. Pure, no DOM.
import { cleanGstin, validateGstin } from './recon.js';
import { detectBy } from './cols.js';
import { nameScore, normName } from './tds26as.js';

export const VM_FIELDS = [['code', 'Vendor code'], ['name', 'Vendor name', true], ['pan', 'PAN'], ['gstin', 'GSTIN'], ['account', 'Bank account no.'], ['ifsc', 'IFSC'], ['phone', 'Phone'], ['email', 'Email'],
  ['msme', 'MSME (Y/N or type)'], ['udyam', 'Udyam number'], ['created', 'Created on'], ['createdBy', 'Created by']];
export const EMP_FIELDS = [['name', 'Employee name', true], ['code', 'Employee code'], ['pan', 'PAN'], ['account', 'Bank account no.'], ['phone', 'Phone']];
const PATTERNS = {
  code: [[/^(vendor code|code|vendor id|supplier code|party code|vendor no|employee code|emp code|employee id|emp id)$/, 10], [/code|\bid\b/, 5]],
  name: [[/^(vendor name|name|supplier name|party name|vendor|supplier|employee name|emp name|employee)$/, 10], [/name/, 6]],
  pan: [[/^(pan|pan no|pan number)$/, 10], [/\bpan\b/, 8]],
  gstin: [[/^(gstin|gst no|gstin uin|gst number|gstin no)$/, 10], [/gstin|gst no/, 8]],
  account: [[/^(account|bank account|account no|account number|bank account no|bank account number|a c no|ac no)$/, 10], [/account|a c no|ac no/, 7]],
  ifsc: [[/^(ifsc|ifsc code|ifsc no)$/, 10], [/ifsc/, 9]],
  phone: [[/^(phone|mobile|phone no|mobile no|contact no|contact number|telephone)$/, 10], [/phone|mobile|contact/, 6]],
  email: [[/^(email|e mail|email id|mail id|email address)$/, 10], [/mail/, 7]],
  msme: [[/^(msme|msme type|msme status|msme y n|enterprise type|micro small)$/, 10], [/msme|micro/, 7]],
  udyam: [[/^(udyam|udyam no|udyam number|udyam registration|udyam registration number|uam no)$/, 10], [/udyam|uam/, 9]],
  created: [[/^(created on|created date|creation date|date created|added on)$/, 10], [/created|creation/, 7]],
  createdBy: [[/^(created by|added by|maker|entered by)$/, 10], [/created by|maker/, 8]],
};
const EX = { code: /name|account|ifsc|udyam/, name: /code|bank/, account: /name|ifsc|type/, msme: /udyam|uam/, created: /by/ };
export const detectVendors = (rows) => detectBy(rows, VM_FIELDS, PATTERNS, EX);
export const detectEmployees = (rows) => detectBy(rows, EMP_FIELDS, PATTERNS, EX);

const clean = (v) => String(v ?? '').trim();
const acc = (v) => clean(v).replace(/[^0-9A-Za-z]/g, '').replace(/^0+/, '').toUpperCase();
const phone = (v) => { const d = clean(v).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
export function partiesFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = clean(get(r, 'name'));
    if (!name || /^(grand )?total\b/i.test(name)) continue;
    out.push({ i: out.length, row: i + 1, code: clean(get(r, 'code')), name, pan: clean(get(r, 'pan')).toUpperCase().replace(/\s/g, ''), gstin: cleanGstin(get(r, 'gstin')), account: acc(get(r, 'account')),
      ifsc: clean(get(r, 'ifsc')).toUpperCase().replace(/\s/g, ''), phone: phone(get(r, 'phone')), email: clean(get(r, 'email')).toLowerCase(), msme: clean(get(r, 'msme')), udyam: clean(get(r, 'udyam')).toUpperCase(),
      created: clean(get(r, 'created')), createdBy: clean(get(r, 'createdBy')) });
  }
  return out;
}

export const VM_CHECKS = {
  employeeBank: { label: 'Bank account of an employee', tone: 'fail' },
  sameBank: { label: 'Bank account shared with another vendor', tone: 'fail' },
  sameGstin: { label: 'GSTIN on another vendor code', tone: 'fail' },
  badGstin: { label: 'GSTIN fails the format or check digit', tone: 'fail' },
  panMismatch: { label: 'GSTIN does not carry the vendor PAN', tone: 'fail' },
  samePan: { label: 'PAN on another vendor code', tone: 'warn' },
  similarName: { label: 'Name nearly the same as another vendor', tone: 'warn' },
  noPan: { label: 'No valid PAN (TDS at 20% under 206AA)', tone: 'warn' },
  badIfsc: { label: 'IFSC not in the 11-character format', tone: 'warn' },
  msmeNoUdyam: { label: 'MSME without a valid Udyam number', tone: 'warn' },
  sameContact: { label: 'Phone or email shared with another vendor', tone: 'info' },
  noBank: { label: 'No bank details', tone: 'info' },
};
export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const UDYAM_RE = /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/;

const groups = (xs, f) => { const m = new Map(); for (const x of xs) { const k = f(x); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return [...m.values()].filter((g) => g.length > 1); };
// Registrations of one legal entity (one valid PAN) may share a bank account, phone or email.
const oneEntity = (g) => PAN_RE.test(g[0].pan) && g.every((x) => x.pan === g[0].pan);
const who = (x) => `${x.code ? `${x.code} ` : ''}${x.name}`;

/** opts: { employees: [...], nameMin (0..1) }. */
export function auditVendors(vendors, { employees = [], nameMin = 0.85 } = {}) {
  const found = [];
  const add = (check, x, note = '') => found.push({ check, ...x, note });
  const others = (g, x) => g.filter((y) => y !== x).map(who).slice(0, 3).join('; ');
  for (const g of groups(vendors, (x) => (x.account ? `${x.account}|${x.ifsc.slice(0, 4)}` : ''))) if (!oneEntity(g)) for (const x of g) add('sameBank', x, `Also: ${others(g, x)}`);
  for (const g of groups(vendors, (x) => x.gstin)) for (const x of g) add('sameGstin', x, `Also: ${others(g, x)}`);
  for (const g of groups(vendors, (x) => (PAN_RE.test(x.pan) ? x.pan : ''))) {
    const gst = new Set(g.map((x) => x.gstin).filter(Boolean));
    if (gst.size === g.length && g.every((x) => x.gstin)) continue; // one PAN, several State registrations: normal
    for (const x of g) add('samePan', x, `Also: ${others(g, x)}`);
  }
  for (const g of groups(vendors, (x) => x.phone)) if (!oneEntity(g)) for (const x of g) add('sameContact', x, `Phone also on: ${others(g, x)}`);
  for (const g of groups(vendors, (x) => x.email)) if (!oneEntity(g)) for (const x of g) add('sameContact', x, `Email also on: ${others(g, x)}`);
  // Similar names: compare within blocks of the same first three letters of the normalised name.
  const blocks = new Map();
  for (const x of vendors) { const k = normName(x.name).replace(/ /g, '').slice(0, 3); if (!k) continue; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(x); }
  const pairSeen = new Set();
  for (const b of blocks.values()) for (let a = 0; a < b.length; a++) for (let c = a + 1; c < b.length; c++) {
    const x = b[a], y = b[c];
    if ((x.pan && x.pan === y.pan) || (x.gstin && x.gstin === y.gstin)) continue; // already reported by PAN or GSTIN
    if (nameScore(x.name, y.name) >= nameMin && !pairSeen.has(`${x.i}|${y.i}`)) { pairSeen.add(`${x.i}|${y.i}`); add('similarName', x, `Like ${who(y)}`); add('similarName', y, `Like ${who(x)}`); }
  }
  const emp = new Map(employees.filter((e) => e.account).map((e) => [e.account, e]));
  const empPan = new Map(employees.filter((e) => PAN_RE.test(e.pan)).map((e) => [e.pan, e]));
  for (const x of vendors) {
    if (x.account && emp.has(x.account)) add('employeeBank', x, `Employee ${emp.get(x.account).name}`);
    else if (x.pan && empPan.has(x.pan)) add('employeeBank', x, `PAN of employee ${empPan.get(x.pan).name}`);
    if (x.gstin) { const v = validateGstin(x.gstin); if (!v.ok) add('badGstin', x, v.reason || ''); else if (PAN_RE.test(x.pan) && x.gstin.slice(2, 12) !== x.pan) add('panMismatch', x, `GSTIN PAN ${x.gstin.slice(2, 12)}`); }
    if (!PAN_RE.test(x.pan)) add('noPan', x, x.pan ? `"${x.pan}" is not a PAN` : '');
    if (x.account && !IFSC_RE.test(x.ifsc)) add('badIfsc', x, x.ifsc || 'blank');
    if (!x.account) add('noBank', x);
    if (/^(y|yes|micro|small|medium|msme)/i.test(x.msme) && !UDYAM_RE.test(x.udyam)) add('msmeNoUdyam', x, x.udyam || 'blank');
  }
  const order = Object.keys(VM_CHECKS);
  found.sort((a, b) => order.indexOf(a.check) - order.indexOf(b.check) || a.i - b.i);
  const counts = Object.fromEntries(order.map((c) => [c, found.filter((f) => f.check === c).length]));
  const serious = new Set(found.filter((f) => VM_CHECKS[f.check].tone === 'fail').map((f) => f.i));
  return { found, counts, summary: { vendors: vendors.length, flagged: new Set(found.filter((f) => VM_CHECKS[f.check].tone !== 'info').map((f) => f.i)).size, serious: serious.size,
    msme: vendors.filter((x) => /^(y|yes|micro|small|medium|msme)/i.test(x.msme)).length, employees: employees.length } };
}

export function vendorSheets(res) {
  return [{ name: 'Findings', rows: [['Check', 'Vendor code', 'Name', 'PAN', 'GSTIN', 'Bank account', 'IFSC', 'MSME', 'Udyam', 'Note'], ...res.found.map((f) => [VM_CHECKS[f.check].label, f.code, f.name, f.pan, f.gstin, f.account, f.ifsc, f.msme, f.udyam, f.note])] }];
}
