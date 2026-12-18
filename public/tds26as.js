// TDS reconciliation: TDS and TCS in your books against Form 26AS (the TRACES text download) or an AIS / TDS
// export, deductor by deductor. Pure functions, no DOM. Matching is by TAN, else by a normalised name.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const TAN_RE = /^[A-Z]{4}\d{5}[A-Z]$/;
const cleanTan = (v) => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return TAN_RE.test(s) ? s : ''; };
const STOP = /\b(m\/s|messrs|pvt|private|ltd|limited|llp|co|company|the|and|corporation|corp|inc)\b/g;
export const normName = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(STOP, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = (s) => new Set(normName(s).split(' ').filter((w) => w.length > 1));
export function nameScore(a, b) {
  const x = normName(a).replace(/ /g, ''), y = normName(b).replace(/ /g, '');
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length > 5 && y.length > 5 && (x.includes(y) || y.includes(x))) return 0.9;
  const A = tokens(a), B = tokens(b); let n = 0;
  for (const t of A) if (B.has(t)) n++;
  return n / Math.max(1, new Set([...A, ...B]).size);
}

const PART_KIND = { I: 'TDS', II: 'TDS (15G/15H)', III: 'TDS', VI: 'TCS' };
/**
 * Reads the Form 26AS text file (rows split on '^'). Deductor rows carry a TAN; the transaction rows under them
 * carry a section code. Parts I, II and III (TDS) and VI (TCS) are read; the rest (property TDS, refunds,
 * defaults) are counted and skipped. Returns { deductors, pan, fy, skipped } or null when this is not 26AS text.
 */
export function parse26as(rows) {
  let part = '', cur = null, pan = '', fy = '', looks = false;
  const deductors = [], skipped = {};
  const SEC = /^(19\d|206)[A-Z0-9()]*$/i;
  for (let i = 0; i < rows.length; i++) {
    const r = (rows[i] || []).map((v) => String(v ?? '').trim());
    const line = r.join(' ');
    const pm = line.match(/\bPART[\s-]*(VIII|VII|VI|IV|IX|III|II|I|V|X)\b/i);
    if (pm && !r.some((c) => TAN_RE.test(c))) { part = pm[1].toUpperCase(); cur = null; looks = true; continue; }
    if (!pan) { const p = r.find((c) => /^[A-Z]{5}\d{4}[A-Z]$/.test(c)); if (p) pan = p; }
    if (!fy) { const f = r.find((c) => /^20\d\d-20\d\d$/.test(c)); if (f) fy = f; }
    const ti = r.findIndex((c) => TAN_RE.test(c));
    if (ti >= 0) {
      if (!PART_KIND[part]) { skipped[part || '?'] = (skipped[part || '?'] || 0) + 1; cur = null; continue; }
      let name = '';
      for (let j = ti - 1; j >= 0; j--) if (r[j] && parseAmount(r[j]) === null) { name = r[j]; break; }
      const nums = r.slice(ti + 1).map(parseAmount).filter((x) => x !== null);
      const [paid, deducted, deposited] = nums.length >= 3 ? nums.slice(-3) : [nums[0] ?? 0, nums[1] ?? 0, nums[1] ?? 0];
      cur = { part, kind: PART_KIND[part], name, tan: r[ti], amount: paid, tds: deducted, deposited, txns: [] };
      deductors.push(cur);
      continue;
    }
    const si = r.findIndex((c) => SEC.test(c));
    if (cur && si >= 0) {
      const rest = r.slice(si + 1);
      const nums = rest.map((c) => (/^\d{1,2}-[A-Za-z]{3}-\d{4}$|^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(c) ? null : parseAmount(c))).filter((x) => x !== null);
      const status = rest.find((c) => /^[FUPOMZ]$/.test(c)) || '';
      const date = parseDate(rest.find((c) => /^\d{1,2}-[A-Za-z]{3}-\d{4}$|^\d{1,2}[-/]\d{1,2}[-/]\d{4}$/.test(c)) || '');
      cur.txns.push({ section: r[si].toUpperCase(), date, status, amount: nums.length >= 3 ? nums[nums.length - 3] : nums[0] ?? 0, tds: nums.length >= 3 ? nums[nums.length - 2] : nums[1] ?? 0 });
    }
  }
  if (!deductors.length || !looks) return null;
  return { deductors, pan, fy, skipped };
}

