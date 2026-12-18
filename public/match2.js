// Two-sided matching of ledger-like entries (bank statement vs bank book, our ledger vs a party's statement).
// Pure functions, no DOM.
import { r2, parseAmount, parseDate, invKeys } from './recon.js';
import { detectBy } from './cols.js';

const DAY = 864e5;
const days = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / DAY : Infinity);
const same = (x, y) => Math.abs(x - y) < 0.005;

/** Reference keys: digit runs of 4+ (cheque, UTR, invoice numbers) and the normalised document number. */
export function refKeys(ref, desc = '', { docs = false } = {}) {
  const keys = new Set();
  for (const d of `${ref ?? ''} ${desc ?? ''}`.match(/\d{4,}/g) || []) keys.add(`d${d.replace(/^0+/, '')}`);
  if (docs && ref) { const k = invKeys(ref); if (k.n2 && k.n2.length >= 2) keys.add(`n${k.n2}`); }
  return keys;
}
const shares = (a, b) => { for (const k of a.keys) if (b.keys.has(k)) return true; return false; };

/**
 * A and B: [{ id, date, amt, ref, desc, keys }], amounts in the same sign convention.
 * Passes: same amount and a shared reference; same amount within `window` days (closest first); a shared
 * reference with a different amount (when `diffs`); one entry against two of the other side on the same
 * amount within the window (when `groups`). Returns { pairs, diffs, groups, onlyA, onlyB }.
 */
export function matchTwo(A, B, { window = 7, diffs = false, groups = true } = {}) {
  const usedA = new Set(), usedB = new Set();
  const pairs = [], diffList = [], groupList = [];
  const byAmt = new Map();
  for (const b of B) { const k = Math.round(b.amt * 100); if (!byAmt.has(k)) byAmt.set(k, []); byAmt.get(k).push(b); }
  const cands = (a) => byAmt.get(Math.round(a.amt * 100)) || [];
  // 1. same amount and reference
  for (const a of A) {
    const b = cands(a).filter((x) => !usedB.has(x.id) && shares(a, x)).sort((x, y) => days(a.date, x.date) - days(a.date, y.date))[0];
    if (b) { usedA.add(a.id); usedB.add(b.id); pairs.push({ a, b, how: 'reference and amount' }); }
  }
  // 2. same amount, nearest date within the window
  const opts = [];
  for (const a of A) if (!usedA.has(a.id)) for (const b of cands(a)) if (!usedB.has(b.id)) { const d = days(a.date, b.date); if (d <= window) opts.push([d, a, b]); }
  opts.sort((x, y) => x[0] - y[0]);
  for (const [d, a, b] of opts) {
    if (usedA.has(a.id) || usedB.has(b.id)) continue;
    usedA.add(a.id); usedB.add(b.id); pairs.push({ a, b, how: d ? `amount, ${d} day${d === 1 ? '' : 's'} apart` : 'amount and date' });
  }
  // 3. same reference, different amount
  if (diffs) {
    for (const a of A) {
      if (usedA.has(a.id) || !a.keys.size) continue;
      const b = B.filter((x) => !usedB.has(x.id) && Math.sign(x.amt) === Math.sign(a.amt) && shares(a, x)).sort((x, y) => Math.abs(x.amt - a.amt) - Math.abs(y.amt - a.amt))[0];
      if (b) { usedA.add(a.id); usedB.add(b.id); diffList.push({ a, b, diff: r2(b.amt - a.amt) }); }
    }
  }
  // 4. one entry against two on the other side (a deposit slip of two cheques, a payment split in two)
  if (groups) {
    const tryGroups = (one, many, usedOne, usedMany, flip) => {
      const pool = many.filter((x) => !usedMany.has(x.id));
      if (pool.length > 400) return;
      for (const o of one) {
        if (usedOne.has(o.id)) continue;
        const near = pool.filter((x) => !usedMany.has(x.id) && Math.sign(x.amt) === Math.sign(o.amt) && days(o.date, x.date) <= window);
        let hit = null;
        for (let i = 0; i < near.length && !hit; i++) for (let j = i + 1; j < near.length; j++) if (same(near[i].amt + near[j].amt, o.amt)) { hit = [near[i], near[j]]; break; }
        if (hit) { usedOne.add(o.id); hit.forEach((x) => usedMany.add(x.id)); groupList.push(flip ? { a: hit, b: [o] } : { a: [o], b: hit }); }
      }
    };
    tryGroups(A, B, usedA, usedB, false);
    tryGroups(B, A, usedB, usedA, true);
  }
  return { pairs, diffs: diffList, groups: groupList, onlyA: A.filter((a) => !usedA.has(a.id)), onlyB: B.filter((b) => !usedB.has(b.id)) };
}

