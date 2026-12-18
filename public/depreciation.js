// Fixed asset register and depreciation for a financial year, two ways. Pure functions, no DOM.
//  1. Companies Act, 2013, Schedule II: useful life by class of asset, residual value 5% of cost, straight line
//     (SLM) or written down value (WDV) at the rate that brings cost to residual value over the life
//     (1 - 0.05^(1/n)), pro rata to the days the asset was in use in the year.
//  2. Income tax: block of assets at the block rate on the written down value of the block, half the rate on
//     additions put to use for less than 180 days in the year; sale proceeds reduce the block, and a negative
//     block is a short-term capital gain. The rates are those of the Income-tax Rules, 1962 (Appendix I),
//     carried into the Income-tax Act, 2025: check them for your year.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const CLASSES = [
  { key: 'land', label: 'Land (freehold)', life: 0, it: 0, re: /\bland\b|plot/ },
  { key: 'building-res', label: 'Building, residential', life: 60, it: 5, re: /residential|staff quarter|flat|house/ },
  { key: 'factory', label: 'Factory building', life: 30, it: 10, re: /factory|shed|godown|warehouse/ },
  { key: 'building', label: 'Building, other (RCC frame)', life: 60, it: 10, re: /building|office premises|premises|structure/ },
  { key: 'plant-cp', label: 'Plant and machinery, continuous process', life: 25, it: 15, re: /continuous process/ },
  { key: 'plant', label: 'Plant and machinery', life: 15, it: 15, re: /plant|machine|machinery|equipment|tools|compressor|generator|dg set|lathe|cnc|boiler|crane/ },
  { key: 'furniture', label: 'Furniture and fittings', life: 10, it: 10, re: /furniture|fixture|fitting|chair|table|cabinet|interior|almirah|rack/ },
  { key: 'electrical', label: 'Electrical installations', life: 10, it: 10, re: /electric|wiring|lighting|transformer|ups|inverter/ },
  { key: 'vehicle-hire', label: 'Vehicles used in a business of running them on hire', life: 6, it: 30, re: /on hire|taxi|cab service|transport business/ },
  { key: 'car', label: 'Motor car', life: 8, it: 15, re: /\bcar\b|motor car|vehicle|suv|sedan|truck|lorry|tempo|van/ },
  { key: 'motorcycle', label: 'Motorcycle, scooter', life: 10, it: 15, re: /motorcycle|motor cycle|scooter|bike|two wheeler/ },
  { key: 'office', label: 'Office equipment', life: 5, it: 15, re: /office equipment|printer|photocopier|xerox|projector|air ?condition|\bac\b|mobile|phone|camera|fax/ },
  { key: 'server', label: 'Servers and networks', life: 6, it: 40, re: /server|network|router|switch|firewall|nas\b/ },
  { key: 'computer', label: 'Computers and laptops', life: 3, it: 40, re: /computer|laptop|desktop|\bpc\b|monitor|tablet|ipad|macbook/ },
  { key: 'software', label: 'Computer software', life: 3, it: 40, re: /software|licen[cs]e|erp|tally|\bapp\b/, intangible: true },
  { key: 'intangible', label: 'Other intangibles (patents, trademarks, know-how)', life: 10, it: 25, re: /patent|trademark|copyright|know-how|franchise|goodwill/, intangible: true },
];
export const classOf = (key) => CLASSES.find((c) => c.key === key) || CLASSES.find((c) => c.key === 'plant');
export function guessClass(text) {
  const s = String(text ?? '').toLowerCase();
  for (const c of CLASSES) if (c.key === s || c.label.toLowerCase() === s) return c.key;
  for (const c of CLASSES) if (c.re.test(s)) return c.key;
  return 'plant';
}
export const wdvRate = (life, residualPct = 5) => (life > 0 ? 1 - Math.pow(residualPct / 100, 1 / life) : 0);

