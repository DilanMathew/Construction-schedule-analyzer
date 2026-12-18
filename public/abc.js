// ABC analysis and reorder levels from the same stock movement register as the valuation app. Items are ranked
// by the value issued in the period: the top items that make up the first 70% of it are A, the next 20% B, the
// rest C (cut-offs can be changed). Reorder level = daily use x (lead time + safety days); EOQ = sqrt(2 x annual
// demand x cost per order / (unit cost x carrying cost %)). Pure functions, no DOM.
import { r2 } from './recon.js';
import { valueStock } from './stockval.js';

const DAY = 864e5;
/**
 * moves: from movementsFromRows. opts: { asOf, a: 70, b: 20, lead: 15 (days), safety: 7 (days), orderCost: 500,
 * carrying: 20 (% a year) }. Returns { items, classes, summary }.
 */
export function abcAnalysis(moves, { asOf = null, a = 70, b = 20, lead = 15, safety = 7, orderCost = 500, carrying = 20 } = {}) {
  const val = valueStock(moves, { asOf });
  const used = moves.filter((m) => !val.asOf || m.date <= val.asOf);
  const first = used.reduce((s, m) => (!s || m.date < s ? m.date : s), '');
  const periodDays = first && val.asOf ? Math.max(1, Math.round((Date.parse(val.asOf) - Date.parse(first)) / DAY) + 1) : 365;
  const items = val.items.map((x) => {
    const usage = x.cogsFifo;
    const daily = x.outQty / periodDays;
    const unitCost = x.fifoRate || (x.outQty ? x.cogsFifo / x.outQty : 0);
    const annual = daily * 365;
    const eoq = unitCost > 0 && annual > 0 ? Math.sqrt((2 * annual * orderCost) / (unitCost * carrying / 100)) : 0;
    const rol = daily * (lead + safety);
    const cover = daily > 0 ? Math.floor(x.qty / daily) : null;
    const reorder = daily > 0 && x.qty <= rol;
    return { item: x.item, unit: x.unit, usage: r2(usage), outQty: x.outQty, qty: x.qty, value: x.fifo, daily: r2(daily), safetyStock: Math.ceil(daily * safety), rol: Math.ceil(rol),
      eoq: Math.ceil(eoq), cover, reorder, orderQty: reorder ? Math.ceil(Math.max(eoq, rol - x.qty + daily * lead)) : 0, unitCost: r2(unitCost), idle: x.idle };
  });
  const total = items.reduce((s, x) => s + x.usage, 0);
  items.sort((x, y) => y.usage - x.usage);
  let cum = 0;
  for (const x of items) {
    const before = total ? cum / total * 100 : 100;
    x.cls = x.usage <= 0 ? 'C' : before < a ? 'A' : before < a + b ? 'B' : 'C';
    cum += x.usage; x.share = total ? r2(x.usage / total * 100) : 0; x.cumShare = total ? r2(cum / total * 100) : 0;
  }
  const classes = ['A', 'B', 'C'].map((k) => {
    const xs = items.filter((x) => x.cls === k);
    return { cls: k, items: xs.length, itemShare: items.length ? r2(xs.length / items.length * 100) : 0, usage: r2(xs.reduce((s, x) => s + x.usage, 0)), usageShare: total ? r2(xs.reduce((s, x) => s + x.usage, 0) / total * 100) : 0, stock: r2(xs.reduce((s, x) => s + x.value, 0)) };
  });
  return { items, classes, warnings: val.warnings, summary: { asOf: val.asOf, from: first, periodDays, usage: r2(total), stock: val.totals.fifo, reorder: items.filter((x) => x.reorder).length, dead: items.filter((x) => x.outQty === 0 && x.qty > 0).length } };
}

export const POLICY = {
  A: 'Few items, most of the value. Count monthly, order often in small lots, watch prices and lead times closely.',
  B: 'Middle ground. Count quarterly, reorder at the reorder level, review the EOQ twice a year.',
  C: 'Many items, little value. Count yearly, order in bulk, keep simple min-max levels.',
};

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function abcSheets(res, o = {}) {
  return [
    { name: 'ABC analysis', rows: [['Class', 'Item', 'Unit', 'Issued qty', 'Value issued', 'Share %', 'Cumulative %', 'Closing qty', 'Closing value'],
      ...res.items.map((x) => [x.cls, x.item, x.unit, x.outQty, x.usage, x.share, x.cumShare, x.qty, x.value])] },
    { name: 'Reorder levels', rows: [['Item', 'Class', 'Daily use', 'Safety stock', 'Reorder level', 'EOQ', 'Closing qty', 'Days of cover', 'Order now', 'Suggested order'],
      ...res.items.map((x) => [x.item, x.cls, x.daily, x.safetyStock, x.rol, x.eoq, x.qty, x.cover ?? 'no issues', x.reorder ? 'Yes' : '', x.orderQty || ''])] },
    { name: 'Classes', rows: [['Class', 'Items', '% of items', 'Value issued', '% of value', 'Closing stock', 'Suggested policy'], ...res.classes.map((c) => [c.cls, c.items, c.itemShare, c.usage, c.usageShare, c.stock, POLICY[c.cls]]), [],
      [`Period ${d(res.summary.from)} to ${d(res.summary.asOf)} (${res.summary.periodDays} days). Lead time ${o.lead ?? 15} days, safety ${o.safety ?? 7} days, ordering cost ₹${o.orderCost ?? 500}, carrying cost ${o.carrying ?? 20}% a year.`]] },
  ];
}
