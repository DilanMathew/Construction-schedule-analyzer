// Input Service Distributor (ISD): distribution of input-service credit to a company's other registrations
// (distinct persons under the same PAN). Section 20 of the CGST Act and rule 39 of the CGST Rules; ISD
// registration is compulsory for this from 1 April 2025. Pure functions, no DOM.
//
// Rules applied:
//  - credit attributable to one recipient goes to that recipient only;
//  - credit attributable to several (or all) recipients is split pro rata on each recipient's turnover in its
//    State during the relevant period (the previous financial year, or the last quarter with figures), among the
//    recipients it is attributable to that are operational in the current year;
//  - IGST credit goes out as IGST; CGST and SGST credit goes as CGST and SGST to a recipient in the ISD's own
//    State and as IGST to a recipient in another State; cess goes as cess;
//  - a credit note reduces the credit in the same proportion as the original distribution;
//  - credit that is blocked (section 17(5)) is distributed separately, as ineligible;
//  - credit is distributed in the month it is received, on an ISD invoice, and reported in GSTR-6.
import { parseAmount, parseDate, r2, cleanGstin, STATES } from './recon.js';
import { detectBy } from './cols.js';
import { nameScore } from './tds26as.js';

const HEADS = ['igst', 'cgst', 'sgst', 'cess'];
const zero = () => ({ igst: 0, cgst: 0, sgst: 0, cess: 0 });
const total = (t) => r2(t.igst + t.cgst + t.sgst + t.cess);

export const ISD_FIELDS = [['supplier', 'Supplier', true], ['inv', 'Invoice no.'], ['date', 'Invoice date'], ['desc', 'Service / description'],
  ['igst', 'IGST'], ['cgst', 'CGST'], ['sgst', 'SGST / UTGST'], ['cess', 'Cess'], ['to', 'For (recipient GSTINs, states or "all")'], ['kind', 'Document type'], ['ineligible', 'Ineligible (17(5))']];
const PATTERNS = {
  supplier: [[/^(supplier|supplier name|vendor|vendor name|party|party name|name of supplier|trade name)$/, 10], [/supplier|vendor|party/, 6]],
  inv: [[/^(invoice no|invoice number|inv no|bill no|document no|doc no|invoice)$/, 10], [/(invoice|bill|doc).*(no|number)/, 8]],
  date: [[/^(invoice date|date|bill date|document date|doc date)$/, 10], [/date/, 5]],
  desc: [[/^(service|description|nature of service|particulars|expense|expense head|ledger|narration)$/, 9], [/service|description|particular|expense/, 6]],
  igst: [[/^(igst|integrated tax|igst amount)$/, 10], [/igst|integrated/, 8]],
  cgst: [[/^(cgst|central tax|cgst amount)$/, 10], [/cgst|central/, 8]],
  sgst: [[/^(sgst|utgst|sgst ?\/ ?utgst|state tax|state ?\/ ?ut tax|sgst amount)$/, 10], [/sgst|utgst|state/, 8]],
  cess: [[/^(cess|cess amount)$/, 10], [/cess/, 7]],
  to: [[/^(for|recipients?|attributable to|allocate to|units?|branches|locations?|distribute to|for units?)$/, 10], [/recipient|attribut|allocat|branch|unit|location/, 7]],
  kind: [[/^(document type|doc type|type|invoice type)$/, 9], [/type/, 4]],
  ineligible: [[/^(ineligible|blocked|17 ?5|itc ineligible|blocked credit)$/, 9], [/ineligible|blocked/, 8]],
};
export const detectIsd = (rows) => {
  const det = detectBy(rows, ISD_FIELDS, PATTERNS, { supplier: /gstin|date|igst|cgst|sgst|cess/, desc: /date|no\b/ });
  const has = HEADS.some((h) => h in det.map);
  return { ...det, ok: det.ok && has, missing: has ? det.missing : [...det.missing, 'igst'] };
};

