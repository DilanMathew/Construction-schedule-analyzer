// Bulk GSTIN checks for a vendor or customer master. Pure functions, no DOM.
// Checks the structure and check character only: whether a registration is active needs the GST portal.
import { validateGstin, cleanGstin, STATES } from './recon.js';

// The fourth character of a PAN gives the holder type.
export const ENTITY = {
  P: 'Individual / proprietor', C: 'Company', H: 'HUF', F: 'Firm / LLP', A: 'Association of persons', T: 'Trust',
  B: 'Body of individuals', L: 'Local authority', J: 'Artificial juridical person', G: 'Government',
};

/** Every GSTIN-shaped token in free text or table cells (2 digits + 13 letters/digits). */
export function extractGstins(input) {
  const text = Array.isArray(input) ? input.flat(2).map((v) => (v === null || v === undefined ? '' : String(v))).join('\n') : String(input ?? '');
  const out = [];
  for (const line of text.toUpperCase().split(/\r?\n/)) {
    const found = line.match(/\b\d{2}[0-9A-Z]{13}\b/g);
    if (found) out.push(...found);
    else {
      // Keep near-misses typed by hand (wrong length, stray characters) so they show as invalid.
      for (const tok of line.split(/[\s,;|\t]+/)) { const c = cleanGstin(tok); if (c.length >= 12 && c.length <= 17 && /^\d{2}/.test(c) && /[A-Z]/.test(c)) out.push(c); }
    }
  }
  return out;
}

export function gstinReport(list) {
  const counts = new Map(), pans = new Map();
  const cleaned = list.map((x) => cleanGstin(x));
  cleaned.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1));
  for (const g of new Set(cleaned)) if (g.length === 15 && validateGstin(g).ok) { const p = g.slice(2, 12); (pans.get(p) || pans.set(p, []).get(p)).push(g); }
  const seen = new Set();
  const rows = list.map((raw, i) => {
    const g = cleaned[i];
    const v = validateGstin(g);
    const pan = g.length === 15 ? g.slice(2, 12) : '';
    const state = STATES[g.slice(0, 2)] || STATES[+g.slice(0, 2)] || '';
    const dupOf = seen.has(g); seen.add(g);
    return {
      input: String(raw), gstin: g, ok: v.ok, reason: v.ok ? '' : v.reason, state, pan,
      entity: v.ok ? ENTITY[g[5]] || 'Other (UIN, TDS/TCS, non-resident or special)' : '',
      entityNo: v.ok ? g[12] : '', repeat: dupOf, copies: counts.get(g), samePan: v.ok ? (pans.get(pan) || []).length : 0,
    };
  });
  const uniq = new Set(cleaned);
  return {
    rows,
    summary: {
      total: list.length, unique: uniq.size, valid: [...uniq].filter((g) => validateGstin(g).ok).length,
      invalid: [...uniq].filter((g) => !validateGstin(g).ok).length, repeats: rows.filter((r) => r.repeat).length,
      multiPan: [...pans.values()].filter((a) => a.length > 1).length,
    },
  };
}
