// Year-end restatement of foreign currency items (Ind AS 21 / AS 11): monetary items (receivables, payables,
// loans, bank balances in foreign currency) at the closing rate, with the exchange difference to profit and loss.
// Non-monetary items (advances paid or received for goods and services) stay at the historical rate.
// Pure functions, no DOM. Closing rates are typed by the user (RBI reference or FEDAI rates).
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const FX_FIELDS = [['party', 'Party / account', true], ['type', 'Type (receivable, payable, loan, bank, advance)'], ['currency', 'Currency', true], ['fc', 'Amount in foreign currency', true],
  ['rate', 'Booked rate'], ['inr', 'Booked amount in ₹'], ['date', 'Date'], ['ref', 'Reference']];
const PATTERNS = {
  party: [[/^(party|party name|customer|vendor|supplier|account|ledger|name|counterparty)$/, 10], [/party|customer|vendor|supplier|ledger|account/, 6]],
  type: [[/^(type|nature|item type|category|class)$/, 10], [/type|nature|category/, 6]],
  currency: [[/^(currency|ccy|curr|fc|foreign currency|currency code)$/, 10], [/currency|ccy/, 8]],
  fc: [[/^(fc amount|amount in fc|foreign currency amount|amount fc|amount \(fc\)|fcy amount|amount in foreign currency|document currency amount|amount in doc currency)$/, 10], [/fc|fcy|foreign|document currency|doc currency/, 8]],
  rate: [[/^(rate|booked rate|exchange rate|conversion rate|historical rate|rate booked|ex rate)$/, 10], [/rate/, 6]],
  inr: [[/^(inr|amount inr|inr amount|amount in inr|booked inr|local currency amount|amount in local currency|book value)$/, 10], [/inr|local currency|rs/, 7]],
  date: [[/^(date|invoice date|document date|booking date)$/, 10], [/date/, 5]],
  ref: [[/^(reference|ref|invoice no|document no|bill no)$/, 10], [/ref|invoice|document|bill/, 5]],
};
export const detectFx = (rows) => detectBy(rows, FX_FIELDS, PATTERNS, { party: /currency|amount|rate|date|type/, fc: /inr|rate/, inr: /rate|fc|foreign/ });

export const FX_TYPES = {
  receivable: { label: 'Receivable', asset: true, monetary: true }, payable: { label: 'Payable', asset: false, monetary: true },
  loanGiven: { label: 'Loan given', asset: true, monetary: true }, loanTaken: { label: 'Loan taken (ECB, buyer\'s credit)', asset: false, monetary: true },
  bank: { label: 'Bank balance (EEFC, foreign account)', asset: true, monetary: true },
  advPaid: { label: 'Advance paid', asset: true, monetary: false }, advRecd: { label: 'Advance received', asset: false, monetary: false },
};
export const typeOf = (s, fallback = 'receivable') => {
  const t = String(s ?? '').toLowerCase();
  if (/advance.*(paid|given|to supplier|vendor)|prepaid|capital advance/.test(t)) return 'advPaid';
  if (/advance.*(rec|from customer)|customer advance/.test(t)) return 'advRecd';
  if (/loan.*(given|to)|loan receivable/.test(t)) return 'loanGiven';
  if (/loan|ecb|borrow|buyer'?s credit|packing credit|pcfc/.test(t)) return 'loanTaken';
  if (/bank|eefc|nostro|cash/.test(t)) return 'bank';
  if (/payab|creditor|vendor|supplier|import/.test(t)) return 'payable';
  if (/receiv|debtor|customer|export/.test(t)) return 'receivable';
  return fallback;
};

export function fxFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const party = String(get(r, 'party') ?? '').trim();
    const ccy = String(get(r, 'currency') ?? '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
    const fc = parseAmount(get(r, 'fc'));
    if (!party || !ccy || !fc || ccy === 'INR' || /^(grand )?total\b/i.test(party)) continue;
    const rate = parseAmount(get(r, 'rate')), inr = parseAmount(get(r, 'inr'));
    out.push({ row: i + 1, party, type: typeOf(get(r, 'type'), fc < 0 ? 'payable' : 'receivable'), currency: ccy, fc: Math.abs(fc),
      booked: inr ? Math.abs(inr) : rate ? r2(Math.abs(fc) * rate) : null, date: parseDate(get(r, 'date')), ref: String(get(r, 'ref') ?? '').trim() });
  }
  return out;
}

