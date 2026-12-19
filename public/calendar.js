// Company compliance calendar: the statutory due dates that fall in one financial (tax) year, built from a profile
// (entity type, GST filing mode, TDS/TCS, PF/ESI, audit, transfer pricing, AGM date). Returns, ICS export and Excel
// sheets. Dates are the statutory ones; extensions notified later by CBIC, CBDT or MCA are not tracked. Pure functions.

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
export const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
export const fyLabel = (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
const monthOf = (fy, i) => ({ y: fy + (i >= 9 ? 1 : 0), m: (i + 3) % 12 + 1 }); // i = 0 → April
const next = ({ y, m }) => (m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 });
const mLabel = ({ y, m }) => `${MON[m - 1]} ${y}`;
const QM = ['Apr–Jun', 'Jul–Sep', 'Oct–Dec', 'Jan–Mar'];
const qLabel = (fy, q) => `Q${q + 1} ${fyLabel(fy)} (${QM[q]})`;
// Returns and certificates were renumbered under the Income-tax Act, 2025 from tax year 2026-27 onwards.
const newAct = (fy) => fy >= 2026;

export const CAL_AREAS = {
  gst: { label: 'GST', color: '#0e7490' },
  tds: { label: 'TDS / TCS', color: '#7c3aed' },
  it: { label: 'Income tax', color: '#b45309' },
  roc: { label: 'ROC / MCA', color: '#be123c' },
  labour: { label: 'PF / ESI', color: '#15803d' },
};
export const CAL_STATUS = {
  overdue: { label: 'Date passed: tick if filed', tone: 'fail' },
  soon: { label: 'Due soon', tone: 'warn' },
  upcoming: { label: 'Upcoming', tone: 'info' },
  done: { label: 'Filed', tone: 'pass' },
};

export const CAL_DEFAULTS = {
  entity: 'company', // company | llp | firm | proprietor
  gst: 'monthly', // monthly | qrmp | composition | none
  qrmpDay: 22, // 22 or 24, by state group
  turnover: 10, // aggregate turnover, ₹ crore (GSTR-9 above 2, GSTR-9C above 5, half-yearly ITC-04 above 5)
  jobWork: false, tds: true, salaryTds: true, tcs: false, pfEsi: true,
  advanceTax: 'quarterly', // quarterly | presumptive | none
  taxAudit: true, tp: false, agm: '', msme: true, dpt3: true, kyc: true, adt1: false,
};

