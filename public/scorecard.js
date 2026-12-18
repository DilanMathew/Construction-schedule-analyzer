// Supplier filing scorecard from several months of GSTR-2B. Pure functions, no DOM.
// A document reaches the buyer's GSTR-2B for the month in which the supplier files it. When the supplier's
// own tax period is earlier than that month, the supplier filed late and the buyer's ITC arrived late.
import { r2 } from './recon.js';

const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (k) => (k ? `${MONTHS[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}` : '');

/** A tax period in any common form ('112026', '11-2026', 'Nov-26', "Nov'2026", '2026-11', 'November 2026') -> '2026-11'. */
export function periodKey(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return '';
  let m;
  const y4 = (y) => (y.length === 2 ? 2000 + +y : +y);
  const ok = (y, mo) => (mo >= 1 && mo <= 12 && y >= 2017 && y <= 2100 ? `${y}-${String(mo).padStart(2, '0')}` : '');
  if ((m = s.match(/^(\d{2})(\d{4})$/))) return ok(+m[2], +m[1]);
  if ((m = s.match(/^(\d{4})[-/](\d{1,2})$/))) return ok(+m[1], +m[2]);
  if ((m = s.match(/^(\d{1,2})[-/ ](\d{4}|\d{2})$/))) return ok(y4(m[2]), +m[1]);
  if ((m = s.match(/^([a-z]{3,9})[\s\-'’,.]*(\d{4}|\d{2})$/))) return MON[m[1].slice(0, 4)] || MON[m[1].slice(0, 3)] ? ok(y4(m[2]), MON[m[1].slice(0, 4)] || MON[m[1].slice(0, 3)]) : '';
  return '';
}
const monthsBetween = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));

/**
 * files: [{ records, period }] where records come from parseGstrJson or tableToRecords (src '2b') and period is the
 * GSTR-2B month (any form periodKey reads). When a file has no period, the latest supplier period in it is used.
 */
export function supplierScorecard(files) {
  const by = new Map(); const months = new Set(); const seen = new Set();
  let docs = 0, dupes = 0;
  for (const f of files) {
    const own = (f.records || []).map((r) => periodKey(r.period)).filter(Boolean).sort();
    const fileP = periodKey(f.period) || own[own.length - 1] || '';
    if (fileP) months.add(fileP);
    for (const r of f.records || []) {
      if (/^REJ-/.test(r.section || '')) continue;
      const key = `${r.gstin}|${String(r.inv).toUpperCase()}|${r.kind}|${r.date || ''}`;
      if (seen.has(key)) { dupes++; continue; }
      seen.add(key); docs++;
      const supP = periodKey(r.period) || fileP;
      const lag = supP && fileP ? Math.max(0, monthsBetween(supP, fileP)) : 0;
      const itc = r2((r.itc || 0) * (r.sign || 1));
      const s = by.get(r.gstin) || { gstin: r.gstin, name: r.name, docs: 0, notes: 0, itc: 0, itcPlus: 0, lateDocs: 0, lateItc: 0, maxLag: 0, months: new Set(), unavailable: 0, unavailableItc: 0, filedDays: [] };
      if (!s.name && r.name) s.name = r.name;
      s.docs++; if (r.kind !== 'INV') s.notes++;
      s.itc = r2(s.itc + itc);
      if (itc > 0) s.itcPlus = r2(s.itcPlus + itc);
      if (lag > 0 && itc > 0) { s.lateDocs++; s.lateItc = r2(s.lateItc + itc); s.maxLag = Math.max(s.maxLag, lag); }
      if (String(r.itcavl).toUpperCase() === 'N') { s.unavailable++; s.unavailableItc = r2(s.unavailableItc + Math.abs(itc)); }
      if (fileP) s.months.add(fileP);
      if (r.filed && supP) { const d = monthsBetween(supP, r.filed.slice(0, 7)); if (d === 1) s.filedDays.push(+r.filed.slice(8, 10)); }
      by.set(r.gstin, s);
    }
  }
  const suppliers = [...by.values()].map((s) => {
    const onTime = s.itcPlus > 0 ? r2(((s.itcPlus - s.lateItc) / s.itcPlus) * 100) : 100;
    const grade = onTime >= 98 ? 'A' : onTime >= 90 ? 'B' : onTime >= 75 ? 'C' : 'D';
    const avgDay = s.filedDays.length ? Math.round(s.filedDays.reduce((a, b) => a + b, 0) / s.filedDays.length) : null;
    return { ...s, months: s.months.size, onTime, grade, avgDay, filedDays: undefined };
  }).sort((a, b) => b.lateItc - a.lateItc || b.itc - a.itc);
  const itc = r2(suppliers.reduce((a, s) => a + s.itcPlus, 0)), late = r2(suppliers.reduce((a, s) => a + s.lateItc, 0));
  const grades = { A: 0, B: 0, C: 0, D: 0 }; suppliers.forEach((s) => grades[s.grade]++);
  return { suppliers, months: [...months].sort(), docs, dupes, totals: { suppliers: suppliers.length, itc, lateItc: late, onTime: itc ? r2(((itc - late) / itc) * 100) : 100, grades } };
}

export const SCORE_HEAD = ['Supplier', 'GSTIN', 'Grade', 'ITC on time %', 'Documents', 'Notes', 'ITC (net)', 'ITC that arrived late', 'Late documents', 'Longest delay (months)', 'ITC not available', 'Usual filing day', 'Months seen'];
export const scoreRow = (s) => [s.name, s.gstin, s.grade, s.onTime, s.docs, s.notes, s.itc, s.lateItc, s.lateDocs, s.maxLag, s.unavailableItc, s.avgDay ?? '', s.months];

export function scorecardSheets(res) {
  return [
    { name: 'Scorecard', rows: [SCORE_HEAD, ...res.suppliers.map(scoreRow)] },
    { name: 'Notes', rows: [
      ['2Bmatch supplier filing scorecard', ''], ['GSTR-2B months', res.months.map(monthName).join(', ')], ['Suppliers', res.totals.suppliers], ['ITC (invoices and debit notes)', res.totals.itc], ['ITC that arrived late', res.totals.lateItc], ['', ''],
      ['Grade', 'A: 98% or more of the ITC arrived in the GSTR-2B of its own month; B: 90%; C: 75%; D: below 75%.'],
      ['Late', "The supplier's tax period on the document is earlier than the GSTR-2B month it appeared in."],
      ['Usual filing day', 'Average day of the month on which the supplier filed GSTR-1/IFF for documents filed in the following month.'],
      ['', 'Based only on the GSTR-2B files given. An aid for supplier follow-up, not a rating of any business.'],
    ] },
  ];
}
