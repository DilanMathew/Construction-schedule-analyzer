// Physical stock count reconciliation: book stock against the count sheet, item by item (and location if given).
// Shortages and excesses in quantity and value, items not counted and items counted but not in the books,
// variances beyond a tolerance, count accuracy and the adjustment entry. Pure functions, no DOM.
import { parseAmount, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const SC_FIELDS = [['item', 'Item code', true], ['name', 'Item name'], ['location', 'Location / bin'], ['unit', 'Unit'], ['book', 'Book quantity'], ['counted', 'Counted quantity'], ['rate', 'Rate / unit cost'], ['value', 'Book value']];
const PATTERNS = {
  item: [[/^(item|item code|code|sku|material|material code|part no|product code|item no)$/, 10], [/item code|sku|material|part no|product code/, 8], [/code/, 5]],
  name: [[/^(item name|description|name|item description|material description|product)$/, 10], [/descri|name/, 6]],
  location: [[/^(location|bin|godown|warehouse|store|rack|site|plant)$/, 10], [/location|bin|godown|warehouse|store/, 7]],
  unit: [[/^(unit|uom|uqc|units)$/, 10]],
  book: [[/^(book qty|book quantity|system qty|system quantity|closing qty|closing stock|qty as per books|stock qty|book stock|quantity|qty)$/, 10], [/book|system|closing/, 7]],
  counted: [[/^(counted|counted qty|physical|physical qty|physical quantity|count|actual qty|qty counted|physical stock)$/, 10], [/count|physical|actual/, 8]],
  rate: [[/^(rate|unit cost|cost|unit rate|price|valuation rate|wac|average cost)$/, 10], [/rate|cost|price/, 6]],
  value: [[/^(value|book value|closing value|amount|stock value)$/, 10], [/value|amount/, 5]],
};
export const detectStock = (rows) => detectBy(rows, SC_FIELDS, PATTERNS, { item: /name|descri/, name: /code/, book: /count|physical|actual|value|rate/, counted: /book|system/, value: /rate/ });

export function stockFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const item = String(get(r, 'item') ?? '').trim();
    if (!item || /^(grand )?total\b/i.test(item)) continue;
    const book = parseAmount(get(r, 'book')), counted = parseAmount(get(r, 'counted'));
    const value = parseAmount(get(r, 'value'));
    let rate = parseAmount(get(r, 'rate'));
    if (!rate && value && book) rate = value / book;
    out.push({ row: i + 1, item, key: item.toUpperCase().replace(/\s/g, ''), name: String(get(r, 'name') ?? '').trim(), location: String(get(r, 'location') ?? '').trim(), unit: String(get(r, 'unit') ?? '').trim(),
      book: Number.isFinite(book) ? book : null, counted: 'counted' in map && String(get(r, 'counted') ?? '').trim() !== '' && Number.isFinite(counted) ? counted : null, rate: r2(rate || 0) });
  }
  return out;
}

export const SC_STATUS = {
  shortage: { label: 'Shortage', tone: 'fail' },
  excess: { label: 'Excess', tone: 'warn' },
  notCounted: { label: 'In books, not counted', tone: 'warn' },
  notInBooks: { label: 'Counted, not in books', tone: 'warn' },
  ok: { label: 'Agrees', tone: 'pass' },
};

/**
 * book: lines with `book` (and possibly `counted`); count: optional second list with `counted`. Lines join on item
 * (and location when both lists carry one). opts: { tolPct, tolValue, byLocation }.
 */
