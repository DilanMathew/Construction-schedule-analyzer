// Three-way match: purchase orders, goods receipts (GRN) and supplier invoices, line by line on PO number and item.
// Holds invoices that bill more than was received or ordered or above the PO price, invoices without a PO and
// duplicates; lists goods received but not invoiced (the GRNI accrual) and open PO quantities. Pure, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

const P = {
  po: [[/^(po|po no|po number|purchase order|purchase order no|order no|order number|po ref)$/, 10], [/\bpo\b|purchase order|order no/, 8]],
  item: [[/^(item|item code|material|material code|sku|product code|part no|item no|code)$/, 10], [/item|material|sku|part/, 6]],
  desc: [[/^(description|item description|item name|material description|product)$/, 9], [/descri|item name/, 6]],
  qty: [[/^(qty|quantity|order qty|po qty|ordered qty|received qty|grn qty|invoice qty|billed qty|qty received|qty invoiced)$/, 10], [/qty|quantity/, 7]],
  rate: [[/^(rate|price|unit price|unit rate|po rate|invoice rate|rate per unit)$/, 10], [/rate|price/, 6]],
  amount: [[/^(amount|value|line value|taxable value|basic amount|net amount)$/, 9], [/amount|value/, 5]],
  vendor: [[/^(vendor|supplier|party|vendor name|supplier name)$/, 10], [/vendor|supplier|party/, 7]],
  date: [[/^(date|po date|grn date|invoice date|receipt date|bill date)$/, 10], [/date/, 5]],
  doc: [[/^(grn|grn no|grn number|mrn|receipt no|invoice no|invoice number|bill no|bill number|document no)$/, 10], [/grn|mrn|receipt no|invoice no|bill no/, 8]],
};
const pick = (keys) => keys.map(([k, l, q]) => [k, l, q]);
export const PO_FIELDS = pick([['po', 'PO number', true], ['item', 'Item / material code', true], ['desc', 'Description'], ['qty', 'Ordered quantity', true], ['rate', 'PO rate', true], ['vendor', 'Vendor'], ['date', 'PO date']]);
export const GRN_FIELDS = pick([['doc', 'GRN number'], ['po', 'PO number', true], ['item', 'Item / material code', true], ['qty', 'Received quantity', true], ['date', 'GRN date']]);
export const INV_FIELDS = pick([['doc', 'Invoice number', true], ['po', 'PO number'], ['item', 'Item / material code', true], ['qty', 'Invoiced quantity', true], ['rate', 'Invoice rate'], ['amount', 'Amount'], ['vendor', 'Vendor'], ['date', 'Invoice date']]);
const ex = { po: /grn|invoice|bill/, item: /descri|name/, desc: /code/, doc: /\bpo\b|order/, vendor: /code/ };
export const detectPo = (rows) => detectBy(rows, PO_FIELDS, P, { ...ex, doc: /.^/ });
export const detectGrn = (rows) => detectBy(rows, GRN_FIELDS, P, ex);
export const detectInv = (rows) => detectBy(rows, INV_FIELDS, P, ex);

const normPo = (v) => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^0+(?=\d)/, '');
const normItem = (v) => String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
export function linesFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const item = String(get(r, 'item') ?? '').trim();
    const qty = parseAmount(get(r, 'qty'));
    if (!item || !qty || /^(grand )?total\b/i.test(item)) continue;
    let rate = parseAmount(get(r, 'rate'));
    const amount = parseAmount(get(r, 'amount'));
    if (!rate && amount) rate = amount / qty;
    out.push({ row: i + 1, po: String(get(r, 'po') ?? '').trim(), poKey: normPo(get(r, 'po')), item, itemKey: normItem(item), desc: String(get(r, 'desc') ?? '').trim(), qty: r2(qty),
      rate: r2(rate || 0), amount: r2(amount || (rate || 0) * qty), vendor: String(get(r, 'vendor') ?? '').trim(), date: parseDate(get(r, 'date')), doc: String(get(r, 'doc') ?? '').trim() });
  }
  return out;
}

export const TW_CHECKS = {
  noPo: { label: 'Invoice with no matching PO line', tone: 'fail', hold: true },
  overReceived: { label: 'Invoiced more than received', tone: 'fail', hold: true },
  overOrdered: { label: 'Invoiced more than ordered', tone: 'fail', hold: true },
  price: { label: 'Invoice rate above the PO rate', tone: 'fail', hold: true },
  duplicate: { label: 'Same invoice number twice from a vendor', tone: 'fail', hold: true },
  excessReceipt: { label: 'Received more than ordered', tone: 'warn' },
  grni: { label: 'Received, not yet invoiced (accrue)', tone: 'info' },
  openPo: { label: 'Ordered, not yet received', tone: 'info' },
};

