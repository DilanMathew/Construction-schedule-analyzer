// Budget against actuals, by account (or cost centre) and month of the financial year. Reads a budget and an
// actuals file, each either wide (one column per month) or long (account, month, amount). Pure, no DOM.
import { parseAmount, parseDate, r2 } from './recon.js';
import { normHead } from './cols.js';

export const FY_MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
const MON = { jan: 9, feb: 10, mar: 11, apr: 0, may: 1, jun: 2, jul: 3, aug: 4, sep: 5, oct: 6, nov: 7, dec: 8 };
/** FY month index (Apr = 0) of a header like "Apr", "April 2026", "Apr-26", "2026-04", or null. */
export function monthIndex(h) {
  const s = String(h ?? '').trim().toLowerCase();
  let m = s.match(/^(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?[\s'\-/]*(\d{2}|\d{4})?$/);
  if (m) return MON[m[1].slice(0, 3)];
  m = s.match(/^(\d{4})[-/](\d{1,2})$/) || s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (m) { const mm = +(m[1].length === 4 ? m[2] : m[1]); if (mm >= 1 && mm <= 12) return (mm + 8) % 12; }
  return null;
}
// Income is judged on the account name; the group counts only when it is an income group, not a department called "Sales".
const INCOME = /\b(revenue|sales|income|turnover|receipts?|fees? (earned|received)|interest received|commission received|other income)\b/i;
const NOT_INCOME = /\b(cost of|expenses?|promotion|incentives?|discounts? (allowed|given)|commission(?! received)|salar(y|ies)|wages|tax(es)?)\b/i;
const INCOME_GROUP = /^(incomes?|revenues?|sales( accounts?)?|direct incomes?|indirect incomes?|other incomes?)$/i;
const isIncome = (group, name) => !NOT_INCOME.test(name) && (INCOME.test(name) || (INCOME_GROUP.test(group.trim()) && !/^sales$/i.test(group.trim())));
const isTotal = (s) => /^(grand )?total\b|^sub ?total|^net (profit|loss)|^gross (profit|margin)/i.test(s);

/** Rows into { key: { name, group, months[12] } }. Finds the header with the most month columns, or a long layout. */
export function readPlan(rows) {
  let best = { r: -1, months: [] };
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const months = (rows[r] || []).map((h, c) => [c, monthIndex(h)]).filter(([, k]) => k !== null);
    if (months.length > best.months.length) best = { r, months };
  }
  const out = new Map();
  const add = (name, group, k, v) => {
    if (!name || isTotal(name) || k === null || !v) return;
    const key = `${group}|${name}`.toLowerCase();
    if (!out.has(key)) out.set(key, { name, group, months: Array(12).fill(0) });
    const x = out.get(key); x.months[k] = r2(x.months[k] + v);
  };
  if (best.months.length >= 2) {
    const head = (rows[best.r] || []).map(normHead);
    const monthCols = new Set(best.months.map(([c]) => c));
    const textCols = head.map((h, c) => c).filter((c) => !monthCols.has(c));
    const nameCol = textCols.find((c) => /account|ledger|head|particular|line|item|description|name|expense|cost/.test(head[c])) ?? textCols[0] ?? 0;
    const groupCol = textCols.find((c) => c !== nameCol && /group|category|department|dept|cost cent|division|type|class/.test(head[c]));
    for (let r = best.r + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const name = String(row[nameCol] ?? '').trim();
      const group = groupCol === undefined ? '' : String(row[groupCol] ?? '').trim();
      for (const [c, k] of best.months) add(name, group, k, parseAmount(row[c]) || 0);
    }
    return { layout: 'wide', items: [...out.values()], headerRow: best.r };
  }
  // Long layout: account, (group), month or date, amount.
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const head = (rows[r] || []).map(normHead);
    const nameCol = head.findIndex((h) => /^(account|ledger|account head|head|particulars|line item|item|expense head|gl|gl name|cost centre)$/.test(h));
    const monCol = head.findIndex((h) => /^(month|period|date|posting date|month name)$/.test(h));
    const amtCol = head.findIndex((h) => /^(amount|value|actual|budget|net amount|balance)$/.test(h));
    if (nameCol < 0 || monCol < 0 || amtCol < 0) continue;
    const groupCol = head.findIndex((h, c) => c !== nameCol && /group|category|department|dept|cost cent|division/.test(h));
    for (let i = r + 1; i < rows.length; i++) {
      const row = rows[i] || [];
      const raw = row[monCol];
      let k = monthIndex(raw);
      if (k === null) { const dt = parseDate(raw); if (dt) k = (+dt.slice(5, 7) + 8) % 12; }
      add(String(row[nameCol] ?? '').trim(), groupCol < 0 ? '' : String(row[groupCol] ?? '').trim(), k, parseAmount(row[amtCol]) || 0);
    }
    return { layout: 'long', items: [...out.values()], headerRow: r };
  }
  return { layout: null, items: [], headerRow: -1 };
}

/**
 * budget, actual: readPlan(...).items. upto: FY month index (0 = April) included in the year to date.
 * opts: { pct (flag at this % or more), min (and at least this amount) }.
 */
export function compareBudget(budget, actual, { upto = 11, pct = 10, min = 0 } = {}) {
  const key = (x) => `${x.group}|${x.name}`.toLowerCase();
  const keyName = (x) => x.name.toLowerCase();
  const A = new Map(actual.map((x) => [key(x), x])), An = new Map(actual.map((x) => [keyName(x), x]));
  const used = new Set();
  const lines = [];
  const ytd = (m) => r2(m.slice(0, upto + 1).reduce((s, v) => s + v, 0));
  for (const b of budget) {
    const a = A.get(key(b)) || An.get(keyName(b));
    if (a) used.add(a);
    lines.push(line(b.name, b.group, b.months, a ? a.months : Array(12).fill(0), !a));
  }
  for (const a of actual) if (!used.has(a)) lines.push(line(a.name, a.group, Array(12).fill(0), a.months, false, true));
  function line(name, group, bm, am, noActual = false, unbudgeted = false) {
    const income = isIncome(group || '', name);
    const by = Math.abs(ytd(bm)), ay = Math.abs(ytd(am));
    const variance = r2(ay - by);
    const fav = income ? variance >= 0 : variance <= 0;
    const vp = by ? r2(variance / by * 100) : null;
    const full = r2(Math.abs(bm.reduce((s, v) => s + v, 0)));
    const forecast = r2(ay + Math.abs(bm.slice(upto + 1).reduce((s, v) => s + v, 0)));
    const flag = Math.abs(variance) >= min && (vp === null ? ay > 0 : Math.abs(vp) >= pct) && variance !== 0;
    return { name, group, income, budget: by, actual: ay, variance, pct: vp, fav, flag, full, forecast, months: bm.map((v, k) => ({ b: Math.abs(v), a: Math.abs(am[k]) })), noActual, unbudgeted };
  }
  const tot = (xs, k) => r2(xs.reduce((s, x) => s + x[k], 0));
  const inc = lines.filter((x) => x.income), exp = lines.filter((x) => !x.income);
  const monthly = FY_MONTHS.map((m, k) => ({ month: m, inB: r2(inc.reduce((s, x) => s + x.months[k].b, 0)), inA: r2(inc.reduce((s, x) => s + x.months[k].a, 0)), exB: r2(exp.reduce((s, x) => s + x.months[k].b, 0)), exA: r2(exp.reduce((s, x) => s + x.months[k].a, 0)) }));
  lines.sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance));
  return { lines, monthly, upto, summary: { lines: lines.length, flagged: lines.filter((x) => x.flag).length, unbudgeted: lines.filter((x) => x.unbudgeted).length,
    incomeBudget: tot(inc, 'budget'), incomeActual: tot(inc, 'actual'), expenseBudget: tot(exp, 'budget'), expenseActual: tot(exp, 'actual'),
    netBudget: r2(tot(inc, 'budget') - tot(exp, 'budget')), netActual: r2(tot(inc, 'actual') - tot(exp, 'actual')), forecastNet: r2(tot(inc, 'forecast') - tot(exp, 'forecast')), fullNet: r2(tot(inc, 'full') - tot(exp, 'full')) } };
}

export function budgetSheets(res) {
  const upto = FY_MONTHS[res.upto];
  return [
    { name: 'Variance', rows: [['Account', 'Group', 'Type', `Budget to ${upto}`, `Actual to ${upto}`, 'Variance', 'Variance %', 'Favourable', 'Flagged', 'Full-year budget', 'Forecast (actual + rest of budget)'],
      ...res.lines.map((x) => [x.name, x.group, x.income ? 'Income' : 'Expense', x.budget, x.actual, x.variance, x.pct ?? '', x.fav ? 'Yes' : 'No', x.flag ? 'Yes' : '', x.full, x.forecast])] },
    { name: 'By month', rows: [['Month', 'Income budget', 'Income actual', 'Expense budget', 'Expense actual'], ...res.monthly.map((m) => [m.month, m.inB, m.inA, m.exB, m.exA])] },
  ];
}
