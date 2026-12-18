// Return comparison: GSTR-1 liability vs GSTR-3B output tax, and GSTR-2B ITC vs GSTR-3B ITC, month by month.
// The GST system flags the first gap with DRC-01B (rule 88C) and the second with DRC-01C (rule 88D) once a
// difference passes the limit set by notification. Pure functions, no DOM.
import { parseGstrJson, r2 } from './recon.js';

const num = (v) => (Number.isFinite(+v) ? +v : 0);
const taxOf = (x) => { const d = x?.itm_det || x || {}; return { igst: num(d.iamt), cgst: num(d.camt), sgst: num(d.samt), cess: num(d.csamt) }; };
const add = (acc, t, sign = 1) => { for (const k of ['igst', 'cgst', 'sgst', 'cess']) acc[k] = r2(acc[k] + sign * t[k]); return acc; };
const zero = () => ({ igst: 0, cgst: 0, sgst: 0, cess: 0 });
export const total = (t) => r2(t.igst + t.cgst + t.sgst + t.cess);

/** '112026' (MMYYYY, the portal's return period) -> '2026-11'. */
export function fpToMonth(fp) {
  const s = String(fp ?? '').trim();
  let m = s.match(/^(\d{2})(\d{4})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})$/);
  return m ? s : '';
}

/** What kind of GST return JSON this is: 'gstr1', 'gstr2b', 'gstr3b' or ''. */
export function returnKind(json) {
  const d = json?.data || json;
  if (!d || typeof d !== 'object') return '';
  if (d.sup_details || d.itc_elg) return 'gstr3b';
  if (d.rtnprd || d.docdata || d.itcsumm) return 'gstr2b';
  if (d.fp && ['b2b', 'b2cl', 'b2cs', 'exp', 'cdnr', 'cdnur', 'at', 'txpd', 'nil', 'hsn', 'doc_issue'].some((k) => k in d)) return 'gstr1';
  return '';
}

/**
 * Tax liability in a GSTR-1 JSON (offline tool or portal download): B2B (except reverse charge), B2CL, B2CS,
 * exports, credit and debit notes, and advances received less advances adjusted. Amendment tables hold only
 * revised values, so they are counted but not added.
 */
export function gstr1Liability(json) {
  const d = json?.data || json;
  const t = zero(); const by = {}; let amendments = 0, rcm = 0;
  const sec = (k, v) => { by[k] = r2((by[k] || 0) + v); };
  for (const c of d.b2b || []) for (const inv of c.inv || []) {
    if (String(inv.rchrg ?? '').toUpperCase() === 'Y') { rcm++; continue; }
    for (const it of inv.itms || []) { const x = taxOf(it); add(t, x); sec('B2B', total(x)); }
  }
  for (const p of d.b2cl || []) for (const inv of p.inv || []) for (const it of inv.itms || []) { const x = taxOf(it); add(t, x); sec('B2CL', total(x)); }
  for (const x0 of d.b2cs || []) { const x = taxOf(x0); add(t, x); sec('B2CS', total(x)); }
  for (const e of d.exp || []) for (const inv of e.inv || []) for (const it of inv.itms || []) { const x = taxOf(it); add(t, x); sec('Exports', total(x)); }
  const note = (n) => { if (String(n.rchrg ?? '').toUpperCase() === 'Y') { rcm++; return; } const s = String(n.ntty ?? '').toUpperCase() === 'C' ? -1 : 1; for (const it of n.itms || []) { const x = taxOf(it); add(t, x, s); sec('Credit/debit notes', s * total(x)); } };
  for (const c of d.cdnr || []) for (const n of c.nt || []) note(n);
  for (const n of d.cdnur || []) note(n);
  for (const a of d.at || []) for (const it of a.itms || []) { const x = taxOf(it); add(t, x); sec('Advances received', total(x)); }
  for (const a of d.txpd || []) for (const it of a.itms || []) { const x = taxOf(it); add(t, x, -1); sec('Advances adjusted', -total(x)); }
  for (const k of ['b2ba', 'b2cla', 'b2csa', 'cdnra', 'cdnura', 'expa', 'ata', 'txpda']) for (const x of d[k] || []) amendments += (x.inv || x.nt || x.itms || [x]).length;
  return { kind: 'gstr1', gstin: d.gstin || '', month: fpToMonth(d.fp), tax: t, total: total(t), by, amendments, rcm };
}

/**
 * ITC in a GSTR-2B JSON from its documents: B2B invoices and credit/debit notes marked ITC available,
 * credit notes subtracted. Amended documents (B2BA, CDNRA), rejected documents and the import and ISD
 * sections are not added; they are counted so the user can adjust.
 */
export function gstr2bItc(json) {
  const { records, meta } = parseGstrJson(json);
  const t = zero(); let amended = 0, unavailable = 0, rejected = 0, rcm = 0;
  for (const r of records) {
    if (/^REJ-/.test(r.section)) { rejected++; continue; }
    if (/A$/.test(r.section)) { amended++; continue; }
    if (String(r.itcavl).toUpperCase() === 'N') { unavailable++; continue; }
    if (r.rc) rcm++;
    add(t, { igst: r.igst, cgst: r.cgst, sgst: r.sgst, cess: r.cess }, r.sign);
  }
  const d = json?.data || json;
  const other = ['impg', 'impgsez', 'isd', 'isda'].filter((k) => JSON.stringify(d?.docdata?.[k] ?? '').length > 4);
  return { kind: 'gstr2b', gstin: meta.gstin, month: fpToMonth(meta.period), tax: t, total: total(t), docs: records.length, amended, unavailable, rejected, rcm, other };
}