export function reconcileCount(book, count = [], { tolPct = 0, tolValue = 0, byLocation = true } = {}) {
  const useLoc = byLocation && book.some((x) => x.location) && (!count.length || count.some((x) => x.location));
  const k = (x) => (useLoc ? `${x.key}@${x.location.toUpperCase()}` : x.key);
  const M = new Map();
  const get = (x) => { const key = k(x); if (!M.has(key)) M.set(key, { key, item: x.item, name: x.name, location: useLoc ? x.location : '', unit: x.unit, book: 0, counted: null, rate: 0, inBook: false }); return M.get(key); };
  for (const x of book) {
    const l = get(x);
    if (x.book !== null) { l.book = r2(l.book + x.book); l.inBook = true; }
    if (x.counted !== null) l.counted = r2((l.counted || 0) + x.counted);
    l.rate ||= x.rate; l.name ||= x.name; l.unit ||= x.unit;
  }
  for (const x of count) { const l = get(x); if (x.counted !== null) l.counted = r2((l.counted || 0) + x.counted); else if (x.book !== null) l.counted = r2((l.counted || 0) + x.book); l.rate ||= x.rate; l.name ||= x.name; }
  const lines = [...M.values()].map((l) => {
    const counted = l.counted ?? null;
    const diff = counted === null ? null : r2(counted - l.book);
    const value = diff === null ? r2(-l.book * l.rate) : r2(diff * l.rate);
    const pct = l.book ? r2((diff ?? -l.book) / l.book * 100) : null;
    // Within tolerance: every tolerance given (% and/or ₹) is met; with no tolerance only an exact count agrees.
    const within = diff === 0 || ((tolPct > 0 || tolValue > 0) && (!(tolPct > 0) || (pct !== null && Math.abs(pct) <= tolPct)) && (!(tolValue > 0) || Math.abs(value) <= tolValue));
    let status;
    if (!l.inBook && counted) status = 'notInBooks';
    else if (counted === null) status = l.book ? 'notCounted' : 'ok';
    else status = within ? 'ok' : diff < 0 ? 'shortage' : 'excess';
    return { ...l, diff, value, pct, status, bookValue: r2(l.book * l.rate), countValue: counted === null ? 0 : r2(counted * l.rate) };
  });
  const order = ['shortage', 'excess', 'notCounted', 'notInBooks', 'ok'];
  lines.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || Math.abs(b.value) - Math.abs(a.value));
  const counts = Object.fromEntries(order.map((s) => [s, lines.filter((x) => x.status === s).length]));
  const sum = (f) => r2(lines.filter(f).reduce((s, x) => s + x.value, 0));
  const counted = lines.filter((x) => x.counted !== null && x.inBook);
  const short = sum((x) => x.status === 'shortage'), excess = sum((x) => x.status === 'excess' || x.status === 'notInBooks');
  return { lines, counts, useLoc, summary: { items: lines.length, bookValue: r2(lines.reduce((s, x) => s + x.bookValue, 0)), countValue: r2(lines.reduce((s, x) => s + x.countValue, 0)), shortage: short, excess, net: r2(short + excess),
    accuracy: counted.length ? r2(counted.filter((x) => x.status === 'ok').length / counted.length * 100) : 0, notCounted: counts.notCounted, uncountedValue: r2(-sum((x) => x.status === 'notCounted')) } };
}

export function stockCountSheets(res) {
  return [
    { name: 'Count vs books', rows: [['Item', 'Name', ...(res.useLoc ? ['Location'] : []), 'Unit', 'Book qty', 'Counted qty', 'Difference', '%', 'Rate', 'Book value', 'Counted value', 'Value difference', 'Status'],
      ...res.lines.map((x) => [x.item, x.name, ...(res.useLoc ? [x.location] : []), x.unit, x.book, x.counted ?? '', x.diff ?? '', x.pct ?? '', x.rate, x.bookValue, x.countValue, x.value, SC_STATUS[x.status].label])] },
    { name: 'Adjustment', rows: [['Entry', 'Debit', 'Credit', 'Amount'], ['Shortages written off', 'Stock shortage / loss (P&L)', 'Inventory', -res.summary.shortage], ['Excesses brought in', 'Inventory', 'Stock excess (P&L)', res.summary.excess]] },
  ];
}
