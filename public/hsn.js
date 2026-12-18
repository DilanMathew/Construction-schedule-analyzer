// HSN summary builder for GSTR-1 Table 12, from a sales register with HSN/SAC on each line.
// Pure functions, no DOM. B2B (customer has a GSTIN) and B2C lines are summarised separately,
// as GSTR-1 now reports them in separate tabs.
import { r2, GST_RATES } from './recon.js';

// Unit quantity codes accepted in GST returns.
export const UQC = ['BAG', 'BAL', 'BDL', 'BKL', 'BOU', 'BOX', 'BTL', 'BUN', 'CAN', 'CBM', 'CCM', 'CMS', 'CTN', 'DOZ', 'DRM', 'GGK', 'GMS', 'GRS', 'GYD',
  'KGS', 'KLR', 'KME', 'LTR', 'MLT', 'MTR', 'MTS', 'NOS', 'OTH', 'PAC', 'PCS', 'PRS', 'QTL', 'ROL', 'SET', 'SQF', 'SQM', 'SQY', 'TBS', 'TGM', 'THD',
  'TON', 'TUB', 'UGS', 'UNT', 'YDS', 'NA'];
const ALIAS = {
  KG: 'KGS', KGS: 'KGS', KILOGRAM: 'KGS', KILOGRAMS: 'KGS', G: 'GMS', GM: 'GMS', GMS: 'GMS', GRAM: 'GMS', GRAMS: 'GMS', L: 'LTR', LT: 'LTR', LTR: 'LTR', LTRS: 'LTR',
  LITRE: 'LTR', LITRES: 'LTR', LITER: 'LTR', ML: 'MLT', M: 'MTR', MTR: 'MTR', MTRS: 'MTR', METER: 'MTR', METRE: 'MTR', METERS: 'MTR', NO: 'NOS', NOS: 'NOS',
  NUMBER: 'NOS', NUMBERS: 'NOS', PC: 'PCS', PCS: 'PCS', PIECE: 'PCS', PIECES: 'PCS', BOX: 'BOX', BOXES: 'BOX', SET: 'SET', SETS: 'SET', PAIR: 'PRS', PAIRS: 'PRS',
  PRS: 'PRS', DOZ: 'DOZ', DOZEN: 'DOZ', BAG: 'BAG', BAGS: 'BAG', BOTTLE: 'BTL', BOTTLES: 'BTL', BTL: 'BTL', CARTON: 'CTN', CTN: 'CTN', UNIT: 'UNT', UNITS: 'UNT',
  UNT: 'UNT', SQM: 'SQM', SQMT: 'SQM', SQFT: 'SQF', SQF: 'SQF', QTL: 'QTL', QUINTAL: 'QTL', TON: 'TON', TONNE: 'TON', TONNES: 'TON', MT: 'MTS', ROLL: 'ROL', ROLLS: 'ROL',
  PACK: 'PAC', PACKET: 'PAC', PACKETS: 'PAC', PKT: 'PAC', NA: 'NA', OTH: 'OTH', OTHERS: 'OTH',
};
export function normUqc(u) {
  const k = String(u ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!k) return { uqc: '', known: false };
  if (UQC.includes(k)) return { uqc: k, known: true };
  if (ALIAS[k]) return { uqc: ALIAS[k], known: true };
  return { uqc: k, known: false };
}
const nearRate = (tax, taxable) => {
  if (!taxable) return null;
  const r = (100 * tax) / taxable;
  const best = GST_RATES.reduce((a, b) => (Math.abs(b - r) < Math.abs(a - r) ? b : a), 0);
  return Math.abs(best - r) <= 0.05 ? best : r2(r);
};

/**
 * records: sales documents with .lines (tableToRecords(..., { mode: 'sales', withLines: true })).
 * aato: 'upto5' (4-digit HSN needed for B2B) or 'above5' (6 digits for all).
 * ourGstin: used to split an unsplit tax total into IGST or CGST+SGST by the customer's state.
 */
