// Rule 42 of the CGST Rules: reversal of common input tax credit used for taxable and exempt supplies
// (and for non-business purposes). Pure functions, no DOM.
//
// T  total ITC on inputs and input services of the period
// T1 used only for non-business purposes, T2 used only for exempt supplies, T3 blocked under section 17(5)
// C1 = T - (T1 + T2 + T3)                     credit taken to the electronic credit ledger
// T4 used only for taxable supplies (including zero-rated)
// C2 = C1 - T4                                common credit
// D1 = (E / F) x C2                           attributable to exempt supplies (E exempt, F total turnover)
// D2 = 5% of C2                               attributable to non-business use, when common inputs are partly so used
// C3 = C2 - (D1 + D2)                         eligible common credit
// D1 and D2 are reversed in GSTR-3B; the year is trued up on annual turnover (rule 42(2)).
import { r2 } from './recon.js';

export const R42_HEADS = ['igst', 'cgst', 'sgst', 'cess'];
const n = (v) => +v || 0;

/**
 * t: { T, T1, T2, T3, T4 } each { igst, cgst, sgst, cess }; E, F: turnover; nonBusiness: common inputs partly for
 * non-business use. Returns per head { C1, C2, D1, D2, C3, reverse } and the ratio.
 */
export function rule42({ t = {}, E = 0, F = 0, nonBusiness = false }) {
  const ratio = n(F) > 0 ? Math.min(1, Math.max(0, n(E) / n(F))) : null;
  const heads = {};
  for (const h of R42_HEADS) {
    const g = (k) => n(t[k]?.[h]);
    const C1 = r2(g('T') - g('T1') - g('T2') - g('T3'));
    const C2 = r2(C1 - g('T4'));
    const D1 = ratio === null ? 0 : r2(ratio * Math.max(0, C2));
    const D2 = nonBusiness ? r2(0.05 * Math.max(0, C2)) : 0;
    const C3 = r2(C2 - D1 - D2);
    heads[h] = { C1, C2, D1, D2, C3, reverse: r2(D1 + D2) };
  }
  const tot = (k) => r2(R42_HEADS.reduce((s, h) => s + heads[h][k], 0));
  const warnings = [];
  if (ratio === null) warnings.push('No total turnover (F) for the period: rule 42 then uses E and F of the last period that had turnover. Enter those.');
  for (const h of R42_HEADS) if (heads[h].C2 < 0) warnings.push(`${h.toUpperCase()}: the parts (T1 to T4) are more than the total credit T.`);
  return { ratio, heads, total: { C1: tot('C1'), C2: tot('C2'), D1: tot('D1'), D2: tot('D2'), C3: tot('C3'), reverse: tot('reverse') }, warnings };
}

/**
 * Annual true-up under rule 42(2): the year's D1 and D2 on annual turnover against what the months reversed.
 * reversed: { head: amount reversed in the months }. A positive difference is reversed by the September return
 * after the year, with interest under section 50 from 1 April; a negative one may be claimed back.
 */
export function rule42Annual(args, reversed = {}) {
  const y = rule42(args);
  const diff = {};
  for (const h of R42_HEADS) diff[h] = r2(y.heads[h].reverse - n(reversed[h]));
  const total = r2(R42_HEADS.reduce((s, h) => s + diff[h], 0));
  return { ...y, reversed, diff, diffTotal: total };
}

export function rule42Sheets(args, res, annual = null) {
  const H = ['', 'IGST', 'CGST', 'SGST/UTGST', 'Cess', 'Total'];
  const row = (label, k) => [label, ...R42_HEADS.map((h) => res.heads[h][k]), res.total[k]];
  const rows = [H, row('C1: credit taken (T - T1 - T2 - T3)', 'C1'), row('C2: common credit (C1 - T4)', 'C2'), row('D1: for exempt supplies (E/F x C2)', 'D1'),
    row('D2: for non-business use (5% of C2)', 'D2'), row('Reverse in GSTR-3B (D1 + D2)', 'reverse'), row('C3: eligible common credit', 'C3'), [],
    ['E (exempt turnover)', n(args.E)], ['F (total turnover)', n(args.F)], ['E / F', res.ratio === null ? '' : r2(res.ratio * 10000) / 100 + '%']];
  if (annual) rows.push([], ['Annual true-up: reversed in the months', ...R42_HEADS.map((h) => n(annual.reversed[h]))], ['Difference (+ reverse more, - claim back)', ...R42_HEADS.map((h) => annual.diff[h]), annual.diffTotal]);
  rows.push([], ['Rule 42 of the CGST Rules. An aid, not tax advice.']);
  return [{ name: 'Rule 42', rows }];
}