export const TDS_FIELDS = [['name', 'Deductor / party', true], ['tan', 'TAN'], ['amount', 'Amount paid / credited (income)'], ['tds', 'TDS / TCS amount', true], ['section', 'Section'], ['date', 'Date']];
const PATTERNS = {
  name: [[/^(name of (the )?(deductor|collector|party|customer)|deductor|deductor name|collector|party|party name|customer|customer name|ledger|particulars|name)$/, 10], [/deductor|collector|party|customer|particulars/, 7], [/name/, 4]],
  tan: [[/\btan\b/, 10]],
  amount: [[/amount (paid|credited)|paid ?\/ ?credited|gross (amount|receipt|income)|income|amount of (payment|receipt)|(invoice|bill) (amount|value)|taxable/, 9], [/^amount$|^value$/, 5]],
  tds: [[/^(tds|tcs|tds amount|tcs amount|tax deducted|tax collected|tds deducted|tds deposited|tax deducted at source)$/, 10], [/tax deducted|tax collected|\btds\b|\btcs\b/, 8]],
  section: [[/^section$|section code|\bsection\b/, 9]],
  date: [[/^(date|transaction date|date of (payment|credit|deduction)|voucher date|invoice date)$/, 9], [/date/, 4]],
};
export const detectTds = (rows) => detectBy(rows, TDS_FIELDS, PATTERNS, { name: /\btan\b|section|amount|date/, amount: /tds|tcs|tax deducted|tax collected/, tds: /amount paid|credited|deposited.*total/ });

/** Rows of a spreadsheet (books, or an AIS / 26AS export) into entries { name, tan, amount, tds, section, date }. */
export function tdsFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = String(get(r, 'name') ?? '').trim();
    const tds = parseAmount(get(r, 'tds'));
    if (!name || tds === null || /^(grand )?total\b|^sub ?total/i.test(name)) continue;
    out.push({ name, tan: cleanTan(get(r, 'tan')), amount: Math.abs(parseAmount(get(r, 'amount')) || 0), tds: Math.abs(tds), section: String(get(r, 'section') ?? '').trim().toUpperCase(), date: parseDate(get(r, 'date')), row: i + 1 });
  }
  return out;
}

const keyOf = (e) => e.tan || `N:${normName(e.name)}`;
const group = (entries, kf = keyOf) => {
  const m = new Map();
  for (const e of entries) {
    const key = kf(e);
    if (!m.has(key)) m.set(key, { key, tan: e.tan || '', name: e.name, kind: e.kind || '', amount: 0, tds: 0, deposited: 0, n: 0, sections: new Set(), statuses: {} });
    const g = m.get(key);
    g.amount = r2(g.amount + (e.amount || 0)); g.tds = r2(g.tds + (e.tds || 0)); g.deposited = r2(g.deposited + (e.deposited ?? e.tds ?? 0)); g.n += e.n || 1;
    if (e.section) g.sections.add(e.section);
    for (const t of e.txns || []) { if (t.section) g.sections.add(t.section); if (t.status) g.statuses[t.status] = (g.statuses[t.status] || 0) + 1; }
  }
  return m;
};

export const TDS_STATUS = {
  matched: { label: 'Matched', tone: 'pass', action: 'Credit is in 26AS.' },
  short: { label: 'Less in 26AS', tone: 'fail', action: 'Ask the deductor to file or correct the TDS return with your PAN; the gap is not credited until then.' },
  excess: { label: 'More in 26AS', tone: 'warn', action: 'Book the income and TDS if they are yours; if not, ask the deductor to correct the return.' },
  missing: { label: 'Not in 26AS', tone: 'fail', action: 'No credit at all: check the PAN the deductor used, then ask for the return to be filed or corrected.' },
  extra: { label: 'Not in books', tone: 'warn', action: 'Income or TDS you have not booked. Book it, or report it to the deductor if it is not yours.' },
};

/**
 * books, form: entries. tolerance in ₹. Books entries without a TAN are joined to a 26AS deductor whose name
 * matches closely. Returns { rows, summary }.
 */