/** profile: CAL_DEFAULTS plus fyStart (e.g. 2026 for 2026-27). opts: { asOf, soonDays, done: Set of ids }. */
export function complianceCalendar(profile, { asOf, soonDays = 7, done = new Set() } = {}) {
  const P = { ...CAL_DEFAULTS, ...profile };
  const fy = Number(P.fyStart);
  const from = iso(fy, 4, 1), to = iso(fy + 1, 3, 31);
  const ev = [];
  const add = (area, code, title, due, period, extra = {}) => ev.push({ id: `${code}|${period}|${due}`, area, code, title, due, period, form: extra.form || '', note: extra.note || '', optional: !!extra.optional });
  const company = P.entity === 'company', llp = P.entity === 'llp';

  for (const p of [fy - 1, fy]) {
    // Monthly items, for each month of financial year p.
    for (let i = 0; i < 12; i++) {
      const mo = monthOf(p, i), nx = next(mo), q = Math.floor(i / 3), lastOfQ = i % 3 === 2, per = mLabel(mo);
      if (P.gst === 'monthly') {
        add('gst', 'GSTR1', 'GSTR-1 (outward supplies)', iso(nx.y, nx.m, 11), per, { form: 'GSTR-1' });
        add('gst', 'GSTR3B', 'GSTR-3B and tax payment', iso(nx.y, nx.m, 20), per, { form: 'GSTR-3B' });
      } else if (P.gst === 'qrmp') {
        if (!lastOfQ) {
          add('gst', 'IFF', 'IFF (optional B2B invoices for the month)', iso(nx.y, nx.m, 13), per, { form: 'IFF', optional: true });
          add('gst', 'PMT06', 'PMT-06 tax payment for the month', iso(nx.y, nx.m, 25), per, { form: 'PMT-06', note: 'Fixed-sum or self-assessment method.' });
        } else {
          add('gst', 'GSTR1Q', 'GSTR-1 for the quarter', iso(nx.y, nx.m, 13), qLabel(p, q), { form: 'GSTR-1' });
          add('gst', 'GSTR3BQ', 'GSTR-3B for the quarter and tax payment', iso(nx.y, nx.m, Number(P.qrmpDay) === 24 ? 24 : 22), qLabel(p, q), { form: 'GSTR-3B' });
        }
      } else if (P.gst === 'composition' && lastOfQ) {
        add('gst', 'CMP08', 'CMP-08 statement and tax payment', iso(nx.y, nx.m, 18), qLabel(p, q), { form: 'CMP-08' });
      }
      if (P.tds) add('tds', 'TDSDEP', 'Deposit TDS deducted', mo.m === 3 ? iso(mo.y, 4, 30) : iso(nx.y, nx.m, 7), per, { form: 'Challan', note: mo.m === 3 ? 'March deductions: by 30 April.' : '' });
      if (P.tcs) add('tds', 'TCSDEP', 'Deposit TCS collected', iso(nx.y, nx.m, 7), per, { form: 'Challan' });
      if (P.pfEsi) {
        add('labour', 'PF', 'PF contribution and ECR', iso(nx.y, nx.m, 15), per, { form: 'ECR' });
        add('labour', 'ESI', 'ESI contribution', iso(nx.y, nx.m, 15), per);
      }
      // Quarterly TDS / TCS returns and certificates, keyed on the quarter that ends this month.
      if (lastOfQ) {
        const qy = q === 3 ? p + 1 : p, nw = newAct(p);
        const rDue = [iso(qy, 7, 31), iso(qy, 10, 31), iso(qy + 1, 1, 31), iso(p + 1, 5, 31)][q];
        const cDue = [iso(qy, 8, 15), iso(qy, 11, 15), iso(qy + 1, 2, 15), iso(p + 1, 6, 15)][q];
        const tDue = [iso(qy, 7, 15), iso(qy, 10, 15), iso(qy + 1, 1, 15), iso(p + 1, 5, 15)][q];
        const tcDue = [iso(qy, 7, 30), iso(qy, 10, 30), iso(qy + 1, 1, 30), iso(p + 1, 5, 30)][q];
        if (P.tds && P.salaryTds) add('tds', 'TDSRSAL', 'TDS return: salaries', rDue, qLabel(p, q), { form: nw ? 'Form 138 (was 24Q)' : 'Form 24Q' });
        if (P.tds) {
          add('tds', 'TDSRNS', 'TDS return: payments other than salary', rDue, qLabel(p, q), { form: nw ? 'Form 140 (was 26Q)' : 'Form 26Q' });
          add('tds', 'TDSCERT', 'TDS certificates to payees (non-salary)', cDue, qLabel(p, q), { form: nw ? 'Form 131 (was 16A)' : 'Form 16A' });
        }
        if (P.tcs) {
          add('tds', 'TCSR', 'TCS return', tDue, qLabel(p, q), { form: nw ? 'Form 143 (was 27EQ)' : 'Form 27EQ' });
          add('tds', 'TCSCERT', 'TCS certificates to buyers', tcDue, qLabel(p, q), { form: nw ? 'TCS certificate (was 27D)' : 'Form 27D' });
        }
      }
    }
    // Annual items for financial year p.
    const FY = fyLabel(p), nw = newAct(p);
    if (P.tds && P.salaryTds) add('tds', 'F16', 'Salary TDS certificates to employees', iso(p + 1, 6, 15), `FY ${FY}`, { form: nw ? 'Form 130 (was Form 16)' : 'Form 16' });
    if (P.advanceTax === 'quarterly') {
      [[6, '15%'], [9, '45%'], [12, '75%'], [3, '100%']].forEach(([m, pct]) => add('it', 'ADV', `Advance tax: ${pct} of the year's tax`, iso(m === 3 ? p + 1 : p, m, 15), `FY ${FY}`, { note: 'Cumulative share of estimated tax; interest under the 234C rule on shortfalls.' }));
    } else if (P.advanceTax === 'presumptive') add('it', 'ADV', 'Advance tax: 100% (presumptive income)', iso(p + 1, 3, 15), `FY ${FY}`);
    // Returns for year p (filed in year p + 1).
    const audit = company || P.taxAudit;
    const itr = P.tp ? iso(p + 1, 11, 30) : audit ? iso(p + 1, 10, 31) : p >= 2025 ? iso(p + 1, 8, 31) : iso(p + 1, 7, 31);
    add('it', 'ITR', 'Income tax return', itr, `FY ${FY}`, { note: P.tp ? 'Transfer pricing case.' : audit ? 'Audit case (companies and audited businesses).' : 'Business not under audit.' });
    if (P.taxAudit) add('it', 'TAR', 'Tax audit report uploaded by the auditor', P.tp ? iso(p + 1, 10, 31) : iso(p + 1, 9, 30), `FY ${FY}`, { note: 'One month before the return is due.' });
    if (P.tp) add('it', 'TPR', 'Transfer pricing accountant’s report', iso(p + 1, 10, 31), `FY ${FY}`, { form: nw ? 'Accountant’s report (was 3CEB)' : 'Form 3CEB' });
    if (P.gst === 'monthly' || P.gst === 'qrmp') {
      const t = Number(P.turnover) || 0;
      add('gst', 'GSTR9', 'GSTR-9 annual return', iso(p + 1, 12, 31), `FY ${FY}`, { form: 'GSTR-9', optional: t <= 2, note: t <= 2 ? 'Optional at aggregate turnover up to ₹2 crore.' : '' });
      if (t > 5) add('gst', 'GSTR9C', 'GSTR-9C reconciliation statement', iso(p + 1, 12, 31), `FY ${FY}`, { form: 'GSTR-9C' });
    }
    if (P.gst === 'composition') add('gst', 'GSTR4', 'GSTR-4 annual return (composition)', iso(p + 1, 4, 30), `FY ${FY}`, { form: 'GSTR-4' });
    if (P.jobWork && P.gst !== 'none') {
      if ((Number(P.turnover) || 0) > 5) {
        add('gst', 'ITC04', 'ITC-04 job work (Apr–Sep)', iso(p, 10, 25), `H1 ${FY}`, { form: 'ITC-04' });
        add('gst', 'ITC04', 'ITC-04 job work (Oct–Mar)', iso(p + 1, 4, 25), `H2 ${FY}`, { form: 'ITC-04' });
      } else add('gst', 'ITC04', 'ITC-04 job work (annual)', iso(p + 1, 4, 25), `FY ${FY}`, { form: 'ITC-04' });
    }
    if (company) {
      const agm = P.agm && p === fy - 1 ? P.agm : iso(p + 1, 9, 30);
      add('roc', 'AGM', P.agm && p === fy - 1 ? 'Annual general meeting (planned date)' : 'Annual general meeting (latest date)', agm, `FY ${FY}`, { note: 'Within six months of the year end.' });
      add('roc', 'AOC4', 'Financial statements filed', addDays(agm, 30), `FY ${FY}`, { form: 'AOC-4', note: '30 days from the AGM.' });
      add('roc', 'MGT7', 'Annual return filed', addDays(agm, 60), `FY ${FY}`, { form: 'MGT-7 / MGT-7A', note: '60 days from the AGM.' });
      if (P.adt1) add('roc', 'ADT1', 'Auditor appointment intimation', addDays(agm, 15), `FY ${FY}`, { form: 'ADT-1', note: 'Only when an auditor is appointed or reappointed at the AGM.' });
      if (P.dpt3) add('roc', 'DPT3', 'Return of deposits and outstanding loans', iso(p + 1, 6, 30), `FY ${FY}`, { form: 'DPT-3' });
      if (P.msme) {
        add('roc', 'MSME1', 'MSME dues over 45 days (Oct–Mar)', iso(p + 1, 4, 30), `H2 ${FY}`, { form: 'MSME-1', note: 'Only if dues to micro or small suppliers are outstanding beyond 45 days.' });
        add('roc', 'MSME1', 'MSME dues over 45 days (Apr–Sep)', iso(p, 10, 31), `H1 ${FY}`, { form: 'MSME-1', note: 'Only if dues to micro or small suppliers are outstanding beyond 45 days.' });
      }
    }
    if (llp) {
      add('roc', 'LLP11', 'LLP annual return', iso(p + 1, 5, 30), `FY ${FY}`, { form: 'Form 11' });
      add('roc', 'LLP8', 'Statement of account and solvency', iso(p + 1, 10, 30), `FY ${FY}`, { form: 'Form 8' });
    }
    if ((company || llp) && P.kyc) add('roc', 'KYC', 'Director / designated partner KYC', iso(p + 1, 9, 30), `FY ${FY}`, { form: 'DIR-3 KYC', note: 'Check MCA for the current filing frequency.' });
  }

  const today = asOf || new Date().toISOString().slice(0, 10);
  const seen = new Set();
  const events = ev.filter((e) => e.due >= from && e.due <= to && !seen.has(e.id) && seen.add(e.id)).map((e) => {
    const days = daysBetween(today, e.due);
    const status = done.has(e.id) ? 'done' : days < 0 ? 'overdue' : days <= soonDays ? 'soon' : 'upcoming';
    return { ...e, days, status };
  }).sort((a, b) => a.due.localeCompare(b.due) || a.area.localeCompare(b.area) || a.title.localeCompare(b.title));
  const months = Array.from({ length: 12 }, (_, i) => { const mo = monthOf(fy, i); const k = `${mo.y}-${String(mo.m).padStart(2, '0')}`; return { key: k, label: mLabel(mo), events: events.filter((e) => e.due.startsWith(k)) }; });
  const counts = Object.fromEntries(Object.keys(CAL_STATUS).map((s) => [s, events.filter((e) => e.status === s).length]));
  const byArea = Object.fromEntries(Object.keys(CAL_AREAS).map((a) => [a, events.filter((e) => e.area === a).length]));
  return { fy, label: fyLabel(fy), from, to, asOf: today, events, months, counts, byArea, next: events.filter((e) => e.status === 'soon' || e.status === 'upcoming').slice(0, 5) };
}