export const FA_FIELDS = [['asset', 'Asset', true], ['cls', 'Class / block / group'], ['date', 'Date put to use', true], ['cost', 'Cost', true], ['life', 'Useful life (years)'],
  ['accdep', 'Accumulated depreciation at the start of the year'], ['saleDate', 'Date sold / discarded'], ['saleValue', 'Sale value'], ['code', 'Asset code / tag'], ['location', 'Location']];
const PATTERNS = {
  asset: [[/^(asset|asset name|asset description|description|particulars|item|name of (the )?asset)$/, 10], [/asset|description|particulars/, 6]],
  cls: [[/^(class|asset class|category|asset category|block|group|asset group|type|asset type|nature)$/, 10], [/class|category|block|group/, 6]],
  date: [[/put to use|date of (use|installation|capitalisation|capitalization)|capitali[sz]ation date|in use from|installation date/, 10], [/^(date of purchase|purchase date|acquisition date|invoice date|bill date|date)$/, 7]],
  cost: [[/^(cost|original cost|gross block|gross value|purchase (cost|value|price)|cost of acquisition|capitali[sz]ed value|amount|value)$/, 10], [/cost|gross/, 6]],
  life: [[/useful life|life in years|^life$|^life \(?years\)?$/, 10]],
  accdep: [[/accumulated depreciation|acc dep|depreciation (till|upto|up to) date|opening depreciation|provision for depreciation/, 10]],
  saleDate: [[/(sale|sold|disposal|disposed|discard|deletion) ?(date|on)|date of (sale|disposal|discard|deletion)/, 10]],
  saleValue: [[/(sale|disposal|realised|realized) ?(value|amount|proceeds|price)|sold for/, 10]],
  code: [[/asset (code|tag|id|no|number)|^tag$|^code$/, 9]], location: [[/location|department|branch|site/, 8]],
};
export const detectAssets = (rows) => detectBy(rows, FA_FIELDS, PATTERNS, { asset: /code|tag|date|cost|class|category|block|group|life|depreciation/, cost: /depreciation|sale|wdv|net/, date: /sale|sold|disposal|discard/ });

export function assetsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const asset = String(get(r, 'asset') ?? '').trim();
    const cost = parseAmount(get(r, 'cost')), date = parseDate(get(r, 'date'));
    if (!asset || cost === null || !date || /^(grand )?total/i.test(asset)) continue;
    const clsText = String(get(r, 'cls') ?? '').trim();
    const life = parseAmount(get(r, 'life')), acc = parseAmount(get(r, 'accdep'));
    out.push({ asset, code: String(get(r, 'code') ?? '').trim(), location: String(get(r, 'location') ?? '').trim(), cls: guessClass(clsText || asset), clsText,
      date, cost: Math.abs(cost), life: life !== null && life >= 0 ? life : null, accdep: acc === null ? null : Math.abs(acc),
      saleDate: parseDate(get(r, 'saleDate')), saleValue: Math.abs(parseAmount(get(r, 'saleValue')) || 0), row: i + 1 });
  }
  return out;
}

const DAY = 864e5;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1; // inclusive
const fyStart = (fy) => `${String(fy).slice(0, 4)}-04-01`;
const fyEnd = (fy) => `${+String(fy).slice(0, 4) + 1}-03-31`;
const fyLabel = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
const fyOfDate = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 4 ? y : y - 1; };