export function reconcileTds(books, form, { tolerance = 10 } = {}) {
  const F = group(form);
  const formList = [...F.values()];
  const bookKey = (e) => {
    if (e.tan) return e.tan;
    let best = null, bs = 0;
    for (const g of formList) { const sc = nameScore(e.name, g.name); if (sc > bs) { bs = sc; best = g; } }
    return best && bs >= 0.6 ? best.key : keyOf(e);
  };
  const Bg = group(books, bookKey);
  const rows = [];
  for (const key of new Set([...F.keys(), ...Bg.keys()])) {
    const f = F.get(key), b = Bg.get(key);
    const booksTds = b ? b.tds : 0, formTds = f ? f.tds : 0;
    const d = r2(formTds - booksTds);
    const status = !f ? 'missing' : !b ? 'extra' : Math.abs(d) <= tolerance ? 'matched' : d < 0 ? 'short' : 'excess';
    const notDeposited = f ? r2(f.tds - f.deposited) : 0;
    const pending = f ? Object.entries(f.statuses).filter(([s]) => s !== 'F' && s !== 'M').reduce((a, [, n]) => a + n, 0) : 0;
    rows.push({ key, tan: f?.tan || b?.tan || '', name: f?.name || b?.name || '', booksName: b?.name || '', kind: f?.kind || '', sections: [...new Set([...(f?.sections || []), ...(b?.sections || [])])].join(', '),
      booksAmount: b ? b.amount : 0, formAmount: f ? f.amount : 0, amountDiff: r2((f ? f.amount : 0) - (b ? b.amount : 0)),
      booksTds, formTds, diff: d, status, notDeposited, pending, statuses: f?.statuses || {} });
  }
  const order = { missing: 0, short: 1, extra: 2, excess: 3, matched: 4 };
  rows.sort((a, b) => order[a.status] - order[b.status] || Math.abs(b.diff) - Math.abs(a.diff));
  const s = (xs, k) => r2(xs.reduce((a, x) => a + x[k], 0));
  const by = (st) => rows.filter((x) => x.status === st);
  return { rows, summary: {
    deductors: rows.length, booksTds: s(rows, 'booksTds'), formTds: s(rows, 'formTds'), diff: r2(s(rows, 'formTds') - s(rows, 'booksTds')),
    matched: by('matched').length, atRisk: r2(by('short').reduce((a, x) => a - x.diff, 0) + s(by('missing'), 'booksTds')),
    short: by('short').length, missing: by('missing').length, excess: by('excess').length, extra: by('extra').length, extraTds: r2(s(by('extra'), 'formTds') + by('excess').reduce((a, x) => a + x.diff, 0)),
    notDeposited: r2(rows.reduce((a, x) => a + Math.max(0, x.notDeposited), 0)), pending: rows.reduce((a, x) => a + x.pending, 0),
    booksIncome: s(rows, 'booksAmount'), formIncome: s(rows, 'formAmount'),
  } };
}

export function tdsSheets(res, { fy = '', pan = '' } = {}) {
  const s = res.summary;
  return [
    { name: 'Summary', rows: [[`TDS reconciliation${fy ? `, FY ${fy}` : ''}${pan ? `, PAN ${pan}` : ''}`], [], ['Deductors / collectors', s.deductors], ['TDS and TCS in books', s.booksTds], ['TDS and TCS in 26AS', s.formTds],
      ['Difference (26AS less books)', s.diff], ['Matched', s.matched], ['Credit at risk (less in 26AS, or missing)', s.atRisk], ['In 26AS but not fully in books', s.extraTds],
      ['Deducted but not deposited (26AS)', s.notDeposited], ['Entries with booking status other than F', s.pending], [], ['Income in books', s.booksIncome], ['Amount paid / credited in 26AS', s.formIncome], [],
      ['An aid, not tax advice. Claim TDS credit only as it appears in Form 26AS / AIS; check the TRACES download for the latest position.']] },
    { name: 'By deductor', rows: [['Status', 'Deductor (26AS)', 'Name in books', 'TAN', 'Type', 'Sections', 'Income in books', 'Paid / credited in 26AS', 'Income difference', 'TDS in books', 'TDS in 26AS', 'TDS difference', 'Not deposited', 'Entries not final (U/P/O)', 'Action'],
      ...res.rows.map((x) => [TDS_STATUS[x.status].label, x.name, x.booksName, x.tan, x.kind, x.sections, x.booksAmount, x.formAmount, x.amountDiff, x.booksTds, x.formTds, x.diff, x.notDeposited, x.pending, TDS_STATUS[x.status].action])] },
  ];
}