/** opts: { qtyTol (%), priceTol (%) }. */
export function threeWay(pos, grns, invs, { qtyTol = 0, priceTol = 1 } = {}) {
  const k = (x) => `${x.poKey}|${x.itemKey}`;
  const lines = new Map();
  const line = (key, src) => { if (!lines.has(key)) lines.set(key, { key, po: src.po, item: src.item, desc: src.desc || '', vendor: src.vendor || '', ordered: 0, poValue: 0, received: 0, invoiced: 0, invValue: 0, invs: [], inPo: false }); return lines.get(key); };
  for (const x of pos) { const l = line(k(x), x); l.ordered = r2(l.ordered + x.qty); l.poValue = r2(l.poValue + x.qty * x.rate); l.inPo = true; l.desc ||= x.desc; l.vendor ||= x.vendor; }
  for (const x of grns) { const l = line(k(x), x); l.received = r2(l.received + x.qty); }
  // An invoice line without a PO number takes the PO line of the same item if exactly one exists.
  const byItem = new Map();
  for (const l of lines.values()) if (l.inPo) { const it = l.key.split('|')[1]; byItem.set(it, byItem.has(it) ? null : l.key); }
  const flags = [];
  const seen = new Map();
  for (const x of invs) {
    let key = k(x);
    if (!x.poKey && byItem.get(x.itemKey)) key = byItem.get(x.itemKey);
    const l = line(key, x);
    l.invoiced = r2(l.invoiced + x.qty); l.invValue = r2(l.invValue + x.qty * x.rate); l.invs.push(x);
    const dk = `${(x.vendor || l.vendor).toLowerCase()}|${x.doc.toUpperCase().replace(/[^0-9A-Z]/g, '')}|${x.itemKey}`;
    if (x.doc && seen.has(dk)) flags.push({ check: 'duplicate', line: l, inv: x, amount: r2(x.qty * x.rate), note: `Also on row ${seen.get(dk).row}` });
    else seen.set(dk, x);
  }
  const tol = (q) => q * qtyTol / 100;
  for (const l of lines.values()) {
    l.poRate = l.ordered ? r2(l.poValue / l.ordered) : 0;
    l.invRate = l.invoiced ? r2(l.invValue / l.invoiced) : 0;
    if (l.invoiced && !l.inPo) { flags.push({ check: 'noPo', line: l, amount: l.invValue }); continue; }
    if (l.invoiced > l.received + tol(l.received)) flags.push({ check: 'overReceived', line: l, qty: r2(l.invoiced - l.received), amount: r2((l.invoiced - l.received) * l.invRate) });
    if (l.invoiced > l.ordered + tol(l.ordered)) flags.push({ check: 'overOrdered', line: l, qty: r2(l.invoiced - l.ordered), amount: r2((l.invoiced - l.ordered) * l.invRate) });
    if (l.invoiced && l.invRate > l.poRate * (1 + priceTol / 100)) flags.push({ check: 'price', line: l, amount: r2((l.invRate - l.poRate) * l.invoiced), note: `₹${l.invRate} against ₹${l.poRate}` });
    if (l.received > l.ordered + tol(l.ordered)) flags.push({ check: 'excessReceipt', line: l, qty: r2(l.received - l.ordered), amount: r2((l.received - l.ordered) * l.poRate) });
    if (l.received > l.invoiced) flags.push({ check: 'grni', line: l, qty: r2(l.received - l.invoiced), amount: r2((l.received - l.invoiced) * l.poRate) });
    if (l.ordered > l.received) flags.push({ check: 'openPo', line: l, qty: r2(l.ordered - l.received), amount: r2((l.ordered - l.received) * l.poRate) });
  }
  const order = Object.keys(TW_CHECKS);
  flags.sort((a, b) => order.indexOf(a.check) - order.indexOf(b.check) || b.amount - a.amount);
  const all = [...lines.values()];
  const held = new Set(flags.filter((f) => TW_CHECKS[f.check].hold).map((f) => f.line.key));
  const counts = Object.fromEntries(order.map((c) => [c, flags.filter((f) => f.check === c).length]));
  const sum = (c) => r2(flags.filter((f) => f.check === c).reduce((s, f) => s + f.amount, 0));
  const invTotal = r2(all.reduce((s, l) => s + l.invValue, 0));
  const heldValue = r2(all.filter((l) => held.has(l.key)).reduce((s, l) => s + l.invValue, 0));
  return { lines: all, flags, counts, summary: { lines: all.length, invoiced: invTotal, held: held.size, heldValue, clearValue: r2(invTotal - heldValue), overbilled: r2(sum('overReceived') + sum('price')),
    grni: sum('grni'), openPo: sum('openPo'), matched: all.filter((l) => l.invoiced && !held.has(l.key)).length } };
}

export function threeWaySheets(res) {
  return [
    { name: 'Exceptions', rows: [['Check', 'PO', 'Item', 'Description', 'Vendor', 'Ordered', 'Received', 'Invoiced', 'PO rate', 'Invoice rate', 'Qty', 'Amount', 'Note'],
      ...res.flags.map((f) => [TW_CHECKS[f.check].label, f.line.po, f.line.item, f.line.desc, f.line.vendor, f.line.ordered, f.line.received, f.line.invoiced, f.line.poRate, f.line.invRate, f.qty ?? '', f.amount, f.note || ''])] },
    { name: 'Lines', rows: [['PO', 'Item', 'Description', 'Vendor', 'Ordered', 'Received', 'Invoiced', 'PO rate', 'Invoice rate', 'Invoice value'], ...res.lines.map((l) => [l.po, l.item, l.desc, l.vendor, l.ordered, l.received, l.invoiced, l.poRate, l.invRate, l.invValue])] },
  ];
}
