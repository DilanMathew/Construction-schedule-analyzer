// XERcheck analysis engine — runs in the browser (and in Node for tests).
// Parses Primavera P6 XER exports and computes DCMA 14-point metrics,
// extra logic checks, update comparisons and a draft update narrative.
// No network access, no dependencies. Files never leave the user's machine.

export const ENGINE_VERSION = '1.0.0';
const DAY = 86400000;

// ---------------------------------------------------------------- decoding
export function decodeXER(buf, forced) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (forced) return new TextDecoder(forced).decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch { /* not UTF-8: P6 exported in the PC's ANSI code page */ }
  return new TextDecoder(guessCodepage(bytes)).decode(bytes);
}
// Mis-decoded non-Latin text shows up as long runs of accented letters.
// Score candidate code pages by how many letters fall in the expected script.
export function guessCodepage(bytes) {
  const sample = bytes.length > 2000000 ? bytes.subarray(0, 2000000) : bytes;
  const latin = new TextDecoder('windows-1252').decode(sample);
  const runs = latin.match(/[\u00c0-\u00ff]{3,}/g) || [];
  if (runs.length < 5) return 'windows-1252';
  // Score = letters in well-formed words of the candidate script. Cased scripts must look like
  // real words (lower, UPPER or Capitalised); caseless scripts (Arabic, Hebrew) always qualify.
  const candidates = [
    ['windows-1256', /[\u0600-\u06ff]+/g, false], ['windows-1251', /[\u0400-\u04ff]+/g, true],
    ['windows-1253', /[\u0370-\u03ff]+/g, true], ['windows-1255', /[\u0590-\u05ff]+/g, false],
  ];
  let best = 'windows-1252', bestN = 0;
  for (const [cp, re, cased] of candidates) {
    let txt; try { txt = new TextDecoder(cp).decode(sample); } catch { continue; }
    let n = 0;
    for (const w of txt.match(re) || []) {
      if (!cased || w === w.toLowerCase() || w === w.toUpperCase() || w.slice(1) === w.slice(1).toLowerCase()) n += w.length;
      else n -= w.length;
    }
    if (n > bestN) { best = cp; bestN = n; }
  }
  return bestN > runs.length ? best : 'windows-1252';
}

// ---------------------------------------------------------------- parsing
export function parseXER(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/);
  if (!lines[0] || !lines[0].startsWith('ERMHDR')) {
    throw new Error('This does not look like a Primavera P6 XER file (missing ERMHDR header).');
  }
  const h = lines[0].split('\t');
  const header = { version: h[1] || '', exportDate: h[2] || '', user: h[5] || '', currency: h[8] || '' };
  const tables = {};
  let cur = null, fields = null;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const c0 = line.charCodeAt(0);
    if (c0 !== 37) continue; // '%'
    const tag = line.slice(0, 2);
    if (tag === '%T') { cur = line.slice(3).trim(); tables[cur] = tables[cur] || []; fields = null; }
    else if (tag === '%F') { fields = line.slice(3).split('\t'); }
    else if (tag === '%R' && cur && fields) {
      const vals = line.slice(3).split('\t');
      const row = {};
      for (let j = 0; j < fields.length; j++) row[fields[j]] = vals[j] === undefined ? '' : vals[j];
      tables[cur].push(row);
    } else if (tag === '%E') break;
  }
  return { header, tables };
}