/** items: fxFromRows; closing: { USD: 83.5, ... }. */
export function revalue(items, closing) {
  const rows = [], missing = new Set();
  for (const x of items) {
    const t = FX_TYPES[x.type] || FX_TYPES.receivable;
    const rate = +closing[x.currency] || 0;
    if (!t.monetary) { rows.push({ ...x, label: t.label, closingRate: rate, restated: x.booked, diff: 0, note: 'Non-monetary: stays at the historical rate.' }); continue; }
    if (!rate) { missing.add(x.currency); rows.push({ ...x, label: t.label, closingRate: null, restated: null, diff: null, note: 'Type the closing rate for this currency.' }); continue; }
    if (x.booked === null) { rows.push({ ...x, label: t.label, closingRate: rate, restated: r2(x.fc * rate), diff: null, note: 'No booked rate or ₹ amount: the difference cannot be worked out.' }); continue; }
    const restated = r2(x.fc * rate);
    const diff = r2(t.asset ? restated - x.booked : x.booked - restated);
    rows.push({ ...x, label: t.label, closingRate: rate, restated, diff, note: '' });
  }
  const byCcy = [...new Set(items.map((x) => x.currency))].map((c) => {
    const xs = rows.filter((x) => x.currency === c && x.diff !== null);
    return { currency: c, items: rows.filter((x) => x.currency === c).length, rate: +closing[c] || null, gain: r2(xs.filter((x) => x.diff > 0).reduce((s, x) => s + x.diff, 0)), loss: r2(xs.filter((x) => x.diff < 0).reduce((s, x) => s + x.diff, 0)) };
  });
  const net = r2(rows.reduce((s, x) => s + (x.diff || 0), 0));
  return { rows, byCcy, missing: [...missing], summary: { items: items.length, gain: r2(byCcy.reduce((s, c) => s + c.gain, 0)), loss: r2(byCcy.reduce((s, c) => s + c.loss, 0)), net, nonMonetary: rows.filter((x) => !(FX_TYPES[x.type] || {}).monetary).length } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function fxSheets(res, { asOf = '' } = {}) {
  const s = res.summary;
  return [
    { name: 'Restatement', rows: [['Party', 'Type', 'Reference', 'Date', 'Currency', 'Foreign amount', 'Booked ₹', 'Closing rate', 'Restated ₹', 'Gain / (loss)', 'Note'],
      ...res.rows.map((x) => [x.party, x.label, x.ref, d(x.date), x.currency, x.fc, x.booked ?? '', x.closingRate ?? '', x.restated ?? '', x.diff ?? '', x.note])] },
    { name: 'By currency', rows: [['Currency', 'Items', 'Closing rate', 'Gains', 'Losses', 'Net'], ...res.byCcy.map((c) => [c.currency, c.items, c.rate ?? '', c.gain, c.loss, r2(c.gain + c.loss)])] },
    { name: 'Entry', rows: [['As at', d(asOf)], [s.net >= 0 ? 'Dr Receivables / payables (net), Cr Foreign exchange gain' : 'Dr Foreign exchange loss, Cr Receivables / payables (net)', Math.abs(s.net)],
      ['Gains', s.gain], ['Losses', s.loss], [], ['Monetary items at the closing rate (Ind AS 21 / AS 11). Reverse the entry on the first day of the next period if your books revalue each period. Not advice.']] },
  ];
}
