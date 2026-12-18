// Small header detector for reports that are not invoice registers (payables ageing, outstanding bills).
// Each field has [regex, weight] patterns tested on the normalised header text. Pure functions, no DOM.

export const normHead = (h) => String(h ?? '').toLowerCase().replace(/₹|\(rs\.?\)|\(inr\)/g, ' ').replace(/[^a-z0-9%#]+/g, ' ').trim();

/**
 * Finds the header row (in the first 40 rows) and assigns columns to fields.
 * fields: [[name, label, required]], patterns: { name: [[re, weight]] }, exclude: { name: re } (labels a field must not take).
 * Returns { headerRow, map: { field: col }, score, missing, ok, labels }.
 */
export function detectBy(rows, fields, patterns, exclude = {}) {
  let best = { headerRow: -1, map: {}, score: 0, labels: [] };
  const lim = Math.min(rows.length, 40);
  for (let r = 0; r < lim; r++) {
    const labels = (rows[r] || []).map(normHead);
    if (labels.filter(Boolean).length < 2) continue;
    const cand = [];
    labels.forEach((l, c) => {
      if (!l) return;
      for (const [f] of fields) {
        if (exclude[f] && exclude[f].test(l)) continue;
        let s = 0;
        for (const [re, w] of patterns[f] || []) if (re.test(l)) s = Math.max(s, w);
        if (s) cand.push([s, f, c]);
      }
    });
    cand.sort((a, b) => b[0] - a[0] || a[2] - b[2]);
    const map = {}, used = new Set(); let score = 0;
    for (const [s, f, c] of cand) { if (f in map || used.has(c)) continue; map[f] = c; used.add(c); score += s; }
    const req = fields.filter(([f, , q]) => q && f in map).length * 20;
    if (score + req > best.score) best = { headerRow: r, map, score: score + req, labels };
  }
  const missing = fields.filter(([f, , q]) => q && !(f in best.map)).map(([f]) => f);
  return { ...best, missing, ok: best.headerRow >= 0 && !missing.length };
}
