// Bank reconciliation and party ledger reconciliation, on the two-sided matcher. Pure functions, no DOM.
import { r2, fmtDate } from './recon.js';
import { matchTwo } from './match2.js';

const sum = (list) => r2(list.reduce((s, e) => s + e.amt, 0));
const dc = (n) => `${Math.abs(r2(n)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${n < 0 ? 'Cr' : 'Dr'}`;

/**
 * book: { entries, opening } from the bank account in the books (receipts positive);
 * bank: { entries, closingBalance } from the statement (deposits positive).
 * bookBalance / bankBalance: closing balances; when missing they are taken from the files.
 */
export function bankRec(book, bank, { window = 7, bookBalance = null, bankBalance = null } = {}) {
  const m = matchTwo(book.entries, bank.entries, { window, groups: true });
  const bookBal = bookBalance !== null && bookBalance !== '' && !isNaN(+bookBalance) ? +bookBalance : r2(book.opening + sum(book.entries));
  const bankBal = bankBalance !== null && bankBalance !== '' && !isNaN(+bankBalance) ? +bankBalance : bank.closingBalance;
  const issued = m.onlyA.filter((e) => e.amt < 0), deposited = m.onlyA.filter((e) => e.amt > 0);
  const debits = m.onlyB.filter((e) => e.amt < 0), credits = m.onlyB.filter((e) => e.amt > 0);
  const computed = r2(bookBal - sum(m.onlyA) + sum(m.onlyB));
  return {
    ...m, bookBal, bankBal, computed, diff: bankBal === null ? null : r2(computed - bankBal),
    items: { issued, deposited, debits, credits },
    totals: { issued: -sum(issued), deposited: sum(deposited), debits: -sum(debits), credits: sum(credits) },
    counts: { book: book.entries.length, bank: bank.entries.length, matched: m.pairs.length + m.groups.reduce((s, g) => s + g.a.length, 0) },
  };
}

const lineRow = (e) => [fmtDate(e.date), e.desc, e.ref, Math.abs(e.amt)];
export function bankRecSheets(res, { asOf = '', account = '' } = {}) {
  const t = res.totals;
  const brs = [
    [`Bank reconciliation statement${account ? `: ${account}` : ''}${asOf ? ` as on ${fmtDate(asOf)}` : ''}`], [],
    ['Balance as per books', '', res.bookBal],
    ['Add: cheques issued but not yet presented (payments in books, not in bank)', '', t.issued],
    ['Add: credits in bank not in books (interest, direct receipts)', '', t.credits],
    ['Less: cheques deposited but not yet credited (receipts in books, not in bank)', '', -t.deposited],
    ['Less: debits in bank not in books (charges, direct debits)', '', -t.debits],
    ['Balance as per bank (worked out)', '', res.computed],
    ['Balance as per bank statement', '', res.bankBal ?? ''],
    ['Difference', '', res.diff ?? ''],
  ];
  const H = ['Date', 'Particulars', 'Reference', 'Amount'];
  return [
    { name: 'BRS', rows: brs },
    { name: 'Not presented', rows: [H, ...res.items.issued.map(lineRow)] },
    { name: 'Not credited', rows: [H, ...res.items.deposited.map(lineRow)] },
    { name: 'Bank debits not in books', rows: [H, ...res.items.debits.map(lineRow)] },
    { name: 'Bank credits not in books', rows: [H, ...res.items.credits.map(lineRow)] },
    { name: 'Matched', rows: [['Book date', 'Book particulars', 'Book ref', 'Bank date', 'Bank narration', 'Bank ref', 'Amount', 'Matched on'],
      ...res.pairs.map((p) => [fmtDate(p.a.date), p.a.desc, p.a.ref, fmtDate(p.b.date), p.b.desc, p.b.ref, p.a.amt, p.how]),
      ...res.groups.flatMap((g) => g.a.flatMap((a) => g.b.map((b) => [fmtDate(a.date), a.desc, a.ref, fmtDate(b.date), b.desc, b.ref, g.a.length > 1 ? a.amt : b.amt, 'two entries against one'])))] },
  ];
}

/** Rows for a Tally import of bank-only lines: Date, Narration, Reference, Withdrawal, Deposit. */
export const bankOnlyRows = (res) => [['Date', 'Narration', 'Reference', 'Withdrawal', 'Deposit'],
  ...res.onlyB.map((e) => [fmtDate(e.date), e.desc, e.ref, e.amt < 0 ? -e.amt : '', e.amt > 0 ? e.amt : ''])];

