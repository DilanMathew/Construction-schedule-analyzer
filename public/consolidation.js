// Consolidated financial statements for a parent and its subsidiaries, from one trial balance per entity.
// Line-by-line addition (AS 21 / Ind AS 110 method), then eliminations:
//  1. intercompany balances and intercompany income and expenses (ledgers named after another group entity);
//     what does not cancel is shown as an unreconciled intercompany difference, so profit is not changed by it;
//  2. unrealised profit in closing stock (typed) reduces inventory and profit;
//  3. the parent's investment in each subsidiary against the subsidiary's equity at acquisition: the excess is
//     goodwill, a shortfall a capital reserve; the non-controlling interest (NCI) takes its share of the
//     subsidiary's equity and profit. Pure functions, no DOM. A draft working, not audited accounts.
import { r2 } from './recon.js';
import { buildStatements, LINES, lineOf } from './finstat.js';
import { resolveEntity } from './intercompany.js';

const EL = ['capital', 'reserves', 'ltBorrow', 'dtl', 'ltOther', 'ltProv', 'stBorrow', 'payables', 'otherCl', 'stProv'];
const AS = ['ppe', 'intangibles', 'cwip', 'ncInvest', 'dta', 'ltLoans', 'otherNca', 'curInvest', 'inventory', 'receivables', 'cash', 'stLoans', 'otherCa'];
const INC = ['revenue', 'otherIncome'];
const EXP = ['materials', 'purchases', 'stockChange', 'employee', 'finance', 'depreciation', 'otherExp'];
const INVEST = new Set(['ncInvest', 'curInvest']);
const sideOf = (k) => (EL.includes(k) ? 'el' : AS.includes(k) ? 'as' : INC.includes(k) ? 'inc' : EXP.includes(k) ? 'exp' : 'tax');

/**
 * entities: [{ name, parent: true|false, own (% held by the group, 100 for the parent), ledgers (tbFromRows),
 *   map, closingStock, nature, acqEquity (subsidiary's equity at acquisition; default its share capital), investCost }]
 * opts: { urp (unrealised profit in closing stock), aliases: { ledger-name fragment: entity } }
 */
