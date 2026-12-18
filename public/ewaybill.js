// E-way bill validity, rule 138(10) of the CGST Rules (as amended from 1 January 2021). Pure functions, no DOM.
// One day for up to 200 km and one more day for every further 200 km or part of it. Over dimensional cargo, and
// multimodal movement with a leg by ship: 20 km a day. A "day" ends at midnight of the day after the date of
// generation, so validity always ends at 23:59 of a calendar day. Validity is counted from the first entry of
// Part-B (vehicle details), which is usually the time of generation.

export const KM_PER_DAY = { normal: 200, odc: 20 };

/** Days of validity for a distance in km, or null for a distance that is not a positive number. */
export function validityDays(km, cargo = 'normal') {
  const d = +km;
  if (!Number.isFinite(d) || d <= 0) return null;
  return Math.ceil(d / (KM_PER_DAY[cargo] || KM_PER_DAY.normal));
}

/**
 * from: 'YYYY-MM-DDTHH:MM' (local time of Part-B entry or generation). Returns the validity end
 * ('YYYY-MM-DDT23:59'), the days, and the window in which the e-way bill portal lets the
 * generator extend it (8 hours before to 8 hours after expiry).
 */
export function ewbValidity({ km, from, cargo = 'normal' }) {
  const days = validityDays(km, cargo);
  const m = String(from ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (days === null || !m) return null;
  const start = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)));
  const end = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + days, 23, 59));
  const iso = (d) => d.toISOString().slice(0, 16);
  return { days, cargo, start: iso(start), until: iso(end), extendFrom: iso(new Date(end.getTime() - 8 * 36e5)), extendTo: iso(new Date(end.getTime() + 8 * 36e5)) };
}

/** True when `at` ('YYYY-MM-DDTHH:MM') is within the validity. */
export const isValidAt = (v, at) => !!v && String(at) >= v.start && String(at) <= v.until;
