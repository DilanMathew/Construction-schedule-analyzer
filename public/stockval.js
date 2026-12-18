// Stock valuation from a stock movement register: FIFO and weighted average (perpetual) closing values, the age
// of the closing stock by FIFO layers, and slow-moving items. Pure functions, no DOM. AS 2 and Ind AS 2 allow
// FIFO or weighted average cost; stock is then carried at the lower of cost and net realisable value.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const STK_FIELDS = [['date', 'Date', true], ['item', 'Item', true], ['type', 'In/out or voucher type'], ['qtyIn', 'Quantity in'], ['qtyOut', 'Quantity out'],
  ['qty', 'Quantity (signed)'], ['rate', 'Rate'], ['value', 'Value'], ['unit', 'Unit']];
const PATTERNS = {
  date: [[/^(voucher |vch |posting |transaction |txn )?date$/, 10], [/date/, 5]],
  item: [[/^(item|item name|product|stock item|material|sku|article|item description|description|particulars)$/, 10], [/item|product|material|sku/, 7]],
  type: [[/^(voucher|vch|transaction|txn|movement|entry)? ?type$|^(in ?\/ ?out|direction)$/, 10]],
  qtyIn: [[/(inward|receipt|received|purchase|in) ?(qty|quantity)|(qty|quantity) ?(in|inward|received)\b|^inwards?$|^receipts?$/, 10]],
  qtyOut: [[/(outward|issue|issued|sale|sold|out|consumption) ?(qty|quantity)|(qty|quantity) ?(out|outward|issued)\b|^outwards?$|^issues?$/, 10]],
  qty: [[/^(qty|quantity)$/, 9]], rate: [[/^(rate|unit cost|cost|price|unit price|rate per unit)$/, 10], [/\brate\b/, 7]],
  value: [[/^(value|amount|cost value|total value|total cost)$/, 9], [/value|amount/, 5]], unit: [[/^(unit|uom|uqc)$/, 10]],
};
export const detectStock = (rows) => {
  const det = detectBy(rows, STK_FIELDS, PATTERNS, { item: /date|qty|quantity|rate|value|type|code/, value: /rate/ });
  const hasQty = ['qtyIn', 'qtyOut', 'qty'].some((f) => f in det.map);
  return { ...det, ok: det.ok && hasQty, missing: hasQty ? det.missing : [...det.missing, 'qty'] };
};

const OUT_RE = /\b(out|outward|issue|sale|sales|sold|consum|delivery|dispatch|transfer out|debit note|purchase return|rejection out)/i;
export function movementsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const item = String(get(r, 'item') ?? '').trim(), date = parseDate(get(r, 'date'));
    if (!item || !date || /^(grand )?total/i.test(item)) continue;
    const type = String(get(r, 'type') ?? '').trim();
    const qi = parseAmount(get(r, 'qtyIn')), qo = parseAmount(get(r, 'qtyOut')), q = parseAmount(get(r, 'qty'));
    let qty = null;
    if (qi || qo) qty = (qi || 0) - (qo || 0);
    else if (q !== null) qty = type && OUT_RE.test(type) ? -Math.abs(q) : type && /\b(in|inward|receipt|purchase|opening|production|sales return|credit note)\b/i.test(type) ? Math.abs(q) : q;
    if (!qty) continue;
    let rate = parseAmount(get(r, 'rate'));
    const value = parseAmount(get(r, 'value'));
    if ((rate === null || rate === 0) && value) rate = Math.abs(value / qty);
    out.push({ i: out.length, row: i + 1, date, item, type, qty, rate: rate === null ? null : Math.abs(rate), unit: String(get(r, 'unit') ?? '').trim(), opening: /opening/i.test(type) });
  }
  return out;
}

const DAY = 864e5;
export const AGE_BUCKETS = ['0-90 days', '91-180 days', '181-365 days', 'Over 1 year'];
const ageBucket = (d) => (d <= 90 ? 0 : d <= 180 ? 1 : d <= 365 ? 2 : 3);

