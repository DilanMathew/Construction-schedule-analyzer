// Intercompany reconciliation for a group: each entity's balance with every other group entity, pair by pair,
// and the entries that explain a difference. Input is one file of ledger entries (or one ledger per entity),
// signed from the entity's side: a debit (receivable, advance given, loan given) positive, a credit negative.
// For each pair, A's balance with B plus B's balance with A should be nil. Pure functions, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { detectBy } from './cols.js';
import { matchTwo, refKeys } from './match2.js';
import { nameScore } from './tds26as.js';

export const IC_FIELDS = [['entity', 'Entity (whose books)'], ['party', 'Counterparty', true], ['date', 'Date'], ['ref', 'Reference / document no.'], ['desc', 'Narration'],
  ['debit', 'Debit'], ['credit', 'Credit'], ['amount', 'Amount (signed)'], ['currency', 'Currency']];
const PATTERNS = {
  entity: [[/^(entity|company|company name|books of|legal entity|unit|entity name|reporting entity)$/, 10], [/entity|company code/, 7]],
  party: [[/^(counterparty|counter party|party|party name|ledger|ledger name|account|intercompany party|related party|partner|customer ?\/ ?vendor)$/, 10], [/counter ?party|party|ledger/, 7]],
  date: [[/^(date|posting date|document date|voucher date|transaction date)$/, 10], [/date/, 5]],
  ref: [[/^(reference|ref|ref no|document no|doc no|invoice no|voucher no|bill no)$/, 10], [/(ref|doc|invoice|voucher|bill) ?(no|number)?$/, 7]],
  desc: [[/^(narration|description|particulars|remarks|text)$/, 9], [/narration|descri|particular/, 6]],
  debit: [[/^(debit|dr|debit amount|dr amount)$/, 10], [/\bdebit\b|\bdr\b/, 7]],
  credit: [[/^(credit|cr|credit amount|cr amount)$/, 10], [/\bcredit\b|\bcr\b/, 7]],
  amount: [[/^(amount|signed amount|balance|net amount|amount in inr|amount inr|local currency amount)$/, 8], [/amount/, 5]],
  currency: [[/^(currency|ccy|curr)$/, 10]],
};
export const detectIc = (rows) => {
  const det = detectBy(rows, IC_FIELDS, PATTERNS, { party: /date|entity|company|amount|debit|credit/, entity: /party|counter/ });
  const has = ['debit', 'credit', 'amount'].some((f) => f in det.map);
  return { ...det, ok: det.ok && has, missing: has ? det.missing : [...det.missing, 'amount'] };
};

/** Rows into entries { entity, party, date, ref, desc, amt }. `entity` fills a missing entity column (one file per entity). */
export function icFromRows(rows, { headerRow, map }, { entity = '' } = {}) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const party = String(get(r, 'party') ?? '').trim();
    const ent = String(get(r, 'entity') ?? '').trim() || entity;
    if (!party || !ent || /^(grand )?total\b|^opening|^closing/i.test(party)) continue;
    const dr = parseAmount(get(r, 'debit')), cr = parseAmount(get(r, 'credit')), am = parseAmount(get(r, 'amount'));
    const amt = dr || cr ? (Math.abs(dr || 0) - Math.abs(cr || 0)) : am || 0;
    if (!amt) continue;
    out.push({ row: i + 1, entity: ent, party, date: parseDate(get(r, 'date')), ref: String(get(r, 'ref') ?? '').trim(), desc: String(get(r, 'desc') ?? '').trim(), amt: r2(amt), currency: String(get(r, 'currency') ?? '').trim() });
  }
  return out;
}

/** Which group entity a counterparty name means (or null for a third party). */
export function resolveEntity(name, entities, aliases = {}) {
  if (aliases[name]) return aliases[name];
  let best = null, sc = 0;
  for (const e of entities) { const v = Math.max(nameScore(name, e), String(name).trim().toLowerCase() === e.toLowerCase() ? 1 : 0); if (v > sc) { sc = v; best = e; } }
  return sc >= 0.6 ? best : null;
}

/**
 * entries: from icFromRows (all entities together). opts: { entities (names; default: the distinct entity column),
 * aliases: { counterparty name: entity }, window (days for matching), tolerance }.
 */