/** Invoice rows into { supplier, inv, date, desc, igst, cgst, sgst, cess, to, sign, ineligible, row }. */
export function isdInvoicesFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const supplier = String(get(r, 'supplier') ?? '').trim();
    if (!supplier || /^(grand )?total\b/i.test(supplier)) continue;
    const t = Object.fromEntries(HEADS.map((h) => [h, Math.abs(parseAmount(get(r, h)) || 0)]));
    if (!total(t)) continue;
    const kind = String(get(r, 'kind') ?? '');
    out.push({ row: i + 1, supplier, inv: String(get(r, 'inv') ?? '').trim(), date: parseDate(get(r, 'date')), desc: String(get(r, 'desc') ?? '').trim(),
      ...t, to: String(get(r, 'to') ?? '').trim() || 'all', sign: /credit|^cn$|^c$/i.test(kind) ? -1 : 1, ineligible: /^(y|yes|true|1|blocked|ineligible)$/i.test(String(get(r, 'ineligible') ?? '').trim()) });
  }
  return out;
}

/** Recipients typed or read: [{ gstin, name, turnover, operational }]. Returns the ones that are valid, with states. */
export function cleanRecipients(list) {
  return list.map((x) => ({ gstin: cleanGstin(x.gstin), name: String(x.name ?? '').trim(), turnover: Math.max(0, +parseAmount(x.turnover) || 0), operational: x.operational !== false }))
    .filter((x) => x.gstin.length === 15).map((x) => ({ ...x, state: x.gstin.slice(0, 2), stateName: STATES[x.gstin.slice(0, 2)] || x.gstin.slice(0, 2) }));
}

/** Which recipients an invoice is for: "all", GSTINs, state codes or names, separated by ; , / or |. */
export function targetsOf(to, recipients) {
  const s = String(to ?? '').trim();
  if (!s || /^(all|common|all units|all branches|everyone)$/i.test(s)) return { list: recipients, unknown: [] };
  const list = new Set(), unknown = [];
  for (const raw of s.split(/[;,|/]+/).map((x) => x.trim()).filter(Boolean)) {
    const g = cleanGstin(raw);
    let hit = recipients.filter((x) => x.gstin === g);
    if (!hit.length && /^\d{2}$/.test(raw)) hit = recipients.filter((x) => x.state === raw);
    if (!hit.length) hit = recipients.filter((x) => (x.stateName || '').toLowerCase() === raw.toLowerCase());
    if (!hit.length) {
      let best = null, sc = 0;
      for (const x of recipients) { const v = nameScore(raw, x.name); if (v > sc) { sc = v; best = x; } }
      if (best && sc >= 0.6) hit = [best];
    }
    if (hit.length) hit.forEach((x) => list.add(x)); else unknown.push(raw);
  }
  return { list: [...list], unknown };
}

/** Split amount among shares (weights), in paise, so the parts add up exactly. */
function split(amount, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) return weights.map(() => 0);
  const paise = Math.round(amount * 100);
  const raw = weights.map((w) => (paise * w) / sum);
  const out = raw.map(Math.floor);
  let left = paise - out.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
  return out.map((p) => p / 100);
}

/**
 * isdGstin: the ISD's GSTIN (its State decides CGST/SGST vs IGST). recipients: cleanRecipients(...).
 * invoices: isdInvoicesFromRows(...). Returns per-invoice allocations, per-recipient totals by head (eligible and
 * ineligible), and checks.
 */