// ---------------------------------------------------------------- dates
export function parseDate(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
}
export const dayOf = (ms) => Math.floor(ms / DAY);
export function fmtDate(ms) {
  if (ms == null) return '';
  const d = new Date(ms);
  return d.toISOString().slice(0, 10);
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDateLong(ms) {
  if (ms == null) return '';
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, '0')}-${MON[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

// ---------------------------------------------------------------- calendars
// P6 clndr_data: nested "(0||label(args)(children))" nodes. Weekdays 1=Sun..7=Sat.
export function parseCalendar(row) {
  const hpd = parseFloat(row.day_hr_cnt) || 8;
  const week = [0, 0, 0, 0, 0, 0, 0]; // index 0=Sunday
  const exceptions = new Map(); // day serial (epoch days) -> hours
  const data = row.clndr_data || '';
  let mode = null, curDay = null, curExc = null, sawWeek = false;
  const re = /\(0\|\|([A-Za-z0-9]+)\(([^()]*)\)/g;
  let m;
  while ((m = re.exec(data))) {
    const label = m[1], args = m[2];
    if (label === 'DaysOfWeek') { mode = 'dow'; continue; }
    if (label === 'Exceptions') { mode = 'exc'; continue; }
    if (/^[A-Za-z]/.test(label)) { mode = 'other'; continue; }
    if (mode === 'dow') {
      if (args === '') { curDay = +label - 1; sawWeek = true; }
      else if (args.startsWith('s|') && curDay != null) week[curDay] += slotHours(args);
    } else if (mode === 'exc') {
      if (args.startsWith('d|')) {
        const serial = parseInt(args.slice(2), 10);
        curExc = serial - 25569; // Excel/Delphi serial -> epoch days
        exceptions.set(curExc, 0);
      } else if (args.startsWith('s|') && curExc != null) {
        exceptions.set(curExc, exceptions.get(curExc) + slotHours(args));
      }
    }
  }
  if (!sawWeek || week.every((h) => h === 0)) {
    const wk = parseFloat(row.week_hr_cnt) || hpd * 5;
    const days = Math.max(1, Math.min(7, Math.round(wk / hpd)));
    for (let d = 1; d <= days && d <= 6; d++) week[d] = hpd; // Mon..
    if (days === 7) { week[0] = hpd; }
    if (days >= 6) week[6] = hpd;
  }
  return {
    id: row.clndr_id, name: row.clndr_name || `Calendar ${row.clndr_id}`, hpd, week, exceptions,
    type: row.clndr_type || '', _cum: null, _cumStart: 0,
  };
}
function slotHours(args) {
  const p = args.split('|');
  const s = p[1], f = p[3];
  if (!s || !f) return 0;
  const toH = (t) => { const [hh, mm] = t.split(':').map(Number); return hh + (mm || 0) / 60; };
  let a = toH(s), b = toH(f);
  if (b <= a) b += 24;
  return b - a;
}
export function isWorkDay(cal, day) {
  if (cal.exceptions.has(day)) return cal.exceptions.get(day) > 0;
  const dow = ((day % 7) + 7 + 4) % 7; // epoch day 0 (1970-01-01) was Thursday
  return cal.week[dow] > 0;
}
// Working days strictly after dayA up to and including dayB (signed).
export function workDaysBetween(cal, msA, msB) {
  if (msA == null || msB == null) return null;
  let a = dayOf(msA), b = dayOf(msB);
  if (a === b) return 0;
  const sign = b > a ? 1 : -1;
  if (sign < 0) [a, b] = [b, a];
  ensureCum(cal, a, b);
  const n = cal._cum[b - cal._cumStart] - cal._cum[a - cal._cumStart];
  return sign * n;
}
function ensureCum(cal, a, b) {
  const lo = a - 400, hi = b + 400;
  if (cal._cum && a >= cal._cumStart && b < cal._cumStart + cal._cum.length) return;
  const start = Math.min(lo, cal._cum ? cal._cumStart : lo);
  const end = Math.max(hi, cal._cum ? cal._cumStart + cal._cum.length - 1 : hi);
  const cum = new Int32Array(end - start + 1);
  let acc = 0;
  for (let d = start; d <= end; d++) { if (isWorkDay(cal, d)) acc++; cum[d - start] = acc; }
  cal._cum = cum; cal._cumStart = start;
}

// ---------------------------------------------------------------- model
const TYPE_MAP = {
  TT_Task: 'Task', TT_Rsrc: 'Resource Dependent', TT_Mile: 'Start Milestone', TT_FinMile: 'Finish Milestone',
  TT_LOE: 'Level of Effort', TT_WBS: 'WBS Summary',
};
const STATUS_MAP = { TK_NotStart: 'Not Started', TK_Active: 'In Progress', TK_Complete: 'Completed' };
const CSTR_MAP = {
  CS_MSO: 'Start On', CS_MSOB: 'Start On or Before', CS_MSOA: 'Start On or After', CS_MEO: 'Finish On',
  CS_MEOB: 'Finish On or Before', CS_MEOA: 'Finish On or After', CS_ALAP: 'As Late As Possible',
  CS_MANDSTART: 'Mandatory Start', CS_MANDFIN: 'Mandatory Finish',
};
export const HARD_CONSTRAINTS = new Set(['CS_MSO', 'CS_MSOB', 'CS_MEO', 'CS_MEOB', 'CS_MANDSTART', 'CS_MANDFIN']);

export function listProjects(parsed) {
  const tasks = parsed.tables.TASK || [];
  const counts = {};
  for (const t of tasks) counts[t.proj_id] = (counts[t.proj_id] || 0) + 1;
  return (parsed.tables.PROJECT || []).map((p) => ({
    id: p.proj_id, code: p.proj_short_name, name: projectName(parsed, p), taskCount: counts[p.proj_id] || 0,
  })).sort((a, b) => b.taskCount - a.taskCount);
}
function projectName(parsed, p) {
  const root = (parsed.tables.PROJWBS || []).find((w) => w.proj_id === p.proj_id && w.proj_node_flag === 'Y');
  return (root && root.wbs_name) || p.proj_short_name || `Project ${p.proj_id}`;
}

export function buildModel(parsed, projId) {
  const projects = listProjects(parsed);
  if (!projects.length) throw new Error('No projects found in this XER file.');
  const pid = projId || projects[0].id;
  const prow = parsed.tables.PROJECT.find((p) => p.proj_id === pid);
  if (!prow) throw new Error(`Project ${projId} not found in file.`);

  const calendars = new Map();
  for (const c of parsed.tables.CALENDAR || []) calendars.set(c.clndr_id, parseCalendar(c));
  const defaultCal = calendars.get(prow.clndr_id)
    || [...calendars.values()].find((c) => c) || parseCalendar({ clndr_id: '_', day_hr_cnt: '8', week_hr_cnt: '40' });
  if (!calendars.has(defaultCal.id)) calendars.set(defaultCal.id, defaultCal);

  // WBS paths
  const wbs = new Map();
  for (const w of parsed.tables.PROJWBS || []) if (w.proj_id === pid) wbs.set(w.wbs_id, w);
  const wbsPathCache = new Map();
  const wbsPath = (id) => {
    if (wbsPathCache.has(id)) return wbsPathCache.get(id);
    const parts = []; let cur = wbs.get(id), guard = 0;
    while (cur && cur.proj_node_flag !== 'Y' && guard++ < 50) { parts.unshift(cur.wbs_name || cur.wbs_short_name); cur = wbs.get(cur.parent_wbs_id); }
    const s = parts.join(' › ');
    wbsPathCache.set(id, s); return s;
  };

  const rsrcCount = new Map();
  for (const r of parsed.tables.TASKRSRC || []) if (r.proj_id === pid) rsrcCount.set(r.task_id, (rsrcCount.get(r.task_id) || 0) + 1);

  const dataDate = parseDate(prow.last_recalc_date) || parseDate(prow.next_data_date) || parseDate(parsed.header.exportDate);
  const tasks = [];
  const byId = new Map();
  for (const t of parsed.tables.TASK || []) {
    if (t.proj_id !== pid) continue;
    const cal = calendars.get(t.clndr_id) || defaultCal;
    const hpd = cal.hpd || 8;
    const num = (v) => (v === '' || v == null ? null : parseFloat(v));
    const hrsToDays = (v) => { const n = num(v); return n == null ? null : n / hpd; };
    const status = t.status_code === 'TK_Complete' ? 'C' : t.status_code === 'TK_Active' ? 'IP' : 'NS';
    const as = parseDate(t.act_start_date), af = parseDate(t.act_end_date);
    const es = parseDate(t.early_start_date) || parseDate(t.restart_date);
    const ef = parseDate(t.early_end_date) || parseDate(t.reend_date);
    const task = {
      id: t.task_id, code: t.task_code, name: t.task_name, wbsId: t.wbs_id, wbs: wbsPath(t.wbs_id),
      rawType: t.task_type, type: TYPE_MAP[t.task_type] || t.task_type, status, statusLabel: STATUS_MAP[t.status_code] || t.status_code,
      cal, hpd,
      od: hrsToDays(t.target_drtn_hr_cnt), rd: hrsToDays(t.remain_drtn_hr_cnt),
      tf: hrsToDays(t.total_float_hr_cnt), ff: hrsToDays(t.free_float_hr_cnt),
      as, af, es, ef, ls: parseDate(t.late_start_date), lf: parseDate(t.late_end_date),
      ps: parseDate(t.target_start_date), pf: parseDate(t.target_end_date),
      cstr: t.cstr_type || '', cstrDate: parseDate(t.cstr_date), cstr2: t.cstr_type2 || '', cstrDate2: parseDate(t.cstr_date2),
      pct: num(t.phys_complete_pct), rsrc: rsrcCount.get(t.task_id) || 0, driving: t.driving_path_flag === 'Y',
      floatPath: t.float_path ? +t.float_path : null,
      preds: [], succs: [],
    };
    task.start = as || es; task.finish = af || ef;
    task.isMilestone = t.task_type === 'TT_Mile' || t.task_type === 'TT_FinMile';
    task.isLOE = t.task_type === 'TT_LOE';
    task.isWBS = t.task_type === 'TT_WBS';
    tasks.push(task); byId.set(task.id, task);
  }

  const rels = [];
  for (const r of parsed.tables.TASKPRED || []) {
    const succ = byId.get(r.task_id), pred = byId.get(r.pred_task_id);
    if (!succ && !pred) continue;
    const type = (r.pred_type || 'PR_FS').replace('PR_', '');
    const lagH = parseFloat(r.lag_hr_cnt) || 0;
    const rel = {
      id: r.task_pred_id, pred, succ, predId: r.pred_task_id, succId: r.task_id, type,
      lag: lagH / ((pred && pred.hpd) || (succ && succ.hpd) || 8), external: !(succ && pred),
    };
    rels.push(rel);
    if (succ) succ.preds.push(rel);
    if (pred) pred.succs.push(rel);
  }

  return {
    header: parsed.header, projects, projId: pid,
    project: {
      id: pid, code: prow.proj_short_name, name: projectName(parsed, prow), dataDate,
      planStart: parseDate(prow.plan_start_date), mustFinish: parseDate(prow.plan_end_date), scdFinish: parseDate(prow.scd_end_date),
      criticalDays: (parseFloat(prow.critical_drtn_hr_cnt) || 0) / (defaultCal.hpd || 8),
      critType: prow.critical_path_type || 'CT_TotFloat',
    },
    calendars, defaultCal, tasks, byId, rels,
  };
}

// ---------------------------------------------------------------- helpers
const lite = (t) => ({
  code: t.code, name: t.name, wbs: t.wbs, type: t.type, status: t.statusLabel,
  start: fmtDate(t.start), finish: fmtDate(t.finish), tf: t.tf == null ? null : round1(t.tf),
  od: t.od == null ? null : round1(t.od), rd: t.rd == null ? null : round1(t.rd),
});
const relLite = (r) => ({
  pred: r.pred ? r.pred.code : `(external ${r.predId})`, predName: r.pred ? r.pred.name : '',
  succ: r.succ ? r.succ.code : `(external ${r.succId})`, succName: r.succ ? r.succ.name : '',
  type: r.type, lag: round1(r.lag),
});
const round1 = (n) => Math.round(n * 10) / 10;
const pct = (n, d) => (d ? (100 * n) / d : 0);
export function projectFinish(model) {
  let max = null;
  for (const t of model.tasks) if (!t.isWBS && t.finish != null && (max == null || t.finish > max)) max = t.finish;
  return max;
}

// ---------------------------------------------------------------- CPM (for the DCMA critical path test)
// Simplified forward pass in working days on each activity's calendar-converted durations,
// ignoring calendars' exceptions; good enough to test network integrity.
function forwardPass(model, bumpTask, bumpDays) {
  const dd = model.project.dataDate;
  const active = model.tasks.filter((t) => !t.isWBS);
  const ES = new Map(), EF = new Map();
  const indeg = new Map();
  for (const t of active) indeg.set(t, 0);
  for (const t of active) for (const r of t.preds) if (r.pred && indeg.has(r.pred)) indeg.set(t, indeg.get(t) + 1);
  const queue = active.filter((t) => indeg.get(t) === 0);
  const order = [];
  while (queue.length) {
    const t = queue.pop(); order.push(t);
    for (const r of t.succs) if (r.succ && indeg.has(r.succ)) { const n = indeg.get(r.succ) - 1; indeg.set(r.succ, n); if (n === 0) queue.push(r.succ); }
  }
  const cyclic = order.length < active.length;
  const ddDay = 0; // day 0 = data date
  const toRel = (ms) => (ms == null ? 0 : (ms - dd) / DAY * (5 / 7));
  for (const t of order) {
    if (t.status === 'C') { const f = toRel(t.af || t.finish); ES.set(t, toRel(t.as || t.start)); EF.set(t, f); continue; }
    let dur = (t.status === 'IP' ? t.rd : (t.rd != null ? t.rd : t.od)) || 0;
    if (t === bumpTask) dur += bumpDays;
    let es = t.status === 'IP' ? ddDay : ddDay;
    let efMin = -Infinity;
    for (const r of t.preds) {
      if (!r.pred || !ES.has(r.pred)) continue;
      const pES = ES.get(r.pred), pEF = EF.get(r.pred);
      if (r.type === 'FS') es = Math.max(es, pEF + r.lag);
      else if (r.type === 'SS') es = Math.max(es, pES + r.lag);
      else if (r.type === 'FF') efMin = Math.max(efMin, pEF + r.lag);
      else if (r.type === 'SF') efMin = Math.max(efMin, pES + r.lag);
    }
    if (t.cstr === 'CS_MANDSTART' || t.cstr === 'CS_MSO') { if (t.cstrDate != null) es = toRel(t.cstrDate); }
    if (t.cstr === 'CS_MSOA' && t.cstrDate != null) es = Math.max(es, toRel(t.cstrDate));
    let ef = Math.max(es + dur, efMin);
    if ((t.cstr === 'CS_MANDFIN' || t.cstr === 'CS_MEO') && t.cstrDate != null) { ef = toRel(t.cstrDate); es = ef - dur; }
    ES.set(t, es); EF.set(t, ef);
  }
  let finish = -Infinity;
  for (const t of order) if (t.status !== 'C') finish = Math.max(finish, EF.get(t));
  return { finish, cyclic, ef: EF };
}

// ---------------------------------------------------------------- DCMA 14
export function dcma14(model, opts = {}) {
  const dd = model.project.dataDate;
  const limit = opts.listLimit ?? Infinity;
  const all = model.tasks.filter((t) => !t.isWBS);
  const inc = all.filter((t) => t.status !== 'C' && !t.isLOE);
  const incSet = new Set(inc);
  const nInc = inc.length;
  const relsInc = model.rels.filter((r) => r.succ && incSet.has(r.succ) && r.pred && !r.pred.isWBS);
  const nRel = relsInc.length;
  const cut = (arr) => ({ items: arr.slice(0, limit), total: arr.length });
  const baseline = opts.baseline || null; // Map code -> {ps, pf}
  const blFinish = (t) => { if (baseline) { const b = baseline.get(t.code); return b ? b.pf : null; } return t.pf; };

  const metrics = [];
  const add = (m) => metrics.push(m);

  // 1 Logic
  const noPred = inc.filter((t) => t.preds.filter((r) => r.pred).length === 0);
  const noSucc = inc.filter((t) => t.succs.filter((r) => r.succ).length === 0);
  const missing = new Set([...noPred, ...noSucc]);
  const missingArr = [...missing].map((t) => ({ ...lite(t), missing: [!t.preds.some((r) => r.pred) && 'predecessor', !t.succs.some((r) => r.succ) && 'successor'].filter(Boolean).join(' & ') }));
  add({ id: 1, key: 'logic', name: 'Missing Logic', threshold: '≤ 5%', value: pct(missing.size, nInc), unit: '%', pass: pct(missing.size, nInc) <= 5,
    count: missing.size, of: nInc, desc: 'Incomplete activities without a predecessor and/or successor (open ends).', ...cut(missingArr) });

  // 2 Leads
  const leads = relsInc.filter((r) => r.lag < 0);
  add({ id: 2, key: 'leads', name: 'Leads (Negative Lag)', threshold: '0%', value: pct(leads.length, nRel), unit: '%', pass: leads.length === 0,
    count: leads.length, of: nRel, desc: 'Relationships with a negative lag.', kind: 'rel', ...cut(leads.map(relLite)) });

  // 3 Lags
  const lags = relsInc.filter((r) => r.lag > 0);
  add({ id: 3, key: 'lags', name: 'Lags', threshold: '≤ 5%', value: pct(lags.length, nRel), unit: '%', pass: pct(lags.length, nRel) <= 5,
    count: lags.length, of: nRel, desc: 'Relationships with a positive lag.', kind: 'rel', ...cut(lags.map(relLite)) });

  // 4 Relationship types
  const nonFS = relsInc.filter((r) => r.type !== 'FS');
  const fsPct = pct(nRel - nonFS.length, nRel);
  add({ id: 4, key: 'reltypes', name: 'Relationship Types', threshold: '≥ 90% FS', value: fsPct, unit: '%', pass: nRel === 0 || fsPct >= 90,
    count: nonFS.length, of: nRel, desc: 'Share of Finish-to-Start relationships. Listed: non-FS relationships.', kind: 'rel',
    breakdown: ['FS', 'SS', 'FF', 'SF'].map((k) => ({ type: k, count: relsInc.filter((r) => r.type === k).length })), ...cut(nonFS.map(relLite)) });

  // 5 Hard constraints
  const hard = inc.filter((t) => HARD_CONSTRAINTS.has(t.cstr) || HARD_CONSTRAINTS.has(t.cstr2));
  add({ id: 5, key: 'hardcon', name: 'Hard Constraints', threshold: '≤ 5%', value: pct(hard.length, nInc), unit: '%', pass: pct(hard.length, nInc) <= 5,
    count: hard.length, of: nInc, desc: 'Activities with date-fixing constraints (Mandatory, Start/Finish On, On or Before).',
    ...cut(hard.map((t) => ({ ...lite(t), constraint: [CSTR_MAP[t.cstr], CSTR_MAP[t.cstr2]].filter(Boolean).join(' + '), constraintDate: fmtDate(t.cstrDate) }))) });

  // 6 High float
  const withTF = inc.filter((t) => t.tf != null);
  const highTF = withTF.filter((t) => t.tf > 44);
  add({ id: 6, key: 'highfloat', name: 'High Float', threshold: '≤ 5%', value: pct(highTF.length, nInc), unit: '%', pass: pct(highTF.length, nInc) <= 5,
    count: highTF.length, of: nInc, desc: 'Incomplete activities with total float greater than 44 working days.',
    ...cut(highTF.sort((a, b) => b.tf - a.tf).map(lite)) });

  // 7 Negative float
  const negTF = withTF.filter((t) => t.tf < 0);
  add({ id: 7, key: 'negfloat', name: 'Negative Float', threshold: '0%', value: pct(negTF.length, nInc), unit: '%', pass: negTF.length === 0,
    count: negTF.length, of: nInc, desc: 'Incomplete activities with total float below zero.', ...cut(negTF.sort((a, b) => a.tf - b.tf).map(lite)) });

  // 8 High duration
  const durOf = (t) => (t.status === 'IP' ? t.rd : (t.od ?? t.rd));
  const highDur = inc.filter((t) => !t.isMilestone && (durOf(t) || 0) > 44);
  add({ id: 8, key: 'highdur', name: 'High Duration', threshold: '≤ 5%', value: pct(highDur.length, nInc), unit: '%', pass: pct(highDur.length, nInc) <= 5,
    count: highDur.length, of: nInc, desc: 'Incomplete activities with a remaining/original duration greater than 44 working days.',
    ...cut(highDur.sort((a, b) => durOf(b) - durOf(a)).map(lite)) });

  // 9 Invalid dates
  const ddDay = dd != null ? dayOf(dd) : null;
  const invalid = [];
  if (dd != null) {
    for (const t of all) {
      if (t.isWBS) continue;
      const reasons = [];
      if (t.as != null && dayOf(t.as) > ddDay) reasons.push('actual start after data date');
      if (t.af != null && dayOf(t.af) > ddDay) reasons.push('actual finish after data date');
      if (t.status === 'NS' && t.es != null && dayOf(t.es) < ddDay) reasons.push('forecast start before data date');
      if (t.status !== 'C' && t.ef != null && dayOf(t.ef) < ddDay) reasons.push('forecast finish before data date');
      if (reasons.length) invalid.push({ ...lite(t), issue: reasons.join('; ') });
    }
  }
  add({ id: 9, key: 'invalid', name: 'Invalid Dates', threshold: '0%', value: pct(invalid.length, nInc), unit: '%', pass: invalid.length === 0,
    count: invalid.length, of: nInc, desc: 'Actual dates after the data date, or forecast dates before it.', ...cut(invalid) });

  // 10 Resources
  const anyRsrc = model.tasks.some((t) => t.rsrc > 0);
  const noRsrc = inc.filter((t) => !t.isMilestone && (durOf(t) || 0) > 0 && t.rsrc === 0);
  add({ id: 10, key: 'resources', name: 'Resources', threshold: '0% unloaded', value: pct(noRsrc.length, nInc), unit: '%',
    pass: noRsrc.length === 0, info: !anyRsrc, count: noRsrc.length, of: nInc,
    desc: anyRsrc ? 'Activities with duration but no resource or cost assignment.' : 'This schedule is not resource-loaded (informational: many contracts do not require it).',
    ...cut(noRsrc.map(lite)) });

  // 11 Missed tasks, 14 BEI
  let blDue = [], missed = [], doneOnOrBefore = 0, completedCount = 0;
  if (dd != null) {
    blDue = all.filter((t) => !t.isLOE && blFinish(t) != null && dayOf(blFinish(t)) <= ddDay);
    for (const t of blDue) {
      const bf = blFinish(t);
      if (t.status === 'C') {
        completedCount++;
        if (t.af != null && dayOf(t.af) <= dayOf(bf)) doneOnOrBefore++; else missed.push({ ...lite(t), baselineFinish: fmtDate(bf), issue: 'finished late' });
      } else missed.push({ ...lite(t), baselineFinish: fmtDate(bf), issue: 'not finished' });
    }
  }
  const completedTotal = all.filter((t) => !t.isLOE && t.status === 'C').length;
  add({ id: 11, key: 'missed', name: 'Missed Tasks', threshold: '≤ 5%', value: pct(missed.length, blDue.length), unit: '%',
    pass: blDue.length === 0 || pct(missed.length, blDue.length) <= 5, info: blDue.length === 0, count: missed.length, of: blDue.length,
    desc: `Activities due by the data date (${baseline ? 'baseline' : 'planned'} finish) that finished late or are not finished.`, ...cut(missed) });

  // 12 Critical path test
  const cpt = criticalPathTest(model);
  add({ id: 12, key: 'cptest', name: 'Critical Path Test', threshold: 'Pass', value: cpt.pass ? 1 : 0, unit: 'bool', pass: cpt.pass,
    count: cpt.pass ? 0 : 1, of: 1, desc: cpt.desc, items: cpt.path.slice(0, limit).map(lite), total: cpt.path.length, testTask: cpt.testTask });

  // 13 CPLI
  const cpli = computeCPLI(model);
  add({ id: 13, key: 'cpli', name: 'Critical Path Length Index (CPLI)', threshold: '≥ 0.95', value: cpli.value, unit: 'ratio',
    pass: cpli.value == null || cpli.value >= 0.95, info: cpli.value == null, count: 0, of: 0, desc: cpli.desc, items: [], total: 0 });

  // 14 BEI
  const beiVal = blDue.length ? completedTotal / blDue.length : null;
  add({ id: 14, key: 'bei', name: 'Baseline Execution Index (BEI)', threshold: '≥ 0.95', value: beiVal, unit: 'ratio',
    pass: beiVal == null || beiVal >= 0.95, info: beiVal == null, count: completedTotal, of: blDue.length,
    desc: `Completed activities (${completedTotal}) ÷ activities due by the data date (${blDue.length}).`, items: [], total: 0 });

  const scored = metrics.filter((m) => !m.info);
  const passed = scored.filter((m) => m.pass).length;
  return {
    metrics, passed, scored: scored.length, score: scored.length ? Math.round((100 * passed) / scored.length) : 0,
    population: { incomplete: nInc, relationships: nRel, total: all.length, completed: completedTotal },
  };
}

export function criticalPathTest(model) {
  const inc = model.tasks.filter((t) => !t.isWBS && !t.isLOE && t.status !== 'C');
  if (!inc.length) return { pass: true, desc: 'No incomplete activities.', path: [] };
  // Trace the driving (longest) path backwards from the project finish: at each step follow the
  // predecessor whose relationship leaves the smallest gap (relationship free float).
  const hasSucc = (t) => t.succs.some((r) => r.succ && !r.succ.isWBS);
  const finishTask = inc.reduce((a, b) => {
    const fa = a.finish || 0, fb = b.finish || 0;
    if (fb !== fa) return fb > fa ? b : a;
    return hasSucc(a) && !hasSucc(b) ? b : a; // prefer the true end (e.g. completion milestone)
  });
  const path = []; const seen = new Set(); let cur = finishTask;
  while (cur && !seen.has(cur)) {
    seen.add(cur); path.unshift(cur);
    let bestP = null, bestGap = Infinity;
    for (const r of cur.preds) {
      const p = r.pred;
      if (!p || p.isWBS || p.isLOE || p.status === 'C') continue;
      const pRef = r.type === 'SS' || r.type === 'SF' ? p.start : p.finish;
      const sRef = r.type === 'FF' || r.type === 'SF' ? cur.finish : cur.start;
      if (pRef == null || sRef == null) continue;
      const gap = workDaysBetween(cur.cal, pRef, sRef) - r.lag;
      if (gap < bestGap) { bestGap = gap; bestP = p; }
    }
    cur = bestP && bestGap <= 1.5 ? bestP : null;
  }
  // DCMA test: add 600 days to the first incomplete activity on the critical path and check
  // that the delay reaches the project finish activity.
  const testTask = path.find((t) => t !== finishTask && !t.isMilestone) || path.find((t) => t !== finishTask) || null;
  const base = forwardPass(model, null, 0);
  if (base.cyclic) return { pass: false, desc: 'The network contains a logic loop (circular relationships), so the critical path cannot be tested.', path, testTask: null, cyclic: true };
  if (!testTask) {
    const single = inc.length === 1;
    return { pass: single, path, testTask: null, cyclic: false,
      desc: single ? 'Only one incomplete activity remains.' : `The critical path is a single activity (${finishTask.code}); no logic connects other work to the project finish.` };
  }
  const bumped = forwardPass(model, testTask, 600);
  const delta = bumped.ef.get(finishTask) - base.ef.get(finishTask);
  const pass = delta >= 599;
  const desc = pass ? `Adding 600 days to ${testTask.code} delayed the project finish (${finishTask.code}) by ~600 days: the critical path is continuous.`
    : `Adding 600 days to ${testTask.code} moved the project finish (${finishTask.code}) by only ${Math.max(0, Math.round(delta))} days: the critical path is broken (open ends, constraints or lags interrupt it).`;
  return { pass, desc, path, testTask: testTask.code, cyclic: false };
}

export function computeCPLI(model) {
  const dd = model.project.dataDate;
  const inc = model.tasks.filter((t) => !t.isWBS && !t.isLOE && t.status !== 'C');
  if (dd == null || !inc.length) return { value: null, desc: 'Not applicable (no data date or no remaining work).' };
  const finishAct = inc.reduce((a, b) => ((b.finish || 0) > (a.finish || 0) ? b : a));
  const cpl = workDaysBetween(model.defaultCal, dd, finishAct.finish);
  const tf = finishAct.tf ?? 0;
  if (!cpl || cpl <= 0) return { value: null, desc: 'Critical path length is zero.' };
  const v = (cpl + tf) / cpl;
  return { value: v, desc: `Remaining critical path length ${cpl} working days; total float at project finish (${finishAct.code}) ${round1(tf)} days.` };
}

// ---------------------------------------------------------------- extra checks
export function extraChecks(model, opts = {}) {
  const limit = opts.listLimit ?? Infinity;
  const all = model.tasks.filter((t) => !t.isWBS);
  const inc = all.filter((t) => t.status !== 'C');
  const out = [];
  const cut = (arr) => ({ items: arr.slice(0, limit), total: arr.length });

  // Out-of-sequence progress
  const oos = [];
  for (const r of model.rels) {
    if (!r.pred || !r.succ) continue;
    if (r.succ.as == null) continue;
    if (r.type === 'FS' && (r.pred.af == null || dayOf(r.pred.af) > dayOf(r.succ.as)))
      oos.push({ ...relLite(r), issue: r.pred.af == null ? 'successor started before predecessor finished' : 'successor started before predecessor actual finish' });
    else if (r.type === 'SS' && (r.pred.as == null || dayOf(r.pred.as) > dayOf(r.succ.as)))
      oos.push({ ...relLite(r), issue: 'successor started before predecessor started' });
  }
  out.push({ key: 'oos', name: 'Out-of-sequence progress', severity: oos.length ? 'warn' : 'ok', desc: 'Progress recorded against the logic (successor started too early).', kind: 'rel', ...cut(oos) });

  // Dangling starts / finishes (GAO)
  const dStart = inc.filter((t) => t.status === 'NS' && !t.isMilestone && t.preds.some((r) => r.pred) && !t.preds.some((r) => r.pred && (r.type === 'FS' || r.type === 'SS')));
  const dFinish = inc.filter((t) => !t.isMilestone && t.succs.some((r) => r.succ) && !t.succs.some((r) => r.succ && (r.type === 'FS' || r.type === 'FF')));
  out.push({ key: 'danglestart', name: 'Dangling starts', severity: dStart.length ? 'warn' : 'ok', desc: 'Activities whose start is not driven by any FS/SS predecessor (only FF/SF).', ...cut(dStart.map(lite)) });
  out.push({ key: 'danglefinish', name: 'Dangling finishes', severity: dFinish.length ? 'warn' : 'ok', desc: 'Activities whose finish drives nothing (only SS/SF successors).', ...cut(dFinish.map(lite)) });

  // Duplicate relationships
  const seen = new Map(); const dup = [];
  for (const r of model.rels) { if (!r.pred || !r.succ) continue; const k = r.pred.id + '>' + r.succ.id + ':' + r.type; if (seen.has(k)) dup.push(relLite(r)); else seen.set(k, r); }
  out.push({ key: 'dup', name: 'Duplicate relationships', severity: dup.length ? 'warn' : 'ok', desc: 'The same two activities linked more than once with the same relationship type.', kind: 'rel', ...cut(dup) });

  // Zero-duration tasks that are not milestones
  const zero = inc.filter((t) => !t.isMilestone && !t.isLOE && (t.od || 0) === 0 && (t.rd || 0) === 0);
  out.push({ key: 'zerodur', name: 'Zero-duration activities', severity: zero.length ? 'warn' : 'ok', desc: 'Task-dependent activities with no duration (should usually be milestones).', ...cut(zero.map(lite)) });

  // LOE with no logic
  const loe = inc.filter((t) => t.isLOE && (!t.preds.some((r) => r.pred) || !t.succs.some((r) => r.succ)));
  out.push({ key: 'loe', name: 'Level of Effort without logic', severity: loe.length ? 'info' : 'ok', desc: 'LOE activities need start and finish links to span their work.', ...cut(loe.map(lite)) });

  // All constraints
  const cons = inc.filter((t) => t.cstr || t.cstr2).map((t) => ({ ...lite(t), constraint: [CSTR_MAP[t.cstr], CSTR_MAP[t.cstr2]].filter(Boolean).join(' + '), constraintDate: fmtDate(t.cstrDate), hard: HARD_CONSTRAINTS.has(t.cstr) || HARD_CONSTRAINTS.has(t.cstr2) }));
  out.push({ key: 'constraints', name: 'All constraints', severity: cons.length ? 'info' : 'ok', desc: 'Every constrained incomplete activity (hard and soft).', ...cut(cons) });

  // Float distribution
  const buckets = [
    { label: '< 0', test: (f) => f < 0 }, { label: '0', test: (f) => f >= 0 && f < 0.5 },
    { label: '1–10', test: (f) => f >= 0.5 && f <= 10 }, { label: '11–44', test: (f) => f > 10 && f <= 44 }, { label: '> 44', test: (f) => f > 44 },
  ].map((b) => ({ label: b.label, count: inc.filter((t) => !t.isLOE && t.tf != null && b.test(t.tf)).length }));

  return { checks: out, floatDistribution: buckets };
}

// ---------------------------------------------------------------- summary
export function summarize(model) {
  const all = model.tasks.filter((t) => !t.isWBS);
  const count = (fn) => all.filter(fn).length;
  const finish = projectFinish(model);
  const thr = model.project.criticalDays || 0;
  return {
    project: model.project.name, code: model.project.code, dataDate: fmtDate(model.project.dataDate),
    finish: fmtDate(finish), mustFinish: fmtDate(model.project.mustFinish), p6Version: model.header.version, exportDate: model.header.exportDate,
    activities: all.length, notStarted: count((t) => t.status === 'NS'), inProgress: count((t) => t.status === 'IP'), completed: count((t) => t.status === 'C'),
    milestones: count((t) => t.isMilestone), loe: count((t) => t.isLOE), relationships: model.rels.filter((r) => r.pred && r.succ).length,
    critical: count((t) => t.status !== 'C' && t.tf != null && t.tf <= thr + 1e-6), calendars: new Set(all.map((t) => t.cal.id)).size,
    projects: model.projects,
  };
}

export function activityTable(model) {
  return model.tasks.filter((t) => !t.isWBS).map((t) => ({
    ...lite(t), as: fmtDate(t.as), af: fmtDate(t.af), ps: fmtDate(t.ps), pf: fmtDate(t.pf),
    preds: t.preds.filter((r) => r.pred).length, succs: t.succs.filter((r) => r.succ).length, cal: t.cal.name,
    constraint: CSTR_MAP[t.cstr] || '',
  }));
}

export function baselineFromModel(model) {
  const m = new Map();
  for (const t of model.tasks) if (!t.isWBS) m.set(t.code, { ps: t.af ? (t.as ?? t.ps) : t.ps ?? t.start, pf: t.pf ?? t.finish });
  return m;
}

// ---------------------------------------------------------------- compare
export function compareModels(A, B) {
  const ta = new Map(), tb = new Map();
  for (const t of A.tasks) if (!t.isWBS) ta.set(t.code, t);
  for (const t of B.tasks) if (!t.isWBS) tb.set(t.code, t);
  const added = [], deleted = [], renamed = [], durChanged = [], retroActuals = [], started = [], completed = [], slips = [];
  const cstrChanged = [], calChanged = [], typeChanged = [], critIn = [], critOut = [], missedStarts = [], missedFinishes = [];
  const thrA = A.project.criticalDays || 0, thrB = B.project.criticalDays || 0;
  const isCrit = (t, thr) => t.status !== 'C' && t.tf != null && t.tf <= thr + 1e-6;
  const ddB = B.project.dataDate;

  for (const [code, b] of tb) {
    const a = ta.get(code);
    if (!a) { added.push(lite(b)); continue; }
    if ((a.name || '').trim() !== (b.name || '').trim()) renamed.push({ code, from: a.name, to: b.name });
    if (a.od != null && b.od != null && Math.abs(a.od - b.od) >= 0.05) durChanged.push({ ...lite(b), from: round1(a.od), to: round1(b.od), delta: round1(b.od - a.od) });
    if (a.as != null && (b.as == null || dayOf(a.as) !== dayOf(b.as))) retroActuals.push({ code, name: b.name, field: 'Actual Start', from: fmtDate(a.as), to: fmtDate(b.as) || '(removed)' });
    if (a.af != null && (b.af == null || dayOf(a.af) !== dayOf(b.af))) retroActuals.push({ code, name: b.name, field: 'Actual Finish', from: fmtDate(a.af), to: fmtDate(b.af) || '(removed)' });
    if (a.as == null && b.as != null) started.push({ ...lite(b), actualStart: fmtDate(b.as) });
    if (a.af == null && b.af != null) completed.push({ ...lite(b), actualFinish: fmtDate(b.af) });
    if (a.status === 'NS' && b.status === 'NS' && a.start != null && ddB != null && dayOf(a.start) < dayOf(ddB))
      missedStarts.push({ ...lite(b), plannedStart: fmtDate(a.start), nowStart: fmtDate(b.start) });
    if (a.status !== 'C' && b.status !== 'C' && a.finish != null && ddB != null && dayOf(a.finish) < dayOf(ddB))
      missedFinishes.push({ ...lite(b), plannedFinish: fmtDate(a.finish), nowFinish: fmtDate(b.finish) });
    if (b.status !== 'C' && a.finish != null && b.finish != null) {
      const d = workDaysBetween(b.cal, a.finish, b.finish);
      if (d !== 0) slips.push({ ...lite(b), prevFinish: fmtDate(a.finish), slip: d, tfFrom: a.tf == null ? null : round1(a.tf), tfTo: b.tf == null ? null : round1(b.tf) });
    }
    if ((a.cstr || '') !== (b.cstr || '') || (a.cstrDate || 0) !== (b.cstrDate || 0))
      cstrChanged.push({ code, name: b.name, from: [CSTR_MAP[a.cstr] || 'None', fmtDate(a.cstrDate)].filter(Boolean).join(' '), to: [CSTR_MAP[b.cstr] || 'None', fmtDate(b.cstrDate)].filter(Boolean).join(' '), hard: HARD_CONSTRAINTS.has(b.cstr) });
    if (a.cal.name !== b.cal.name) calChanged.push({ code, name: b.name, from: a.cal.name, to: b.cal.name });
    if (a.rawType !== b.rawType) typeChanged.push({ code, name: b.name, from: a.type, to: b.type });
    const ca = isCrit(a, thrA), cb = isCrit(b, thrB);
    if (!ca && cb) critIn.push(lite(b)); else if (ca && !cb && b.status !== 'C') critOut.push(lite(b));
  }
  for (const [code, a] of ta) if (!tb.has(code)) deleted.push(lite(a));

  const relKey = (r) => `${r.pred.code}→${r.succ.code}`;
  const ra = new Map(), rb = new Map();
  for (const r of A.rels) if (r.pred && r.succ) ra.set(relKey(r), r);
  for (const r of B.rels) if (r.pred && r.succ) rb.set(relKey(r), r);
  const relAdded = [], relDeleted = [], relChanged = [];
  for (const [k, r] of rb) {
    const o = ra.get(k);
    if (!o) { if (ta.has(r.pred.code) && ta.has(r.succ.code)) relAdded.push(relLite(r)); continue; }
    if (o.type !== r.type || Math.abs(o.lag - r.lag) >= 0.05) relChanged.push({ ...relLite(r), from: `${o.type}${o.lag ? ' ' + round1(o.lag) + 'd' : ''}`, to: `${r.type}${r.lag ? ' ' + round1(r.lag) + 'd' : ''}` });
  }
  for (const [k, r] of ra) if (!rb.has(k) && tb.has(r.pred.code) && tb.has(r.succ.code)) relDeleted.push(relLite(r));

  const fA = projectFinish(A), fB = projectFinish(B);
  const finishSlipWd = workDaysBetween(B.defaultCal, fA, fB);
  const finishSlipCd = fA != null && fB != null ? Math.round((fB - fA) / DAY) : null;
  slips.sort((x, y) => y.slip - x.slip);

  // Float erosion: biggest TF drops among incomplete activities
  const erosion = [];
  for (const [code, b] of tb) {
    const a = ta.get(code);
    if (!a || b.status === 'C' || a.tf == null || b.tf == null) continue;
    const d = b.tf - a.tf;
    if (d <= -1) erosion.push({ ...lite(b), tfFrom: round1(a.tf), tfTo: round1(b.tf), delta: round1(d) });
  }
  erosion.sort((x, y) => x.delta - y.delta);

  const dA = dcma14(A, { listLimit: 0 }), dB = dcma14(B, { listLimit: 0 });
  const cpB = criticalPathTest(B);

  return {
    a: { project: A.project.name, dataDate: fmtDate(A.project.dataDate), finish: fmtDate(fA), activities: ta.size, score: dA.score },
    b: { project: B.project.name, dataDate: fmtDate(B.project.dataDate), finish: fmtDate(fB), activities: tb.size, score: dB.score },
    finishSlipWd, finishSlipCd, periodDays: A.project.dataDate != null && ddB != null ? Math.round((ddB - A.project.dataDate) / DAY) : null,
    added, deleted, renamed, durChanged, retroActuals, started, completed, missedStarts, missedFinishes,
    slips: slips.filter((s) => s.slip > 0), gains: slips.filter((s) => s.slip < 0).sort((x, y) => x.slip - y.slip),
    relAdded, relDeleted, relChanged, cstrChanged, calChanged, typeChanged, critIn, critOut, erosion,
    dcmaA: dA.metrics.map((m) => ({ id: m.id, name: m.name, value: m.value, unit: m.unit, pass: m.pass, info: m.info })),
    dcmaB: dB.metrics.map((m) => ({ id: m.id, name: m.name, value: m.value, unit: m.unit, pass: m.pass, info: m.info })),
    criticalPath: cpB.path.map(lite),
  };
}

// ---------------------------------------------------------------- narrative
const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;
const listNames = (arr, n = 5) => arr.slice(0, n).map((x) => `${x.code} ${x.name}`.trim()).join('; ') + (arr.length > n ? `; and ${arr.length - n} more` : '');
const fmtMetric = (m) => (m.value == null ? 'n/a' : m.unit === '%' ? `${m.value.toFixed(1)}%` : m.unit === 'ratio' ? m.value.toFixed(2) : m.pass ? 'Pass' : 'Fail');

export function narrative(cmp, opts = {}) {
  const proj = opts.projectName || cmp.b.project;
  const ddA = fmtDateLong(parseDate(cmp.a.dataDate)), ddB = fmtDateLong(parseDate(cmp.b.dataDate));
  const fA = fmtDateLong(parseDate(cmp.a.finish)), fB = fmtDateLong(parseDate(cmp.b.finish));
  const slip = cmp.finishSlipWd || 0;
  const S = [];
  const P = (t) => S.push(t);

  P(`# Schedule Update Narrative — ${proj}`);
  P(`Update period: ${ddA} to ${ddB}${cmp.periodDays != null ? ` (${cmp.periodDays} calendar days)` : ''}.`);
  P('');
  P('## 1. Executive summary');
  let headline;
  if (slip > 0) headline = `The forecast project completion moved from ${fA} to ${fB}, a slippage of ${plural(slip, 'working day')} (${cmp.finishSlipCd} calendar days) this period.`;
  else if (slip < 0) headline = `The forecast project completion improved from ${fA} to ${fB}, a recovery of ${plural(-slip, 'working day')} this period.`;
  else headline = `The forecast project completion is unchanged at ${fB}.`;
  P(headline);
  P(`During the period ${plural(cmp.started.length, 'activity', 'activities')} started and ${plural(cmp.completed.length, 'activity', 'activities')} completed. ` +
    (cmp.missedStarts.length ? `${plural(cmp.missedStarts.length, 'activity', 'activities')} forecast to start by this data date ${cmp.missedStarts.length === 1 ? 'has' : 'have'} not started.` : 'All activities forecast to start in the period have started.'));
  if (cmp.criticalPath.length) {
    const cp = cmp.criticalPath;
    P(`The critical path currently runs through ${plural(cp.length, 'activity', 'activities')}, from ${cp[0].code} ${cp[0].name} to ${cp[cp.length - 1].code} ${cp[cp.length - 1].name}.`);
  }
  P('');
  P('## 2. Progress this period');
  P(cmp.completed.length ? `Completed: ${listNames(cmp.completed, 8)}.` : 'No activities were completed this period.');
  P(cmp.started.length ? `Started: ${listNames(cmp.started, 8)}.` : 'No new activities started this period.');
  if (cmp.missedStarts.length) P(`Forecast to start but not started: ${listNames(cmp.missedStarts, 8)}.`);
  if (cmp.missedFinishes.length) P(`Forecast to finish but not finished: ${listNames(cmp.missedFinishes, 8)}.`);
  P('');
  P('## 3. Schedule movement and critical path');
  if (cmp.slips.length) {
    P(`${plural(cmp.slips.length, 'incomplete activity', 'incomplete activities')} moved later. The largest movements are:`);
    for (const s of cmp.slips.slice(0, 8)) P(`- ${s.code} ${s.name}: finish ${fmtDateLong(parseDate(s.prevFinish))} → ${fmtDateLong(parseDate(s.finish))} (+${s.slip} wd); total float ${s.tfFrom ?? 'n/a'} → ${s.tfTo ?? 'n/a'} d.`);
  } else P('No incomplete activities moved later this period.');
  if (cmp.gains.length) P(`${plural(cmp.gains.length, 'activity', 'activities')} moved earlier, led by ${listNames(cmp.gains, 3)}.`);
  if (cmp.critIn.length) P(`New to the critical path: ${listNames(cmp.critIn, 6)}.`);
  if (cmp.critOut.length) P(`No longer critical: ${listNames(cmp.critOut, 6)}.`);
  if (cmp.erosion.length) P(`Largest float erosion: ${cmp.erosion.slice(0, 5).map((e) => `${e.code} (${e.tfFrom} → ${e.tfTo} d)`).join('; ')}.`);
  P('');
  P('## 4. Changes to the schedule (revisions)');
  const rev = [];
  if (cmp.added.length) rev.push(`${plural(cmp.added.length, 'activity', 'activities')} added (${listNames(cmp.added, 4)})`);
  if (cmp.deleted.length) rev.push(`${plural(cmp.deleted.length, 'activity', 'activities')} deleted (${listNames(cmp.deleted, 4)})`);
  if (cmp.durChanged.length) rev.push(`${plural(cmp.durChanged.length, 'original duration')} changed`);
  if (cmp.relAdded.length || cmp.relDeleted.length || cmp.relChanged.length)
    rev.push(`logic revised: ${plural(cmp.relAdded.length, 'relationship')} added, ${cmp.relDeleted.length} deleted and ${cmp.relChanged.length} modified`);
  if (cmp.cstrChanged.length) rev.push(`${plural(cmp.cstrChanged.length, 'constraint')} added, removed or changed`);
  if (cmp.calChanged.length) rev.push(`${plural(cmp.calChanged.length, 'calendar assignment')} changed`);
  if (cmp.renamed.length) rev.push(`${plural(cmp.renamed.length, 'activity name')} changed`);
  P(rev.length ? `This update includes the following revisions: ${rev.join('; ')}.` : 'No structural revisions (activities, logic, durations or constraints) were made this period.');
  if (cmp.retroActuals.length) P(`Note: ${plural(cmp.retroActuals.length, 'previously reported actual date')} changed (${cmp.retroActuals.slice(0, 4).map((r) => `${r.code} ${r.field} ${r.from} → ${r.to}`).join('; ')}). Actual dates should not change after they are reported; please confirm.`);
  P('');
  P('## 5. Schedule quality (DCMA 14-point)');
  P(`Quality score ${cmp.a.score}% last period → ${cmp.b.score}% this period.`);
  const failsB = cmp.dcmaB.filter((m) => !m.pass && !m.info);
  P(failsB.length ? `Checks not met this period: ${failsB.map((m) => `${m.name} (${fmtMetric(m)})`).join('; ')}.` : 'All applicable DCMA checks are met.');
  P('');
  P('## 6. Areas of concern and recommended actions');
  const rec = [];
  if (slip > 0) rec.push(`Prepare a recovery plan for the ${plural(slip, 'working day')} of slippage; review the critical path activities listed above for re-sequencing or added resources.`);
  const neg = cmp.dcmaB.find((m) => m.id === 7);
  if (neg && !neg.pass) rec.push('Negative float exists: the forecast does not meet one or more constraint dates. Identify the driving path and agree mitigation.');
  if (cmp.missedStarts.length) rec.push(`Confirm status and re-forecast ${cmp.missedStarts.length === 1 ? 'the activity that missed its' : `the ${cmp.missedStarts.length} activities that missed their`} forecast start.`);
  if (cmp.retroActuals.length) rec.push('Investigate changes to previously reported actual dates.');
  const hc = cmp.cstrChanged.filter((c) => c.hard);
  if (hc.length) rec.push(`${plural(hc.length, 'hard constraint')} added or changed; justify or replace with logic.`);
  if (cmp.relDeleted.length > 5) rec.push(`${cmp.relDeleted.length} relationships were deleted; verify that no open ends or broken paths were introduced.`);
  if (!rec.length) rec.push('No significant concerns identified. Continue monitoring near-critical paths.');
  for (const r of rec) P(`- ${r}`);
  P('');
  P(`_Draft generated by XERcheck from the two schedule files. Review and edit before issue._`);
  return S.join('\n');
}

// ---------------------------------------------------------------- convenience
export function analyzeText(text, projId) {
  const parsed = parseXER(text);
  const model = buildModel(parsed, projId);
  return { parsed, model, summary: summarize(model), dcma: dcma14(model), extra: extraChecks(model) };
}