/** One asset's book depreciation for each year from the year put to use to `fy`, at the method's rate. */
function bookYears(a, { fy, method, residualPct }) {
  const c = classOf(a.cls);
  const life = a.life ?? c.life;
  const residual = r2(a.cost * residualPct / 100);
  const depreciable = life > 0 ? r2(a.cost - residual) : 0;
  const rate = method === 'wdv' ? wdvRate(life, residualPct) : 0;
  const lastFy = +String(fy).slice(0, 4);
  let acc = 0, openAcc = 0, yearDep = 0, onSale = 0;
  for (let y = fyOfDate(a.date); y <= lastFy; y++) {
    const ys = `${y}-04-01`, ye = `${y + 1}-03-31`;
    if (a.saleDate && a.saleDate < ys) break;
    const from = a.date > ys ? a.date : ys;
    const to = a.saleDate && a.saleDate <= ye ? a.saleDate : ye;
    const frac = Math.max(0, days(from, to)) / days(ys, ye);
    let dep = 0;
    if (life > 0) {
      dep = method === 'wdv' ? (a.cost - acc) * rate * frac : (depreciable / life) * frac;
      dep = Math.max(0, Math.min(r2(dep), r2(depreciable - acc)));
    }
    if (y === lastFy) { openAcc = acc; yearDep = r2(dep); }
    acc = r2(acc + dep);
  }
  if (a.accdep !== null && a.date < fyStart(fy)) {
    // A typed opening figure wins; this year's charge is worked out from it.
    openAcc = a.accdep;
    const from = fyStart(fy), to = a.saleDate && a.saleDate <= fyEnd(fy) ? a.saleDate : fyEnd(fy);
    const frac = a.saleDate && a.saleDate < from ? 0 : Math.max(0, days(from, to)) / days(from, fyEnd(fy));
    let dep = life > 0 ? (method === 'wdv' ? (a.cost - openAcc) * rate * frac : (depreciable / life) * frac) : 0;
    yearDep = Math.max(0, Math.min(r2(dep), r2(depreciable - openAcc)));
  }
  const sold = a.saleDate && a.saleDate >= fyStart(fy) && a.saleDate <= fyEnd(fy);
  if (sold) onSale = r2(openAcc + yearDep);
  return { life, rate, residual, openAcc: r2(openAcc), dep: yearDep, onSale, sold };
}

/**
 * The register for financial year fy ('2026-27'). opts: { method: 'slm' | 'wdv', residualPct: 5,
 * itOpening: { classKey or rate: opening WDV } for the income-tax blocks }.
 */
export function runDepreciation(assets, { fy, method = 'slm', residualPct = 5, itOpening = {} } = {}) {
  const S = fyStart(fy), E = fyEnd(fy);
  const warnings = [];
  const rows = [];
  for (const a of assets) {
    if (a.date > E) { warnings.push(`${a.asset}: put to use on ${a.date}, after this year; left out.`); continue; }
    if (a.saleDate && a.saleDate < S) continue; // gone before the year began
    if (a.saleDate && a.saleDate < a.date) { warnings.push(`${a.asset}: sale date is before the date put to use; sale ignored.`); a.saleDate = null; }
    const b = bookYears(a, { fy, method, residualPct });
    const addition = a.date >= S;
    const openGross = addition ? 0 : a.cost, add = addition ? a.cost : 0;
    const del = b.sold ? a.cost : 0;
    const closeGross = r2(openGross + add - del);
    const closeAcc = b.sold ? 0 : r2(b.openAcc + b.dep);
    const nbvAtSale = b.sold ? r2(a.cost - b.onSale) : 0;
    const c = classOf(a.cls);
    if (a.life === null && c.intangible) warnings.push(`${a.asset}: an intangible; Schedule II gives no life, so ${b.life} years is assumed. Change it in the life column.`);
    rows.push({ ...a, clsLabel: c.label, life: b.life, rate: r2(b.rate * 100), openGross, add, del, closeGross, openAcc: b.openAcc, dep: b.dep, onSale: b.onSale, closeAcc,
      openNbv: r2(openGross - b.openAcc), closeNbv: r2(closeGross - closeAcc), gain: b.sold ? r2(a.saleValue - nbvAtSale) : 0, sold: b.sold, full: !b.sold && b.life > 0 && closeAcc >= r2(a.cost - b.residual) - 0.5 });
  }
  // Schedule of property, plant and equipment, class by class.
  const by = new Map();
  for (const r of rows) {
    if (!by.has(r.cls)) by.set(r.cls, { cls: r.cls, label: r.clsLabel, n: 0, openGross: 0, add: 0, del: 0, closeGross: 0, openAcc: 0, dep: 0, onSale: 0, closeAcc: 0, openNbv: 0, closeNbv: 0, gain: 0 });
    const g = by.get(r.cls); g.n++;
    for (const k of ['openGross', 'add', 'del', 'closeGross', 'openAcc', 'dep', 'onSale', 'closeAcc', 'openNbv', 'closeNbv', 'gain']) g[k] = r2(g[k] + r[k]);
  }
  const classes = [...by.values()].sort((a, b) => CLASSES.findIndex((c) => c.key === a.cls) - CLASSES.findIndex((c) => c.key === b.cls));
  const T = (k) => r2(rows.reduce((s, x) => s + x[k], 0));
  const totals = Object.fromEntries(['openGross', 'add', 'del', 'closeGross', 'openAcc', 'dep', 'onSale', 'closeAcc', 'openNbv', 'closeNbv', 'gain'].map((k) => [k, T(k)]));
  return { fy, method, residualPct, rows, classes, totals, it: itBlocks(assets, { fy, itOpening }), warnings };
}

