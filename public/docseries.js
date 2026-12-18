// Invoice series check and the GSTR-1 "documents issued" table (Table 13). Pure functions, no DOM.
// Rule 46(b) and rule 53 of the CGST Rules: a consecutive serial number of at most 16 characters, using
// letters, digits, hyphen (-) and slash (/) only, unique for a financial year.

export const NATURE = { INV: 'Invoices for outward supply', CN: 'Credit Note', DN: 'Debit Note' };
const BAD = /[^A-Za-z0-9/-]/g;
const fyOf = (iso) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); const s = m >= 4 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };

/** Templates for a number: one per digit run, the run replaced by {n}. "INV/26-27/0012" -> 3 templates. */
function templates(inv) {
  const out = []; const re = /\d+/g; let m;
  while ((m = re.exec(inv))) out.push({ tpl: `${inv.slice(0, m.index).toUpperCase()}{n}${inv.slice(m.index + m[0].length).toUpperCase()}`, n: +m[0], width: m[0].length, padded: m[0].length > 1 && m[0][0] === '0' });
  return out;
}
export const fmtNo = (tpl, n, width) => tpl.replace('{n}', String(n).padStart(width, '0'));
const dmy = (d) => (d ? d.split('-').reverse().join('-') : '');

/** Indexes of a longest non-decreasing subsequence of the values (patience sorting, O(n log n)). */
function longestOrdered(vals) {
  const tails = [], tailIdx = [], prev = new Array(vals.length).fill(-1);
  vals.forEach((v, i) => {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tails[mid] <= v) lo = mid + 1; else hi = mid; }
    tails[lo] = v; tailIdx[lo] = i; prev[i] = lo ? tailIdx[lo - 1] : -1;
  });
  const keep = new Set();
  for (let i = tailIdx[tails.length - 1] ?? -1; i >= 0; i = prev[i]) keep.add(i);
  return keep;
}

/**
 * docs: [{ inv, date (ISO or null), kind: 'INV'|'CN'|'DN', cancelled?: true }]
 * Returns { docs, issues, series, months, table13(month), gaps }.
 */
