// GST set-off: how input tax credit pays the GSTR-3B liability, and the cash left to pay. Pure functions, no DOM.
//
// Order of use (section 49(5) of the CGST Act, sections 49A and 49B, rule 88A of the CGST Rules):
// - IGST credit pays IGST first; what is left may pay CGST and SGST in any order and proportion, and it must be
//   used up before CGST or SGST credit is used.
// - CGST credit pays CGST, then IGST. SGST credit pays SGST, then IGST. CGST never pays SGST, nor SGST CGST.
// - Cess credit pays only cess. Tax under reverse charge is paid in cash only.
import { r2 } from './recon.js';

export const HEADS = ['igst', 'cgst', 'sgst', 'cess'];
export const HEAD_LABEL = { igst: 'IGST', cgst: 'CGST', sgst: 'SGST/UTGST', cess: 'Cess' };

const num = (v) => Math.max(0, +v || 0);

/**
 * liability, itc, rcm, cashBal: { igst, cgst, sgst, cess } in rupees.
 * Returns { use: { from: { to: amount } }, cash: { head: amount }, deposit, carry, totals }.
 * The IGST credit left after IGST goes first where CGST and SGST credit fall short, so the cash is the least the
 * rules allow.
 */
export function setOff({ liability = {}, itc = {}, rcm = {}, cashBal = {} } = {}) {
  const L = Object.fromEntries(HEADS.map((h) => [h, num(liability[h])]));
  const C = Object.fromEntries(HEADS.map((h) => [h, num(itc[h])]));
  const use = Object.fromEntries(HEADS.map((h) => [h, Object.fromEntries(HEADS.map((t) => [t, 0]))]));
  const take = (from, to, amt) => { amt = r2(Math.min(amt, C[from], L[to])); if (amt > 0) { use[from][to] = r2(use[from][to] + amt); C[from] = r2(C[from] - amt); L[to] = r2(L[to] - amt); } };

  take('igst', 'igst', L.igst);
  // IGST credit left: first to the CGST and SGST shortfalls that their own credit cannot cover, then the rest.
  const shortC = Math.max(0, L.cgst - C.cgst), shortS = Math.max(0, L.sgst - C.sgst);
  if (C.igst > 0 && shortC + shortS > 0) {
    const part = Math.min(C.igst, shortC + shortS);
    const toC = shortC + shortS ? r2(part * shortC / (shortC + shortS)) : 0;
    take('igst', 'cgst', toC);
    take('igst', 'sgst', part - toC);
  }
  take('igst', 'cgst', C.igst);
  take('igst', 'sgst', C.igst);
  take('cgst', 'cgst', L.cgst);
  take('sgst', 'sgst', L.sgst);
  take('cgst', 'igst', L.igst);
  take('sgst', 'igst', L.igst);
  take('cess', 'cess', L.cess);

  const cash = {}, deposit = {};
  for (const h of HEADS) {
    cash[h] = r2(L[h] + num(rcm[h]));
    deposit[h] = r2(Math.max(0, cash[h] - num(cashBal[h])));
  }
  const sum = (o) => r2(HEADS.reduce((s, h) => s + o[h], 0));
  const used = Object.fromEntries(HEADS.map((h) => [h, r2(HEADS.reduce((s, t) => s + use[h][t], 0))]));
  return {
    use, used, cash, deposit, carry: C,
    totals: {
      liability: r2(sum(Object.fromEntries(HEADS.map((h) => [h, num(liability[h]) + num(rcm[h])])))),
      itcUsed: sum(used), cash: sum(cash), deposit: sum(deposit), carry: sum(C),
    },
  };
}

export function setOffSheets(input, res) {
  const head = ['Paid from', ...HEADS.map((h) => HEAD_LABEL[h]), 'Total used', 'Balance carried forward'];
  return [
    { name: 'Set-off', rows: [head, ...HEADS.map((f) => [`${HEAD_LABEL[f]} credit`, ...HEADS.map((t) => res.use[f][t]), res.used[f], res.carry[f]]),
      ['Cash', ...HEADS.map((t) => res.cash[t]), res.totals.cash, ''], ['Cash to deposit (after cash ledger balance)', ...HEADS.map((t) => res.deposit[t]), res.totals.deposit, '']] },
    { name: 'Inputs', rows: [['', ...HEADS.map((h) => HEAD_LABEL[h])], ['Liability (forward charge)', ...HEADS.map((h) => num(input.liability?.[h]))],
      ['Liability (reverse charge, cash only)', ...HEADS.map((h) => num(input.rcm?.[h]))], ['ITC available', ...HEADS.map((h) => num(input.itc?.[h]))],
      ['Cash ledger balance', ...HEADS.map((h) => num(input.cashBal?.[h]))], [], ['Order: section 49(5), sections 49A and 49B, rule 88A of the CGST Rules. An aid, not tax advice.']] },
  ];
}