// ---------------------------------------------------------------- party ledger
const HINTS = [[/\btds\b|tax deducted/i, 'TDS: the other side books it when it shows in their Form 26AS/AIS'], [/debit ?note|\bdn\b/i, 'Debit note'], [/credit ?note|\bcn\b/i, 'Credit note'],
  [/discount|rebate|kasar|round/i, 'Discount or rounding'], [/payment|receipt|neft|rtgs|imps|upi|chq|cheque|bank/i, 'Payment or receipt'], [/journal|jv\b/i, 'Journal'],
  [/invoice|bill|sales|purchase|inv\b/i, 'Invoice']];
export const hint = (e) => (HINTS.find(([re]) => re.test(`${e.type} ${e.desc} ${e.ref}`)) || [null, ''])[1];

/**
 * ours: our ledger of the party (debit positive); theirs: the party's ledger of us, already mirrored
 * (their credit positive), so a bill appears with the same sign on both sides.
 */
export function ledgerRec(ours, theirs, { window = 30 } = {}) {
  const m = matchTwo(ours.entries, theirs.entries, { window, diffs: true, groups: true });
  const ourBal = r2(ours.opening + sum(ours.entries)), theirBal = r2(theirs.opening + sum(theirs.entries));
  const diffTotal = r2(m.diffs.reduce((s, d) => s + d.diff, 0));
  const explained = r2(ourBal - sum(m.onlyA) + sum(m.onlyB) + diffTotal);
  return { ...m, ourBal, theirBal, explained, unexplained: r2(theirBal - explained), diffTotal, openingGap: r2(theirs.opening - ours.opening),
    counts: { ours: ours.entries.length, theirs: theirs.entries.length } };
}

export function ledgerRecSheets(res, { party = '', asOf = '' } = {}) {
  const H = ['Date', 'Particulars', 'Reference', 'Debit', 'Credit', 'Likely reason'];
  const row = (e) => [fmtDate(e.date), e.desc, e.ref, e.amt > 0 ? e.amt : '', e.amt < 0 ? -e.amt : '', hint(e)];
  return [
    { name: 'Summary', rows: [[`Ledger reconciliation${party ? `: ${party}` : ''}${asOf ? ` as on ${fmtDate(asOf)}` : ''}`], [],
      ['Balance in our books', dc(res.ourBal)], ['Less: entries only in our books', dc(-sum(res.onlyA))], ['Add: entries only in their statement', dc(sum(res.onlyB))],
      ['Add: amount differences on the same document', dc(res.diffTotal)], ['Balance as per their statement (worked out)', dc(res.explained)], ['Balance as per their statement', dc(res.theirBal)],
      ['Not explained', res.unexplained], [], ['Amounts are shown as in our books: Dr means they owe us, Cr means we owe them.']] },
    { name: 'Only in our books', rows: [H, ...res.onlyA.map(row)] },
    { name: 'Only in their statement', rows: [H, ...res.onlyB.map(row)] },
    { name: 'Amount differences', rows: [['Our date', 'Our reference', 'Our amount', 'Their date', 'Their reference', 'Their amount', 'Difference'],
      ...res.diffs.map((d) => [fmtDate(d.a.date), d.a.ref, d.a.amt, fmtDate(d.b.date), d.b.ref, d.b.amt, d.diff])] },
    { name: 'Matched', rows: [['Our date', 'Our particulars', 'Our reference', 'Their date', 'Their reference', 'Amount', 'Matched on'], ...res.pairs.map((p) => [fmtDate(p.a.date), p.a.desc, p.a.ref, fmtDate(p.b.date), p.b.ref, p.a.amt, p.how])] },
  ];
}

/** A balance confirmation request for the party, from our books. */
export function confirmationText(res, { party = '', asOf = '', ourName = '' } = {}) {
  const amt = Math.abs(res.ourBal).toLocaleString('en-IN', { minimumFractionDigits: 2 });
  const side = res.ourBal < 0 ? 'payable by us to you' : res.ourBal > 0 ? 'receivable by us from you' : 'nil';
  return `Dear ${party || 'Sir/Madam'},\n\nSub: Confirmation of balance as on ${fmtDate(asOf) || '[date]'}\n\nAs per our books, the balance in your account as on ${fmtDate(asOf) || '[date]'} is ₹${amt} (${side}).${res.onlyA.length || res.onlyB.length || res.diffs.length ? ' We compared it with your statement and list the differences in the attached sheet.' : ''}\n\nPlease confirm the balance, or send your ledger of our account for the period so that we can reconcile it.\n\nRegards,\n${ourName || '[Your name]'}`;
}
