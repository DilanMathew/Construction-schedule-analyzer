// Deferred tax (Ind AS 12, balance sheet approach; AS 22 gives the same answer for timing differences such as
// depreciation and section 43B items): each temporary difference, the deferred tax asset or liability at the
// rate expected to apply, the net position and the charge for the year. Pure functions, no DOM.
import { parseAmount, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const DT_RATES = [['25.168', '25.168% (company, section 115BAA)'], ['17.16', '17.16% (new manufacturing company, section 115BAB)'], ['26', '26% (company, turnover up to ₹400 crore, no surcharge)'],
  ['27.82', '27.82% (company at 25% with 7% surcharge)'], ['29.12', '29.12% (company at 30%, no surcharge)'], ['31.2', '31.2% (firm or LLP, no surcharge)'], ['34.944', '34.944% (firm or LLP with 12% surcharge)']];

/** kind: 'asset' (carrying amount vs tax base of an asset), 'liability', or 'loss' (tax losses and unabsorbed depreciation). */
export const kindOf = (v, item = '') => {
  const t = String(v ?? '').trim().toLowerCase();
  if (/^(loss|tax loss|losses)/.test(t)) return 'loss';
  if (/^liab/.test(t)) return 'liability';
  if (/^asset/.test(t)) return 'asset';
  const s = `${t} ${item}`.toLowerCase();
  if (/\bloss|unabsorbed|carried forward|mat credit/.test(s)) return 'loss';
  if (/liabilit|provision|gratuity|leave|bonus|43b|payable|accrued|deferred income|unearned/.test(s)) return 'liability';
  return 'asset';
};

export const DT_FIELDS = [['item', 'Item', true], ['kind', 'Type (asset / liability / loss)'], ['book', 'Carrying amount (books)', true], ['tax', 'Tax base'], ['recognise', 'Recognise (Y/N)']];
const PATTERNS = {
  item: [[/^(item|particulars|description|head|nature)$/, 10], [/item|particular|descri/, 6]],
  kind: [[/^(type|kind|nature|category)$/, 9]],
  book: [[/^(book|books|carrying amount|book value|book base|as per books|carrying value|book wdv)$/, 10], [/book|carrying/, 8]],
  tax: [[/^(tax|tax base|as per tax|tax wdv|income tax|tax value|it wdv)$/, 10], [/tax/, 7]],
  recognise: [[/^(recognise|recognize|recognised|probable|virtual certainty)$/, 10], [/recogni/, 8]],
};
export const detectDt = (rows) => detectBy(rows, DT_FIELDS, PATTERNS, { book: /tax/, kind: /item/ });

export function dtItemsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const item = String(get(r, 'item') ?? '').trim();
    if (!item || /^(grand )?total\b/i.test(item)) continue;
    const book = parseAmount(get(r, 'book')), tax = parseAmount(get(r, 'tax'));
    if (!Number.isFinite(book) && !Number.isFinite(tax)) continue;
    out.push({ item, kind: kindOf(get(r, 'kind') ?? '', item), book: r2(book || 0), tax: r2(tax || 0), recognise: !/^(n|no|0|false)/i.test(String(get(r, 'recognise') ?? '').trim()) });
  }
  return out;
}

/**
 * items: [{ item, kind, book, tax, recognise }]; rate in %; opening: net deferred tax at the start (DTL positive,
 * DTA negative). Returns per-item difference and tax, totals and the year's charge (positive = expense).
 */
export function deferredTax(items, { rate = 25.168, opening = 0 } = {}) {
  const rows = items.map((x) => {
    // asset: carrying above tax base = taxable difference (DTL); liability: carrying above tax base = deductible (DTA)
    let diff, nature;
    if (x.kind === 'loss') { diff = Math.abs(x.book || x.tax); nature = 'DTA'; }
    else if (x.kind === 'liability') { diff = r2(x.book - x.tax); nature = diff >= 0 ? 'DTA' : 'DTL'; diff = Math.abs(diff); }
    else { diff = r2(x.book - x.tax); nature = diff >= 0 ? 'DTL' : 'DTA'; diff = Math.abs(diff); }
    const amount = r2(diff * rate / 100);
    const counted = nature === 'DTL' || x.recognise; // a DTA only where future taxable profit is probable
    return { ...x, diff, nature, amount, counted };
  });
  const dtl = r2(rows.filter((x) => x.counted && x.nature === 'DTL').reduce((s, x) => s + x.amount, 0));
  const dta = r2(rows.filter((x) => x.counted && x.nature === 'DTA').reduce((s, x) => s + x.amount, 0));
  const unrecognised = r2(rows.filter((x) => !x.counted).reduce((s, x) => s + x.amount, 0));
  const net = r2(dtl - dta);
  const charge = r2(net - opening);
  return { rows, rate, dtl, dta, net, opening, charge, unrecognised };
}

export function dtSheets(res) {
  return [
    { name: 'Deferred tax', rows: [['Item', 'Type', 'Carrying amount', 'Tax base', 'Temporary difference', 'DTA / DTL', `Deferred tax at ${res.rate}%`, 'Recognised'],
      ...res.rows.map((x) => [x.item, x.kind, x.book, x.tax, x.diff, x.nature, x.amount, x.counted ? 'Yes' : 'No']),
      [], ['Deferred tax liability', '', '', '', '', '', res.dtl], ['Deferred tax asset', '', '', '', '', '', res.dta], ['Net DTL / (DTA)', '', '', '', '', '', res.net],
      ['Opening net DTL / (DTA)', '', '', '', '', '', res.opening], ['Charge / (credit) to profit and loss', '', '', '', '', '', res.charge]] },
  ];
}