// ---------------------------------------------------------------- reading ledger-like tables
export const LEDGER_FIELDS = [
  ['date', 'Date', true], ['desc', 'Particulars / narration'], ['ref', 'Reference / cheque / voucher no.'], ['type', 'Voucher type'],
  ['debit', 'Debit / withdrawal'], ['credit', 'Credit / deposit'], ['amount', 'Amount (signed or Dr/Cr)'], ['drcr', 'Dr/Cr column'], ['balance', 'Balance'],
];
const PATTERNS = {
  date: [[/^(txn|tran|transaction|posting|value|voucher|vch|entry|doc|document)? ?date$/, 10], [/\bdate\b/, 6]],
  desc: [[/^(particulars|narration|description|details|remarks|transaction details|transaction remarks|account|ledger|memo|label)$/, 10], [/narration|description|particular|remark|details/, 7]],
  ref: [[/(chq|cheque|check|ref|reference|utr|instrument|vch|voucher|doc|document|bill|invoice|inv)\.? ?(\/ ?ref\.? ?)?(no|num|number|#)\.?\b|^(ref|reference|cheque|chq|utr)$/, 10], [/\b(no|number)\b/, 3]],
  type: [[/^(vch|voucher|transaction|txn|entry|doc|document|journal) ?type$|^type$/, 9]],
  debit: [[/^(debit|dr|withdrawal|withdrawals|withdrawal amt|debit amount|debit amt|dr amount|payments?|paid out|money out)$/, 10], [/withdraw|\bdebit\b|\bdr\b/, 8]],
  credit: [[/^(credit|cr|deposit|deposits|deposit amt|credit amount|credit amt|cr amount|receipts?|paid in|money in)$/, 10], [/deposit|\bcredit\b|\bcr\b/, 8]],
  amount: [[/^(amount|txn amount|transaction amount|amount inr|value)$/, 8], [/\bamount\b/, 4]],
  drcr: [[/^(dr ?\/ ?cr|cr ?\/ ?dr|dr cr|type of txn|debit credit|d ?\/ ?c|txn type)$/, 9]],
  balance: [[/balance/, 9]],
};
const EXCLUDE = { date: /value|due/, amount: /balance/, debit: /balance|credit/, credit: /balance|debit|card/, desc: /date|amount|balance/, ref: /date|amount|type/ };

export const detectLedger = (rows) => {
  const det = detectBy(rows, LEDGER_FIELDS, PATTERNS, EXCLUDE);
  const hasAmt = 'debit' in det.map || 'credit' in det.map || 'amount' in det.map;
  return { ...det, ok: det.ok && hasAmt, missing: hasAmt ? det.missing : [...det.missing, 'debit'] };
};

/**
 * Rows to entries with amt = debit - credit (a bank book's receipts and a bank statement's deposits are then
 * both of the sign chosen by `flip`). Opening and closing balance rows are kept apart.
 */
export function ledgerEntries(rows, { headerRow, map }, { flip = false, docs = false } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [], opening = []; let lastBal = null;
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const desc = String(get(r, 'desc') ?? '').trim();
    const ref = String(get(r, 'ref') ?? '').trim();
    let amt = null;
    const dr = parseAmount(get(r, 'debit')), cr = parseAmount(get(r, 'credit'));
    if (dr !== null || cr !== null) amt = (dr || 0) - (cr || 0);
    else {
      const a = parseAmount(get(r, 'amount'));
      if (a !== null) {
        const side = String(get(r, 'drcr') ?? '').trim().toLowerCase() || (String(get(r, 'amount')).match(/\b(dr|cr)\.?\s*$/i)?.[1] || '').toLowerCase();
        amt = side.startsWith('c') ? -Math.abs(a) : side.startsWith('d') ? Math.abs(a) : a;
      }
    }
    const bal = parseAmount(get(r, 'balance'));
    if (bal !== null) lastBal = bal;
    const date = parseDate(get(r, 'date'));
    if (/opening balance|balance b\/?f|brought forward|^b\/f/i.test(desc)) { if (amt !== null) opening.push(flip ? -amt : amt); continue; }
    if (/closing balance|balance c\/?f|carried forward|grand total|^total$/i.test(desc) || (!date && /total/i.test(String(r.join(' '))))) continue;
    if (!date || amt === null || Math.abs(amt) < 0.005) continue;
    amt = r2(flip ? -amt : amt);
    out.push({ id: out.length, row: i + 1, date, amt, ref, desc, bal, type: String(get(r, 'type') ?? '').trim(), keys: refKeys(ref, desc, { docs }) });
  }
  // The closing balance is the balance on the latest row, whichever way the statement is sorted.
  const withBal = out.filter((e) => e.bal !== null);
  let closing = null;
  if (withBal.length) {
    const desc = withBal.length > 1 && withBal[0].date > withBal[withBal.length - 1].date;
    closing = desc ? withBal[0].bal : withBal[withBal.length - 1].bal;
  } else closing = lastBal;
  return { entries: out, opening: r2(opening.reduce((s, x) => s + x, 0)), closingBalance: closing };
}