/** Values each item at asOf (movements after asOf are ignored). slowDays: no issue for this long marks slow-moving. */
export function valueStock(moves, { asOf = null, slowDays = 180 } = {}) {
  const items = new Map();
  const warnings = [];
  const sorted = moves.filter((m) => !asOf || m.date <= asOf).sort((a, b) => a.date.localeCompare(b.date) || (b.qty > 0) - (a.qty > 0) || a.i - b.i);
  const end = asOf || (sorted.length ? sorted[sorted.length - 1].date : null);
  for (const m of sorted) {
    if (!items.has(m.item)) items.set(m.item, { item: m.item, unit: m.unit, layers: [], qty: 0, avgQty: 0, avgVal: 0, inQty: 0, outQty: 0, inVal: 0, cogsFifo: 0, cogsAvg: 0, lastIn: null, lastOut: null, lastRate: 0, negative: false });
    const it = items.get(m.item);
    if (m.qty > 0) {
      const rate = m.rate ?? it.lastRate;
      if (m.rate === null) warnings.push(`${m.item}: receipt on ${m.date} (row ${m.row}) has no rate; the last rate was used.`);
      it.layers.push({ date: m.date, qty: m.qty, rate });
      it.qty = r2(it.qty + m.qty); it.inQty = r2(it.inQty + m.qty); it.inVal = r2(it.inVal + m.qty * rate);
      it.avgVal = r2(it.avgVal + m.qty * rate); it.avgQty = r2(it.avgQty + m.qty);
      it.lastIn = m.date; it.lastRate = rate;
    } else {
      let need = -m.qty;
      it.outQty = r2(it.outQty + need); it.lastOut = m.date;
      const avg = it.avgQty > 0 ? it.avgVal / it.avgQty : it.lastRate;
      it.cogsAvg = r2(it.cogsAvg + need * avg);
      it.avgVal = r2(it.avgVal - need * avg); it.avgQty = r2(it.avgQty - need);
      while (need > 1e-9 && it.layers.length) {
        const L = it.layers[0], take = Math.min(L.qty, need);
        it.cogsFifo = r2(it.cogsFifo + take * L.rate); L.qty = r2(L.qty - take); need = r2(need - take);
        if (L.qty <= 1e-9) it.layers.shift();
      }
      if (need > 1e-9) { it.cogsFifo = r2(it.cogsFifo + need * it.lastRate); if (!it.negative) warnings.push(`${m.item}: issues exceed receipts on ${m.date} (row ${m.row}): stock went negative.`); it.negative = true; }
      it.qty = r2(it.qty + m.qty);
    }
  }
  const out = [...items.values()].map((it) => {
    const fifo = r2(it.layers.reduce((s, L) => s + L.qty * L.rate, 0));
    const ages = AGE_BUCKETS.map(() => 0);
    for (const L of it.layers) { const b = ageBucket(Math.round((Date.parse(end) - Date.parse(L.date)) / DAY)); ages[b] = r2(ages[b] + L.qty * L.rate); }
    const qty = Math.max(0, it.qty);
    const avg = qty > 0 && it.avgQty > 0 ? r2(it.avgVal) : 0;
    const lastMove = it.lastOut || it.lastIn;
    const idle = it.lastOut ? Math.round((Date.parse(end) - Date.parse(it.lastOut)) / DAY) : it.lastIn ? Math.round((Date.parse(end) - Date.parse(it.lastIn)) / DAY) : 0;
    return { item: it.item, unit: it.unit, inQty: it.inQty, outQty: it.outQty, qty: it.qty, fifo, fifoRate: qty ? r2(fifo / qty) : 0, avg, avgRate: qty ? r2(avg / qty) : 0,
      cogsFifo: it.cogsFifo, cogsAvg: it.cogsAvg, ages, lastIn: it.lastIn, lastOut: it.lastOut, lastMove, idle, slow: qty > 0 && idle >= slowDays, negative: it.negative };
  }).sort((a, b) => b.fifo - a.fifo);
  const tot = (k) => r2(out.reduce((s, x) => s + x[k], 0));
  return { asOf: end, items: out, warnings, totals: { fifo: tot('fifo'), avg: tot('avg'), cogsFifo: tot('cogsFifo'), cogsAvg: tot('cogsAvg'),
    ages: AGE_BUCKETS.map((_, i) => r2(out.reduce((s, x) => s + x.ages[i], 0))), slow: out.filter((x) => x.slow).length, slowValue: r2(out.filter((x) => x.slow).reduce((s, x) => s + x.fifo, 0)) } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function stockSheets(res) {
  return [
    { name: 'Valuation', rows: [['Item', 'Unit', 'Received', 'Issued', 'Closing qty', 'FIFO value', 'FIFO rate', 'Weighted average value', 'Average rate', 'Cost of issues (FIFO)', 'Cost of issues (average)', 'Last receipt', 'Last issue', 'Days since last issue', 'Slow-moving'],
      ...res.items.map((x) => [x.item, x.unit, x.inQty, x.outQty, x.qty, x.fifo, x.fifoRate, x.avg, x.avgRate, x.cogsFifo, x.cogsAvg, d(x.lastIn), d(x.lastOut), x.idle, x.slow ? 'Yes' : '']),
      ['Total', '', '', '', '', res.totals.fifo, '', res.totals.avg, '', res.totals.cogsFifo, res.totals.cogsAvg]] },
    { name: 'Ageing (FIFO)', rows: [['Item', 'Closing qty', ...AGE_BUCKETS, 'Total'], ...res.items.map((x) => [x.item, x.qty, ...x.ages, x.fifo]), ['Total', '', ...res.totals.ages, res.totals.fifo]] },
    { name: 'Notes', rows: [[`Stock as on ${d(res.asOf)}`], ['Cost by FIFO and by weighted average (perpetual). Value stock at the lower of cost and net realisable value (AS 2 / Ind AS 2).'], [], ...res.warnings.map((w) => [w])] },
  ];
}