const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const out = []; let cur = '';
  for (const ch of line) { if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch; }
  out.push(cur);
  return out.join('\r\n ');
}
/** All-day events with a reminder `alarmDays` before each due date. */
export function toIcs(res, { name = '2Bmatch compliance calendar', alarmDays = 3, stamp } = {}) {
  const st = (stamp || new Date().toISOString()).replace(/[-:]/g, '').replace(/\.\d+/, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//2Bmatch//Compliance calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(name)}`];
  for (const e of res.events) {
    const d = e.due.replace(/-/g, ''), d2 = addDays(e.due, 1).replace(/-/g, '');
    const desc = [`${CAL_AREAS[e.area].label}. Period: ${e.period}.`, e.form && `Form: ${e.form}.`, e.note, e.optional && 'Optional.', 'Statutory due date; check the portal for any extension.'].filter(Boolean).join(' ');
    lines.push('BEGIN:VEVENT', `UID:${e.id.replace(/[^A-Za-z0-9|-]/g, '').replace(/\|/g, '-')}@2bmatch`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`,
      `SUMMARY:${icsText(`${e.title} (${e.period})`)}`, `DESCRIPTION:${icsText(desc)}`, `CATEGORIES:${icsText(CAL_AREAS[e.area].label)}`, 'TRANSP:TRANSPARENT');
    if (alarmDays > 0) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(e.title)}`, `TRIGGER:-P${alarmDays}D`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function calendarSheets(res) {
  return [{ name: `Calendar ${res.label}`, rows: [['Due date', 'Area', 'What', 'Period', 'Form', 'Optional', 'Note', 'Status'],
    ...res.events.map((e) => [e.due, CAL_AREAS[e.area].label, e.title, e.period, e.form, e.optional ? 'Yes' : '', e.note, CAL_STATUS[e.status].label])] }];
}