export function reconcileIc(entries, { entities, aliases = {}, window = 15, tolerance = 1 } = {}) {
  const ents = entities && entities.length ? entities : [...new Set(entries.map((e) => e.entity))];
  const thirdParties = new Map();
  const by = new Map(); // "A|B" -> entries in A's books with counterparty B
  for (const e of entries) {
    const A = resolveEntity(e.entity, ents, aliases) || e.entity;
    const B = resolveEntity(e.party, ents, aliases);
    if (!B) { thirdParties.set(e.party, r2((thirdParties.get(e.party) || 0) + e.amt)); continue; }
    if (B === A) continue;
    const k = `${A}|${B}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push({ ...e, from: A, to: B });
  }
  const pairs = [];
  for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) {
    const A = ents[i], B = ents[j];
    const ea = by.get(`${A}|${B}`) || [], eb = by.get(`${B}|${A}`) || [];
    if (!ea.length && !eb.length) continue;
    const balA = r2(ea.reduce((s, e) => s + e.amt, 0)), balB = r2(eb.reduce((s, e) => s + e.amt, 0));
    const diff = r2(balA + balB);
    // Entry-level matching: A's debit against B's credit, so B's amounts are flipped.
    const LA = ea.map((e, k) => ({ id: k, date: e.date, amt: e.amt, ref: e.ref, desc: e.desc, keys: refKeys(e.ref, e.desc, { docs: true }), e }));
    const LB = eb.map((e, k) => ({ id: k, date: e.date, amt: r2(-e.amt), ref: e.ref, desc: e.desc, keys: refKeys(e.ref, e.desc, { docs: true }), e }));
    const m = matchTwo(LA, LB, { window, diffs: true, groups: true });
    pairs.push({ a: A, b: B, balA, balB, diff, ok: Math.abs(diff) <= tolerance, entriesA: ea.length, entriesB: eb.length, matched: m.pairs.length + m.groups.length,
      amountDiffs: m.diffs.map((x) => ({ a: x.a.e, b: x.b.e, gap: r2(x.a.amt - x.b.amt) })),
      onlyA: m.onlyA.map((x) => x.e), onlyB: m.onlyB.map((x) => x.e) });
  }
  pairs.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff));
  const matrix = ents.map((A) => ents.map((B) => (A === B ? null : r2((by.get(`${A}|${B}`) || []).reduce((s, e) => s + e.amt, 0)))));
  return { entities: ents, pairs, matrix, thirdParties: [...thirdParties].map(([party, amt]) => ({ party, amt })).sort((a, b) => Math.abs(b.amt) - Math.abs(a.amt)),
    summary: { entities: ents.length, pairs: pairs.length, open: pairs.filter((p) => !p.ok).length, gross: r2(pairs.reduce((s, p) => s + Math.abs(p.diff), 0)), entries: entries.length } };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
export function icSheets(res) {
  const items = [];
  for (const p of res.pairs) {
    for (const e of p.onlyA) items.push([`${p.a} / ${p.b}`, `Only in ${p.a}'s books`, e.from, d(e.date), e.ref, e.desc, e.amt]);
    for (const e of p.onlyB) items.push([`${p.a} / ${p.b}`, `Only in ${p.b}'s books`, e.from, d(e.date), e.ref, e.desc, e.amt]);
    for (const x of p.amountDiffs) items.push([`${p.a} / ${p.b}`, 'Same reference, different amount', `${x.a.from} / ${x.b.from}`, d(x.a.date), x.a.ref, `${x.a.amt} vs ${x.b.amt}`, x.gap]);
  }
  return [
    { name: 'Pairs', rows: [['Entity A', 'Entity B', "A's balance with B", "B's balance with A", 'Difference', 'Entries A', 'Entries B', 'Matched', 'Status'],
      ...res.pairs.map((p) => [p.a, p.b, p.balA, p.balB, p.diff, p.entriesA, p.entriesB, p.matched, p.ok ? 'Agrees' : 'To reconcile'])] },
    { name: 'Matrix', rows: [['Books of \\ with', ...res.entities], ...res.entities.map((A, i) => [A, ...res.matrix[i].map((v) => (v === null ? '' : v))])] },
    { name: 'Open items', rows: [['Pair', 'Why', 'Booked by', 'Date', 'Reference', 'Narration', 'Amount'], ...items] },
    ...(res.thirdParties.length ? [{ name: 'Not group entities', rows: [['Counterparty', 'Net amount'], ...res.thirdParties.map((t) => [t.party, t.amt])] }] : []),
  ];
}