export function hsnSummary(records, { aato = 'upto5', ourGstin = '' } = {}) {
  const groups = new Map();
  const issues = { noHsn: 0, badHsn: 0, shortHsn: 0, badUqc: new Set(), oddRate: 0, unsplit: 0, services: 0 };
  let lines = 0, taxableIn = 0;
  const ourState = String(ourGstin).slice(0, 2);
  for (const r of records) {
    const sign = r.sign || 1;
    for (const l of r.lines || []) {
      lines++;
      const hsn = String(l.hsn ?? '').replace(/\.0+$/, '').replace(/\D/g, '');
      const table = r.gstinOk ? 'B2B' : 'B2C';
      if (!hsn) issues.noHsn++;
      else if (![4, 6, 8].includes(hsn.length)) issues.badHsn++;
      else if (hsn.length < (aato === 'above5' ? 6 : table === 'B2B' ? 4 : 0)) issues.shortHsn++;
      const service = hsn.startsWith('99');
      let { uqc, known } = normUqc(l.uqc);
      if (service) { uqc = 'NA'; known = true; issues.services++; }
      if (!uqc) uqc = 'OTH';
      if (!known) issues.badUqc.add(uqc);
      const taxable = Math.abs(l.taxable ?? 0);
      taxableIn += sign * taxable;
      let igst = l.igst, cgst = l.cgst, sgst = l.sgst;
      if ([igst, cgst, sgst].every((v) => v === null || v === undefined) && l.totaltax !== null && l.totaltax !== undefined) {
        const t = Math.abs(l.totaltax);
        const theirs = r.gstinOk ? r.gstin.slice(0, 2) : (String(r.pos ?? '').match(/^\s*(\d{2})/) || [])[1];
        if (ourState && theirs) { if (theirs === ourState) { cgst = t / 2; sgst = t / 2; } else igst = t; }
        else { issues.unsplit++; igst = null; cgst = null; sgst = null; }
      }
      const tax = Math.abs(igst || 0) + Math.abs(cgst || 0) + Math.abs(sgst || 0) + (l.totaltax !== null && l.totaltax !== undefined && [igst, cgst, sgst].every((v) => v === null || v === undefined) ? Math.abs(l.totaltax) : 0);
      const rate = l.rate ?? nearRate(tax, taxable);
      if (rate !== null && !GST_RATES.includes(rate)) issues.oddRate++;
      const key = `${table}|${hsn}|${rate ?? ''}|${uqc}`;
      if (!groups.has(key)) groups.set(key, { table, hsn, desc: l.desc || '', uqc, rate, qty: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, untaxSplit: 0 });
      const g = groups.get(key);
      if (!g.desc && l.desc) g.desc = l.desc;
      g.qty = r2(g.qty + (service ? 0 : sign * Math.abs(l.qty ?? 0)));
      g.taxable = r2(g.taxable + sign * taxable);
      g.igst = r2(g.igst + sign * Math.abs(igst || 0));
      g.cgst = r2(g.cgst + sign * Math.abs(cgst || 0));
      g.sgst = r2(g.sgst + sign * Math.abs(sgst || 0));
      g.cess = r2(g.cess + sign * Math.abs(l.cess || 0));
      if (igst === null && cgst === null) g.untaxSplit = r2(g.untaxSplit + sign * Math.abs(l.totaltax || 0));
    }
  }
  const rows = [...groups.values()].map((g) => ({ ...g, value: r2(g.taxable + g.igst + g.cgst + g.sgst + g.cess + g.untaxSplit) }))
    .sort((a, b) => (a.table < b.table ? -1 : a.table > b.table ? 1 : 0) || (a.hsn < b.hsn ? -1 : a.hsn > b.hsn ? 1 : 0) || (a.rate ?? 0) - (b.rate ?? 0));
  const checks = [];
  if (issues.noHsn) checks.push(['error', `${issues.noHsn} line${issues.noHsn > 1 ? 's have' : ' has'} no HSN/SAC code.`]);
  if (issues.badHsn) checks.push(['error', `${issues.badHsn} line${issues.badHsn > 1 ? 's have' : ' has'} an HSN/SAC that is not 4, 6 or 8 digits.`]);
  if (issues.shortHsn) checks.push(['error', aato === 'above5' ? `${issues.shortHsn} line${issues.shortHsn > 1 ? 's use' : ' uses'} fewer than 6 digits; turnover above ₹5 crore needs 6.` : `${issues.shortHsn} B2B line${issues.shortHsn > 1 ? 's use' : ' uses'} fewer than 4 digits.`]);
  if (issues.badUqc.size) checks.push(['warn', `Units not in the GST UQC list: ${[...issues.badUqc].slice(0, 8).join(', ')}. Map them to a UQC (for example NOS, KGS, LTR) or OTH.`]);
  if (issues.oddRate) checks.push(['warn', `${issues.oddRate} line${issues.oddRate > 1 ? 's have' : ' has'} a tax rate that is not a standard GST rate.`]);
  if (issues.unsplit) checks.push(['warn', `${issues.unsplit} line${issues.unsplit > 1 ? 's' : ''} had only a total tax and no customer state; enter your GSTIN so tax can be split into IGST or CGST + SGST.`]);
  if (issues.services) checks.push(['info', `${issues.services} service line${issues.services > 1 ? 's' : ''} (SAC 99…) reported with UQC NA and quantity 0.`]);
  const tot = (t) => rows.filter((r) => r.table === t).reduce((s, r) => r2(s + r.taxable), 0);
  return { rows, checks, totals: { lines, documents: records.length, taxable: r2(taxableIn), b2b: tot('B2B'), b2c: tot('B2C') } };
}

const HEAD = ['HSN', 'Description', 'UQC', 'Total Quantity', 'Total Value', 'Rate', 'Taxable Value', 'Integrated Tax Amount', 'Central Tax Amount', 'State/UT Tax Amount', 'Cess Amount'];
export const hsnRow = (r) => [r.hsn, r.desc, r.uqc, r.qty, r.value, r.rate ?? '', r.taxable, r.igst, r.cgst, r.sgst, r.cess];
export function hsnSheets(res) {
  return [
    { name: 'HSN B2B', rows: [HEAD, ...res.rows.filter((r) => r.table === 'B2B').map(hsnRow)] },
    { name: 'HSN B2C', rows: [HEAD, ...res.rows.filter((r) => r.table === 'B2C').map(hsnRow)] },
    { name: 'Checks', rows: [['Level', 'Check'], ...res.checks, ['', ''], ['Documents', res.totals.documents], ['Lines', res.totals.lines], ['Taxable value (register)', res.totals.taxable],
      ['Taxable value (B2B table)', res.totals.b2b], ['Taxable value (B2C table)', res.totals.b2c], ['', ''],
      ['Check the column order against the current GSTR-1 offline tool template before pasting.', '']] },
  ];
}
