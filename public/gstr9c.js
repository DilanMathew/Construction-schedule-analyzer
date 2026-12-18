// GSTR-9C reconciliation statement: turnover, taxable turnover, tax and ITC as per the audited financial
// statements (books) against the annual return (GSTR-9). Self-certified by the taxpayer for turnover above
// ₹5 crore. Pure functions, no DOM. Signs follow the logic of moving from the books' figure to GSTR-9's; each
// adjustment's sign can be flipped, because the printed form and practice differ on some lines.
import { r2 } from './recon.js';

const HEADS = ['igst', 'cgst', 'sgst', 'cess'];
export const T5 = [
  ['B', 'Unbilled revenue at the beginning of the year', 1],
  ['C', 'Unadjusted advances at the end of the year', 1],
  ['D', 'Deemed supply under Schedule I', 1],
  ['E', 'Credit notes issued after the year end but reflected in GSTR-9', -1],
  ['F', 'Trade discounts in the accounts but not allowed under GST', 1],
  ['H', 'Unbilled revenue at the end of the year', -1],
  ['I', 'Unadjusted advances at the beginning of the year', -1],
  ['J', 'Credit notes in the accounts but not allowed under GST', 1],
  ['K', 'Supplies by SEZ units to DTA units', -1],
  ['L', 'Turnover in the period under composition', -1],
  ['M', 'Adjustments under section 15 (valuation) and its rules', 1],
  ['N', 'Foreign exchange fluctuation', 1],
  ['O', 'Other reasons', 1],
];