export function seriesReport(input) {
  const docs = input.filter((d) => String(d.inv ?? '').trim()).map((d) => ({ ...d, inv: String(d.inv).trim(), kind: NATURE[d.kind] ? d.kind : 'INV', fy: d.date ? fyOf(d.date) : '' }));
  const issues = [];
  const issue = (level, d, text) => issues.push({ level, inv: d?.inv ?? '', date: d?.date ?? '', kind: d?.kind ?? '', text });
  // Number rules.
  const seen = new Map();
  for (const d of docs) {
    if (d.inv.length > 16) issue('error', d, `${d.inv.length} characters; the limit is 16.`);
    const bad = [...new Set(d.inv.match(BAD) || [])];
    if (bad.length) issue('error', d, `Has ${bad.map((c) => (c === ' ' ? 'a space' : `"${c}"`)).join(', ')}; only letters, digits, - and / are allowed.`);
    if (!d.date) issue('warn', d, 'No date: left out of Table 13.');
    const k = `${d.kind}|${d.fy}|${d.inv.toUpperCase()}`;
    seen.set(k, [...(seen.get(k) || []), d]);
  }
  for (const list of seen.values()) if (list.length > 1) issue('error', list[0], `Used ${list.length} times in FY ${list[0].fy || '(no date)'}.`);
  // Series: for each document pick the template most documents of the same kind and year share.
  const groups = new Map();
  for (const d of docs) { const k = `${d.kind}|${d.fy}`; groups.set(k, [...(groups.get(k) || []), d]); }
  const series = [];
  for (const [gk, list] of groups) {
    const freq = new Map();
    const tp = list.map((d) => { const t = templates(d.inv); t.forEach((x) => freq.set(x.tpl, (freq.get(x.tpl) || 0) + 1)); return t; });
    const by = new Map();
    list.forEach((d, i) => {
      if (!tp[i].length) { issue('warn', d, 'No number in it, so it cannot be placed in a series.'); return; }
      let best = tp[i][tp[i].length - 1];
      for (const x of tp[i]) if (freq.get(x.tpl) > freq.get(best.tpl)) best = x;
      const s = by.get(best.tpl) || { tpl: best.tpl, kind: d.kind, fy: d.fy, docs: [], widths: new Map() };
      s.docs.push({ ...d, n: best.n });
      if (best.padded) s.widths.set(best.width, (s.widths.get(best.width) || 0) + 1);
      by.set(best.tpl, s);
    });
    for (const s of by.values()) {
      s.width = [...s.widths].sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
      delete s.widths;
      s.docs.sort((a, b) => a.n - b.n || String(a.date).localeCompare(String(b.date)));
      const nums = [...new Set(s.docs.map((d) => d.n))];
      s.min = nums[0]; s.max = nums[nums.length - 1];
      s.cancelled = new Set(s.docs.filter((d) => d.cancelled).map((d) => d.n));
      const have = new Set(nums);
      s.missing = [];
      if (s.max - s.min < 100000) for (let n = s.min; n <= s.max; n++) if (!have.has(n)) s.missing.push(n);
      s.issued = s.docs.filter((d) => !d.cancelled).length;
      // Consecutive numbers should run in date order. The documents to flag are those outside the longest
      // run whose dates never go back, so one wrongly dated document does not flag all that follow it.
      const dated = s.docs.filter((d) => !d.cancelled && d.date);
      const keep = longestOrdered(dated.map((d) => d.date));
      let back = 0;
      dated.forEach((d, i) => {
        if (keep.has(i)) return;
        back++;
        let p = i - 1; while (p >= 0 && !keep.has(p)) p--;
        let q = i + 1; while (q < dated.length && !keep.has(q)) q++;
        const ref = p >= 0 && d.date < dated[p].date ? [dated[p], 'after'] : q < dated.length ? [dated[q], 'before'] : null;
        if (back <= 20 && ref) issue('warn', d, `Dated ${dmy(d.date)} but numbered ${ref[1]} ${ref[0].inv} (${dmy(ref[0].date)}): numbers should run in date order.`);
      });
      s.outOfOrder = back;
      s.name = s.tpl.replace('{n}', '#'.repeat(Math.max(1, s.width)));
      if (s.missing.length) issue('info', { inv: fmtNo(s.tpl, s.missing[0], s.width), kind: s.kind, date: '' }, `${s.missing.length} number${s.missing.length === 1 ? '' : 's'} missing in series ${fmtNo(s.tpl, s.min, s.width)} to ${fmtNo(s.tpl, s.max, s.width)}${s.missing.length <= 5 ? `: ${s.missing.map((n) => fmtNo(s.tpl, n, s.width)).join(', ')}` : ''}. Report them as cancelled if they were, or find them.`);
      series.push(s);
    }
  }
  series.sort((a, b) => a.kind.localeCompare(b.kind) || b.docs.length - a.docs.length);
  const months = [...new Set(docs.filter((d) => d.date).map((d) => d.date.slice(0, 7)))].sort();
  const order = { error: 0, warn: 1, info: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  return { docs: docs.length, issues, series, months, counts: { error: issues.filter((x) => x.level === 'error').length, warn: issues.filter((x) => x.level === 'warn').length, info: issues.filter((x) => x.level === 'info').length } };
}

/**
 * GSTR-1 Table 13 rows for a month ('YYYY-MM'): per series, the first and last number used in the month,
 * the total in that range, those cancelled (marked cancelled, or missing from the export) and the net issued.
 */
export function table13(rep, month) {
  const rows = [];
  for (const s of rep.series) {
    const inMonth = s.docs.filter((d) => d.date && d.date.slice(0, 7) === month);
    if (!inMonth.length) continue;
    const lo = Math.min(...inMonth.map((d) => d.n)), hi = Math.max(...inMonth.map((d) => d.n));
    const nums = new Set(s.docs.map((d) => d.n));
    const issuedHere = new Set(inMonth.filter((d) => !d.cancelled).map((d) => d.n));
    let missing = 0, cancelled = 0;
    for (let n = lo; n <= hi && hi - lo < 100000; n++) { if (!nums.has(n)) missing++; else if (!issuedHere.has(n) && s.cancelled.has(n)) cancelled++; }
    const totalN = hi - lo + 1;
    const fromDoc = inMonth.find((d) => d.n === lo), toDoc = inMonth.find((d) => d.n === hi);
    rows.push({ nature: NATURE[s.kind], from: fromDoc.inv, to: toDoc.inv, total: totalN, cancelled: cancelled + missing, missing, net: totalN - cancelled - missing, series: s.name });
  }
  const ord = Object.values(NATURE);
  return rows.sort((a, b) => ord.indexOf(a.nature) - ord.indexOf(b.nature));
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (m) => `${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
export function seriesSheets(rep) {
  const t13 = [['Month', 'Nature of document', 'Sr. No. From', 'Sr. No. To', 'Total number', 'Cancelled', 'Net issued', 'Of which missing from the file']];
  for (const m of rep.months) for (const r of table13(rep, m)) t13.push([monthName(m), r.nature, r.from, r.to, r.total, r.cancelled, r.net, r.missing]);
  const gaps = [['Series', 'Document', 'FY', 'Missing number']];
  for (const s of rep.series) for (const n of s.missing.slice(0, 5000)) gaps.push([s.name, NATURE[s.kind], s.fy, fmtNo(s.tpl, n, s.width)]);
  return [
    { name: 'Table 13', rows: t13 },
    { name: 'Number checks', rows: [['Level', 'Document', 'Number', 'Date', 'Problem'], ...rep.issues.map((x) => [x.level, NATURE[x.kind] || '', x.inv, dmy(x.date), x.text])] },
    { name: 'Series', rows: [['Series', 'Document', 'FY', 'From', 'To', 'Documents', 'Missing numbers', 'Out of date order'],
      ...rep.series.map((s) => [s.name, NATURE[s.kind], s.fy, fmtNo(s.tpl, s.min, s.width), fmtNo(s.tpl, s.max, s.width), s.docs.length, s.missing.length, s.outOfOrder])] },
    { name: 'Missing numbers', rows: gaps },
  ];
}