export function distributeIsd(isdGstin, recipients, invoices) {
  const isdState = cleanGstin(isdGstin).slice(0, 2);
  const warnings = [];
  const per = new Map(recipients.map((x) => [x.gstin, { ...x, eligible: zero(), ineligible: zero(), docs: 0 }]));
  const lines = [], unallocated = [];
  const inAvail = zero(), outGiven = zero();
  for (const inv of invoices) {
    const { list, unknown } = targetsOf(inv.to, recipients);
    if (unknown.length) warnings.push(`Row ${inv.row} (${inv.supplier}): "${unknown.join(', ')}" is not one of the recipients.`);
    const live = list.filter((x) => x.operational);
    const weights = live.length === 1 ? [1] : live.map((x) => x.turnover);
    for (const h of HEADS) inAvail[h] = r2(inAvail[h] + inv.sign * inv[h]);
    if (!live.length || !weights.some((w) => w > 0)) {
      unallocated.push({ ...inv, why: !live.length ? 'no operational recipient matches "For"' : 'the recipients have no turnover for the relevant period' });
      continue;
    }
    const parts = HEADS.map((h) => split(inv[h], weights));
    const share = live.map((x, i) => {
      const got = zero();
      // IGST stays IGST; CGST and SGST stay as they are within the ISD's State and become IGST elsewhere.
      got.igst += parts[0][i];
      if (x.state === isdState) { got.cgst += parts[1][i]; got.sgst += parts[2][i]; } else got.igst += parts[1][i] + parts[2][i];
      got.cess += parts[3][i];
      for (const h of HEADS) got[h] = r2(inv.sign * got[h]);
      return { gstin: x.gstin, name: x.name, ratio: weights.length === 1 ? 1 : x.turnover / weights.reduce((a, b) => a + b, 0), ...got };
    });
    for (const s of share) {
      const p = per.get(s.gstin);
      const bucket = inv.ineligible ? p.ineligible : p.eligible;
      for (const h of HEADS) { bucket[h] = r2(bucket[h] + s[h]); outGiven[h] = r2(outGiven[h] + s[h]); }
      p.docs++;
    }
    lines.push({ ...inv, recipients: share });
  }
  for (const x of recipients) if (x.operational && !x.turnover) warnings.push(`${x.name || x.gstin} has no turnover entered: it gets credit only from invoices meant for it alone.`);
  const totIn = total(inAvail), totOut = total(outGiven);
  const unalloc = r2(unallocated.reduce((s, x) => s + x.sign * total(x), 0));
  const toRecipients = [...per.values()].map((p) => ({ ...p, eligibleTotal: total(p.eligible), ineligibleTotal: total(p.ineligible) }));
  return { isdState, lines, unallocated, recipients: toRecipients, warnings,
    summary: { invoices: invoices.length, available: totIn, distributed: totOut, unallocated: unalloc, headsIn: inAvail, headsOut: outGiven,
      ineligible: r2(toRecipients.reduce((s, p) => s + p.ineligibleTotal, 0)), balanced: Math.abs(r2(totIn - totOut - unalloc)) < 0.01 } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function isdSheets(res, { isdGstin = '', month = '' } = {}) {
  return [
    { name: 'By recipient', rows: [['Recipient GSTIN', 'Name', 'State', 'Turnover (relevant period)', 'IGST', 'CGST', 'SGST/UTGST', 'Cess', 'Eligible total', 'Ineligible IGST', 'Ineligible CGST', 'Ineligible SGST', 'Ineligible cess', 'Ineligible total'],
      ...res.recipients.map((p) => [p.gstin, p.name, p.stateName, p.turnover, p.eligible.igst, p.eligible.cgst, p.eligible.sgst, p.eligible.cess, p.eligibleTotal, p.ineligible.igst, p.ineligible.cgst, p.ineligible.sgst, p.ineligible.cess, p.ineligibleTotal])] },
    { name: 'Allocation', rows: [['Supplier', 'Invoice', 'Date', 'Service', 'Ineligible', 'Recipient GSTIN', 'Share %', 'IGST', 'CGST', 'SGST/UTGST', 'Cess'],
      ...res.lines.flatMap((l) => l.recipients.map((s) => [l.supplier, l.inv, d(l.date), l.desc, l.ineligible ? 'Yes' : '', s.gstin, r2(s.ratio * 100), s.igst, s.cgst, s.sgst, s.cess]))] },
    ...(res.unallocated.length ? [{ name: 'Not distributed', rows: [['Supplier', 'Invoice', 'For', 'Reason', 'IGST', 'CGST', 'SGST', 'Cess'], ...res.unallocated.map((x) => [x.supplier, x.inv, x.to, x.why, x.igst, x.cgst, x.sgst, x.cess])] }] : []),
    { name: 'Notes', rows: [[`ISD ${isdGstin}${month ? `, ${month}` : ''}. Distribution under section 20 and rule 39: by turnover of the recipients in the relevant period; CGST/SGST to another State goes as IGST.`],
      ['Issue an ISD invoice to each recipient for the month and file GSTR-6 by the 13th of the next month. Check the rules for your period: an aid, not legal advice.']] },
  ];
}