/** The GSTR-9 figures 9C needs, from a buildGstr9() result. */
export function from9(res) {
  const v = (k) => (res.rows.find((r) => r.key === k && r.kind !== 'head') || {}).val || { txval: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
  const tx = (k) => v(k).txval || 0;
  const tax = (k) => Object.fromEntries(HEADS.map((h) => [h, v(k)[h] || 0]));
  return {
    turnover: r2(tx('5N')),
    exempt: r2(tx('5D') + tx('5E') + tx('5F')),
    zeroRated: r2(tx('5A') + tx('5B')),
    rcm: r2(tx('5C')),
    taxable: r2(tx('4N') - tx('4G')),
    taxPaid: tax('9'),
    itc: r2(HEADS.reduce((s, h) => s + (v('7J')[h] || 0), 0)),
  };
}

/**
 * input: { fsTurnover, adj: { B: amount, ... }, signs: { B: 1|-1 }, g9: from9(...) or typed, t7: { B, C, D } (override),
 *   booksTax: { igst, cgst, sgst, cess }, itcBooks, itcPrior, itcNext }
 */
export function build9c(input) {
  const g9 = input.g9 || {};
  const n = (x) => +x || 0;
  const t5 = T5.map(([k, label, def]) => {
    const sign = (input.signs || {})[k] ?? def;
    const amount = Math.abs(n((input.adj || {})[k]));
    return { key: k, label, sign, amount, signed: r2(sign * amount) };
  });
  const A = r2(n(input.fsTurnover));
  const P = r2(A + t5.reduce((s, x) => s + x.signed, 0));
  const Q = r2(n(input.turnover9 ?? g9.turnover));
  const R = r2(Q - P);
  const t7in = input.t7 || {};
  const B7 = r2(n(t7in.B ?? g9.exempt)), C7 = r2(n(t7in.C ?? g9.zeroRated)), D7 = r2(n(t7in.D ?? g9.rcm));
  const E7 = r2(P - B7 - C7 - D7);
  const F7 = r2(n(input.taxable9 ?? g9.taxable));
  const G7 = r2(F7 - E7);
  const paid = Object.fromEntries(HEADS.map((h) => [h, r2(n((input.taxPaid9 || g9.taxPaid || {})[h]))]));
  const books = Object.fromEntries(HEADS.map((h) => [h, r2(n((input.booksTax || {})[h]))]));
  const t9 = HEADS.map((h) => ({ head: h, books: books[h], paid: paid[h], diff: r2(books[h] - paid[h]) }));
  const A12 = r2(n(input.itcBooks)), B12 = r2(n(input.itcPrior)), C12 = r2(n(input.itcNext));
  const D12 = r2(A12 + B12 - C12);
  const E12 = r2(n(input.itc9 ?? g9.itc));
  const F12 = r2(E12 - D12);
  const tol = 1;
  const checks = [
    { key: '5R', label: 'Turnover: GSTR-9 less the books after adjustments (5R)', diff: R, ok: Math.abs(R) <= tol,
      note: Math.abs(R) <= tol ? 'Reconciled.' : R > 0 ? 'GSTR-9 shows more turnover than the books explain: give the reasons in Table 6, or find the adjustment missing above.' : 'The books show more turnover than GSTR-9: tax may be short. Find the supplies, and pay any tax through DRC-03.' },
    { key: '7G', label: 'Taxable turnover: GSTR-9 less the books (7G)', diff: G7, ok: Math.abs(G7) <= tol,
      note: Math.abs(G7) <= tol ? 'Reconciled.' : G7 < 0 ? 'Less taxable turnover in GSTR-9 than in the books: likely tax short. Give the reasons in Table 8 and pay what is due.' : 'More taxable turnover in GSTR-9 than in the books: give the reasons in Table 8.' },
    { key: '9', label: 'Tax: payable as per the books less paid as per GSTR-9 (Table 9)', diff: r2(t9.reduce((s, x) => s + x.diff, 0)), ok: t9.every((x) => Math.abs(x.diff) <= tol),
      note: t9.every((x) => Math.abs(x.diff) <= tol) ? 'Reconciled.' : 'Where the books show more tax than was paid, the difference is payable with interest (Table 11). Give the reasons in Table 10.' },
    { key: '12F', label: 'ITC: claimed in GSTR-9 less the books after adjustments (12F)', diff: F12, ok: Math.abs(F12) <= tol,
      note: Math.abs(F12) <= tol ? 'Reconciled.' : F12 > 0 ? 'More ITC claimed than the books support: reverse the excess with interest unless explained (Table 13).' : 'Less ITC claimed than the books show: give the reasons in Table 13.' },
  ];
  return { t5: { A, rows: t5, P, Q, R }, t7: { A: P, B: B7, C: C7, D: D7, E: E7, F: F7, G: G7 }, t9, t12: { A: A12, B: B12, C: C12, D: D12, E: E12, F: F12 }, checks,
    summary: { open: checks.filter((c) => !c.ok).length } };
}

export function gstr9cSheets(res, { gstin = '', fy = '' } = {}) {
  const T = res.t5, S = res.t7, I = res.t12;
  return [
    { name: 'Table 5', rows: [['Line', 'Description', 'Sign', 'Amount'], ['5A', 'Turnover (including exports) as per audited financial statements for the State', '', T.A],
      ...T.rows.map((x) => [`5${x.key}`, x.label, x.sign > 0 ? '+' : '-', x.amount]), ['5P', 'Annual turnover after adjustments', '', T.P], ['5Q', 'Turnover as declared in GSTR-9', '', T.Q], ['5R', 'Unreconciled turnover (Q - P)', '', T.R]] },
    { name: 'Table 7', rows: [['Line', 'Description', 'Amount'], ['7A', 'Annual turnover after adjustments (5P)', S.A], ['7B', 'Exempted, nil rated, non-GST and no-supply turnover', S.B], ['7C', 'Zero-rated supplies without payment of tax', S.C],
      ['7D', 'Supplies on which the recipient pays tax under reverse charge', S.D], ['7E', 'Taxable turnover as per adjustments (A - B - C - D)', S.E], ['7F', 'Taxable turnover as per liability declared in GSTR-9', S.F], ['7G', 'Unreconciled taxable turnover (F - E)', S.G]] },
    { name: 'Table 9', rows: [['Head', 'Payable as per books', 'Paid as per GSTR-9', 'Difference'], ...res.t9.map((x) => [x.head.toUpperCase(), x.books, x.paid, x.diff])] },
    { name: 'Table 12', rows: [['Line', 'Description', 'Amount'], ['12A', 'ITC availed as per audited financial statements / books', I.A], ['12B', 'ITC booked in earlier years claimed this year (+)', I.B], ['12C', 'ITC booked this year to be claimed in later years (-)', I.C],
      ['12D', 'ITC as per books after adjustments', I.D], ['12E', 'ITC claimed in GSTR-9', I.E], ['12F', 'Unreconciled ITC (E - D)', I.F]] },
    { name: 'Notes', rows: [[`GSTR-9C worksheet${gstin ? ` for ${gstin}` : ''}${fy ? `, FY ${fy}` : ''}. A working paper for the self-certified reconciliation: file it on the portal or through the offline tool.`],
      ['Some tables are optional for some years, and the signs of a few adjustment lines are debated: check the instructions for your year. An aid, not legal advice.']] },
  ];
}