export function consolidate(entities, { urp = 0, aliases = {} } = {}) {
  const names = entities.map((e) => e.name);
  const warnings = [];
  const parent = entities.find((e) => e.parent) || entities[0];
  const st = entities.map((e) => ({ e, s: buildStatements(e.ledgers, { map: e.map || {}, closingStock: e.closingStock || 0, nature: e.nature || 'trading' }) }));
  for (const { e, s } of st) for (const w of s.warnings) warnings.push(`${e.name}: ${w}`);

  // Per-entity statement values (assets and liabilities positive, income positive, expenses positive).
  const val = (s, k) => (EL.includes(k) ? s.el[k] : AS.includes(k) ? s.as[k] : INC.includes(k) ? s.pl[k] : EXP.includes(k) ? s.pl.exp[k] : k === 'tax' ? s.pl.tax : k === 'deferredTax' ? s.pl.deferredTax : 0);
  const KEYS = [...EL, 'nci', ...AS, 'goodwill', 'icBs', ...INC, ...EXP, 'icPl', 'tax', 'deferredTax'];
  const cols = st.map(({ s }) => Object.fromEntries(KEYS.map((k) => [k, val(s, k) || 0])));
  const adj = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const elims = [];
  const bump = (k, v, why, entity) => { if (!v) return; adj[k] = r2(adj[k] + v); elims.push({ line: k, amount: r2(v), why, entity }); };

  // 1. Intercompany ledgers.
  let sBs = 0, sPl = 0;
  const icFound = [];
  const investIn = new Map();
  for (const { e, s } of st) {
    for (const l of s.ledgers) {
      const other = resolveEntity(l.name, names.filter((n) => n !== e.name), aliases);
      if (!other || ['capital', 'reserves', 'drawings', 'tax', 'deferredTax'].includes(l.line)) continue;
      const b = l.balance; // trial balance sign: debit +
      if (INVEST.has(l.line)) { investIn.set(other, r2((investIn.get(other) || 0) + b)); bump(l.line, -b, `Investment in ${other}`, e.name); continue; }
      const side = sideOf(l.line);
      if (side === 'as') { bump(l.line, -b, `${l.name} (with ${other})`, e.name); sBs += b; }
      else if (side === 'el') { bump(l.line, b, `${l.name} (with ${other})`, e.name); sBs += b; }
      else if (side === 'inc') { bump(l.line, b, `${l.name} (with ${other})`, e.name); sPl += b; }
      else if (side === 'exp') { bump(l.line, -b, `${l.name} (with ${other})`, e.name); sPl += b; }
      else continue;
      icFound.push({ entity: e.name, ledger: l.name, with: other, line: l.line, balance: b });
    }
  }
  sBs = r2(sBs); sPl = r2(sPl);
  if (Math.abs(sBs) > 1) { bump('icBs', sBs, 'Intercompany balances that do not cancel'); warnings.push(`Intercompany balances do not cancel by ₹${Math.abs(sBs).toLocaleString('en-IN')}: reconcile them (goods or cash in transit, unbooked invoices) before finalising.`); }
  if (Math.abs(sPl) > 1) { bump('icPl', sPl, 'Intercompany income and expenses that do not cancel'); warnings.push(`Intercompany income and expenses do not cancel by ₹${Math.abs(sPl).toLocaleString('en-IN')}.`); }

  // 2. Unrealised profit in closing stock.
  const u = r2(+urp || 0);
  if (u) { bump('inventory', -u, 'Unrealised profit in closing stock'); bump('stockChange', u, 'Unrealised profit in closing stock'); bump('reserves', -u, 'Unrealised profit in closing stock'); }

  // 3. Investments, goodwill and NCI.
  const subs = [];
  let nciProfit = 0;
  for (const { e, s } of st) {
    if (e === parent) continue;
    const own = Math.min(100, Math.max(0, +e.own || 0)) / 100;
    const SC = s.el.capital, R = s.el.reserves, E = r2(SC + R);
    const A = e.acqEquity === '' || e.acqEquity === null || e.acqEquity === undefined ? SC : +e.acqEquity;
    let I = investIn.get(e.name) || 0;
    if (!I && +e.investCost) { I = +e.investCost; bump('ncInvest', -I, `Investment in ${e.name} (typed cost)`); }
    if (!I) warnings.push(`No investment in ${e.name} was found in the other trial balances: name the ledger after it, or type the cost.`);
    const G = r2(I - own * A);
    const nci = r2((1 - own) * E);
    bump('capital', -SC, `${e.name}: share capital eliminated`);
    bump('reserves', r2(-R + own * (E - A) + Math.max(0, -G)), `${e.name}: reserves replaced by the group's share since acquisition${G < 0 ? ', plus capital reserve' : ''}`);
    bump('nci', nci, `${e.name}: non-controlling interest (${r2((1 - own) * 100)}%)`);
    if (G > 0) bump('goodwill', G, `${e.name}: goodwill on consolidation`);
    const np = r2((1 - own) * s.pl.pat);
    nciProfit = r2(nciProfit + np);
    subs.push({ name: e.name, own: r2(own * 100), investment: r2(I), equityAtAcq: r2(A), equityNow: E, goodwill: Math.max(0, G), capitalReserve: Math.max(0, -G), nci, nciProfit: np, pat: s.pl.pat });
  }

  const cons = Object.fromEntries(KEYS.map((k) => [k, r2(cols.reduce((sum, c) => sum + c[k], 0) + adj[k])]));
  if (cons.icBs < 0) { cons.icBsLiab = r2(-cons.icBs); cons.icBs = 0; } else cons.icBsLiab = 0;
  const totalIncome = r2(cons.revenue + cons.otherIncome);
  const totalExp = r2(EXP.reduce((s2, k) => s2 + cons[k], 0) + cons.icPl);
  const pbt = r2(totalIncome - totalExp);
  const pat = r2(pbt - cons.tax - cons.deferredTax);
  const totalEl = r2(EL.reduce((s2, k) => s2 + cons[k], 0) + cons.nci + cons.icBsLiab);
  const totalA = r2(AS.reduce((s2, k) => s2 + cons[k], 0) + cons.goodwill + cons.icBs);
  const unbalanced = r2(totalA - totalEl);
  if (Math.abs(unbalanced) > 1) warnings.push(`The consolidated balance sheet is out by ₹${unbalanced.toLocaleString('en-IN')}: check each trial balance and the closing stocks.`);
  const label = (k) => ({ nci: 'Non-controlling interest', goodwill: 'Goodwill on consolidation', icBs: 'Unreconciled intercompany balances', icPl: 'Unreconciled intercompany difference' }[k] || lineOf(k)?.label || k);
  return { entities: names, parent: parent.name, cols, adj, cons, elims, icFound, subs, warnings, label,
    totals: { totalEl, totalA, unbalanced, totalIncome, totalExp, pbt, pat, nciProfit, ownersProfit: r2(pat - nciProfit),
      perEntity: st.map(({ e, s }) => ({ name: e.name, pat: s.pl.pat, totalA: s.totalA, unbalanced: s.unbalanced })) } };
}