/**
 * Income-tax blocks for fy. Opening WDV per block: itOpening[rate] when typed (from last year's tax audit report,
 * Form 3CD clause 18), else worked out from the register year by year.
 */
export function itBlocks(assets, { fy, itOpening = {} } = {}) {
  const first = Math.min(...assets.map((a) => fyOfDate(a.date)), +String(fy).slice(0, 4));
  const last = +String(fy).slice(0, 4);
  const blocks = new Map(); // rate -> state
  const notes = [];
  const rates = [...new Set(assets.map((a) => classOf(a.cls).it).filter((r) => r > 0))].sort((a, b) => a - b);
  for (const rate of rates) blocks.set(rate, { rate, wdv: 0, typed: false });
  for (let y = first; y <= last; y++) {
    const ys = `${y}-04-01`, ye = `${y + 1}-03-31`;
    for (const rate of rates) {
      const B = blocks.get(rate);
      if (y === last && itOpening[rate] !== undefined && itOpening[rate] !== null && itOpening[rate] !== '') { B.wdv = +itOpening[rate] || 0; B.typed = true; }
      const inBlock = assets.filter((a) => classOf(a.cls).it === rate);
      const addsFull = r2(inBlock.filter((a) => a.date >= ys && a.date <= ye && days(a.date, ye) >= 180).reduce((s, a) => s + a.cost, 0));
      const addsHalf = r2(inBlock.filter((a) => a.date >= ys && a.date <= ye && days(a.date, ye) < 180).reduce((s, a) => s + a.cost, 0));
      const sales = r2(inBlock.filter((a) => a.saleDate && a.saleDate >= ys && a.saleDate <= ye).reduce((s, a) => s + a.saleValue, 0));
      const opening = B.wdv;
      let full = r2(opening + addsFull - sales), half = addsHalf, stcg = 0, stcl = 0;
      if (full < 0) { half = r2(half + full); full = 0; }
      if (half < 0) { stcg = -half; half = 0; }
      const remaining = inBlock.filter((a) => a.date <= ye && !(a.saleDate && a.saleDate <= ye)).length;
      let dep = r2(full * rate / 100 + half * rate / 200);
      if (!remaining && (full + half) > 0) { stcl = r2(full + half); dep = 0; full = 0; half = 0; }
      const closing = r2(full + half - dep);
      if (y === last) Object.assign(B, { opening, addsFull, addsHalf, sales, dep, stcg, stcl, closing, remaining });
      B.wdv = closing;
    }
  }
  const out = [...blocks.values()].map((B) => ({ ...B, label: CLASSES.filter((c) => c.it === B.rate).map((c) => c.label).join('; ') }));
  if (out.some((b) => !b.typed)) notes.push('Opening WDV was worked out from this register. Replace it with the closing WDV in last year\'s tax audit report (Form 3CD clause 18) or computation, which may include assets not in this file.');
  notes.push('Additional depreciation for new plant and machinery, and assets bought in cash over the limit for cash payments, are not handled here.');
  const T = (k) => r2(out.reduce((s, x) => s + (x[k] || 0), 0));
  return { blocks: out, totals: { opening: T('opening'), addsFull: T('addsFull'), addsHalf: T('addsHalf'), sales: T('sales'), dep: T('dep'), stcg: T('stcg'), stcl: T('stcl'), closing: T('closing') }, notes };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function depreciationSheets(res) {
  const t = res.totals;
  return [
    { name: 'Register', rows: [['Asset', 'Code', 'Class', 'Put to use', 'Cost', 'Life (years)', res.method === 'wdv' ? 'WDV rate %' : 'SLM', 'Opening gross', 'Additions', 'Deletions', 'Closing gross',
      'Opening acc. depreciation', 'Depreciation for the year', 'On deletions', 'Closing acc. depreciation', 'Opening net block', 'Closing net block', 'Sold on', 'Sale value', 'Profit / (loss) on sale'],
      ...res.rows.map((x) => [x.asset, x.code, x.clsLabel, d(x.date), x.cost, x.life, res.method === 'wdv' ? x.rate : '', x.openGross, x.add, x.del, x.closeGross, x.openAcc, x.dep, x.onSale, x.closeAcc, x.openNbv, x.closeNbv, d(x.saleDate), x.saleValue || '', x.sold ? x.gain : '']),
      ['Total', '', '', '', '', '', '', t.openGross, t.add, t.del, t.closeGross, t.openAcc, t.dep, t.onSale, t.closeAcc, t.openNbv, t.closeNbv, '', '', t.gain]] },
    { name: 'PPE schedule', rows: [['Class', 'Assets', 'Gross block: opening', 'Additions', 'Deletions', 'Closing', 'Depreciation: opening', 'For the year', 'On deletions', 'Closing', 'Net block: opening', 'Closing'],
      ...res.classes.map((g) => [g.label, g.n, g.openGross, g.add, g.del, g.closeGross, g.openAcc, g.dep, g.onSale, g.closeAcc, g.openNbv, g.closeNbv]),
      ['Total', res.rows.length, t.openGross, t.add, t.del, t.closeGross, t.openAcc, t.dep, t.onSale, t.closeAcc, t.openNbv, t.closeNbv]] },
    { name: 'Income tax blocks', rows: [['Rate %', 'Assets in block', 'Opening WDV', 'Additions (180 days or more)', 'Additions (under 180 days)', 'Sales', 'Depreciation', 'Short-term capital gain', 'Short-term capital loss', 'Closing WDV'],
      ...res.it.blocks.map((b) => [b.rate, b.label, b.opening, b.addsFull, b.addsHalf, b.sales, b.dep, b.stcg, b.stcl, b.closing]),
      ['Total', '', res.it.totals.opening, res.it.totals.addsFull, res.it.totals.addsHalf, res.it.totals.sales, res.it.totals.dep, res.it.totals.stcg, res.it.totals.stcl, res.it.totals.closing], [], ...res.it.notes.map((n) => [n])] },
    { name: 'Notes', rows: [[`Financial year ${res.fy}. Companies Act method: ${res.method.toUpperCase()}, residual value ${res.residualPct}% of cost, pro rata by days in use.`],
      ['Useful lives follow Schedule II to the Companies Act, 2013; use a different life where your technical assessment supports it, and disclose it.'], ['An aid, not advice.'], [], ...res.warnings.map((w) => [w])] },
  ];
}
export { fyLabel };