/** GSTR-3B JSON (API / offline tool layout): output tax in Table 3.1(a) and (b), ITC in Table 4(A). */
export function gstr3bFigures(json) {
  const d = json?.data || json;
  const out = zero(), itc = zero();
  add(out, taxOf(d.sup_details?.osup_det)); add(out, taxOf(d.sup_details?.osup_zero));
  for (const x of d.itc_elg?.itc_avl || []) add(itc, taxOf(x));
  return { kind: 'gstr3b', gstin: d.gstin || '', month: fpToMonth(d.ret_period), out, outTotal: total(out), itc, itcTotal: total(itc) };
}

/** The twelve months of a financial year '2026-27' as 'YYYY-MM'. */
export function fyMonths(fy) {
  const y = +String(fy).slice(0, 4);
  return Array.from({ length: 12 }, (_, i) => { const m = ((i + 3) % 12) + 1; return `${m <= 3 ? y + 1 : y}-${String(m).padStart(2, '0')}`; });
}
export function fyOf(iso) { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; }

/**
 * Compares the four figures for each month. values: { 'YYYY-MM': { g1, b3out, g2b, b3itc } } (totals in ₹,
 * null when not given). A positive liability gap means GSTR-3B paid less than GSTR-1 shows; a positive ITC gap
 * means GSTR-3B claimed more than GSTR-2B shows.
 */
export function compareReturns(months, values, { tolerance = 1 } = {}) {
  const rows = months.map((m) => {
    const v = values[m] || {};
    const has = (k) => v[k] !== null && v[k] !== undefined && v[k] !== '' && Number.isFinite(+v[k]);
    const liab = has('g1') && has('b3out') ? r2(+v.g1 - +v.b3out) : null;
    const itc = has('g2b') && has('b3itc') ? r2(+v.b3itc - +v.g2b) : null;
    const pct = (d, base) => (d === null || !base ? null : r2((d / Math.abs(base)) * 100));
    return {
      month: m, g1: has('g1') ? +v.g1 : null, b3out: has('b3out') ? +v.b3out : null, g2b: has('g2b') ? +v.g2b : null, b3itc: has('b3itc') ? +v.b3itc : null,
      liab, liabPct: pct(liab, v.b3out), itc, itcPct: pct(itc, v.g2b),
      liabFlag: liab === null ? '' : liab > tolerance ? 'short' : liab < -tolerance ? 'excess' : 'ok',
      itcFlag: itc === null ? '' : itc > tolerance ? 'excess' : itc < -tolerance ? 'unclaimed' : 'ok',
    };
  });
  const sum = (k) => r2(rows.reduce((s, r) => s + (r[k] || 0), 0));
  const totals = { g1: sum('g1'), b3out: sum('b3out'), g2b: sum('g2b'), b3itc: sum('b3itc') };
  totals.liab = r2(rows.reduce((s, r) => s + (r.liab ?? 0), 0));
  totals.itc = r2(rows.reduce((s, r) => s + (r.itc ?? 0), 0));
  const flagged = { short: rows.filter((r) => r.liabFlag === 'short').length, excess: rows.filter((r) => r.itcFlag === 'excess').length,
    unclaimed: rows.filter((r) => r.itcFlag === 'unclaimed').length, overpaid: rows.filter((r) => r.liabFlag === 'excess').length };
  return { rows, totals, flagged, filled: rows.filter((r) => r.liab !== null || r.itc !== null).length };
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (m) => `${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const FLAG = { short: 'GSTR-3B lower than GSTR-1', excess: 'More than shown', ok: 'Matches', unclaimed: 'ITC in GSTR-2B not claimed', '': '' };

export function returnsSheets(res, { fy = '', gstin = '' } = {}) {
  const v = (x) => (x === null ? '' : x);
  return [
    { name: 'Comparison', rows: [
      ['Month', 'GSTR-1 tax', 'GSTR-3B output tax', 'Liability gap (1 − 3B)', 'Gap %', 'Liability check', 'GSTR-2B ITC', 'GSTR-3B ITC (4A)', 'ITC gap (3B − 2B)', 'Gap %', 'ITC check'],
      ...res.rows.map((r) => [monthName(r.month), v(r.g1), v(r.b3out), v(r.liab), v(r.liabPct), r.liabFlag === 'excess' ? 'GSTR-3B higher than GSTR-1' : FLAG[r.liabFlag],
        v(r.g2b), v(r.b3itc), v(r.itc), v(r.itcPct), r.itcFlag === 'excess' ? 'GSTR-3B claimed more than GSTR-2B' : FLAG[r.itcFlag]]),
      ['Total', res.totals.g1, res.totals.b3out, res.totals.liab, '', '', res.totals.g2b, res.totals.b3itc, res.totals.itc, '', ''],
    ] },
    { name: 'Notes', rows: [
      ['2Bmatch return comparison', `${gstin ? `${gstin} · ` : ''}FY ${fy}`],
      ['Amounts', 'Total of IGST, CGST, SGST and cess in rupees.'],
      ['Liability gap', 'GSTR-1 tax less GSTR-3B Table 3.1(a) and (b) tax. A positive gap can lead to an intimation in DRC-01B (rule 88C).'],
      ['ITC gap', 'GSTR-3B Table 4(A) ITC less GSTR-2B ITC. A positive gap can lead to an intimation in DRC-01C (rule 88D).'],
      ['From files', 'GSTR-1 JSON: B2B (not reverse charge), B2CL, B2CS, exports, notes and advances; amendments not added. GSTR-2B JSON: B2B and notes with ITC available; amendments, imports and ISD not added.'],
      ['', 'An aid, not tax advice. Timing differences (amendments, credit taken in a later month) explain many gaps.'],
    ] },
  ];
}