export const CONS_LINES = { el: [...EL, 'nci'], as: [...AS, 'goodwill', 'icBs'], inc: INC, exp: [...EXP, 'icPl'], tax: ['tax', 'deferredTax'] };

export function consolidationSheets(res, { group = '', date = '' } = {}) {
  const head = ['Line', ...res.entities, 'Eliminations', 'Consolidated'];
  const row = (k) => [res.label(k), ...res.cols.map((c) => c[k]), res.adj[k], k === 'icBs' ? r2(res.cons.icBs - res.cons.icBsLiab) : res.cons[k]];
  const used = (k) => res.cols.some((c) => Math.abs(c[k]) > 0.004) || Math.abs(res.adj[k]) > 0.004;
  return [
    { name: 'Balance sheet', rows: [head, ['Equity and liabilities'], ...CONS_LINES.el.filter(used).map(row), ['Total', '', ...res.entities.map(() => ''), res.totals.totalEl], ['Assets'], ...CONS_LINES.as.filter(used).map(row), ['Total', '', ...res.entities.map(() => ''), res.totals.totalA]] },
    { name: 'Profit and loss', rows: [head, ...[...CONS_LINES.inc, ...CONS_LINES.exp, ...CONS_LINES.tax].filter(used).map(row), ['Profit for the year', ...res.entities.map(() => ''), '', res.totals.pat],
      ['Attributable to owners of the parent', ...res.entities.map(() => ''), '', res.totals.ownersProfit], ['Attributable to non-controlling interest', ...res.entities.map(() => ''), '', res.totals.nciProfit]] },
    { name: 'Eliminations', rows: [['Line', 'Entity', 'Amount', 'Why'], ...res.elims.map((x) => [res.label(x.line), x.entity || '', x.amount, x.why])] },
    { name: 'Subsidiaries', rows: [['Subsidiary', 'Held %', 'Cost of investment', 'Equity at acquisition', 'Equity now', 'Goodwill', 'Capital reserve', 'NCI', 'NCI share of profit'],
      ...res.subs.map((s) => [s.name, s.own, s.investment, s.equityAtAcq, s.equityNow, s.goodwill, s.capitalReserve, s.nci, s.nciProfit])] },
    { name: 'Notes', rows: [[`Consolidation working${group ? ` for ${group}` : ''}${date ? ` as at ${date}` : ''}: line-by-line addition with eliminations. A draft for review, not audited accounts.`],
      ['Not covered: foreign subsidiaries\' translation, associates and joint ventures (equity method), deferred tax on eliminations, step acquisitions and NCI share of unrealised profit.']] },
  ];
}
export { LINES };
