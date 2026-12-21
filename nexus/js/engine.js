/* Nexus scheduling engine: calendar, CPM, man-hours, progress, earned value,
   schedule quality checks, importers and exporters. No DOM access here. */
(function(){
'use strict';
const NX = window.NX = window.NX || {};

/* ---------- dates ---------- */
const DAY = 864e5;
const dn = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? Math.floor(Date.UTC(+m[1], +m[2]-1, +m[3]) / DAY) : null; };
const ds = n => n == null ? '' : new Date(n * DAY).toISOString().slice(0, 10);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const dow = n => (new Date(n * DAY).getUTCDay());
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtD = s => { const n = typeof s === 'number' ? s : dn(s); if (n == null) return ''; const d = new Date(n*DAY); return `${String(d.getUTCDate()).padStart(2,'0')} ${MON[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`; };
Object.assign(NX, { dn, ds, today, dow, fmtD, MON, DAY });

/* ---------- working calendar ---------- */
function Calendar(p) {
  const start = dn(p.start) ?? dn(today());
  const wd = new Set((p.cal && p.cal.workdays) || [1,2,3,4,5]);
  if (!wd.size) wd.add(1);
  const hol = new Set(((p.cal && p.cal.holidays) || []).map(dn).filter(x => x != null));
  const W = [];
  let cur = start;
  const isWork = n => wd.has(dow(n)) && !hol.has(n);
  const grow = upto => { while (W.length <= upto && W.length < 40000) { if (isWork(cur)) W.push(cur); cur++; } };
  grow(400);
  return {
    start, isWork,
    date(i) { if (i < 0) i = 0; grow(i); return W[Math.min(i, W.length - 1)]; },
    /* index of first working day on/after day number n */
    idx(n) {
      if (n == null) return null;
      if (n <= start) return 0;
      while (W[W.length - 1] < n && W.length < 40000) grow(W.length + 200);
      let lo = 0, hi = W.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (W[m] < n) lo = m + 1; else hi = m; }
      return lo;
    },
    /* finish date of an activity whose exclusive end index is ef */
    fin(es, ef) { return ef > es ? this.date(ef - 1) : this.date(es); }
  };
}
NX.Calendar = Calendar;

/* ---------- project calendars ----------
   A calendar: { id, name, workdays:[0..6], holidays:[{d, n}], shifts:[{ name, start:'HH:MM', end:'HH:MM', np:[{ from, to, n }], ind:[{ from, to, n }] }] }
   np = non-productive (breaks, toolbox talks); ind = indirect work (travel to workface, material handling, housekeeping).
   Productive hours per working day = sum over shifts of (shift length − non-productive periods). */
const hm = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const span = (a, b) => { a = hm(a); b = hm(b); if (a == null || b == null) return 0; let d = b - a; if (d <= 0) d += 1440; return d; };
const inShift = (sh, x) => { const s0 = hm(sh.start), f = hm(x.from); if (s0 == null || f == null) return false; let o = f - s0; if (o < 0) o += 1440; return o + span(x.from, x.to) <= span(sh.start, sh.end) + 0.001; };
NX.hm = hm; NX.span = span; NX.inShift = inShift;
NX.hhmm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
NX.shiftHours = sh => { const len = span(sh.start, sh.end), sum = L => (L || []).reduce((s, x) => s + span(x.from, x.to), 0), np = sum(sh.np), ind = sum(sh.ind); return { len: len / 60, np: np / 60, ind: ind / 60, prod: Math.max(0, len - np - ind) / 60 }; };
NX.calHours = c => (c.shifts || []).reduce((a, sh) => { const h = NX.shiftHours(sh); a.len += h.len; a.np += h.np; a.ind += h.ind; a.prod += h.prod; return a; }, { len: 0, np: 0, ind: 0, prod: 0 });
NX.calHpd = c => { const h = NX.calHours(c).prod; return h > 0 ? h : 8; };
NX.dayShift = (hpd) => {
  hpd = Math.min(20, Math.max(1, +hpd || 8));
  return { name: 'Day shift', start: '06:00', end: NX.hhmm(360 + (hpd + 1.5) * 60), np: [{ from: '06:00', to: '06:30', n: 'Toolbox talk and permits' }, { from: '12:00', to: '13:00', n: 'Lunch break' }], ind: [] };
};
NX.newCal = (o) => Object.assign({ id: 'cal-' + uid(), name: 'New calendar', workdays: [1, 2, 3, 4, 5], holidays: [], shifts: [NX.dayShift(8)] }, o || {});
const sh12 = (name, start, end, np, ind) => ({ name, start, end, np, ind });
const twelves = () => [
  sh12('Day shift', '06:00', '18:00', [{ from: '06:00', to: '06:30', n: 'Toolbox talk and permits' }, { from: '12:00', to: '13:00', n: 'Lunch break' }], [{ from: '06:30', to: '06:45', n: 'Travel to workface' }, { from: '17:30', to: '18:00', n: 'Handover and housekeeping' }]),
  sh12('Night shift', '18:00', '06:00', [{ from: '18:00', to: '18:30', n: 'Toolbox talk and permits' }, { from: '00:00', to: '01:00', n: 'Meal break' }], [{ from: '18:30', to: '18:45', n: 'Travel to workface' }, { from: '05:30', to: '06:00', n: 'Handover and housekeeping' }])];
const eights = () => [
  sh12('Morning shift', '06:00', '14:00', [{ from: '06:00', to: '06:20', n: 'Toolbox talk and permits' }, { from: '10:00', to: '10:30', n: 'Meal break' }], [{ from: '13:45', to: '14:00', n: 'Handover' }]),
  sh12('Afternoon shift', '14:00', '22:00', [{ from: '14:00', to: '14:20', n: 'Toolbox talk and permits' }, { from: '18:00', to: '18:30', n: 'Meal break' }], [{ from: '21:45', to: '22:00', n: 'Handover' }]),
  sh12('Night shift', '22:00', '06:00', [{ from: '22:00', to: '22:20', n: 'Toolbox talk and permits' }, { from: '02:00', to: '02:30', n: 'Meal break' }], [{ from: '05:45', to: '06:00', n: 'Handover' }])];
const ALL7 = [0, 1, 2, 3, 4, 5, 6];
NX.CAL_TEMPLATES = [
  { g: 'day', k: '5d', name: '5-day week, day shift', workdays: [1, 2, 3, 4, 5], shifts: () => [NX.dayShift(8)] },
  { g: 'day', k: '6d', name: '6-day week, day shift', workdays: [1, 2, 3, 4, 5, 6], shifts: () => [NX.dayShift(8)] },
  { g: 'day', k: '7d', name: '7-day week, day shift', workdays: ALL7, shifts: () => [NX.dayShift(10)] },
  { g: 'day', k: '4x10', name: '4-day week, 10-hour day', workdays: [1, 2, 3, 4], shifts: () => [NX.dayShift(10)] },
  { g: '24h', k: '24-7-2', name: '24/7: two 12-hour shifts', workdays: ALL7, shifts: twelves },
  { g: '24h', k: '24-7-3', name: '24/7: three 8-hour shifts', workdays: ALL7, shifts: eights },
  { g: '24h', k: '24-5-3', name: '24 h, 5 days: three 8-hour shifts', workdays: [1, 2, 3, 4, 5], shifts: eights },
  { g: '24h', k: '24-7-1', name: '24/7 continuous (commissioning, shutdown)', workdays: ALL7, shifts: () => [sh12('Continuous', '00:00', '00:00', [{ from: '12:00', to: '13:00', n: 'Rotating meal breaks' }, { from: '00:00', to: '01:00', n: 'Rotating meal breaks' }], [{ from: '06:00', to: '06:30', n: 'Handover' }, { from: '18:00', to: '18:30', n: 'Handover' }])] },
  { g: '24h', k: '6x2', name: '24 h, 6 days: two 12-hour shifts', workdays: [1, 2, 3, 4, 5, 6], shifts: () => [
    { name: 'Day shift', start: '06:00', end: '18:00', np: [{ from: '06:00', to: '06:30', n: 'Toolbox talk and permits' }, { from: '12:00', to: '13:00', n: 'Lunch break' }], ind: [{ from: '06:30', to: '06:45', n: 'Travel to workface' }, { from: '17:30', to: '18:00', n: 'Handover and housekeeping' }] },
    { name: 'Night shift', start: '18:00', end: '06:00', np: [{ from: '18:00', to: '18:30', n: 'Toolbox talk and permits' }, { from: '00:00', to: '01:00', n: 'Meal break' }], ind: [{ from: '18:30', to: '18:45', n: 'Travel to workface' }, { from: '05:30', to: '06:00', n: 'Handover and housekeeping' }] }] },
  { g: 'other', k: 'custom', name: 'Custom: build from scratch', workdays: [], shifts: () => [] }
];
/* Make sure the project has calendars (older projects and imports carry only p.cal and p.hpd),
   then mirror the default calendar into p.cal / p.hpd for the importers, exporters and reports. */
NX.cals = (p) => {
  if (!Array.isArray(p.cals) || !p.cals.length) {
    const c0 = p.cal || {};
    p.cals = [NX.newCal({ id: 'std', name: 'Standard calendar', workdays: (c0.workdays && c0.workdays.length ? c0.workdays : [1, 2, 3, 4, 5]).slice(),
      holidays: (c0.holidays || []).filter(d => dn(d) != null).map(d => ({ d: String(d).slice(0, 10), n: '' })), shifts: [NX.dayShift(p.hpd || 8)] })];
  }
  for (const c of p.cals) { c.workdays = c.workdays || []; c.holidays = (c.holidays || []).map(h => typeof h === 'string' ? { d: h, n: '' } : h); c.shifts = c.shifts || []; }
  if (!p.cals.some(c => c.id === p.defCal)) p.defCal = p.cals[0].id;
  const d = p.cals.find(c => c.id === p.defCal);
  p.cal = { workdays: d.workdays.slice(), holidays: d.holidays.map(h => h.d) };
  p.hpd = Math.round(NX.calHpd(d) * 100) / 100;
  return p.cals;
};
NX.calOf = (p, t) => { const cs = NX.cals(p); return cs.find(c => c.id === (t && t.cal)) || cs.find(c => c.id === p.defCal) || cs[0]; };

/* ---------- project model ---------- */
let seq = 0;
const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
NX.uid = uid;

NX.newProject = (name) => ({
  id: uid(), name: name || 'New project', v: 1,
  start: today(), status: today(), deadline: '',
  cal: { workdays: [1,2,3,4,5], holidays: [] }, hpd: 8,
  locked: false, baseline: null, updated: Date.now(),
  tasks: [], links: [], people: [], mpSeq: 0, currency: ''
});

NX.newTask = (o) => Object.assign({ id: uid(), code: '', name: 'New activity', lvl: 0, type: 'task', dur: 5,
  qty: 0, unit: '', norm: 0, pf: 1, mh: 0, crew: 0, cstr: '', cdate: '', rec: [], as: '', af: '', notes: '' }, o || {});

/* ---------- currencies (ISO 4217, active) ---------- */
NX.CURRENCY_CODES = 'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWG'.split(' ');
NX.currencies = () => {
  if (NX._cur) return NX._cur;
  let dn = null; try { dn = new Intl.DisplayNames(['en'], { type: 'currency' }); } catch (e) { /* older browser: codes only */ }
  return (NX._cur = NX.CURRENCY_CODES.map(c => { let n = c; try { n = dn ? dn.of(c) : c; } catch (e) { /* unknown to this browser */ } return [c, n]; }));
};

/* ---------- manpower ---------- */
NX.CRAFTS = ['Pipefitter', 'Welder', 'Rigger', 'Steel erector', 'Electrician', 'Instrument technician', 'Mechanical fitter', 'Scaffolder', 'Carpenter', 'Steel fixer', 'Mason', 'Concrete worker', 'Painter', 'Insulator', 'Crane operator', 'Equipment operator', 'Helper', 'Foreman', 'Supervisor', 'QC inspector', 'HSE officer', 'Engineer'];
NX.mpId = n => 'MP-' + String(n).padStart(4, '0');
/* Next ID is one past the highest ever issued, so IDs are never reused after a deletion. */
NX.addPerson = (p, o) => {
  p.people = p.people || [];
  const top = p.people.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, '')) || 0), 0);
  p.mpSeq = Math.max(+p.mpSeq || 0, top) + 1;
  const x = { id: NX.mpId(p.mpSeq), name: String(o.name || '').trim(), craft: String(o.craft || '').trim(), rate: +o.rate || 0, crew: String(o.crew || '').trim(), mob: o.mob || '', demob: o.demob || '', mobCost: +o.mobCost || 0, demobCost: +o.demobCost || 0, added: o.added || today() };
  p.people.push(x); return x;
};
const cur = p => p.currency ? ' (' + p.currency + ')' : '';
NX.manpowerRows = (p) => [['ID', 'Name', 'Craft type', 'Crew', 'Craft rate per hour' + cur(p), 'Planned mob', 'Planned demob', 'Working days', 'Mob cost' + cur(p), 'Demob cost' + cur(p), 'Planned cost' + cur(p)],
  ...(p.people || []).map(x => { const c = NX.labourCost(p, x); return [x.id, x.name, x.craft, x.crew || '', x.rate, x.mob || '', x.demob || '', c.wd ?? '', x.mobCost || 0, x.demobCost || 0, Math.round(c.total * 100) / 100]; })];

/* ---------- equipment, cranes and rentals ---------- */
NX.EQ_CATS = ['Crane', 'Lifting equipment', 'Earthmoving', 'Heavy machinery', 'Vehicle', 'Welding and power', 'Scaffolding', 'Rental', 'Site facilities', 'Tools', 'Other'];
NX.EQ_BASIS = [['hour', 'per hour'], ['day', 'per day'], ['week', 'per week'], ['month', 'per month'], ['lump', 'lump sum']];
NX.eqId = n => 'EQ-' + String(n).padStart(4, '0');
NX.addEquip = (p, o) => {
  p.equip = p.equip || [];
  const top = p.equip.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, '')) || 0), 0);
  p.eqSeq = Math.max(+p.eqSeq || 0, top) + 1;
  const x = { id: NX.eqId(p.eqSeq), desc: String(o.desc || '').trim(), cat: o.cat || 'Other', supplier: String(o.supplier || '').trim(), qty: o.qty === '' || o.qty == null ? 1 : +o.qty || 0,
    rate: +o.rate || 0, basis: o.basis || 'day', mob: o.mob || '', demob: o.demob || '', mobCost: +o.mobCost || 0, demobCost: +o.demobCost || 0, added: o.added || today() };
  p.equip.push(x); return x;
};
/* Days between mob and demob, both included: calendar days, and working days of the default calendar. */
NX.resDays = (p, a, b) => {
  a = dn(a); b = dn(b); if (a == null || b == null || b < a) return { cd: null, wd: null };
  NX.cals(p); const c = Calendar({ start: ds(a), cal: p.cal }); let wd = 0; for (let n = a; n <= b; n++) if (c.isWork(n)) wd++;
  return { cd: b - a + 1, wd };
};
/* Paid hours per working day: shift time of the default calendar. */
NX.paidHoursDefault = p => { const c = NX.cals(p).find(x => x.id === p.defCal); const h = NX.calHours(c).len; return h > 0 ? h : 8; };
NX.paidHours = p => +p.paidHpd > 0 ? +p.paidHpd : NX.paidHoursDefault(p);
NX.labourCost = (p, x) => { const d = NX.resDays(p, x.mob, x.demob); const time = d.wd != null ? (+x.rate || 0) * NX.paidHours(p) * d.wd : 0; return { ...d, time, total: time + (+x.mobCost || 0) + (+x.demobCost || 0) }; };
NX.equipCost = (p, x) => {
  const d = NX.resDays(p, x.mob, x.demob), q = +x.qty || 0, r = +x.rate || 0;
  let time = 0;
  if (x.basis === 'lump') time = r * q;
  else if (d.cd != null) time = r * q * (x.basis === 'hour' ? d.wd * NX.paidHours(p) : x.basis === 'day' ? d.cd : x.basis === 'week' ? d.cd / 7 : d.cd / 30);
  return { ...d, time, total: time + (+x.mobCost || 0) + (+x.demobCost || 0) };
};
NX.equipRows = (p) => [['ID', 'Description', 'Category', 'Supplier', 'Qty', 'Rate' + cur(p), 'Rate basis', 'Planned mob', 'Planned demob', 'Calendar days', 'Mob cost' + cur(p), 'Demob cost' + cur(p), 'Planned cost' + cur(p)],
  ...(p.equip || []).map(x => { const c = NX.equipCost(p, x); return [x.id, x.desc, x.cat, x.supplier || '', x.qty, x.rate, (NX.EQ_BASIS.find(b => b[0] === x.basis) || ['', ''])[1], x.mob || '', x.demob || '', c.cd ?? '', x.mobCost || 0, x.demobCost || 0, Math.round(c.total * 100) / 100]; })];

/* Document control index (DCI). Files live in the browser, the register lives in the project. */
NX.DCI_STATUS = [['IFR', 'Issued for review', 'rev'], ['IFA', 'Issued for approval', 'rev'], ['IFI', 'Issued for information', 'inf'], ['IFD', 'Issued for design', 'inf'], ['AFD', 'Approved for design', 'inf'], ['IFC', 'Issued for construction', 'ok'], ['AFC', 'Approved for construction', 'ok'], ['ASB', 'As-built', 'ok'], ['S1', 'Suitable for coordination', 'inf'], ['S2', 'Suitable for information', 'inf'], ['S3', 'Suitable for review and comment', 'rev'], ['S4', 'Suitable for stage approval', 'rev'], ['A1', 'Accepted, stage 1', 'ok'], ['A2', 'Accepted, stage 2', 'ok'], ['A3', 'Accepted, stage 3', 'ok'], ['B1', 'Partially accepted, with comments', 'rev'], ['CR', 'As constructed record', 'ok'], ['HOLD', 'On hold', 'hold'], ['VOID', 'Cancelled', 'void']];
NX.DCI_DISC = ['Process', 'Mechanical', 'Piping', 'Civil', 'Structural', 'Electrical', 'Instrumentation', 'HSE', 'QA/QC', 'Project management', 'Vendor', 'Other'];
NX.DCI_TYPES = ['Drawing', 'Document', 'Datasheet', 'Specification', 'Procedure', 'Calculation', 'Report', 'Vendor document', 'Other'];
/* Document statuses: the project's approved list (numbering philosophy) or the standard one. */
NX.STATUS_GROUPS = [['rev', 'Review / approval'], ['inf', 'Information / design'], ['ok', 'Construction / final'], ['hold', 'On hold'], ['void', 'Cancelled']];
NX.STATUS_STD = ['IFR', 'IFA', 'IFI', 'IFD', 'AFD', 'IFC', 'AFC', 'ASB', 'HOLD', 'VOID'];
NX._stl = null;
NX.useStatuses = p => { const L = p && p.dnum && p.dnum.status; NX._stl = Array.isArray(L) && L.length ? L : null; };
NX.statuses = () => NX._stl || NX.DCI_STATUS;
NX.dciStatus = k => (NX._stl || []).find(x => x[0] === k) || NX.DCI_STATUS.find(x => x[0] === k) || [k || '', k || '', 'inf'];
NX.nextRev = r => {
  r = String(r ?? '').trim(); if (!r) return 'A';
  let m = r.match(/^(.*?)(\d+)$/); if (m) return m[1] + String(+m[2] + 1).padStart(m[2].length, '0');
  m = r.match(/^(.*?)([A-Za-z])$/);
  if (m) { const c = m[2]; return m[1] + (c === 'Z' ? 'AA' : c === 'z' ? 'aa' : String.fromCharCode(c.charCodeAt(0) + 1)); }
  return r + '.1';
};
/* Document numbers: the project's fields in its chosen order, then a running number. ISO 19650 order and codes are the default. */
NX.NUM_FIELDS = [['project', 'Project code'], ['orig', 'Originator'], ['vol', 'Volume / system'], ['lvl', 'Level / location'], ['type', 'Type'], ['role', 'Discipline / role']];
NX.ISO_ORDER = ['project', 'orig', 'vol', 'lvl', 'type', 'role'];
NX.ISO_TYPES = [['DR', 'Drawing'], ['M3', '3D model'], ['SP', 'Specification'], ['CA', 'Calculation'], ['SH', 'Schedule'], ['RP', 'Report'], ['DS', 'Datasheet'], ['MS', 'Method statement'], ['PR', 'Programme'], ['SU', 'Survey'], ['HS', 'Health and safety'], ['BQ', 'Bill of quantities'], ['MI', 'Minutes'], ['CO', 'Correspondence'], ['PP', 'Presentation']];
NX.ISO_ROLES = [['A', 'Architect'], ['C', 'Civil engineer'], ['E', 'Electrical engineer'], ['K', 'Client'], ['M', 'Mechanical engineer'], ['P', 'Public health engineer'], ['Q', 'Quantity surveyor'], ['S', 'Structural engineer'], ['W', 'Contractor'], ['X', 'Subcontractor'], ['Y', 'Specialist designer'], ['Z', 'General'], ['PR', 'Process'], ['PI', 'Piping'], ['IN', 'Instrumentation'], ['HS', 'HSE'], ['QA', 'QA/QC'], ['PM', 'Project management']];
NX.ISO_TYPE_MAP = { Drawing: 'DR', Document: 'RP', Datasheet: 'DS', Specification: 'SP', Procedure: 'MS', Calculation: 'CA', Report: 'RP', 'Vendor document': 'DS', Other: 'RP' };
NX.ISO_ROLE_MAP = { Process: 'PR', Mechanical: 'M', Piping: 'PI', Civil: 'C', Structural: 'S', Electrical: 'E', Instrumentation: 'IN', HSE: 'HS', 'QA/QC': 'QA', 'Project management': 'PM', Vendor: 'X', Other: 'Z' };
NX.ISO_ORIG_MAP = { 'In-house engineering': 'ENG', Vendor: 'VND', Subcontractor: 'SUB', Client: 'CLT', Other: 'OTH' };
NX.isoCfg = p => {
  const c = JSON.parse(JSON.stringify(p.dnum || {}));
  if (!c.project) c.project = String(p.no || '').trim() ? 'P' + String(p.no).trim() : 'PRJ';
  if (!Array.isArray(c.seg)) c.seg = NX.ISO_ORDER.slice();
  if (!c.seg.includes('num')) c.seg.push('num');
  c.custom = c.custom || {}; c.len = c.len || {};
  c.digits = Math.max(1, +(c.len.num || c.digits || 6)); c.len.num = c.digits;
  if (!c.orig) c.orig = Object.entries(NX.ISO_ORIG_MAP).map(([l, k]) => [k, l]);
  if (!c.vol) c.vol = [['ZZ', 'All volumes / systems'], ['XX', 'No volume / system']];
  if (!c.lvl) c.lvl = [['ZZ', 'Multiple levels'], ['XX', 'No level'], ['00', 'Ground level']];
  if (!c.type) c.type = NX.ISO_TYPES.map(x => x.slice());
  if (!c.role) c.role = NX.ISO_ROLES.map(x => x.slice());
  if (!Array.isArray(c.status) || !c.status.length) c.status = NX.STATUS_STD.map(k => NX.DCI_STATUS.find(x => x[0] === k).slice());
  for (const k of c.seg) if (k !== 'project' && k !== 'num' && !Array.isArray(c[k])) c[k] = [['XX', 'None']];
  c.tmap = Object.assign({}, NX.ISO_TYPE_MAP, c.tmap); c.rmap = Object.assign({}, NX.ISO_ROLE_MAP, c.rmap); c.omap = Object.assign({}, NX.ISO_ORIG_MAP, c.omap);
  return c;
};
NX.isoOn = p => !!(p.dnum && p.dnum.on);
NX.numName = (c, k) => k === 'num' ? 'Running number' : (NX.NUM_FIELDS.find(x => x[0] === k) || [])[1] || (c.custom[k] || {}).name || k;
/* Fields the document's own data cannot set: chosen per document, or a column in the register file. */
NX.numFree = c => c.seg.filter(k => !['project', 'orig', 'type', 'role', 'num'].includes(k));
/* Default fields for a document from its originator, type and discipline. */
NX.isoFields = (p, d) => {
  const c = NX.isoCfg(p), has = (L, k) => L.some(x => x[0] === k), pick = (L, k) => has(L, k) ? k : (L[0] || [''])[0], f = {};
  for (const k of c.seg) if (k !== 'num') f[k] = k === 'project' ? c.project : k === 'orig' ? pick(c.orig, c.omap[d.orig]) : k === 'type' ? pick(c.type, c.tmap[d.type]) : k === 'role' ? pick(c.role, c.rmap[d.disc]) : pick(c[k], 'ZZ');
  return f;
};
/* Next free running number for these fields: one more than the highest used with the same other parts. */
NX.isoNext = (p, f, extra) => {
  const c = NX.isoCfg(p), ni = c.seg.indexOf('num'), up = x => String(x ?? '').toUpperCase();
  const used = (p.docs || []).map(d => d.no).concat(extra || []).map(n => String(n).split('-'))
    .filter(x => x.length === c.seg.length && c.seg.every((k, i) => k === 'num' ? /^\d+$/.test(x[i]) : up(x[i]) === up(f[k]))).map(x => +x[ni]);
  return c.seg.map(k => k === 'num' ? String(Math.max(0, ...used) + 1).padStart(c.digits, '0') : f[k]).join('-');
};
/* The parts of a number that follows the format, or null. */
NX.numParse = (p, no) => { if (NX.isoCheck(p, no)) return null; const c = NX.isoCfg(p), f = {}, x = String(no).trim().split('-'); c.seg.forEach((k, i) => { if (k !== 'num') f[k] = x[i].toUpperCase(); }); return f; };
/* A document's number parts: read from its number, or the defaults for its originator, type and discipline. */
NX.docParts = (p, d) => NX.numParse(p, d.no) || NX.isoFields(p, d);
NX.isoExample = c => c.seg.map(k => k === 'project' ? c.project : k === 'num' ? '0'.repeat(c.digits - 1) + '1' : ((c[k] || [])[0] || ['?'])[0] || '?').join('-');
/* '' when the number follows the project's format and codes, otherwise the reason. */
NX.isoCheck = (p, no) => {
  const c = NX.isoCfg(p), f = String(no || '').trim().split('-'), n = c.seg.length;
  if (f.length !== n) return `Needs ${n} part${n > 1 ? 's' : ''}: ${c.seg.map(k => NX.numName(c, k)).join(' - ')}`;
  for (let i = 0; i < n; i++) {
    const k = c.seg[i], nm = NX.numName(c, k);
    if (k === 'num') { if (!new RegExp('^\\d{' + c.digits + '}$').test(f[i])) return `${nm} "${f[i]}" should be ${c.digits} digits`; continue; }
    const L = k === 'project' ? [[c.project]] : c[k];
    if (!L.some(x => String(x[0]).toUpperCase() === f[i].toUpperCase())) return `${nm} "${f[i]}" is not in the code list`;
  }
  return '';
};
NX.isoCodeRows = p => {
  const c = NX.isoCfg(p), L = [['Field', 'Code', 'Description'], ['Format', NX.isoExample(c), '']];
  for (const k of c.seg) { if (k === 'project') L.push(['Project code', c.project, '']); else if (k === 'num') L.push(['Running number', '0'.repeat(c.digits - 1) + '1', c.digits + ' digits']); else for (const [code, desc] of c[k]) L.push([NX.numName(c, k), code, desc]); }
  return L;
};
NX.dciLatest = d => (d.revs || [])[(d.revs || []).length - 1] || null;
NX.addDoc = (p, o) => {
  p.docs = p.docs || [];
  const d = { id: 'doc-' + NX.uid(), no: String(o.no || '').trim(), title: String(o.title || '').trim(), disc: o.disc || 'Other', type: o.type || 'Document', act: o.act || '', remarks: o.remarks || '', added: o.added || NX.today(), revs: [] };
  if (o.rev) d.revs.push(o.rev);
  p.docs.push(d); return d;
};
NX.dciRows = (p, S) => {
  const T = new Map((p.tasks || []).map(t => [t.id, t]));
  S = S || NX.schedule(p);
  return [['Document no.', 'Title', 'Discipline', 'Type', 'Originator', 'Revision plan', 'Current revision', 'Status', 'Revision date', 'File', 'Next issue', 'Next planned', 'Next forecast', 'Files uploaded', 'Needed by activity', 'Remarks'],
    ...(p.docs || []).map(d => { NX.dciNorm(d); const r = NX.dciLatest(d) || {}, t = T.get(d.act), nx = NX.dciNext(p, S, d); return [d.no, d.title, d.disc, d.type, d.orig, NX.dciPlanText(d), r.rev || '', r.status ? NX.dciStatus(r.status)[1] : '', r.date || '', r.name || '', nx ? nx.rev + ' ' + nx.status : 'Complete', nx ? nx.pd : '', nx ? nx.fd : '', d.revs.filter(x => x.key || x.sample).length, t ? ((t.code ? t.code + ' ' : '') + t.name) : '', d.remarks || '']; })];
};

/* DCI as a deliverables register: each document carries a revision plan (the issues it will go through),
   preparation and review durations, and the activity that needs it. The plan can be turned into Scheduler
   activities; uploading a file issues that planned revision and completes its activity. */
NX.DCI_ORIG = ['In-house engineering', 'Vendor', 'Subcontractor', 'Client', 'Other'];
NX.DCI_PLANS = [
  ['ab0', 'A IFR → B IFA → 0 IFC', [['A', 'IFR'], ['B', 'IFA'], ['0', 'IFC']]],
  ['a0', 'A IFR → 0 IFC', [['A', 'IFR'], ['0', 'IFC']]],
  ['ab0asb', 'A IFR → B IFA → 0 IFC → 1 as-built', [['A', 'IFR'], ['B', 'IFA'], ['0', 'IFC'], ['1', 'ASB']]],
  ['vnd', 'A IFR → 0 AFC (vendor)', [['A', 'IFR'], ['0', 'AFC']]],
  ['ifc', '0 IFC (single issue)', [['0', 'IFC']]],
  ['ifi', '0 IFI (for information)', [['0', 'IFI']]],
  ['iso', 'P01 S3 → P02 S4 → C01 A1 (ISO 19650)', [['P01', 'S3'], ['P02', 'S4'], ['C01', 'A1']]],
  ['isocr', 'P01 S3 → C01 A1 → C02 CR (ISO 19650)', [['P01', 'S3'], ['C01', 'A1'], ['C02', 'CR']]]
];
NX.DCI_DUR = { Drawing: [15, 10], Document: [10, 10], Datasheet: [8, 10], Specification: [15, 10], Procedure: [10, 10], Calculation: [10, 10], Report: [10, 5], 'Vendor document': [20, 15], Other: [10, 10] };
NX.dciDur = type => NX.DCI_DUR[type] || [10, 10];
const sameRev = (a, b) => String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();
/* Older registers have no plan: take it from the revisions issued so far. */
NX.dciNorm = d => {
  d.revs = d.revs || [];
  if (!Array.isArray(d.plan)) d.plan = d.revs.map(r => ({ rev: r.rev, status: r.status, pd: '' }));
  if (!d.orig) d.orig = d.type === 'Vendor document' ? 'Vendor' : 'In-house engineering';
  const [a, b] = NX.dciDur(d.type);
  if (d.prep == null || d.prep === '') d.prep = a;
  if (d.rv == null || d.rv === '') d.rv = b;
  return d;
};
NX.dciPlanKey = d => {
  const pl = (d.plan || []).map(e => String(e.rev).toUpperCase() + ' ' + e.status).join(',');
  const m = NX.DCI_PLANS.find(([, , L]) => L.map(([r, s]) => r + ' ' + s).join(',') === pl);
  return m ? m[0] : (d.plan || []).length ? 'custom' : '';
};
NX.dciPlanText = d => (d.plan || []).map(e => e.rev + ' ' + e.status).join(' → ');
/* Parse "A IFR, B IFA, 0 IFC" (or a template name) into plan entries. */
NX.dciParsePlan = txt => {
  const s = String(txt || '').trim(); if (!s) return null;
  const t = NX.DCI_PLANS.find(([k, l]) => k.toLowerCase() === s.toLowerCase() || l.toLowerCase() === s.toLowerCase());
  if (t) return t[2].map(([rev, status]) => ({ rev, status, pd: '' }));
  const out = [];
  for (const part of s.split(/\s*(?:,|;|→|->|>|\|)\s*/)) {
    const m = part.trim().match(/^(?:rev\.?\s*)?([A-Za-z]{1,2}\d*|\d+)\s+([A-Za-z][A-Za-z0-9]{1,3})$/i);
    if (!m) return null;
    const st = m[2].toUpperCase(); if (!NX.statuses().some(x => x[0] === st) && !NX.DCI_STATUS.some(x => x[0] === st)) return null;
    out.push({ rev: m[1].toUpperCase(), status: st, pd: '' });
  }
  return out.length ? out : null;
};
/* Change the plan: issued revisions stay, future ones come from the new list (dates and activities kept by revision). */
NX.dciSetPlan = (d, entries) => {
  NX.dciNorm(d);
  const cur = NX.dciLatest(d), old = d.plan;
  const keep = old.filter(e => d.revs.some(r => sameRev(r.rev, e.rev)));
  const fut = entries.filter(e => !cur || NX.revCmp(e.rev, cur.rev) > 0).filter(e => !keep.some(k => sameRev(k.rev, e.rev)))
    .map(e => { const o = old.find(x => sameRev(x.rev, e.rev)); return { rev: e.rev, status: e.status, pd: (o && o.pd) || e.pd || '', tid: o && o.tid }; });
  d.plan = [...keep, ...fut].sort((a, b) => NX.revCmp(a.rev, b.rev));
  for (const e of d.plan) if (!e.tid) delete e.tid;
};
/* Every revision line of a document, planned or issued, with planned and forecast dates. */
NX.dciLines = (p, S, d) => {
  NX.dciNorm(d);
  S = S || NX.schedule(p);
  const idx = new Map(p.tasks.map((t, i) => [t.id, i])), bl = p.baseline || {};
  const ref = dn(p.status) ?? dn(today());
  const cur = NX.dciLatest(d);
  const L = d.plan.map((e, k) => ({ rev: e.rev, status: e.status, pk: k, tid: e.tid || '', pd: e.pd || '', fd: '', issued: null }));
  d.revs.forEach((r, k) => { const x = L.find(l => sameRev(l.rev, r.rev)); if (x) { x.issued = r; x.ik = k; x.status = r.status; } else L.push({ rev: r.rev, status: r.status, pk: -1, tid: '', pd: '', fd: '', issued: r, ik: k }); });
  for (const x of L) {
    const i = x.tid ? idx.get(x.tid) : undefined;
    if (i != null && S.r[i] && !S.r[i].sum) { x.fd = ds(S.ef(i)); x.pd = x.pd || (bl[x.tid] ? bl[x.tid].f : x.fd); x.inSched = true; }
    else { x.tid = ''; x.fd = x.pd; }
    x.cur = !!(x.issued && cur && x.issued === cur);
    x.sup = !!(x.issued && !x.cur);
    x.skip = !x.issued && cur && NX.revCmp(x.rev, cur.rev) < 0;
    x.late = !x.issued && !x.skip && !!(x.pd || x.fd) && dn(x.pd || x.fd) < ref;
    x.slip = !x.issued && !!x.pd && !!x.fd && dn(x.fd) > dn(x.pd);
  }
  return L.sort((a, b) => NX.revCmp(a.rev, b.rev));
};
NX.dciNext = (p, S, d) => NX.dciLines(p, S, d).find(x => !x.issued && !x.skip) || null;
/* Issue a revision (with or without its file). Only a revision after the current one can be issued. */
NX.dciIssue = (p, d, o) => {
  NX.dciNorm(d);
  const cur = NX.dciLatest(d);
  if (d.revs.some(r => sameRev(r.rev, o.rev))) return 'Revision ' + o.rev + ' is already issued';
  if (cur && NX.revCmp(o.rev, cur.rev) < 0) return `Revision ${o.rev} comes before the current revision ${cur.rev}. Only a later revision can supersede it.`;
  const r = { rev: o.rev, status: o.status, date: o.date || today(), note: o.note || '', at: new Date().toISOString(), ...(o.file || {}) };
  d.revs.push(r);
  if (!d.plan.some(e => sameRev(e.rev, o.rev))) d.plan.push({ rev: o.rev, status: o.status, pd: '' });
  d.plan.sort((a, b) => NX.revCmp(a.rev, b.rev));
  const e = d.plan.find(x => sameRev(x.rev, o.rev)); e.status = o.status;
  const t = e.tid && p.tasks.find(x => x.id === e.tid);
  if (t) {
    const done = (t.rec || []).reduce((a, x) => a + (+x.v || 0), 0), q = +t.qty || 0, full = q > 0 ? q : 100;
    t.rec = t.rec || [];
    if (done < full) t.rec.push({ d: r.date, v: Math.round((full - done) * 1000) / 1000, dci: 1 });
    if (!t.as) t.as = r.date;
    t.af = r.date;
  }
  return '';
};
NX.dciUnissue = (p, d, k) => {
  const r = d.revs[k]; if (!r) return;
  d.revs.splice(k, 1);
  const e = (d.plan || []).find(x => sameRev(x.rev, r.rev)), t = e && e.tid && p.tasks.find(x => x.id === e.tid);
  if (t) { t.rec = (t.rec || []).filter(x => !x.dci); t.af = ''; if (!t.rec.length) t.as = ''; }
};
/* Build (or rebuild) the deliverables block in the Scheduler from the register.
   Tasks already made keep their id, progress and any links the planner added. */
NX.dciPlanSchedule = (p, o) => {
  o = o || {};
  const docs = (p.docs || []).filter(d => { NX.dciNorm(d); return d.plan.length && (!o.disc || d.disc === o.disc); });
  const T = p.tasks, isGen = t => t.dciRoot || t.dciDisc || t.dciDoc;
  // where the block goes: where it was, or after the Engineering section, or at the top
  let at = T.findIndex(t => t.dciRoot), lvl = 0;
  const oldById = new Map(T.filter(isGen).map(t => [t.id, t]));
  if (at >= 0) lvl = T[at].lvl | 0;
  else {
    const e = T.findIndex(t => (t.lvl | 0) === 0 && /^engineering/i.test(t.name));
    if (e >= 0) { let j = e + 1; while (j < T.length && (T[j].lvl | 0) > 0) j++; at = j; lvl = 1; } else at = 0;
  }
  const before = T.slice(0, at).filter(t => !isGen(t)), after = T.slice(at).filter(t => !isGen(t));
  const used = new Set([...before, ...after].map(t => t.code).filter(Boolean));
  let n = 1000; const code = pre => { let c; do { c = pre + n; n += 10; } while (used.has(c)); used.add(c); return c; };
  const sumCode = c => { let x = c, k = 1; while (used.has(x)) x = c + '-' + (++k); used.add(x); return x; };
  const block = [], st = { added: 0, kept: 0, removed: 0, docs: docs.length };
  const keepIds = new Set();
  const root = [...oldById.values()].find(t => t.dciRoot) || NX.newTask({ name: 'Document deliverables (DCI)', dciRoot: true });
  Object.assign(root, { lvl, type: 'task', dciRoot: true }); root.code = sumCode(root.code || 'DCI');
  block.push(root); keepIds.add(root.id);
  const discs = [...new Set(docs.map(d => d.disc || 'Other'))];
  const newLinks = [];
  for (const [di, disc] of discs.entries()) {
    const ds0 = [...oldById.values()].find(t => t.dciDisc === disc) || NX.newTask({ name: disc + ' deliverables', dciDisc: disc });
    Object.assign(ds0, { lvl: lvl + 1, type: 'task' }); ds0.code = sumCode(ds0.code || 'DCI.' + (di + 1));
    block.push(ds0); keepIds.add(ds0.id);
    for (const d of docs.filter(x => (x.disc || 'Other') === disc)) {
      let prev = null;
      d.plan.forEach((e, k) => {
        let t = e.tid && oldById.get(e.tid);
        const issued = d.revs.find(r => sameRev(r.rev, e.rev));
        const dur = Math.max(1, Math.round(+(k === 0 ? d.prep : d.rv) || 1));
        if (!t) { t = NX.newTask({ code: code('DOC'), dur }); st.added++; } else { st.kept++; if (!t.code || used.has(t.code)) t.code = code('DOC'); else used.add(t.code); }
        Object.assign(t, { lvl: lvl + 2, type: 'task', dur, dciDoc: d.id, dciRev: e.rev, name: `${d.no} Rev ${e.rev} ${e.status}: ${k === 0 ? 'prepare and issue' : 'review comments and reissue'}` });
        if (k === 0 && e.pd && !t.cstr && !issued) { if (dn(e.pd) != null) { t.cstr = 'FNET'; t.cdate = e.pd; } }
        if (issued && !t.af) { const q = +t.qty || 0; t.rec = [{ d: issued.date || today(), v: q > 0 ? q : 100, dci: 1 }]; t.as = t.as || issued.date; t.af = issued.date; }
        e.tid = t.id; keepIds.add(t.id); block.push(t);
        if (prev) newLinks.push({ p: prev.id, s: t.id, type: 'FS', lag: 0, dci: 1 });
        prev = t;
      });
      const need = d.act && T.find(x => x.id === d.act && !isGen(x));
      const fin = [...d.plan].reverse().find(e => /^(IFC|AFC|AFD|A\d)$/.test(e.status)) || d.plan[d.plan.length - 1];
      if (need && fin && fin.tid) newLinks.push({ p: fin.tid, s: need.id, type: 'FS', lag: 0, dci: 1 });
    }
  }
  st.removed = [...oldById.keys()].filter(id => !keepIds.has(id)).length;
  if (o.dry) return st;
  p.tasks = [...before, ...block, ...after];
  const ids = new Set(p.tasks.map(t => t.id));
  p.links = (p.links || []).filter(l => !l.dci && ids.has(l.p) && ids.has(l.s)).concat(newLinks);
  for (const d of p.docs || []) for (const e of d.plan || []) if (e.tid && !ids.has(e.tid)) delete e.tid;
  return st;
};
/* Register upload: one row per document; matched by number. Revisions and files are never touched. */
/* With automatic numbering on, the template has a column per free number field and a blank Document no. is numbered on import. */
NX.dciTemplateRows = p => {
  const iso = NX.isoOn(p), cf = NX.isoCfg(p), fr = iso ? NX.numFree(cf) : [], ex = (no, vl) => [no, ...vl];
  const H = [...ex('Document no.', fr.map(k => NX.numName(cf, k))), 'Title', 'Discipline', 'Type', 'Originator', 'Revision plan', 'Prep days', 'Review days', 'Planned first issue', 'Needed by activity', 'Remarks'];
  const vl = no => { const f = String(no).split('-'); return NX.isoCheck(p, no) ? fr.map(() => '') : fr.map(k => f[cf.seg.indexOf(k)]); };
  return [H, ...((p.docs || []).length ? p.docs.map(d => { NX.dciNorm(d); const t = p.tasks.find(x => x.id === d.act); return [...ex(d.no, iso ? vl(d.no) : []), d.title, d.disc, d.type, d.orig, NX.dciPlanText(d), d.prep, d.rv, (d.plan[0] || {}).pd || '', t ? t.code : '', d.remarks || '']; })
    : [[...ex(iso ? '' : 'PRJ-PIP-ISO-2001', fr.map(k => cf[k].some(x => x[0] === 'ZZ') ? 'ZZ' : (cf[k][0] || [''])[0])), 'Piping isometrics, area 200', 'Piping', 'Drawing', 'In-house engineering', 'A IFR → B IFA → 0 IFC', 15, 10, '', '', '']])];
};
NX.dciFromTable = (p, rows) => {
  const H = (rows[0] || []).map(h => String(h).toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...keys) => H.findIndex(h => keys.some(k => h === k || h.startsWith(k)));
  const c = { no: col('documentno', 'docno', 'documentnumber', 'number', 'no'), title: col('title', 'description'), disc: col('discipline'), type: col('type', 'documenttype'),
    orig: col('originator', 'origin', 'by'), plan: col('revisionplan', 'plan', 'revisions'), prep: col('prepdays', 'prep', 'preparation'), rv: col('reviewdays', 'review'),
    pd: col('plannedfirstissue', 'planned', 'firstissue', 'date'), act: col('neededbyactivity', 'neededby', 'activity', 'linkedactivity'), rm: col('remarks', 'notes', 'comment') };
  const iso = NX.isoOn(p), cfg = iso ? NX.isoCfg(p) : null, auto = [];
  const fcol = iso ? NX.numFree(cfg).map(k => [k, col(NX.numName(cfg, k).toLowerCase().replace(/[^a-z]/g, ''), ...(k === 'vol' ? ['volume', 'system'] : k === 'lvl' ? ['level', 'location'] : [])), NX.numName(cfg, k)]) : [];
  const known = (L, v) => L.find(x => x.toLowerCase() === v.toLowerCase()) || v;
  const out = { add: [], upd: [], warn: [], same: 0 };
  if (c.no < 0 && !(iso && c.title >= 0)) { out.warn.push('No "Document no." column found'); return out; }
  const seen = new Set();
  rows.slice(1).forEach((r, k) => {
    const g = i => i < 0 ? '' : String(r[i] ?? '').trim();
    let no = g(c.no);
    if (!no) {
      if (!g(c.title)) return;
      if (!iso) { out.warn.push(`Row ${k + 2}: "${g(c.title)}" has no document number. Turn on automatic numbering to number it.`); return; }
      const f = NX.isoFields(p, { orig: g(c.orig) ? known(NX.DCI_ORIG, g(c.orig)) : 'In-house engineering', type: g(c.type) ? known(NX.DCI_TYPES, g(c.type)) : 'Document', disc: g(c.disc) ? known(NX.DCI_DISC, g(c.disc)) : 'Other' });
      for (const [key, ci, n] of fcol) { const v = g(ci).toUpperCase(); if (!v) continue; if (cfg[key].some(x => x[0] === v)) f[key] = v; else out.warn.push(`Row ${k + 2}: ${n} "${g(ci)}" is not in the code list; ${f[key]} used`); }
      no = NX.isoNext(p, f, auto); auto.push(no);
    }
    if (seen.has(no.toLowerCase())) { out.warn.push(`Row ${k + 2}: ${no} appears twice; the first row is used`); return; } seen.add(no.toLowerCase());
    const o = { no };
    if (g(c.title)) o.title = g(c.title);
    if (g(c.disc)) o.disc = known(NX.DCI_DISC, g(c.disc));
    if (g(c.type)) o.type = known(NX.DCI_TYPES, g(c.type));
    if (g(c.orig)) o.orig = known(NX.DCI_ORIG, g(c.orig));
    if (auto.includes(no)) o.auto = 1;
    if (g(c.plan)) { const pl = NX.dciParsePlan(g(c.plan)); if (pl) o.plan = pl; else out.warn.push(`Row ${k + 2}: revision plan "${g(c.plan)}" not understood; write it like "A IFR, B IFA, 0 IFC"`); }
    if (g(c.prep) !== '' && !isNaN(+g(c.prep))) o.prep = Math.max(1, Math.round(+g(c.prep)));
    if (g(c.rv) !== '' && !isNaN(+g(c.rv))) o.rv = Math.max(1, Math.round(+g(c.rv)));
    if (g(c.pd)) { const v = NX.anyDate(g(c.pd)); if (v) o.pd = v; else out.warn.push(`Row ${k + 2}: date "${g(c.pd)}" not understood`); }
    if (g(c.act)) { const t = p.tasks.find(x => x.code.toLowerCase() === g(c.act).toLowerCase()); if (t) o.act = t.id; else out.warn.push(`Row ${k + 2}: activity ${g(c.act)} is not in the schedule`); }
    if (c.rm >= 0) o.remarks = g(c.rm);
    const d = (p.docs || []).find(x => x.no.toLowerCase() === no.toLowerCase());
    if (iso && !o.auto) { const why = NX.isoCheck(p, no); if (why) out.warn.push(`Row ${k + 2}: ${no} does not follow the numbering format. ${why}`); }
    if (!d) { if (!o.title) { out.warn.push(`Row ${k + 2}: ${no} has no title and was skipped`); return; } out.add.push(o); }
    else {
      NX.dciNorm(d);
      const ch = Object.keys(o).filter(f => f !== 'no' && f !== 'auto' && (f === 'plan' ? NX.dciPlanText({ plan: o.plan }) !== NX.dciPlanText(d) : f === 'pd' ? o.pd !== ((d.plan[0] || {}).pd || '') : String(o[f]) !== String(d[f] ?? '')));
      if (ch.length) out.upd.push({ d, o, ch }); else out.same++;
    }
  });
  return out;
};
NX.dciApplyTable = (p, res) => {
  for (const o of res.add) {
    const [a, b] = NX.dciDur(o.type || 'Document');
    const d = NX.addDoc(p, { ...o, disc: o.disc || 'Other', type: o.type || 'Document' }); delete d.auto;
    Object.assign(d, { orig: o.orig || 'In-house engineering', prep: o.prep ?? a, rv: o.rv ?? b, plan: (o.plan || NX.DCI_PLANS[0][2].map(([rev, status]) => ({ rev, status, pd: '' }))) });
    if (o.pd && d.plan[0]) d.plan[0].pd = o.pd;
  }
  for (const { o } of res.upd) {
    const d = p.docs.find(x => x.no.toLowerCase() === o.no.toLowerCase()); if (!d) continue;
    for (const f of ['title', 'disc', 'type', 'orig', 'prep', 'rv', 'act', 'remarks']) if (o[f] !== undefined) d[f] = o[f];
    if (o.plan) NX.dciSetPlan(d, o.plan);
    if (o.pd && d.plan[0] && !d.revs.length) d.plan[0].pd = o.pd;
  }
};

/* Revision order: letters (A, B, ... AA) come before numbers (0, 1, 2); returns <0, 0, >0. */
NX.revCmp = (a, b) => {
  const k = r => { r = String(r ?? '').trim().toUpperCase(); if (/^\d+$/.test(r)) return [2, +r, '']; if (/^[A-Z]+$/.test(r)) return [1, r.length, r]; const m = r.match(/^([A-Z]*)(\d+)$/); return m ? [0, (m[1] === 'P' ? 0 : m[1] === 'C' ? 2 : 1) * 1e6 + +m[2], m[1]] : [0, 0, r]; };
  const x = k(a), y = k(b);
  return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2]);
};

/* Material control index (MCI): MTO lines, MTO revisions, purchase orders, receipts and issues. */
NX.MCI_DISC = ['Piping', 'Structural', 'Mechanical', 'Electrical', 'Instrumentation', 'Civil', 'Insulation and painting', 'Consumables', 'Other'];
NX.MCI_ALLOW = { Piping: 3, Structural: 2, Mechanical: 0, Electrical: 5, Instrumentation: 2, Civil: 5, 'Insulation and painting': 5, Consumables: 10, Other: 0 };
NX.MCI_MS = [['placed', 'PO placed'], ['vdr', 'Vendor drawings approved'], ['fat', 'Inspection / FAT'], ['rfs', 'Ready ex-works'], ['ship', 'Shipped'], ['dlv', 'Delivered to site']];
NX.MCI_REASONS = ['Base MTO', 'Design development', 'Document revision', 'Top-up', 'Client change', 'Field change', 'Correction', 'Other'];
NX.mci = p => {
  const m = p.mci = p.mci || {};
  m.items = m.items || []; m.pos = m.pos || []; m.revs = m.revs || []; m.issues = m.issues || [];
  if (m.buffer == null) m.buffer = 14;
  m.allow = Object.assign({}, NX.MCI_ALLOW, m.allow || {});
  m.seq = m.seq || 0;
  return m;
};
NX.mtId = n => 'MT-' + String(n).padStart(4, '0');
const isCount = u => /^(ea|each|no|nos|nr|pcs?|pc|set|sets|unit|units|lot|lots)$/i.test(String(u || '').trim());
const r2 = v => Math.round((+v || 0) * 100) / 100;
NX.mciKey = o => String(o.code || [o.desc, o.size, o.spec].filter(Boolean).join(' ')).trim().toLowerCase();
NX.addMaterial = (p, o, rev) => {
  const m = NX.mci(p); m.seq++;
  const x = { id: NX.mtId(m.seq), code: String(o.code || '').trim(), desc: String(o.desc || '').trim(), size: o.size || '', spec: o.spec || '', unit: o.unit || '', disc: o.disc || 'Other', area: o.area || '', act: o.act || '', qty: r2(o.qty), allow: o.allow === '' || o.allow == null ? null : +o.allow, gone: false,
    hist: [{ rev: rev || 'Manual', d: o.d || today(), qty: r2(o.qty) }] };
  m.items.push(x); return x;
};
const dlvOf = po => { const d = (po.ms || {}).dlv || {}; return d.a || d.f || d.p || ''; };
NX.poDelivery = dlvOf;
/* Everything the tab shows, worked out from the stored data. S (a schedule) is optional. */
NX.mciCalc = (p, S) => {
  const m = NX.mci(p), st = dn(p.status) ?? dn(today());
  const TI = new Map(p.tasks.map((t, i) => [t.id, i]));
  const L = new Map(); // item id -> po lines
  for (const po of m.pos) for (const ln of po.lines || []) {
    if (!ln.item || (ln.kind && ln.kind !== 'Material')) continue;
    const got = (po.rcv || []).filter(r => r.line === ln.id).reduce((a, r) => a + (+r.qty || 0), 0);
    const last = (po.rcv || []).filter(r => r.line === ln.id).reduce((a, r) => Math.max(a, dn(r.d) ?? -1e9), -1e9);
    if (!L.has(ln.item)) L.set(ln.item, []);
    L.get(ln.item).push({ po, ln, got, last: last > -1e9 ? last : null });
  }
  const iss = new Map(); for (const x of m.issues) iss.set(x.item, (iss.get(x.item) || 0) + (+x.qty || 0));
  const items = m.items.map(it => {
    const mto = it.gone ? 0 : +it.qty || 0;
    const allow = it.allow == null || it.allow === '' ? (+m.allow[it.disc] || 0) : +it.allow;
    const raw = mto * (1 + allow / 100), req = Math.max(0, isCount(it.unit) ? Math.ceil(raw - 1e-9) : r2(raw)) || 0;
    const pl = L.get(it.id) || [];
    const ord = r2(pl.reduce((a, x) => a + (+x.ln.qty || 0), 0)), rcv = r2(pl.reduce((a, x) => a + x.got, 0)), issued = r2(iss.get(it.id) || 0);
    const toOrder = r2(req - ord);
    const out = pl.filter(x => x.got + 1e-9 < (+x.ln.qty || 0));
    let fc = null;
    if (out.length) fc = Math.max(...out.map(x => dn(dlvOf(x.po)) ?? -1e9)); else if (pl.length) fc = Math.max(...pl.map(x => x.last ?? dn(dlvOf(x.po)) ?? -1e9));
    if (fc != null && fc < -1e8) fc = null;
    const ti = TI.has(it.act) ? TI.get(it.act) : null;
    const need = S && ti != null && !S.r[ti].sum ? S.es(ti) : null;
    const ros = need != null ? need - (+m.buffer || 0) : null;
    const pending = req > rcv + 1e-9;
    const late = pending && ros != null && (out.length ? fc != null && fc > ros : ord + 1e-9 < req && st > ros);
    const fl = ros != null && fc != null ? ros - fc : null;
    let status;
    if (it.gone) status = ord > 0 ? 'Surplus' : 'Removed';
    else if (ord <= 0) status = 'Not ordered';
    else if (rcv >= req - 1e-9 && rcv > 0) status = 'Delivered';
    else if (rcv > 0) status = 'Part delivered';
    else if (ord + 1e-9 < req) status = 'Part ordered';
    else status = 'Ordered';
    const flag = it.gone ? (ord > 0 ? 'surplus' : '') : toOrder > 1e-9 ? 'order' : toOrder < -1e-9 ? 'surplus' : '';
    return { it, mto, allow, req, ord, rcv, issued, stock: r2(rcv - issued), toOrder, fc, ros, need, ti, late, fl, status, flag, pos: pl.map(x => x.po.no) };
  });
  const byId = new Map(items.map(x => [x.it.id, x]));
  const pos = m.pos.map(po => {
    const lines = (po.lines || []).map(ln => { const got = (po.rcv || []).filter(r => r.line === ln.id).reduce((a, r) => a + (+r.qty || 0), 0); return { ln, got, x: ln.item && (!ln.kind || ln.kind === 'Material') ? byId.get(ln.item) : undefined, spare: !!ln.kind && ln.kind !== 'Material' }; });
    const q = lines.reduce((a, l) => a + (+l.ln.qty || 0), 0), g = lines.reduce((a, l) => a + Math.min(l.got, +l.ln.qty || 0), 0);
    const value = r2(lines.reduce((a, l) => a + (+l.ln.qty || 0) * (+l.ln.rate || 0), 0));
    const roses = lines.map(l => l.x && l.x.ros).filter(v => v != null), ros = roses.length ? Math.min(...roses) : null;
    const next = NX.MCI_MS.find(([k]) => !((po.ms || {})[k] || {}).a);
    const d = dn(dlvOf(po)), done = q > 0 && g >= q - 1e-9, dl = (po.ms || {}).dlv || {}, cdd = dn(dl.p), eff = dn(dl.a || dl.f);
    return { po, lines, value, ros, dlv: d, done, rpct: q ? g / q : 0, next: next ? next[1] : 'Complete', fl: ros != null && d != null ? ros - d : null, late: !done && ros != null && d != null && d > ros, cdd, slip: cdd != null && eff != null ? eff - cdd : null, spares: lines.filter(l => l.spare).length };
  });
  return { m, items, pos, byId };
};
const msRows = po => NX.MCI_MS.map(([k, l]) => { const x = (po.ms || {})[k] || {}; return [l, x.p || '', x.f || '', x.a || '']; });
NX.mciRows = (p, S) => { const C = NX.mciCalc(p, S), T = p.tasks;
  return [['ID', 'Item code', 'Description', 'Size', 'Spec', 'Unit', 'Discipline', 'Area', 'Linked activity', 'MTO qty', 'Allowance %', 'Required', 'Ordered', 'To order (− = surplus)', 'Received', 'Issued', 'On site', 'Required on site', 'Forecast delivery', 'Float (days)', 'Status', 'POs'],
    ...C.items.map(x => { const t = x.ti != null ? T[x.ti] : null; return [x.it.id, x.it.code, x.it.desc, x.it.size, x.it.spec, x.it.unit, x.it.disc, x.it.area, t ? ((t.code ? t.code + ' ' : '') + t.name) : '', x.mto, x.allow, x.req, x.ord, x.toOrder, x.rcv, x.issued, x.stock, x.ros != null ? ds(x.ros) : '', x.fc != null ? ds(x.fc) : '', x.fl ?? '', x.status + (x.late ? ' (late)' : ''), x.pos.join(' ')]; })]; };
NX.PO_KINDS = ['Material', 'Commissioning spare', 'Operating spare', 'Capital spare', 'Special tool'];
NX.poKind = v => { v = String(v || '').toLowerCase(); if (!v || /mat/.test(v)) return 'Material'; if (/comm/.test(v)) return 'Commissioning spare'; if (/capit|insur/.test(v)) return 'Capital spare'; if (/tool/.test(v)) return 'Special tool'; if (/spare|oper|2.?y/.test(v)) return 'Operating spare'; return 'Material'; };
/* What a PO line is: its linked MTO material, or its own fields. */
NX.poLineInfo = (p, ln) => { const it = ln.item ? (NX.mci(p).items.find(o => o.id === ln.item) || null) : null; return { it, code: it ? it.code : ln.code || '', desc: it ? it.desc : ln.desc || '', size: it ? [it.size, it.spec].filter(Boolean).join(' · ') : ln.size || '', unit: it ? it.unit : ln.unit || '' }; };
NX.poRows = (p, S) => { const C = NX.mciCalc(p, S), c = o => o || {};
  return [['PO no.', 'Vendor', 'Vendor contact', 'Vendor email', 'Vendor phone', 'Expediting contact', 'Expediting email', 'Expediting phone', 'PO date', 'PO delivery date', 'Forecast delivery', 'Actual delivery', 'Line type', 'Item code', 'Description', 'Size / spec', 'Unit', 'Qty', 'Rate' + cur(p), 'Value' + cur(p), 'Received', 'In MTO'],
    ...C.pos.flatMap(P => { const po = P.po, d = c(c(po.ms).dlv), h = [po.no, po.supplier, c(po.vc).name || '', c(po.vc).email || '', c(po.vc).phone || '', c(po.xc).name || '', c(po.xc).email || '', c(po.xc).phone || '', po.date || '', d.p || '', d.f || '', d.a || ''];
      return P.lines.length ? P.lines.map(l => { const I = NX.poLineInfo(p, l.ln); return [...h, l.ln.kind || 'Material', I.code, I.desc, I.size, I.unit, l.ln.qty, l.ln.rate, r2(l.ln.qty * l.ln.rate), r2(l.got), I.it ? 'yes' : 'no']; }) : [[...h, '', '', '', '', '', '', '', '', '', '']]; })]; };
NX.poTemplateRows = () => [['PO no.', 'Vendor', 'Vendor contact', 'Vendor email', 'Vendor phone', 'Expediting contact', 'Expediting email', 'Expediting phone', 'PO date', 'PO delivery date', 'Forecast delivery', 'Actual delivery', 'Line type', 'Item code', 'Description', 'Size / spec', 'Unit', 'Qty', 'Rate'],
  ['PO-2001', 'Valve Works', 'A. Vendor', 'sales@example.com', '+00 000 0000', 'B. Expeditor', 'expediting@example.com', '+00 000 0001', '2026-10-01', '2027-01-15', '2027-01-20', '', 'Material', 'VLV-GATE-6-300', 'Gate valve, flanged RF', '6" Class 300', 'each', 32, 1450],
  ['PO-2001', 'Valve Works', '', '', '', '', '', '', '', '', '', '', 'Commissioning spare', 'SP-VLV-GSK-6', 'Gasket set for 6" gate valve', '6" Class 300', 'set', 4, 45],
  ['PO-2001', 'Valve Works', '', '', '', '', '', '', '', '', '', '', 'Operating spare', 'SP-VLV-SEAT-6', 'Seat and seal kit, 2-year operation', '6"', 'set', 6, 180]];
/* Dates as typed in spreadsheets: 2027-01-15, 15/01/2027 (day first unless that is impossible), 15 Jan 27, 15-Jan-2027, Excel serial numbers. */
NX.anyDate = v => {
  const s0 = String(v ?? '').trim(); if (!s0) return '';
  let m = s0.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); if (m) return ds(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY);
  m = s0.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) { let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000; let d = a, mo = b; if (b > 12 && a <= 12) { d = b; mo = a; } if (mo > 12) return ''; return ds(Date.UTC(y, mo - 1, d) / DAY); }
  m = s0.match(/^(\d{1,2})[\s-]+([A-Za-z]{3})[A-Za-z]*[\s-]+(\d{2,4})$/);
  if (m) { const mo = MON.findIndex(x => x.toLowerCase() === m[2].toLowerCase()); let y = +m[3]; if (y < 100) y += 2000; if (mo >= 0) return ds(Date.UTC(y, mo, +m[1]) / DAY); }
  if (/^\d{5}(\.\d+)?$/.test(s0)) return ds(Math.floor(+s0) - 25569);
  const t = Date.parse(s0); return Number.isFinite(t) ? ds(Math.floor(t / 864e5)) : '';
};
/* Read a PO table (one row per PO line) into purchase orders. */
NX.poFromTable = (rows) => {
  const F = [['vemail', /(vendor|supplier).*(mail)/i], ['vphone', /(vendor|supplier).*(phone|tel|mob)/i], ['vname', /(vendor|supplier).*(contact|person|name)/i],
    ['xemail', /exped.*mail/i], ['xphone', /exped.*(phone|tel|mob)/i], ['xname', /exped/i], ['fc', /forecast/i], ['ac', /actual/i], ['date', /po\s*date|order\s*date|date\s*of\s*(po|order)|issue\s*date/i],
    ['dd', /deliver|due\s*date/i], ['no', /^\s*p\.?\s*o\.?\s*(no\.?|number|#|ref\.?)?\s*$|purchase\s*order/i], ['supplier', /vendor|supplier/i], ['desc', /desc/i], ['unit', /^\s*(unit|uom|u\.o\.m\.?)\s*$/i],
    ['qty', /qty|quant/i], ['rate', /rate|price|unit\s*cost/i], ['kind', /type|spare|categ|class/i], ['code', /code|item\s*(no|number|#)|part|tag/i], ['size', /size|spec/i], ['note', /note|remark|comment/i]];
  let h = -1, map = null;
  for (let r = 0; r < Math.min(rows.length, 20) && h < 0; r++) {
    const mm = {}; (rows[r] || []).forEach((c, ci) => { const v = String(c || ''); if (!v.trim()) return; const f = F.find(([k, re]) => mm[k] == null && re.test(v)); if (f) mm[f[0]] = ci; });
    if (mm.no != null) { h = r; map = mm; }
  }
  if (h < 0) throw new Error('No header row with a PO number column was found. Use the PO template headings.');
  const pos = new Map(); let skipped = 0, last = null;
  for (const row of rows.slice(h + 1)) {
    const g = k => map[k] == null ? '' : String(row[map[k]] ?? '').trim();
    const no = g('no') || (last && !g('supplier') && (g('code') || g('desc')) ? last : '');
    if (!no) { if (row.some(c => String(c || '').trim())) skipped++; continue; }
    last = no;
    const P = pos.get(no.toLowerCase()) || { no, supplier: '', vc: {}, xc: {}, date: '', dd: '', fc: '', ac: '', lines: [] };
    const set = (o, k, v) => { if (v && !o[k]) o[k] = v; };
    set(P, 'supplier', g('supplier')); set(P.vc, 'name', g('vname')); set(P.vc, 'email', g('vemail')); set(P.vc, 'phone', g('vphone'));
    set(P.xc, 'name', g('xname')); set(P.xc, 'email', g('xemail')); set(P.xc, 'phone', g('xphone'));
    set(P, 'date', NX.anyDate(g('date'))); set(P, 'dd', NX.anyDate(g('dd'))); set(P, 'fc', NX.anyDate(g('fc'))); set(P, 'ac', NX.anyDate(g('ac')));
    const q = parseFloat(g('qty').replace(/[, ]/g, '')), rt = parseFloat(g('rate').replace(/[, ]/g, ''));
    if (g('code') || g('desc')) { if (!Number.isFinite(q)) skipped++; else P.lines.push({ code: g('code'), desc: g('desc'), size: g('size'), unit: g('unit'), qty: q, rate: Number.isFinite(rt) ? rt : 0, kind: NX.poKind(g('kind')), note: g('note') }); }
    pos.set(no.toLowerCase(), P);
  }
  return { pos: [...pos.values()], skipped };
};
const lineKey = (kind, code, desc) => (kind || 'Material') + '|' + String(code || desc || '').trim().toLowerCase();
/* What an upload would change, and applying it. Lines match on type + item code (or description). */
NX.poUpload = (p, parsed, apply) => {
  const m = NX.mci(p), byCode = new Map(m.items.filter(it => it.code).map(it => [it.code.toLowerCase(), it]));
  const st = { newPO: 0, updPO: 0, newL: 0, updL: 0, noMTO: 0, spares: 0, list: [] };
  for (const U of parsed.pos) {
    let po = m.pos.find(o => o.no.toLowerCase() === U.no.toLowerCase());
    const isNew = !po; if (isNew) { st.newPO++; po = { id: 'po-' + NX.uid(), no: U.no, supplier: '', date: '', vc: {}, xc: {}, lines: [], ms: {}, rcv: [], notes: '' }; } else st.updPO++;
    const tgt = apply ? po : JSON.parse(JSON.stringify(po));
    if (U.supplier) tgt.supplier = U.supplier; if (U.date) tgt.date = U.date;
    tgt.vc = Object.assign({}, tgt.vc, ...Object.entries(U.vc).filter(([, v]) => v).map(([k, v]) => ({ [k]: v })));
    tgt.xc = Object.assign({}, tgt.xc, ...Object.entries(U.xc).filter(([, v]) => v).map(([k, v]) => ({ [k]: v })));
    tgt.ms = tgt.ms || {}; const dl = tgt.ms.dlv = Object.assign({ p: '', f: '', a: '' }, tgt.ms.dlv);
    if (U.dd) dl.p = U.dd; if (U.fc) dl.f = U.fc; if (U.ac) dl.a = U.ac;
    if (U.date) { tgt.ms.placed = Object.assign({ p: '', f: '', a: '' }, tgt.ms.placed); if (!tgt.ms.placed.a) tgt.ms.placed.a = U.date; }
    let nl = 0, ul = 0;
    for (const L of U.lines) {
      const it = L.kind === 'Material' && L.code ? byCode.get(L.code.toLowerCase()) : null;
      if (L.kind !== 'Material') st.spares++; else if (!it) st.noMTO++;
      const k = lineKey(L.kind, it ? it.code : L.code, L.desc);
      const ex = tgt.lines.find(ln => lineKey(ln.kind, NX.poLineInfo(p, ln).code, NX.poLineInfo(p, ln).desc) === k);
      if (ex) { ex.qty = L.qty; if (L.rate) ex.rate = L.rate; if (!ex.item) Object.assign(ex, { code: L.code || ex.code, desc: L.desc || ex.desc, size: L.size || ex.size, unit: L.unit || ex.unit }); if (L.note) ex.note = L.note; ul++; }
      else { tgt.lines.push({ id: 'pl-' + NX.uid(), kind: L.kind, item: it ? it.id : '', code: L.code, desc: L.desc, size: L.size, unit: L.unit, qty: L.qty, rate: L.rate, note: L.note }); nl++; }
    }
    st.newL += nl; st.updL += ul; st.list.push({ no: U.no, supplier: tgt.supplier, isNew, nl, ul, n: U.lines.length, dd: dl.p, fc: dl.f, ac: dl.a });
    if (apply && isNew) m.pos.push(po);
  }
  return st;
};

NX.mtoTemplateRows = () => [['Item code', 'Description', 'Size', 'Spec', 'Unit', 'Quantity', 'Discipline', 'Area', 'Activity code'],
  ['PIP-CS-8-STD', 'Pipe, carbon steel seamless', '8"', 'A106 Gr.B STD', 'm', 240, 'Piping', 'Area 100', 'PP1000'],
  ['VLV-GATE-6-300', 'Gate valve, flanged RF', '6"', 'Class 300', 'each', 32, 'Piping', 'Area 100', 'PP1020']];
/* Read an MTO table (rows of cells) into material lines. */
NX.mtoFromTable = (rows, p) => {
  const F = [['act', /activ|task|schedule/i], ['qty', /qty|quant/i], ['desc', /desc/i], ['unit', /^\s*(unit|uom|u\.o\.m\.?|units)\s*$/i], ['allow', /allow|surplus|wast/i], ['code', /code|ident|item\s*(no|number|#)|^\s*item\s*$|tag|part/i], ['size', /size|dia|nps|dn\b/i], ['disc', /disc/i], ['area', /area|wbs|zone|locat|system/i], ['spec', /spec|materi|class|grade|rating|sched/i]];
  let h = -1, map = null;
  for (let r = 0; r < Math.min(rows.length, 20) && h < 0; r++) {
    const mm = {}; (rows[r] || []).forEach((c, ci) => { const v = String(c || ''); if (!v.trim()) return; const f = F.find(([k, re]) => mm[k] == null && re.test(v)); if (f) mm[f[0]] = ci; });
    if (mm.qty != null && (mm.code != null || mm.desc != null)) { h = r; map = mm; }
  }
  if (h < 0) throw new Error('No header row found. The MTO needs at least a Quantity column and an Item code or Description column.');
  const TK = new Map(); for (const t of p.tasks) { if (t.code) TK.set(t.code.trim().toLowerCase(), t.id); TK.set(t.name.trim().toLowerCase(), t.id); }
  const out = new Map(); let skipped = 0;
  for (const row of rows.slice(h + 1)) {
    const g = k => map[k] == null ? '' : String(row[map[k]] ?? '').trim();
    const o = { code: g('code'), desc: g('desc'), size: g('size'), spec: g('spec'), unit: g('unit'), disc: g('disc'), area: g('area'), allow: g('allow') };
    if (!o.code && !o.desc) continue;
    const q = parseFloat(g('qty').replace(/[, ]/g, ''));
    if (!Number.isFinite(q)) { skipped++; continue; }
    o.qty = q; const a = g('act').toLowerCase(); o.act = a ? (TK.get(a) || '') : null; if (a && !o.act) o.actMiss = g('act');
    o.allow = o.allow === '' ? null : parseFloat(o.allow);
    if (o.disc) { const d = NX.MCI_DISC.find(x => x.toLowerCase() === o.disc.toLowerCase()); if (d) o.disc = d; }
    const k = NX.mciKey(o);
    if (out.has(k)) out.get(k).qty += q; else out.set(k, o);
  }
  return { lines: [...out.values()], skipped, cols: Object.keys(map) };
};
/* MTO quantities by source. Each item keeps what each source contributed:
   ''         the whole-project MTO (complete or partial uploads),
   'doc:<id>' the MTO of a DCI document (a newer revision of the document replaces its earlier lines),
   'src:<name>' an area, batch or top-up (a new name adds; the same name again replaces that batch's lines).
   The item quantity is the sum of its sources. */
NX.mtoSrcKey = meta => meta && meta.doc ? 'doc:' + meta.doc : meta && meta.src && String(meta.src).trim() ? 'src:' + String(meta.src).trim().toLowerCase() : '';
NX.mtoSrc = it => {
  if (!it.src) { const h = (it.hist || [])[(it.hist || []).length - 1] || {}; it.src = it.gone || !(+it.qty > 0) ? {} : { '': { q: r2(it.qty), name: 'Project MTO', rev: h.rev || '', d: h.d || '' } }; }
  return it.src;
};
/* A typed quantity: the difference from the other sources is kept as a manual adjustment. */
NX.mtoManual = (it, q) => { const S = NX.mtoSrc(it); delete S['src:manual']; const rest = Object.values(S).reduce((a, x) => a + (+x.q || 0), 0), dq = r2(q - rest); if (dq) S['src:manual'] = { q: dq, name: 'Manual adjustment', srev: '', rev: 'Manual edit', d: today() }; };
const srcSum = S => r2(Object.values(S).reduce((a, x) => a + (+x.q || 0), 0));
NX.mtoSrcText = S => Object.values(S).map(x => `${x.name}${x.srev ? ' Rev ' + x.srev : ''}: ${r2(x.q)}`).join(' · ');
/* A fingerprint of the lines (item and quantity), to catch the same MTO uploaded twice. */
NX.mtoFp = lines => { const t = lines.map(o => NX.mciKey(o) + '=' + r2(o.qty)).sort().join('|'); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + lines.length; };
/* Why this upload would count something twice, or '' if it is fine. */
NX.mtoDupCheck = (p, lines, meta) => {
  const m = NX.mci(p), fp = NX.mtoFp(lines), k = NX.mtoSrcKey(meta);
  const same = m.revs.find(r => r.fp && r.fp === fp);
  if (same) return `These are exactly the same lines and quantities as MTO revision ${same.rev}${same.sname ? ' (' + same.sname + (same.srev ? ' Rev ' + same.srev : '') + ')' : ''}, uploaded ${same.d}. Nothing was added.`;
  if (k && k.startsWith('doc:')) {
    const prev = m.revs.filter(r => r.sk === k);
    const dup = prev.find(r => sameRev(r.srev, meta.srev));
    if (dup) return `The MTO of ${dup.sname} Rev ${dup.srev} is already in, as MTO revision ${dup.rev}. Upload the next revision of the document instead.`;
    const last = prev[prev.length - 1];
    if (last && meta.srev && NX.revCmp(meta.srev, last.srev) < 0) return `${last.sname} Rev ${last.srev} is already in. Rev ${meta.srev} is earlier and cannot replace it.`;
  }
  return '';
};
NX.mtoDiff = (p, lines, full, meta) => {
  meta = meta || {};
  const m = NX.mci(p), k = NX.mtoSrcKey(meta), have = new Map(m.items.map(it => [NX.mciKey(it), it])), seen = new Set();
  const d = { add: [], up: [], down: [], same: [], back: [], gone: [], key: k, replaced: 0 };
  const rec = q => ({ q: r2(q), name: k ? meta.sname || meta.src || 'Batch' : 'Project MTO', srev: meta.srev || '', rev: meta.rev || '', d: meta.d || today() });
  for (const o of lines) {
    const key = NX.mciKey(o), it = have.get(key); seen.add(key);
    if (!it) { d.add.push({ o, to: r2(o.qty), next: { [k]: rec(o.qty) } }); continue; }
    const cur = { ...NX.mtoSrc(it) }, from = it.gone ? 0 : srcSum(cur), next = { ...cur };
    if (k && cur[k]) d.replaced++;
    if (!k && full) { for (const x in next) delete next[x]; }
    if (k && meta.sup) delete next[''];
    next[k] = rec(o.qty);
    const to = srcSum(next), e = { it, o, from, to, next };
    if (it.gone) d.back.push(e); else if (to > from) d.up.push(e); else if (to < from) d.down.push(e); else d.same.push(e);
  }
  for (const it of m.items) {
    if (it.gone || seen.has(NX.mciKey(it))) continue;
    const cur = NX.mtoSrc(it);
    let next = null;
    if (!k && full) next = {};
    else if (k && cur[k]) { next = { ...cur }; delete next[k]; d.replaced++; }
    if (!next) continue;
    const from = srcSum(cur), to = srcSum(next), e = { it, o: null, from, to, next };
    if (to <= 0) d.gone.push(e); else if (to < from) d.down.push(e);
  }
  return d;
};
NX.mtoApply = (p, lines, full, meta) => {
  const m = NX.mci(p), d = NX.mtoDiff(p, lines, full, meta), rev = meta.rev, when = meta.d || today();
  const upd = (it, o) => { if (!o) return; for (const k of ['desc', 'size', 'spec', 'unit', 'disc', 'area']) if (o[k]) it[k] = o[k]; if (o.act) it.act = o.act; if (o.allow != null && Number.isFinite(o.allow)) it.allow = o.allow; if (o.code && !it.code) it.code = o.code; };
  for (const { o, next } of d.add) { const it = NX.addMaterial(p, { ...o, disc: o.disc || 'Other', act: o.act || '', d: when }, rev); it.src = next; }
  for (const { it, o, to, next } of [...d.up, ...d.down, ...d.back]) { upd(it, o); it.src = next; it.qty = to; it.gone = false; it.hist.push({ rev, d: when, qty: it.qty }); }
  for (const { it, o, next } of d.same) { upd(it, o); it.src = next; }
  for (const { it, next } of d.gone) { it.src = next; it.gone = true; it.hist.push({ rev, d: when, qty: 0 }); }
  m.revs.push({ id: 'mto-' + NX.uid(), rev, d: when, reason: meta.reason || '', note: meta.note || '', full: !!full && !d.key, n: lines.length, add: d.add.length + d.back.length, up: d.up.length, down: d.down.length, gone: d.gone.length, file: meta.file || null,
    sk: d.key, sname: d.key ? meta.sname || meta.src || '' : '', srev: meta.srev || '', doc: meta.doc || '', sup: !!meta.sup, fp: NX.mtoFp(lines) });
  return d;
};
NX.mciBase = p => { const m = NX.mci(p); const last = m.revs[m.revs.length - 1]; m.base = { rev: last ? last.rev : 'current', d: today(), q: Object.fromEntries(m.items.filter(it => !it.gone).map(it => [it.id, it.qty])) }; };
/* Activities whose MTO quantity differs from the activity quantity (same unit only). */
NX.mtoQtyByAct = p => {
  const m = NX.mci(p), out = [];
  p.tasks.forEach((t, i) => {
    const its = m.items.filter(it => it.act === t.id && !it.gone); if (!its.length) return;
    const units = [...new Set(its.map(it => String(it.unit || '').trim().toLowerCase()))];
    const u = String(t.unit || '').trim().toLowerCase() || (units.length === 1 ? units[0] : '');
    if (!u) return;
    const g = its.filter(it => String(it.unit || '').trim().toLowerCase() === u);
    if (!g.length) return;
    const q = r2(g.reduce((a, it) => a + (+it.qty || 0), 0));
    if (Math.abs(q - (+t.qty || 0)) > 1e-6) out.push({ i, t, unit: t.unit || g[0].unit, cur: +t.qty || 0, mto: q, n: g.length, other: its.length - g.length });
  });
  return out;
};
/* Activities that start before their materials are forecast to arrive. */
NX.mtoLateActs = (p, S) => {
  const C = NX.mciCalc(p, S), by = new Map();
  for (const x of C.items) if (x.ti != null && x.need != null && x.fc != null && x.req > x.rcv + 1e-9 && x.fc >= x.need) { const b = by.get(x.ti) || { i: x.ti, t: p.tasks[x.ti], fc: -1e9, items: [] }; b.fc = Math.max(b.fc, x.fc); b.items.push(x); by.set(x.ti, b); }
  return [...by.values()].map(b => ({ ...b, es: S.es(b.i) })).sort((a, b) => a.es - b.es);
};

/* Material identification (MID): tags on received material, the MTO by drawing, and issues to site. */
const C39 = {"0":"101000111011101","1":"111010001010111","2":"101110001010111","3":"111011100010101","4":"101000111010111","5":"111010001110101","6":"101110001110101","7":"101000101110111","8":"111010001011101","9":"101110001011101","A":"111010100010111","B":"101110100010111","C":"111011101000101","D":"101011100010111","E":"111010111000101","F":"101110111000101","G":"101010001110111","H":"111010100011101","I":"101110100011101","J":"101011100011101","K":"111010101000111","L":"101110101000111","M":"111011101010001","N":"101011101000111","O":"111010111010001","P":"101110111010001","Q":"101010111000111","R":"111010101110001","S":"101110101110001","T":"101011101110001","U":"111000101010111","V":"100011101010111","W":"111000111010101","X":"100010111010111","Y":"111000101110101","Z":"100011101110101","-":"100010101110111",".":"111000101011101"," ":"100011101011101"}, C39E = '100010111011101';
/* Code 39 bar pattern ('1' = bar module) for a tag number, or null if it has characters Code 39 cannot carry. */
NX.code39 = t => { t = String(t || '').toUpperCase(); if (![...t].every(c => C39[c])) return null; return C39E + '0' + [...t].map(c => C39[c]).join('0') + '0' + C39E; };
NX.tagId = n => 'MID-' + String(n).padStart(5, '0');
NX.midData = p => { const m = NX.mci(p); m.tags = m.tags || []; m.dwgs = m.dwgs || []; m.tagSeq = m.tagSeq || 0; return m; };
NX.addTags = (p, o, n, d) => {
  const m = NX.midData(p), out = [];
  for (let k = 0; k < n; k++) { m.tagSeq++; const t = { id: NX.tagId(m.tagSeq), po: o.po, line: o.line, item: o.item || '', qty: r2(o.qty), heat: o.heat || '', cert: o.cert || '', loc: o.loc || '', d: d || today(), note: o.note || '' }; m.tags.push(t); out.push(t); }
  return out;
};
NX.midCalc = (p, S) => {
  const m = NX.midData(p), C = NX.mciCalc(p, S);
  const POs = new Map(m.pos.map(po => [po.id, po]));
  const tIss = new Map(), dIss = new Map(), tDw = new Map();
  for (const x of m.issues) {
    if (x.tag) { tIss.set(x.tag, (tIss.get(x.tag) || 0) + (+x.qty || 0)); if (x.dwg) { if (!tDw.has(x.tag)) tDw.set(x.tag, new Set()); tDw.get(x.tag).add(x.dwg); } }
    if (x.dwg) { const k = x.dwg + '|' + x.item; dIss.set(k, (dIss.get(k) || 0) + (+x.qty || 0)); }
  }
  const tags = m.tags.map(t => {
    const po = POs.get(t.po), ln = po ? (po.lines || []).find(l => l.id === t.line) : null, I = ln ? NX.poLineInfo(p, ln) : { code: '', desc: '(PO line deleted)', size: '', unit: '', it: null };
    const iss = r2(tIss.get(t.id) || 0), bal = r2(t.qty - iss);
    return { t, po, ln, I, iss, bal, status: bal <= 1e-9 ? 'Issued' : iss > 0 ? 'Part issued' : 'In store', dw: [...(tDw.get(t.id) || [])] };
  });
  const byTag = new Map(tags.map(x => [x.t.id, x]));
  const pend = [];
  for (const po of m.pos) for (const ln of po.lines || []) {
    const rc = (po.rcv || []).filter(r => r.line === ln.id), got = r2(rc.reduce((a, r) => a + (+r.qty || 0), 0)); if (!(got > 0)) continue;
    const tagged = r2(m.tags.filter(t => t.line === ln.id).reduce((a, t) => a + (+t.qty || 0), 0));
    pend.push({ po, ln, I: NX.poLineInfo(p, ln), got, tagged, to: r2(got - tagged), last: rc.reduce((a, r) => r.d > a ? r.d : a, '') });
  }
  const avail = new Map(); for (const x of tags) if (x.t.item && x.bal > 0) avail.set(x.t.item, r2((avail.get(x.t.item) || 0) + x.bal));
  const docs = new Map((p.docs || []).map(d => [d.no.toLowerCase(), d]));
  const dwgs = m.dwgs.map(d => {
    const lines = (d.lines || []).map(l => { const x = C.byId.get(l.item), iss = r2(dIss.get(d.id + '|' + l.item) || 0), rem = r2(Math.max(0, (+l.qty || 0) - iss)), av = avail.get(l.item) || 0; return { l, x, iss, rem, av, ok: rem <= av + 1e-9 }; });
    const need = lines.filter(z => z.rem > 1e-9), req = lines.reduce((a, z) => a + (+z.l.qty || 0), 0), iss = lines.reduce((a, z) => a + z.iss, 0);
    const status = !lines.length ? 'No materials' : !need.length ? 'Issued' : need.every(z => z.ok) ? (iss > 0 ? 'Part issued, rest ready' : 'Ready to issue') : need.some(z => z.av > 0) ? 'Partly available' : iss > 0 ? 'Part issued' : 'Waiting for material';
    const doc = docs.get(String(d.no).toLowerCase()), r = doc ? NX.dciLatest(doc) : null;
    return { d, lines, status, ready: need.length > 0 && need.every(z => z.ok), pct: req ? iss / req : 0, doc, drev: r ? r.rev : '', dst: r ? r.status : '' };
  });
  return { C, m, tags, byTag, pend, dwgs, avail };
};
/* Tags to take for an issue: oldest first. */
NX.pickTags = (M, item, qty) => { const out = []; let left = qty; for (const x of M.tags.filter(z => z.t.item === item && z.bal > 0).sort((a, b) => String(a.t.d).localeCompare(String(b.t.d)) || a.t.id.localeCompare(b.t.id))) { if (left <= 1e-9) break; const q = r2(Math.min(left, x.bal)); out.push({ tag: x.t.id, qty: q }); left = r2(left - q); } return { out, short: left }; };
NX.dwgTemplateRows = () => [['Drawing no.', 'Rev', 'Title', 'Item code', 'Qty'], ['PRJ-PIP-ISO-1001-01', 'A', 'Isometric, line 8"-P-1001', 'PIP-CS-8-STD', 60], ['PRJ-PIP-ISO-1001-01', 'A', '', 'FLG-WN-8-300', 12]];
NX.dwgFromTable = (rows, p) => {
  const F = [['rev', /^\s*rev/i], ['no', /draw|dwg|iso|sheet|doc/i], ['title', /title|desc/i], ['qty', /qty|quant/i], ['code', /code|item|ident|part/i]];
  let h = -1, map = null;
  for (let r = 0; r < Math.min(rows.length, 20) && h < 0; r++) { const mm = {}; (rows[r] || []).forEach((c, ci) => { const v = String(c || ''); if (!v.trim()) return; const f = F.find(([k, re]) => mm[k] == null && re.test(v)); if (f) mm[f[0]] = ci; }); if (mm.no != null && mm.code != null && mm.qty != null) { h = r; map = mm; } }
  if (h < 0) throw new Error('The file needs Drawing no., Item code and Qty columns. Use the drawing MTO template.');
  const by = new Map(NX.mci(p).items.map(it => [String(it.code).toLowerCase(), it])), out = new Map(), miss = new Set(); let skipped = 0, last = '';
  for (const row of rows.slice(h + 1)) {
    const g = k => map[k] == null ? '' : String(row[map[k]] ?? '').trim();
    const no = g('no') || last; if (!no) continue; last = no;
    const D = out.get(no.toLowerCase()) || { no, rev: '', title: '', lines: new Map() };
    if (g('rev')) D.rev = g('rev'); if (g('title') && !D.title) D.title = g('title');
    const code = g('code'), q = parseFloat(g('qty').replace(/[, ]/g, ''));
    if (code) { const it = by.get(code.toLowerCase()); if (!it) miss.add(code); else if (!Number.isFinite(q)) skipped++; else D.lines.set(it.id, r2((D.lines.get(it.id) || 0) + q)); }
    out.set(no.toLowerCase(), D);
  }
  return { dwgs: [...out.values()].map(D => ({ ...D, lines: [...D.lines].map(([item, qty]) => ({ item, qty })) })), miss: [...miss], skipped };
};
NX.tagRows = (p, S) => { const M = NX.midCalc(p, S); return [['Tag', 'Item code', 'Description', 'Size / spec', 'Unit', 'PO', 'Heat / batch', 'Mill certificate', 'Location', 'Tagged qty', 'Issued', 'Balance', 'Status', 'Tagged on', 'Issued to drawings'],
  ...M.tags.map(x => [x.t.id, x.I.code, x.I.desc, x.I.size, x.I.unit, x.po ? x.po.no : '', x.t.heat, x.t.cert, x.t.loc, x.t.qty, x.iss, x.bal, x.status, x.t.d, x.dw.map(id => (M.m.dwgs.find(d => d.id === id) || {}).no).filter(Boolean).join(' ')])]; };

/* A one-page PDF (A4, Helvetica) used as the sample file behind example documents. */
NX.samplePdf = (title, rows, foot) => {
  const pe = t => String(t ?? '').replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, m => '\\' + m);
  let c = '0.6 w 36 36 523 770 re S\n36 150 m 559 150 l S\n300 36 m 300 150 l S\n';
  c += `BT /F2 20 Tf 60 760 Td (${pe(title)}) Tj ET\n`;
  let y = 720; for (const [k, v] of rows) { c += `BT /F1 10 Tf 60 ${y} Td (${pe(k)}) Tj ET\nBT /F2 11 Tf 200 ${y} Td (${pe(v)}) Tj ET\n`; y -= 22; }
  c += `0.85 g BT /F2 64 Tf 1 0 0 1 120 330 Tm (SAMPLE) Tj ET 0 g\n`;
  (foot || []).forEach((t, i) => { c += `BT /F1 9 Tf 48 ${130 - i * 14} Td (${pe(t)}) Tj ET\n`; });
  rows.slice(0, 4).forEach(([k, v], i) => { c += `BT /F1 8 Tf 312 ${132 - i * 24} Td (${pe(k)}) Tj ET\nBT /F2 10 Tf 312 ${121 - i * 24} Td (${pe(v)}) Tj ET\n`; });
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${c.length} >>\nstream\n${c}endstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  let out = '%PDF-1.4\n'; const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255; return b;
};
NX.dciSampleFile = (p, d, r) => NX.samplePdf(d.title, [['Document no.', d.no], ['Revision', r.rev], ['Status', NX.dciStatus(r.status)[1]], ['Date', r.date || ''], ['Discipline', d.disc], ['Type', d.type], ['Project', p.name]],
  ['Sample file for the Nexus example project.', 'Replace it with the real document: use New revision on the DCI tab.']);
/* The MTO as it stood at a revision, as CSV. */
NX.mtoAtRev = (p, rev) => {
  const m = NX.mci(p), k = m.revs.findIndex(r => r.rev === rev), names = new Set(m.revs.slice(0, k + 1).map(r => r.rev));
  const rows = [['Item code', 'Description', 'Size', 'Spec', 'Unit', 'Quantity', 'Discipline', 'Area', 'Activity code']];
  for (const it of m.items) { const h = it.hist.filter(x => names.has(x.rev)); if (!h.length) continue; const q = h[h.length - 1].qty; if (!q) continue; const t = p.tasks.find(o => o.id === it.act); rows.push([it.code, it.desc, it.size, it.spec, it.unit, q, it.disc, it.area, t ? t.code : '']); }
  return NX.toCSV(rows);
};

/* Assign missing activity codes and make them unique. */
NX.fixCodes = (p) => {
  const used = new Set();
  let n = 1000;
  for (const t of p.tasks) {
    let c = String(t.code || '').trim();
    if (!c || used.has(c)) { do { c = 'A' + n; n += 10; } while (used.has(c)); }
    t.code = c; used.add(c);
  }
};

/* Outline structure: summary = followed by a deeper task. */
NX.structure = (p) => {
  const T = p.tasks, n = T.length;
  const parent = new Array(n).fill(-1), isSum = new Array(n).fill(false), wbs = new Array(n);
  const stack = [], counters = [];
  for (let i = 0; i < n; i++) {
    let l = Math.max(0, Math.min(T[i].lvl | 0, stack.length));
    T[i].lvl = l;
    stack.length = l; counters.length = l + 1;
    counters[l] = (counters[l] || 0) + 1;
    parent[i] = l ? stack[l - 1] : -1;
    if (parent[i] >= 0) isSum[parent[i]] = true;
    wbs[i] = counters.slice(0, l + 1).join('.');
    stack[l] = i;
  }
  return { parent, isSum, wbs };
};

/* Duration from man-hours ÷ (crew × productive hours) when ticked; older files: whenever a crew is set. */
/* Crews come from the Resources tab: a crew's size is the number of people assigned to it.
   An activity can use a named crew (times a number of crews) or a crew size typed directly. */
NX.crews = p => { const m = new Map(); for (const x of (p && p.people) || []) { const k = String(x.crew || '').trim(); if (!k) continue; const c = m.get(k) || { name: k, size: 0, crafts: {} }; c.size++; if (x.craft) c.crafts[x.craft] = (c.crafts[x.craft] || 0) + 1; m.set(k, c); } return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)); };
NX.taskCrew = (p, t) => {
  if (t && t.crewName && p) { const c = NX.crews(p).find(o => o.name === t.crewName); if (c && c.size) return c.size * Math.max(1, +t.crewQty || 1); }
  return +(t && t.crew) || 0;
};
NX.autoDur = (t, p) => (p ? NX.taskCrew(p, t) : +t.crew || (t.crewName ? 1 : 0)) > 0 && (t.autoDur == null ? true : !!t.autoDur);
/* Fixed units per time: duration = work ÷ (crew × productive hours per day). */
NX.calcDur = (mh, crew, hpd) => mh > 0 && crew > 0 ? Math.max(1, Math.ceil(mh / (crew * (hpd || 8)))) : 0;

NX.taskMH = (t, p) => {
  const q = +t.qty || 0, nm = +t.norm || 0, pf = t.pf === '' || t.pf == null ? 1 : +t.pf;
  if (q > 0 && nm > 0) return q * nm * (pf || 0);
  return +t.mh || 0;
};

/* Progress: records {d, v}. v is quantity when the task has a quantity, else percent points. */
NX.pctAt = (t, upto) => {
  const lim = upto == null ? Infinity : upto;
  let s = 0;
  for (const r of t.rec || []) { const d = dn(r.d); if (d != null && d <= lim) s += +r.v || 0; }
  const q = +t.qty || 0;
  const pct = q > 0 ? s / q : s / 100;
  return Math.max(0, Math.min(1, pct));
};
NX.actuals = (t) => {
  const recs = (t.rec || []).filter(r => dn(r.d) != null && +r.v).sort((a, b) => dn(a.d) - dn(b.d));
  let as = t.as || (recs[0] && recs[0].d) || '';
  let af = t.af || '';
  if (!af && recs.length) {
    const q = +t.qty || 0; let s = 0;
    for (const r of recs) { s += +r.v; if ((q > 0 ? s / q : s / 100) >= 0.9999) { af = r.d; break; } }
  }
  return { as, af };
};

/* Parse predecessor text like "A1010, A1020SS+2, A1030FF-1" */
const PRED_RE = /^(.+?)(FS|SS|FF|SF)?([+-]\d+(?:\.\d+)?)?d?$/i;
NX.parsePreds = (txt) => String(txt || '').split(/[,;]+|\s+(?=[^+-])/).map(s => s.trim()).filter(Boolean).map(s => {
  const m = PRED_RE.exec(s.replace(/\s+/g, ''));
  if (!m) return null;
  return { code: m[1], type: (m[2] || 'FS').toUpperCase(), lag: m[3] ? Math.round(+m[3]) : 0 };
}).filter(Boolean);
NX.predText = (l, code) => code + (l.type !== 'FS' || l.lag ? l.type : '') + (l.lag ? (l.lag > 0 ? '+' : '') + l.lag : '');

/* ---------- CPM ---------- */
NX.schedule = (p) => {
  NX.fixCodes(p);
  const cals = NX.cals(p), def = cals.find(c => c.id === p.defCal);
  const calId = t => cals.some(c => c.id === t.cal) ? t.cal : def.id;
  /* Master time scale: every day on which any calendar in use works. With one calendar this is that calendar exactly. */
  const used = cals.filter(c => c === def || p.tasks.some(t => calId(t) === c.id));
  const hset = c => new Set(c.holidays.map(h => dn(h.d)).filter(x => x != null));
  const H = used.map(hset);
  const commonHol = [...H[0]].filter(n => H.every(h => h.has(n)));
  const cal = Calendar({ start: p.start, cal: { workdays: [...new Set(used.flatMap(c => c.workdays.length ? c.workdays : [1]))], holidays: commonHol.map(ds) } });
  const K = new Map(used.map((c, j) => { const wd = new Set(c.workdays.length ? c.workdays : [1]), hol = H[j]; return [c.id, { c, hpd: NX.calHpd(c), isWork: n => wd.has(dow(n)) && !hol.has(n) }]; }));
  const single = used.length === 1;
  const wk = (k, idx) => single || k.isWork(cal.date(idx));
  const snapF = (k, s) => { let g = 0; while (!wk(k, s) && g++ < 400) s++; return s; };
  const fwd = (k, s, d) => { s = snapF(k, s); if (d <= 0) return { s, e: s }; let i = s, c = 0, g = 0; while (g++ < 20000) { if (wk(k, i)) { c++; if (c >= d) return { s, e: i + 1 }; } i++; } return { s, e: s + d }; };
  const bwd = (k, e, d) => { if (d <= 0) return e; if (single) return e - d; let i = e - 1, c = 0, g = 0; while (g++ < 20000) { if (i < 0) return i - (d - c) + 1; if (wk(k, i)) { c++; if (c >= d) return i; } i--; } return e - d; };
  const st = NX.structure(p);
  const T = p.tasks, n = T.length;
  const idOf = new Map(T.map((t, i) => [t.id, i]));
  const statusIdx = p.status ? cal.idx(dn(p.status)) : null;
  const statusN = dn(p.status);
  const r = T.map((t, i) => ({ i, cal: calId(t), es: 0, ef: 0, ls: 0, lf: 0, tf: 0, ff: 0, dur: 0, mh: 0, pct: 0, emh: 0, crit: false, preds: [], succs: [], sum: st.isSum[i], done: false, started: false, as: '', af: '' }));
  // man-hours and durations for leaves
  for (let i = 0; i < n; i++) {
    const t = T[i], x = r[i];
    if (x.sum) continue;
    x.mh = NX.taskMH(t, p);
    let d = t.type === 'milestone' ? 0 : Math.max(0, Math.round(+t.dur || 0));
    if (t.type !== 'milestone' && NX.autoDur(t, p) && x.mh > 0) d = NX.calcDur(x.mh, NX.taskCrew(p, t), K.get(x.cal).hpd);
    x.dur = d;
    x.pct = NX.pctAt(t, statusN);
    x.emh = x.pct * x.mh;
    const a = NX.actuals(t);
    x.as = a.as; x.af = x.pct >= 0.9999 ? a.af : '';
    x.started = x.pct > 0 || !!t.as; x.done = x.pct >= 0.9999;
  }
  // links among leaves only
  const links = [];
  for (const l of p.links) {
    const a = idOf.get(l.p), b = idOf.get(l.s);
    if (a == null || b == null || a === b || r[a].sum || r[b].sum) continue;
    const L = { a, b, type: l.type || 'FS', lag: Math.round(+l.lag || 0) };
    links.push(L); r[a].succs.push(L); r[b].preds.push(L);
  }
  // topological order
  const indeg = r.map(x => x.preds.length), order = [], q = [];
  for (let i = 0; i < n; i++) if (!r[i].sum && !indeg[i]) q.push(i);
  while (q.length) { const i = q.shift(); order.push(i); for (const L of r[i].succs) if (--indeg[L.b] === 0) q.push(L.b); }
  const cyc = [];
  for (let i = 0; i < n; i++) if (!r[i].sum && indeg[i] > 0) { cyc.push(i); order.push(i); }
  const inOrder = new Set();
  const hasProgress = r.some(x => x.started);
  // forward pass
  for (const i of order) {
    const t = T[i], x = r[i], k = K.get(x.cal);
    let es = 0;
    for (const L of x.preds) {
      if (!inOrder.has(L.a)) continue;
      const pr = r[L.a];
      const v = L.type === 'SS' ? pr.es + L.lag : L.type === 'FF' ? bwd(k, pr.ef + L.lag, x.dur) : L.type === 'SF' ? bwd(k, pr.es + L.lag, x.dur) : pr.ef + L.lag;
      if (v > es) es = v;
    }
    const cd = cal.idx(dn(t.cdate));
    if (cd != null) {
      if (t.cstr === 'SNET' && cd > es) es = cd;
      if (t.cstr === 'MSO') es = cd;
      if (t.cstr === 'FNET') { const v = x.dur ? bwd(k, cd + 1, x.dur) : cd + 1; if (v > es) es = v; }
      if (t.cstr === 'MFO') es = x.dur ? bwd(k, cd + 1, x.dur) : cd;
    }
    if (es < 0) es = 0;
    let ef;
    if (x.started && x.as) {
      es = cal.idx(dn(x.as));
      if (x.done) ef = x.af ? cal.idx(dn(x.af)) + (x.dur ? 1 : 0) : fwd(k, es, x.dur).e;
      else {
        let rem = Math.ceil(x.dur * (1 - x.pct));
        // actual-rate forecast: remaining work at the rate achieved so far (working days from actual start to the status date)
        if (p.fcMode === 'rate' && statusIdx != null && x.pct > 0 && statusIdx > es) {
          let wd = 0; for (let j = es; j < statusIdx; j++) if (wk(k, j)) wd++;
          if (wd > 0) { x.fcRate = x.pct / wd; rem = Math.min(3650, Math.ceil((1 - x.pct) / x.fcRate)); }
        }
        x.fcRem = rem;
        ef = Math.max(es + 1, fwd(k, statusIdx ?? es, rem).e);
      }
      if (ef < es) ef = es;
    } else {
      if (statusIdx != null && hasProgress && es < statusIdx) es = statusIdx;
      const w = fwd(k, es, x.dur); es = w.s; ef = w.e;
    }
    x.es = es; x.ef = ef; inOrder.add(i);
  }
  let end = 0, startI = Infinity;
  for (const i of order) { if (r[i].ef > end) end = r[i].ef; if (r[i].es < startI) startI = r[i].es; }
  if (!isFinite(startI)) startI = 0;
  let lim = end;
  const dl = cal.idx(dn(p.deadline));
  if (dl != null) lim = dl + 1;
  // backward pass
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k], t = T[i], x = r[i];
    const span = x.ef - x.es;
    let lf = lim;
    for (const L of x.succs) {
      const s = r[L.b];
      const v = L.type === 'SS' ? s.ls - L.lag + span : L.type === 'FF' ? s.lf - L.lag : L.type === 'SF' ? s.lf - L.lag + span : s.ls - L.lag;
      if (v < lf) lf = v;
    }
    const cd = cal.idx(dn(t.cdate));
    if (cd != null) {
      if (t.cstr === 'FNLT' && cd + 1 < lf) lf = cd + 1;
      if (t.cstr === 'MFO') lf = cd + (x.dur ? 1 : 0);
      if (t.cstr === 'SNLT' && cd + span < lf) lf = cd + span;
      if (t.cstr === 'MSO') lf = cd + span;
    }
    if (!single && !x.started && x.dur > 0) { const k = K.get(x.cal); let g = 0; while (lf > 0 && !wk(k, lf - 1) && g++ < 400) lf--; x.lf = lf; x.ls = bwd(k, lf, x.dur); }
    else { x.lf = lf; x.ls = lf - span; }
    x.tf = x.ls - x.es;
    let ff = lim - x.ef;
    for (const L of x.succs) {
      const s = r[L.b];
      const v = L.type === 'SS' ? s.es - L.lag - x.es : L.type === 'FF' ? s.ef - L.lag - x.ef : L.type === 'SF' ? s.ef - L.lag - x.es : s.es - L.lag - x.ef;
      if (v < ff) ff = v;
    }
    x.ff = Math.max(0, Math.min(ff, x.tf));
    x.crit = !x.done && x.tf <= (+p.critTF || 0);
  }
  // summaries roll-up (children appear after parent)
  for (let i = n - 1; i >= 0; i--) {
    if (!r[i].sum) continue;
    let es = Infinity, ef = -Infinity, tf = Infinity, mh = 0, emh = 0, ch = 0, any = false, crit = false;
    for (let j = i + 1; j < n && T[j].lvl > T[i].lvl; j++) {
      if (st.parent[j] !== i) continue;
      const c = r[j]; any = true;
      es = Math.min(es, c.es); ef = Math.max(ef, c.ef); tf = Math.min(tf, c.tf); mh += c.mh; emh += c.emh; ch++; crit = crit || c.crit;
    }
    const x = r[i];
    if (!any) { x.es = 0; x.ef = 0; continue; }
    x.es = es; x.ef = ef; x.tf = tf; x.mh = mh; x.emh = emh; x.dur = ef - es; x.crit = crit;
    x.pct = mh > 0 ? emh / mh : 0;
  }
  // overall progress by weight (man-hours, or duration where no man-hours exist)
  const leaves = r.filter(x => !x.sum);
  const totMH = leaves.reduce((s, x) => s + x.mh, 0);
  const useDur = totMH <= 0;
  const wt = x => useDur ? Math.max(x.dur, 0) : x.mh;
  const totW = leaves.reduce((s, x) => s + wt(x), 0) || 1;
  if (useDur) { // roll summaries by duration weights
    for (let i = n - 1; i >= 0; i--) if (r[i].sum) {
      let w = 0, e = 0;
      for (let j = i + 1; j < n && T[j].lvl > T[i].lvl; j++) if (!r[j].sum) { w += wt(r[j]); e += wt(r[j]) * r[j].pct; }
      r[i].pct = w ? e / w : 0;
    }
  }
  const overall = leaves.reduce((s, x) => s + wt(x) * x.pct, 0) / totW;
  for (const x of r) x.weight = x.sum ? 0 : wt(x) / totW;
  return {
    p, cal, cals, K, single, wk: (i, idx) => { const k = K.get(r[i].cal); return !k || wk(k, idx); }, st, r, links, order, cyc, end, startI, lim, statusIdx, totMH, useDur, overall,
    startDate: cal.date(startI), finishDate: cal.fin(startI, end),
    es: i => cal.date(r[i].es), ef: i => cal.fin(r[i].es, r[i].ef)
  };
};

/* ---------- curves (planned vs earned) ---------- */
NX.curves = (S, period) => {
  const { p, cal, r } = S;
  const leaves = r.filter(x => !x.sum);
  const wt = x => S.useDur ? x.dur : x.mh;
  const bl = p.baseline || null;
  // planned spread per working day
  const days = new Map();
  for (const x of leaves) {
    const w = wt(x); if (!w) continue;
    let es = x.es, ef = x.ef;
    const b = bl && bl[p.tasks[x.i].id];
    if (b) { es = cal.idx(dn(b.s)); ef = cal.idx(dn(b.f)) + (b.d ? 1 : 0); if (ef <= es) ef = es + 1; }
    if (ef <= es) { const d = cal.date(es); days.set(d, (days.get(d) || 0) + w); continue; }
    const ks = []; for (let k = es; k < ef; k++) if (S.single || S.wk(x.i, k)) ks.push(k);
    if (!ks.length) ks.push(es);
    const per = w / ks.length;
    for (const k of ks) { const d = cal.date(k); days.set(d, (days.get(d) || 0) + per); }
  }
  const earned = new Map();
  for (const x of leaves) {
    const t = p.tasks[x.i], w = wt(x); if (!w) continue;
    const q = +t.qty || 0;
    for (const rc of t.rec || []) {
      const d = dn(rc.d); if (d == null) continue;
      const frac = q > 0 ? (+rc.v || 0) / q : (+rc.v || 0) / 100;
      earned.set(d, (earned.get(d) || 0) + frac * w);
    }
  }
  const allD = [...days.keys(), ...earned.keys()];
  if (!allD.length) return { pts: [], total: 0 };
  let d0 = Math.min(...allD, cal.date(S.startI)), d1 = Math.max(...allD, cal.fin(S.startI, S.end));
  const step = period === 'month' ? 'month' : period === 'day' ? 1 : 7;
  const ends = [];
  if (step === 'month') {
    let d = new Date(d0 * DAY); let y = d.getUTCFullYear(), m = d.getUTCMonth();
    while (true) { const e = Math.floor(Date.UTC(y, m + 1, 0) / DAY); ends.push(e); if (e >= d1) break; m++; if (m > 11) { m = 0; y++; } }
  } else {
    // weeks end on the day before the project start weekday
    let e = d0 + step - 1; while (true) { ends.push(e); if (e >= d1) break; e += step; }
  }
  const total = leaves.reduce((s, x) => s + wt(x), 0);
  const sd = [...days.entries()].sort((a, b) => a[0] - b[0]), se = [...earned.entries()].sort((a, b) => a[0] - b[0]);
  const status = dn(p.status);
  let ip = 0, ie = 0, cp = 0, ce = 0, prevP = 0;
  const pts = ends.map(e => {
    while (ip < sd.length && sd[ip][0] <= e) cp += sd[ip++][1];
    while (ie < se.length && se[ie][0] <= e) ce += se[ie++][1];
    const pt = { end: e, plan: cp, pplan: cp - prevP, earned: (status == null || e - (step === 'month' ? 31 : step) < status) ? ce : null };
    prevP = cp; return pt;
  });
  // planned value at status date
  let pv = 0; for (const [d, v] of sd) if (status != null && d <= status) pv += v;
  let ev = 0; for (const [d, v] of se) if (status != null && d <= status) ev += v;
  return { pts, total, pv, ev, unit: S.useDur ? 'days' : 'MH' };
};

/* ---------- earned value ---------- */
NX.evm = (S) => {
  const c = NX.curves(S, 'week');
  let ac = 0, hasAC = false;
  const status = dn(S.p.status);
  for (const t of S.p.tasks) for (const rc of t.rec || []) if (rc.ah != null && rc.ah !== '' && dn(rc.d) <= status) { ac += +rc.ah || 0; hasAC = true; }
  const bac = c.total, pv = c.pv, ev = c.ev;
  const spi = pv > 0 ? ev / pv : null, cpi = hasAC && ac > 0 ? ev / ac : null;
  const eac = cpi ? bac / cpi : null;
  return { bac, pv, ev, ac: hasAC ? ac : null, sv: ev - pv, cv: hasAC ? ev - ac : null, spi, cpi, eac, etc: eac != null ? eac - ac : null,
    tcpi: hasAC && bac - ac > 0 ? (bac - ev) / (bac - ac) : null, unit: c.unit };
};

/* ---------- schedule quality checks (DCMA 14-point style) ---------- */
NX.checks = (S) => {
  const { p, r, links, cal } = S;
  const T = p.tasks;
  const L = r.filter(x => !x.sum && !x.done);
  const nL = L.length || 1;
  const pct = (a, b) => b ? a / b : 0;
  const out = [];
  const add = (key, name, list, val, limit, pass, note, fmt) => out.push({ key, name, list: list.map(x => x.i ?? x), val, limit, pass, note, fmt });
  const firstLast = new Set();
  const noPred = L.filter(x => !x.preds.length), noSucc = L.filter(x => !x.succs.length);
  const missing = L.filter(x => (!x.preds.length || !x.succs.length));
  // allow one start and one finish open end
  const openEnds = Math.max(0, missing.length - (noPred.length ? 1 : 0) - (noSucc.length ? 1 : 0));
  add('logic', 'Missing logic', missing, pct(openEnds, nL), 0.05, pct(openEnds, nL) <= 0.05, 'Activities without a predecessor or successor, beyond one start and one finish.');
  const lk = links.filter(l => !r[l.a].done || !r[l.b].done);
  const nk = lk.length || 1;
  const leads = lk.filter(l => l.lag < 0), lags = lk.filter(l => l.lag > 0), fs = lk.filter(l => l.type === 'FS');
  add('leads', 'Leads (negative lag)', leads.map(l => r[l.b]), leads.length, 0, leads.length === 0, 'Leads hide real logic; split the work instead.', 'n');
  add('lags', 'Lags', lags.map(l => r[l.b]), pct(lags.length, nk), 0.05, pct(lags.length, nk) <= 0.05, 'Positive lags should be the exception.');
  add('fs', 'Finish-to-start links', [], pct(fs.length, nk), 0.9, links.length === 0 || pct(fs.length, nk) >= 0.9, 'At least 90% of links should be finish-to-start.', 'min');
  const hard = L.filter(x => ['MSO', 'MFO', 'SNLT', 'FNLT'].includes(T[x.i].cstr) && T[x.i].cdate);
  add('hard', 'Hard constraints', hard, pct(hard.length, nL), 0.05, pct(hard.length, nL) <= 0.05, 'Must-start, must-finish and not-later-than constraints override logic.');
  const hiF = L.filter(x => x.tf > 44);
  add('float', 'High float (over 44 days)', hiF, pct(hiF.length, nL), 0.05, pct(hiF.length, nL) <= 0.05, 'Usually a sign of missing successors.');
  const negF = L.filter(x => x.tf < 0);
  add('neg', 'Negative float', negF, negF.length, 0, negF.length === 0, 'The plan cannot meet a constraint or deadline.', 'n');
  const hiD = L.filter(x => x.dur > 44 && T[x.i].type !== 'milestone');
  add('dur', 'High duration (over 44 days)', hiD, pct(hiD.length, nL), 0.05, pct(hiD.length, nL) <= 0.05, 'Break long activities into measurable pieces.');
  const st = dn(p.status);
  const bad = r.filter(x => !x.sum && st != null && (T[x.i].rec || []).some(rc => dn(rc.d) > st));
  const fcBad = r.filter(x => !x.sum && st != null && !x.done && S.statusIdx != null && x.ef - (x.dur ? 0 : 0) < S.statusIdx && x.dur > 0);
  const inv = [...new Set([...bad, ...fcBad])];
  add('dates', 'Invalid dates', inv, inv.length, 0, inv.length === 0, 'Progress after the status date, or unfinished work planned before it.', 'n');
  const noRes = L.filter(x => T[x.i].type !== 'milestone' && !x.mh);
  add('res', 'Activities without man-hours', noRes, pct(noRes.length, nL), 0.05, S.totMH === 0 ? null : pct(noRes.length, nL) <= 0.05, S.totMH === 0 ? 'No man-hours loaded; progress is weighted by duration.' : 'Unloaded activities carry no weight in progress.');
  const bl = p.baseline;
  if (bl && st != null) {
    const due = r.filter(x => !x.sum && bl[T[x.i].id] && dn(bl[T[x.i].id].f) <= st);
    const missed = due.filter(x => !x.done || (x.af && dn(x.af) > dn(bl[T[x.i].id].f)));
    add('missed', 'Missed activities', missed, pct(missed.length, due.length), 0.05, due.length ? pct(missed.length, due.length) <= 0.05 : null, 'Baseline finish passed but not finished on time.');
    const doneN = due.filter(x => x.done).length;
    add('bei', 'Baseline execution index', [], due.length ? doneN / due.length : null, 0.95, due.length ? doneN / due.length >= 0.95 : null, 'Finished ÷ due to finish by the status date.', 'min');
  } else {
    add('missed', 'Missed activities', [], null, 0.05, null, 'Set a baseline to measure.');
    add('bei', 'Baseline execution index', [], null, 0.95, null, 'Set a baseline to measure.', 'min');
  }
  if (p.mci && (p.mci.items || []).length) {
    const late = NX.mtoLateActs(p, S).map(b => r[b.i]).filter(x => !x.done);
    const anyPO = (p.mci.pos || []).length > 0;
    add('mat', 'Material arrives after the activity starts', late, late.length, 0, anyPO ? late.length === 0 : null, anyPO ? 'Forecast delivery of linked materials is on or after the activity start, from the Material control tab.' : 'Add purchase orders with delivery dates in the MCI tab to measure.', 'n');
  }
  if ((p.docs || []).length) {
    const late = [], seen = new Set();
    for (const d of p.docs) {
      if (!d.act) continue; const t = T.findIndex(x => x.id === d.act); if (t < 0 || r[t].sum || r[t].started || seen.has(t)) continue;
      const L = NX.dciLines(p, S, d), fin = [...L].reverse().find(x => /^(IFC|AFC|AFD|A\d)$/.test(x.status));
      if (fin && !fin.issued && fin.fd && dn(fin.fd) >= dn(ds(S.es(t)))) { late.push(r[t]); seen.add(t); }
    }
    add('docs', 'Document issued after the activity that needs it starts', late, late.length, 0, late.length === 0, 'Forecast IFC or AFC issue of the linked DCI document is on or after the activity start.', 'n');
  }
  // critical path test: delay the first critical activity and see the finish move
  // test the remaining path: the first critical activity not yet started (started work with out-of-sequence progress cannot drive the finish)
  const crit = L.filter(x => x.crit && x.dur > 0 && !x.started).sort((a, b) => a.es - b.es);
  let cpOk = null;
  if (crit.length) {
    const t = T[crit[0].i];
    const save = { dur: t.dur, crew: t.crew, crewName: t.crewName };
    t.dur = (+t.dur || 0) + 600; t.crew = 0; t.crewName = '';
    try { const S2 = NX.schedule(p); cpOk = S2.end - S.end >= 300 || (S.lim !== S.end); /* mixed calendars: the finish moves by roughly, not exactly, the delay */ } finally { t.dur = save.dur; t.crew = save.crew; t.crewName = save.crewName; }
    NX.fixCodes(p);
  }
  add('cpt', 'Critical path test', crit.slice(0, 1), cpOk == null ? null : cpOk ? 1 : 0, 1, cpOk, 'Delaying the first critical activity must delay the project finish.', 'bool');
  // CPLI
  const dl = cal.idx(dn(p.deadline));
  if (dl != null) {
    const cpl = S.end - S.startI, tfp = dl + 1 - S.end;
    const v = cpl > 0 ? (cpl + tfp) / cpl : null;
    add('cpli', 'Critical path length index', [], v, 0.95, v == null ? null : v >= 0.95, 'Can the remaining critical path meet the deadline?', 'min');
  } else add('cpli', 'Critical path length index', [], null, 0.95, null, 'Set a deadline in project settings to measure.', 'min');
  if (S.cyc.length) add('loop', 'Logic loops', S.cyc.map(i => r[i]), S.cyc.length, 0, false, 'Circular links: the schedule cannot be calculated correctly.', 'n');
  return out;
};

/* ---------- CSV ---------- */
NX.csvParse = (text) => {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f === '') q = true;
    else if (c === ',' || c === '\t' && !text.includes(',')) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
};
const csvCell = v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
NX.toCSV = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');

const COLS = { level: ['level', 'outline level', 'lvl', 'indent'], wbs: ['wbs', 'wbs code', 'outline number'], code: ['code', 'id', 'activity id', 'task id', 'activity code'],
  name: ['name', 'activity', 'activity name', 'task', 'task name', 'description'], type: ['type'], dur: ['duration', 'dur', 'duration (days)', 'original duration'],
  preds: ['predecessors', 'preds', 'predecessor'], qty: ['quantity', 'qty'], unit: ['unit', 'uom'], norm: ['norm', 'norm (mh/unit)', 'mh/unit', 'mh per unit'],
  pf: ['factor', 'productivity factor', 'pf'], mh: ['man-hours', 'manhours', 'mh', 'budget mh', 'work'], crew: ['crew', 'crew size'],
  cstr: ['constraint', 'constraint type'], cdate: ['constraint date'], pct: ['% complete', 'percent complete', 'pct', 'progress %'], start: ['start'], finish: ['finish'] };

/* rows: array of arrays with header row first */
NX.fromTable = (rows, name) => {
  const p = NX.newProject(name || 'Imported schedule');
  if (!rows.length) return p;
  const H = rows[0].map(h => String(h).trim().toLowerCase());
  const col = {}; for (const k in COLS) col[k] = H.findIndex(h => COLS[k].includes(h));
  if (col.name < 0) throw new Error('No "Name" column found. Use the import template headings.');
  const get = (r, k) => col[k] >= 0 ? String(r[col[k]] ?? '').trim() : '';
  const pend = [];
  let minStart = null;
  for (const r of rows.slice(1)) {
    const nm = get(r, 'name'); if (!nm) continue;
    let lvl = get(r, 'level') !== '' ? Math.max(0, (parseInt(get(r, 'level')) || 1) - 1) : get(r, 'wbs') ? get(r, 'wbs').split('.').length - 1 : 0;
    const ty = get(r, 'type').toLowerCase();
    const t = NX.newTask({ code: get(r, 'code'), name: nm, lvl, type: ty.startsWith('mile') ? 'milestone' : 'task',
      dur: parseFloat(get(r, 'dur')) || 0, qty: parseFloat(get(r, 'qty')) || 0, unit: get(r, 'unit'), norm: parseFloat(get(r, 'norm')) || 0,
      pf: get(r, 'pf') === '' ? 1 : parseFloat(get(r, 'pf')) || 0, mh: parseFloat(get(r, 'mh')) || 0, crew: parseFloat(get(r, 'crew')) || 0,
      cstr: get(r, 'cstr').toUpperCase(), cdate: get(r, 'cdate').slice(0, 10) });
    if (t.type === 'milestone') t.dur = 0;
    const pc = parseFloat(get(r, 'pct'));
    if (pc > 0) t.rec.push({ d: '', v: t.qty > 0 ? pc / 100 * t.qty : pc, pend: true });
    const s = dn(get(r, 'start')); if (s != null && (minStart == null || s < minStart)) minStart = s;
    p.tasks.push(t); pend.push(get(r, 'preds'));
  }
  if (minStart != null) p.start = ds(minStart);
  NX.fixCodes(p);
  const byCode = new Map(p.tasks.map(t => [t.code, t]));
  p.tasks.forEach((t, i) => { for (const x of NX.parsePreds(pend[i])) { const a = byCode.get(x.code); if (a && a !== t) p.links.push({ p: a.id, s: t.id, type: x.type, lag: x.lag }); } });
  for (const t of p.tasks) for (const rc of t.rec) if (rc.pend) { rc.d = p.status; delete rc.pend; }
  return p;
};

/* ---------- Primavera P6 XER ---------- */
NX.fromXER = (text) => {
  const tables = {}; let cur = null, fields = null;
  for (const line of text.split(/\r?\n/)) {
    const c = line.split('\t');
    if (c[0] === '%T') { cur = c[1]; tables[cur] = []; fields = null; }
    else if (c[0] === '%F') fields = c.slice(1);
    else if (c[0] === '%R' && cur && fields) { const o = {}; fields.forEach((f, i) => o[f] = c[i + 1] ?? ''); tables[cur].push(o); }
  }
  const projs = tables.PROJECT || [];
  if (!projs.length || !tables.TASK) throw new Error('This file has no PROJECT or TASK table. Is it a P6 .xer export?');
  const pr = projs[0];
  const p = NX.newProject(pr.proj_short_name || 'P6 project');
  const cal0 = (tables.CALENDAR || []).find(c => c.default_flag === 'Y') || (tables.CALENDAR || [])[0];
  const hpd = +(cal0 && cal0.day_hr_cnt) || 8; p.hpd = hpd;
  const tasks = tables.TASK.filter(t => t.proj_id === pr.proj_id);
  const firstStart = tasks.map(t => dn(t.act_start_date || t.early_start_date || t.target_start_date)).filter(x => x != null);
  p.start = (pr.plan_start_date || '').slice(0, 10) || (firstStart.length ? ds(Math.min(...firstStart)) : today());
  if (firstStart.length && dn(p.start) > Math.min(...firstStart)) p.start = ds(Math.min(...firstStart));
  p.status = (pr.last_recalc_date || pr.next_data_date || '').slice(0, 10) || today();
  if (pr.plan_end_date && pr.scd_end_date) p.deadline = '';
  const wbs = (tables.PROJWBS || []).filter(w => w.proj_id === pr.proj_id);
  const kids = new Map();
  let root = null;
  for (const w of wbs) { if (w.proj_node_flag === 'Y') root = w.wbs_id; const k = kids.get(w.parent_wbs_id) || []; k.push(w); kids.set(w.parent_wbs_id, k); }
  const byW = new Map();
  for (const t of tasks) { const k = byW.get(t.wbs_id) || []; k.push(t); byW.set(t.wbs_id, k); }
  const rsrc = new Map();
  for (const a of tables.TASKRSRC || []) rsrc.set(a.task_id, (rsrc.get(a.task_id) || 0) + (+a.target_qty || 0));
  const CS = { CS_MSOA: 'SNET', CS_MSOB: 'SNLT', CS_MEOA: 'FNET', CS_MEOB: 'FNLT', CS_MSO: 'MSO', CS_MEO: 'MFO', CS_MANDSTART: 'MSO', CS_MANDFIN: 'MFO' };
  const idMap = new Map();
  const pushTask = (t, lvl) => {
    const mile = /Mile/.test(t.task_type);
    const dur = Math.round((+t.target_drtn_hr_cnt || 0) / hpd);
    const x = NX.newTask({ code: t.task_code, name: t.task_name, lvl, type: mile ? 'milestone' : 'task', dur: mile ? 0 : dur,
      mh: rsrc.get(t.task_id) || 0, cstr: CS[t.cstr_type] || '', cdate: (t.cstr_date || '').slice(0, 10),
      as: (t.act_start_date || '').slice(0, 10), af: (t.act_end_date || '').slice(0, 10) });
    const pc = t.status_code === 'TK_Complete' ? 100 : +t.phys_complete_pct || 0;
    if (pc > 0) x.rec.push({ d: x.af || p.status, v: pc });
    idMap.set(t.task_id, x.id); p.tasks.push(x);
  };
  const sortT = a => a.sort((x, y) => (x.target_start_date || '').localeCompare(y.target_start_date || '') || x.task_code.localeCompare(y.task_code));
  const walk = (wid, lvl) => {
    for (const t of sortT(byW.get(wid) || [])) pushTask(t, lvl);
    for (const w of (kids.get(wid) || []).sort((a, b) => (+a.seq_num || 0) - (+b.seq_num || 0))) {
      p.tasks.push(NX.newTask({ code: w.wbs_short_name, name: w.wbs_name || w.wbs_short_name, lvl, dur: 0 }));
      const before = p.tasks.length;
      walk(w.wbs_id, lvl + 1);
      if (p.tasks.length === before) p.tasks.pop();
    }
  };
  if (root) walk(root, 0); else { for (const w of (kids.get('') || [])) { p.tasks.push(NX.newTask({ code: w.wbs_short_name, name: w.wbs_name, lvl: 0 })); walk(w.wbs_id, 1); } }
  const placed = new Set(idMap.keys());
  for (const t of tasks) if (!placed.has(t.task_id)) pushTask(t, 0);
  const PT = { PR_FS: 'FS', PR_SS: 'SS', PR_FF: 'FF', PR_SF: 'SF' };
  for (const l of tables.TASKPRED || []) {
    const a = idMap.get(l.pred_task_id), b = idMap.get(l.task_id);
    if (a && b) p.links.push({ p: a, s: b, type: PT[l.pred_type] || 'FS', lag: Math.round((+l.lag_hr_cnt || 0) / hpd) });
  }
  NX.fixCodes(p);
  return p;
};

/* ---------- MS Project XML ---------- */
const isoH = s => { const m = /PT(\d+(?:\.\d+)?)H(\d+(?:\.\d+)?)M/.exec(s || ''); return m ? +m[1] + (+m[2]) / 60 : 0; };
NX.fromMSPXML = (text) => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('This XML file could not be read.');
  const P = doc.documentElement;
  const kid = (el, n) => { for (const c of el.children) if (c.localName === n) return c.textContent; return ''; };
  const p = NX.newProject(kid(P, 'Name') || kid(P, 'Title') || 'MS Project schedule');
  const mpd = +kid(P, 'MinutesPerDay') || 480; p.hpd = mpd / 60;
  p.start = (kid(P, 'StartDate') || '').slice(0, 10) || today();
  p.status = (kid(P, 'StatusDate') || kid(P, 'CurrentDate') || '').slice(0, 10) || today();
  const tasksEl = [...P.getElementsByTagNameNS('*', 'Task')];
  const CT = { 2: 'MSO', 3: 'MFO', 4: 'SNET', 5: 'SNLT', 6: 'FNET', 7: 'FNLT' };
  const LT = { 0: 'FF', 1: 'FS', 2: 'SF', 3: 'SS' };
  const uidMap = new Map(), pend = [];
  for (const el of tasksEl) {
    const lvl = +kid(el, 'OutlineLevel');
    if (!kid(el, 'Name') || lvl === 0 || kid(el, 'IsNull') === '1') continue;
    const mile = kid(el, 'Milestone') === '1';
    const t = NX.newTask({ code: kid(el, 'WBS') && kid(el, 'Summary') === '1' ? kid(el, 'WBS') : 'T' + kid(el, 'ID'), name: kid(el, 'Name'), lvl: Math.max(0, lvl - 1),
      type: mile ? 'milestone' : 'task', dur: mile ? 0 : Math.round(isoH(kid(el, 'Duration')) / p.hpd), mh: Math.round(isoH(kid(el, 'Work'))),
      cstr: CT[kid(el, 'ConstraintType')] || '', cdate: (kid(el, 'ConstraintDate') || '').slice(0, 10),
      as: (kid(el, 'ActualStart') || '').slice(0, 10), af: (kid(el, 'ActualFinish') || '').slice(0, 10) });
    const pc = +kid(el, 'PercentComplete') || 0;
    if (pc > 0) t.rec.push({ d: t.af || p.status, v: pc });
    uidMap.set(kid(el, 'UID'), t.id); p.tasks.push(t);
    for (const pl of el.children) if (pl.localName === 'PredecessorLink') pend.push({ s: t.id, u: kid(pl, 'PredecessorUID'), type: LT[kid(pl, 'Type')] || 'FS', lag: Math.round((+kid(pl, 'LinkLag') || 0) / 10 / 60 / p.hpd) });
  }
  for (const l of pend) { const a = uidMap.get(l.u); if (a) p.links.push({ p: a, s: l.s, type: l.type, lag: l.lag }); }
  NX.fixCodes(p);
  return p;
};

/* ---------- exports ---------- */
NX.scheduleRows = (S) => {
  const { p, r, st } = S;
  const codeOf = new Map(p.tasks.map(t => [t.id, t.code]));
  const predsOf = new Map();
  for (const l of p.links) { const a = predsOf.get(l.s) || []; a.push(NX.predText(l, codeOf.get(l.p))); predsOf.set(l.s, a); }
  const head = ['Level', 'WBS', 'Code', 'Name', 'Type', 'Duration', 'Start', 'Finish', 'Total float', 'Critical', 'Predecessors', 'Quantity', 'Unit', 'Norm', 'Factor', 'Crew', 'Man-hours', '% complete', 'Earned MH', 'Constraint', 'Constraint date'];
  const rows = p.tasks.map((t, i) => { const x = r[i]; return [t.lvl + 1, st.wbs[i], t.code, t.name, x.sum ? 'summary' : t.type, x.dur, ds(S.es(i)), ds(S.ef(i)), x.done ? '' : x.tf, x.crit ? 'yes' : '', (predsOf.get(t.id) || []).join(', '),
    x.sum ? '' : t.qty || '', x.sum ? '' : t.unit, x.sum ? '' : t.norm || '', x.sum ? '' : t.pf, x.sum ? '' : NX.taskCrew(p, t) || '', Math.round(x.mh * 10) / 10, Math.round(x.pct * 1000) / 10, Math.round(x.emh * 10) / 10, t.cstr, t.cdate]; });
  return [head, ...rows];
};
NX.templateRows = () => [['Level', 'Code', 'Name', 'Type', 'Duration', 'Predecessors', 'Quantity', 'Unit', 'Norm', 'Factor', 'Crew', 'Constraint', 'Constraint date'],
  [1, 'P1', 'Piping', '', '', '', '', '', '', '', '', '', ''],
  [2, 'A1000', 'Pipe erection, 8" to 16"', 'task', 20, '', 850, 'm', 3.5, 1.25, '', '', ''],
  [2, 'A1010', 'Field welding', 'task', 25, 'A1000SS+5', 1200, 'inch-dia', 1.2, 1.25, 6, '', ''],
  [2, 'A1020', 'Piping complete', 'milestone', 0, 'A1010', '', '', '', '', '', '', '']];

const xe = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
NX.toMSPXML = (S) => {
  const { p, r, st } = S;
  const hpd = +p.hpd || 8;
  const dur = d => `PT${Math.round(d * hpd)}H0M0S`;
  const dt = (n, end) => ds(n) + (end ? 'T17:00:00' : 'T08:00:00');
  const uid = new Map(p.tasks.map((t, i) => [t.id, i + 1]));
  const LT = { FF: 0, FS: 1, SF: 2, SS: 3 }, CT = { MSO: 2, MFO: 3, SNET: 4, SNLT: 5, FNET: 6, FNLT: 7 };
  const predBy = new Map(); for (const l of p.links) { const a = predBy.get(l.s) || []; a.push(l); predBy.set(l.s, a); }
  const tasks = p.tasks.map((t, i) => { const x = r[i];
    return `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${xe(t.name)}</Name><WBS>${xe(st.wbs[i])}</WBS><OutlineLevel>${t.lvl + 1}</OutlineLevel>` +
    `<Start>${dt(S.es(i))}</Start><Finish>${dt(S.ef(i), 1)}</Finish><Duration>${dur(x.dur)}</Duration><DurationFormat>7</DurationFormat>` +
    `<Work>PT${Math.round(x.mh)}H0M0S</Work><Milestone>${t.type === 'milestone' && !x.sum ? 1 : 0}</Milestone><Summary>${x.sum ? 1 : 0}</Summary>` +
    `<PercentComplete>${Math.round(x.pct * 100)}</PercentComplete>` + (x.as ? `<ActualStart>${x.as}T08:00:00</ActualStart>` : '') + (x.af ? `<ActualFinish>${x.af}T17:00:00</ActualFinish>` : '') +
    (CT[t.cstr] && t.cdate ? `<ConstraintType>${CT[t.cstr]}</ConstraintType><ConstraintDate>${t.cdate}T08:00:00</ConstraintDate>` : '<ConstraintType>0</ConstraintType>') +
    (predBy.get(t.id) || []).map(l => `<PredecessorLink><PredecessorUID>${uid.get(l.p)}</PredecessorUID><Type>${LT[l.type] ?? 1}</Type><LinkLag>${Math.round((l.lag || 0) * hpd * 600)}</LinkLag><LagFormat>7</LagFormat></PredecessorLink>`).join('') +
    `</Task>`; }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Project xmlns="http://schemas.microsoft.com/project">\n<Name>${xe(p.name)}</Name><Title>${xe(p.name)}</Title>` +
    `<StartDate>${p.start}T08:00:00</StartDate><StatusDate>${p.status}T17:00:00</StatusDate><MinutesPerDay>${Math.round(hpd * 60)}</MinutesPerDay><MinutesPerWeek>${Math.round(hpd * 60 * ((p.cal.workdays || []).length || 5))}</MinutesPerWeek>` +
    `\n<Tasks>\n${tasks}\n</Tasks>\n</Project>\n`;
};

/* Excel report via SheetJS (loaded on demand) */
NX.toXLSX = (S, XLSX) => {
  const { p, r, st } = S;
  const wb = XLSX.utils.book_new();
  const ev = NX.evm(S), cur = NX.curves(S, 'week'), ck = NX.checks(S);
  const crit = r.filter(x => !x.sum && x.crit).length;
  const sum = [['Nexus schedule report'], [], ['Project', p.name], ['Status date', p.status], ['Start', ds(S.startDate)], ['Finish', ds(S.finishDate)], ['Deadline', p.deadline || ''],
    ['Activities', r.filter(x => !x.sum).length], ['Critical activities', crit], ['Budget ' + ev.unit, Math.round(ev.bac)], ['Planned % at status', ev.bac ? Math.round(ev.pv / ev.bac * 1000) / 10 : 0],
    ['Earned % at status', Math.round(S.overall * 1000) / 10], ['SPI', ev.spi == null ? '' : Math.round(ev.spi * 100) / 100], ['CPI', ev.cpi == null ? '' : Math.round(ev.cpi * 100) / 100], [],
    ['Check', 'Result', 'Limit', 'Pass'], ...ck.map(c => [c.name, c.val == null ? 'n/a' : c.fmt === 'n' || c.fmt === 'bool' ? c.val : Math.round(c.val * 1000) / 10 + '%', c.fmt === 'n' ? c.limit : c.fmt === 'bool' ? '' : Math.round(c.limit * 100) + '%', c.pass == null ? 'n/a' : c.pass ? 'pass' : 'fail'])];
  const ws0 = XLSX.utils.aoa_to_sheet(sum); ws0['!cols'] = [{ wch: 30 }, { wch: 16 }, { wch: 10 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(wb, ws0, 'Dashboard');
  const rows = NX.scheduleRows(S);
  const ws1 = XLSX.utils.aoa_to_sheet(rows); ws1['!cols'] = rows[0].map((h, i) => ({ wch: i === 3 ? 44 : Math.max(8, h.length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws1, 'Schedule');
  // text Gantt by week
  const w0 = S.startDate, nW = Math.min(260, Math.ceil((S.finishDate - w0 + 1) / 7));
  const gh = ['Code', 'Name', ...Array.from({ length: nW }, (_, k) => fmtD(w0 + k * 7))];
  const g = p.tasks.map((t, i) => { const a = S.es(i), b = S.ef(i), x = r[i];
    return [t.code, '  '.repeat(t.lvl) + t.name, ...Array.from({ length: nW }, (_, k) => { const s = w0 + k * 7, e = s + 6; return a <= e && b >= s ? (x.sum ? '▬' : t.type === 'milestone' ? '◆' : x.crit ? '█' : '▒') : ''; })]; });
  const ws2 = XLSX.utils.aoa_to_sheet([gh, ...g]); ws2['!cols'] = [{ wch: 10 }, { wch: 40 }, ...Array(nW).fill({ wch: 3 })];
  XLSX.utils.book_append_sheet(wb, ws2, 'Gantt');
  const cr = [['Code', 'Name', 'Start', 'Finish', 'Duration', 'Total float'], ...r.filter(x => !x.sum && x.crit).sort((a, b) => a.es - b.es).map(x => [p.tasks[x.i].code, p.tasks[x.i].name, ds(S.es(x.i)), ds(S.ef(x.i)), x.dur, x.tf])];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cr), 'Critical path');
  const mh = [['WBS', 'Name', 'Man-hours', 'Earned MH', '% complete', 'Weight %'], ...p.tasks.map((t, i) => [st.wbs[i], '  '.repeat(t.lvl) + t.name, Math.round(r[i].mh), Math.round(r[i].emh), Math.round(r[i].pct * 1000) / 10, r[i].sum ? '' : Math.round(r[i].weight * 10000) / 100])];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mh), 'Man-hours');
  if ((p.people || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.manpowerRows(p)), 'Labour');
  if ((p.equip || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.equipRows(p)), 'Equipment');
  if ((p.docs || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.dciRows(p)), 'DCI');
  if (p.mci && (p.mci.items || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.mciRows(p, S)), 'MCI materials');
  if (p.mci && (p.mci.pos || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.poRows(p, S)), 'Purchase orders');
  if (p.mci && (p.mci.tags || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.tagRows(p, S)), 'Material tags');
  const sc = [['Week ending', 'Planned ' + cur.unit, 'Planned cum', 'Planned %', 'Earned cum', 'Earned %'], ...cur.pts.map(x => [ds(x.end), Math.round(x.pplan), Math.round(x.plan), cur.total ? Math.round(x.plan / cur.total * 1000) / 10 : 0, x.earned == null ? '' : Math.round(x.earned), x.earned == null || !cur.total ? '' : Math.round(x.earned / cur.total * 1000) / 10])];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sc), 'S-curve');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
};
NX.templateXLSX = (XLSX) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(NX.templateRows()), 'Schedule'); return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }); };

/* ---------- example project ---------- */
NX.EXAMPLE_V = 8;
NX.example = () => {
  const p = NX.newProject('Example: gas compression station expansion');
  const t0 = dn(today());
  // start 16 weeks ago on a Monday so progress exists
  let s = t0 - 7 * 16; while (dow(s) !== 1) s--;
  p.start = ds(s); p.status = today();
  const T = (lvl, code, name, o) => { const t = NX.newTask(Object.assign({ lvl, code, name }, o)); p.tasks.push(t); return t; };
  const L = (a, b, type, lag) => p.links.push({ p: a.id, s: b.id, type: type || 'FS', lag: lag || 0 });
  T(0, '1', 'Engineering');
  const e1 = T(1, 'E1000', 'Process design basis and PFDs', { dur: 15, mh: 640 });
  const e2 = T(1, 'E1010', 'P&IDs issued for design', { dur: 25, mh: 1450 });
  const e3 = T(1, 'E1020', 'Piping layout and 3D model', { dur: 40, mh: 2600 });
  const e4 = T(1, 'E1030', 'Isometrics issued for construction', { dur: 20, qty: 180, unit: 'sheet', norm: 8 });
  const e5 = T(1, 'E1040', 'Civil and structural drawings', { dur: 30, mh: 1800 });
  const e6 = T(1, 'E1050', 'Electrical and instrument design', { dur: 35, mh: 2100 });
  T(0, '2', 'Procurement');
  const p1 = T(1, 'P1000', 'Compressor package: order to delivery', { dur: 120, mh: 240 });
  const p2 = T(1, 'P1010', 'Pipe, fittings and valves delivered', { dur: 50, mh: 160 });
  const p3 = T(1, 'P1020', 'Structural steel delivered', { dur: 40, mh: 80 });
  const p4 = T(1, 'P1030', 'Cables and instruments delivered', { dur: 55, mh: 120 });
  T(0, '3', 'Construction');
  T(1, '3.1', 'Civil works');
  const c1 = T(2, 'C1000', 'Site clearing and bulk excavation', { qty: 3200, unit: 'm³', norm: 0.1, pf: 1.2, crew: 4 });
  const c2 = T(2, 'C1010', 'Compressor foundation: rebar and formwork', { qty: 18, unit: 'MT', norm: 22, pf: 1.2, crew: 8 });
  const c3 = T(2, 'C1020', 'Compressor foundation: concrete pour', { qty: 160, unit: 'm³', norm: 5, pf: 1.2, crew: 10 });
  const c4 = T(2, 'C1030', 'Pipe rack foundations', { qty: 90, unit: 'm³', norm: 8, pf: 1.2, crew: 8 });
  T(1, '3.2', 'Steel and equipment');
  const s1 = T(2, 'S1000', 'Pipe rack steel erection', { qty: 140, unit: 'MT', norm: 20, pf: 1.25, crew: 10 });
  const m1 = T(2, 'M1000', 'Set compressor package', { qty: 85, unit: 'MT', norm: 30, pf: 1.2, crew: 8 });
  const m2 = T(2, 'M1010', 'Grout and align compressor', { qty: 2.5, unit: 'm³', norm: 60, pf: 1.2, crew: 4 });
  T(1, '3.3', 'Piping');
  const pp1 = T(2, 'PP1000', 'Pipe erection, 8" to 16"', { qty: 850, unit: 'm', norm: 3.5, pf: 1.25, crew: 12 });
  const pp2 = T(2, 'PP1010', 'Field butt welds, CS STD', { qty: 1200, unit: 'inch-dia', norm: 1.2, pf: 1.25, crew: 8 });
  const pp3 = T(2, 'PP1020', 'Valves, flanged 6"', { qty: 46, unit: 'each', norm: 4.5, pf: 1.25, crew: 4 });
  const pp4 = T(2, 'PP1030', 'Hydrotest and flushing', { qty: 850, unit: 'm', norm: 0.12, pf: 1.25, crew: 6 });
  T(1, '3.4', 'Electrical and instrumentation');
  const ei1 = T(2, 'EI1000', 'Cable tray installation', { qty: 1400, unit: 'm', norm: 0.6, pf: 1.2, crew: 6 });
  const ei2 = T(2, 'EI1010', 'Power and control cable pulling', { qty: 9500, unit: 'm', norm: 0.15, pf: 1.2, crew: 8 });
  const ei3 = T(2, 'EI1020', 'Field instrument installation', { qty: 120, unit: 'each', norm: 4, pf: 1.2, crew: 4 });
  const ei4 = T(2, 'EI1030', 'Terminations', { qty: 640, unit: 'each', norm: 1.5, pf: 1.2, crew: 4 });
  T(0, '4', 'Commissioning');
  const k1 = T(1, 'K1000', 'Loop checks', { qty: 240, unit: 'loop', norm: 3, pf: 1.1, crew: 4 });
  const k2 = T(1, 'K1010', 'Compressor run-in and performance test', { dur: 10, mh: 600 });
  const k3 = T(1, 'K1020', 'Ready for start-up', { type: 'milestone', dur: 0 });
  L(e1, e2); L(e2, e3, 'SS', 10); L(e3, e4); L(e2, e5, 'SS', 5); L(e2, e6, 'SS', 10);
  L(e1, p1); L(e4, p2, 'SS', 5); L(e5, p3, 'SS', 10); L(e6, p4);
  L(e5, c1, 'SS', 10); L(c1, c2); L(c2, c3); L(c1, c4, 'SS', 5);
  L(c4, s1); L(p3, s1); L(c3, m1); L(p1, m1); L(m1, m2);
  L(s1, pp1, 'SS', 10); L(p2, pp1); L(pp1, pp2, 'SS', 5); L(pp2, pp3, 'SS', 10); L(pp2, pp4); L(m2, pp4);
  L(s1, ei1, 'SS', 5); L(ei1, ei2, 'SS', 10); L(p4, ei2); L(ei2, ei3, 'SS', 5); L(ei2, ei4);
  L(ei4, k1); L(pp4, k1, 'FF', 5); L(k1, k2); L(m2, k2); L(k2, k3);
  // progress recorded weekly up to the status date
  const S0 = NX.schedule(p);
  const st = dn(p.status);
  p.tasks.forEach((t, i) => {
    const x = S0.r[i]; if (x.sum || !x.dur) return;
    const a = S0.cal.date(x.es), b = S0.cal.fin(x.es, x.ef);
    if (a > st) return;
    t.as = ds(a);
    const perf = [0.95, 1.05, 0.85, 1, 0.9][i % 5];
    for (let d = a + 4; d <= Math.min(b + 10, st); d += 7) {
      const planned = Math.min(1, (d - a + 1) / (b - a + 1));
      const done = d >= b + 7 * (i % 3) ? 1 : Math.min(1, planned * perf);
      const before = NX.pctAt(t, d - 1);
      const inc = done - before;
      if (inc <= 0.0001) continue;
      const v = t.qty > 0 ? Math.round(inc * t.qty * 10) / 10 : Math.round(inc * 1000) / 10;
      const mh = NX.taskMH(t, p);
      t.rec.push({ d: ds(d), v, ah: mh ? Math.round(inc * mh * (1 / perf) * 1.04) : '' });
    }
  });
  // baseline from the original plan
  const B = {}; p.tasks.forEach((t, i) => { if (!S0.r[i].sum) B[t.id] = { s: ds(S0.es(i)), f: ds(S0.ef(i)), d: S0.r[i].dur }; });
  p.baseline = B; p.baselineAt = p.start;
  p.currency = 'USD';
  NX.cals(p);
  p.cals[0].name = 'Site standard 5-day';
  p.cals[0].shifts = [NX.dayShift(8)];
  {
    const y0 = +p.start.slice(0, 4), PF0 = S0.finishDate, H = [];
    for (let y = y0; y <= y0 + 2; y++) H.push([`${y}-12-24`, 'Christmas Eve (half-day site close)'], [`${y}-12-25`, 'Christmas Day'], [`${y}-12-26`, 'Boxing Day'], [`${y}-12-31`, "New Year's Eve"], [`${y + 1}-01-01`, "New Year's Day"], [`${y}-05-01`, 'Labour Day']);
    p.cals[0].holidays = H.filter(([d]) => dn(d) >= dn(p.start) && dn(d) <= PF0 + 30 && ![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())).map(([d, n]) => ({ d, n }));
  }
  p.cals.push(NX.newCal({ id: 'cal-6x2', name: 'Tie-ins: 6-day, day and night', workdays: [1, 2, 3, 4, 5, 6], holidays: p.cals[0].holidays.map(h => ({ ...h })), shifts: NX.CAL_TEMPLATES.find(t => t.k === '6x2').shifts() }));
  p.cals.push(NX.newCal({ id: 'cal-7d', name: 'Commissioning: 7-day', workdays: [0, 1, 2, 3, 4, 5, 6], shifts: [NX.dayShift(10)] }));
  const P0 = dn(p.start), PF = S0.finishDate, at = k => ds(P0 + k);
  const CR = { sup: ['Supervision', 0, PF - P0], p1: ['Piping crew 1', 28, PF - P0 - 30], p2: ['Piping crew 2', 56, PF - P0 - 60], st: ['Steel and lifting crew', 14, 175], ei: ['E&I crew', 120, PF - P0] };
  [['Ahmed Rahman', 'Foreman', 38, 'sup'], ['Luis Ortega', 'Pipefitter', 31, 'p1'], ['Sanjay Kumar', 'Pipefitter', 30, 'p2'], ['Peter Novak', 'Welder', 34, 'p1'], ['Ravi Menon', 'Welder', 34, 'p1'], ['Tomasz Wilk', 'Welder', 33.5, 'p2'],
   ['James Okafor', 'Rigger', 28, 'st'], ['Daniel Silva', 'Steel erector', 29, 'st'], ['Mohammed Saleh', 'Steel erector', 29, 'st'], ['Anil Thomas', 'Electrician', 32, 'ei'], ['Grace Mensah', 'Electrician', 32, 'ei'],
   ['Kevin Walsh', 'Instrument technician', 35, 'ei'], ['Arjun Nair', 'Scaffolder', 24, 'st'], ['Marco Rossi', 'Crane operator', 36, 'st'], ['Joseph Mathew', 'Helper', 18, 'p1'], ['Samuel Adeyemi', 'Helper', 18, 'p2']]
    .forEach(([name, craft, rate, c]) => NX.addPerson(p, { name, craft, rate, crew: CR[c][0], mob: at(CR[c][1]), demob: at(CR[c][2]), mobCost: c === 'sup' ? 1200 : 650, demobCost: c === 'sup' ? 1200 : 650, added: p.start }));
  [['100 t crawler crane', 'Crane', 'Heavy Lift Rentals', 1, 1450, 'day', 21, 175, 18000, 15000], ['50 t mobile crane', 'Crane', 'Heavy Lift Rentals', 1, 165, 'hour', 120, PF - P0 - 20, 1500, 1500],
   ['20 t excavator', 'Earthmoving', 'Plant Hire Co', 1, 520, 'day', 0, 90, 900, 900], ['Telehandler 4 t', 'Lifting equipment', 'Plant Hire Co', 2, 2600, 'week', 14, PF - P0, 600, 600],
   ['Diesel welding machine 400 A', 'Welding and power', 'Weldpower Supply', 4, 1900, 'month', 28, PF - P0 - 30, 250, 250], ['Generator 200 kVA', 'Welding and power', 'Weldpower Supply', 1, 3800, 'month', 0, PF - P0, 800, 800],
   ['Site offices and welfare cabins', 'Site facilities', 'Modular Space Ltd', 6, 950, 'month', 0, PF - P0, 7500, 6000], ['Hydrotest pump and recorders', 'Rental', 'Test Equipment Hire', 1, 4200, 'lump', 210, 250, 400, 400]]
    .forEach(([desc, cat, supplier, qty, rate, basis, a, b, mc, dc]) => NX.addEquip(p, { desc, cat, supplier, qty, rate, basis, mob: at(a), demob: at(b), mobCost: mc, demobCost: dc, added: p.start }));
  const tk = re => (p.tasks.find(t => !t.sum && re.test(t.name)) || {}).id || '';
  [['PRJ-PRO-PFD-001', 'Process flow diagram, tie-in package', 'Process', 'Drawing', [['A', 'IFR', -20], ['B', 'IFA', -5], ['0', 'AFC', 10]], ''],
   ['PRJ-PIP-ISO-1001', 'Piping isometrics, area 100', 'Piping', 'Drawing', [['A', 'IFR', 10], ['0', 'IFC', 40]], /pipe erection/i],
   ['PRJ-PIP-SPC-001', 'Piping material specification', 'Piping', 'Specification', [['0', 'AFC', -10]], ''],
   ['PRJ-STR-GA-2001', 'Pipe rack general arrangement', 'Structural', 'Drawing', [['A', 'IFR', 0], ['B', 'IFC', 25]], /steel|rack/i],
   ['PRJ-ELE-SLD-3001', 'Single line diagram', 'Electrical', 'Drawing', [['A', 'IFR', 30]], /cable tray/i],
   ['PRJ-INS-IDX-4001', 'Instrument index', 'Instrumentation', 'Document', [['A', 'IFR', 35], ['B', 'IFA', 60]], /field instrument/i],
   ['PRJ-QA-ITP-001', 'Inspection and test plan, piping', 'QA/QC', 'Procedure', [['0', 'IFC', 5]], /hydro|test/i],
   ['PRJ-HSE-PLN-001', 'Lifting plan, 100 t crawler crane', 'HSE', 'Procedure', [['A', 'IFR', 12], ['0', 'IFC', 20]], /lift|steel|erect/i]]
    .forEach(([no, title, disc, type, revs, re]) => { const d = NX.addDoc(p, { no, title, disc, type, act: re ? tk(re) : '', added: p.start }); d.revs = revs.map(([rev, status, k]) => ({ rev, status, date: at(Math.max(0, k)), note: '' })); });
  // the register also plans what is still to come: planned dates for future issues, some already overdue
  for (const d of p.docs) { NX.dciNorm(d); d.plan.forEach((e, k) => { e.pd = ds(dn(d.revs[k].date) - (k % 2 ? 4 : 0)); }); }
  const planAdd = (no, list) => { const d = p.docs.find(x => x.no === no); for (const [rev, status, k] of list) d.plan.push({ rev, status, pd: at(k) }); };
  planAdd('PRJ-ELE-SLD-3001', [['B', 'IFA', 70], ['0', 'IFC', 140]]);
  planAdd('PRJ-INS-IDX-4001', [['0', 'IFC', 150]]);
  [['PRJ-ELE-CS-3002', 'Cable schedule, power and control', 'Electrical', 'Document', 'In-house engineering', [['A', 'IFR', 125], ['0', 'IFC', 150]], /cable pull/i, 10, 10],
   ['PRJ-MEC-DS-5001', 'Compressor package datasheets', 'Mechanical', 'Vendor document', 'Vendor', [['A', 'IFR', 100], ['0', 'AFC', 135]], /set compressor/i, 20, 15],
   ['PRJ-INS-LD-4002', 'Instrument loop diagrams', 'Instrumentation', 'Drawing', 'In-house engineering', [['A', 'IFR', 130], ['B', 'IFA', 150], ['0', 'IFC', 170]], /loop/i, 15, 10]]
    .forEach(([no, title, disc, type, orig, list, re, prep, rv]) => { const d = NX.addDoc(p, { no, title, disc, type, act: tk(re), added: p.start }); Object.assign(d, { orig, prep, rv, plan: [] }); planAdd(no, list); });
  // documents with several revisions, some issued late, some re-issued after comments, some still in progress (planned day, issued day or null)
  const dciProg = [];
  [['PRJ-PIP-GA-1002', 'Piping general arrangement, compressor area', 'Piping', 'Drawing', 'In-house engineering', 15, 10, /pipe erection/i,
     [['A', 'IFR', 30, 32], ['B', 'IFA', 55, 58], ['C', 'IFA', 75, 84, 'Re-issued for approval after client comments'], ['0', 'IFC', 104, null, 60]]],
   ['PRJ-CIV-FD-6001', 'Compressor foundation drawings', 'Civil', 'Drawing', 'In-house engineering', 12, 8, /concrete pour/i,
     [['A', 'IFR', 20, 20], ['0', 'IFC', 45, 47], ['1', 'IFC', 125, null, 30, 'Revised for final vendor loads']]],
   ['PRJ-PRO-HAZ-001', 'HAZOP close-out report', 'Process', 'Report', 'In-house engineering', 10, 10, /run-in/i,
     [['A', 'IFR', 40, 41], ['B', 'IFA', 95, null], ['0', 'AFC', 140, null]]],
   ['PRJ-MEC-VD-5002', 'Compressor vendor GA and foundation loads', 'Mechanical', 'Vendor document', 'Vendor', 20, 15, /set compressor/i,
     [['A', 'IFR', 60, 66], ['B', 'IFA', 90, 90], ['0', 'AFC', 118, null, 50]]],
   ['PRJ-INS-DS-4003', 'Instrument datasheets', 'Instrumentation', 'Datasheet', 'In-house engineering', 15, 10, /field instrument/i,
     [['A', 'IFR', 108, null, 20], ['B', 'IFA', 130, null], ['0', 'IFC', 150, null]]]]
    .forEach(([no, title, disc, type, orig, prep, rv, re, list]) => {
      const d = NX.addDoc(p, { no, title, disc, type, act: tk(re), added: p.start });
      Object.assign(d, { orig, prep, rv, plan: list.map(([rev, status, pk]) => ({ rev, status, pd: at(pk) })),
        revs: list.filter(x => x[3] != null).map(([rev, status, , ik, , note]) => ({ rev, status, date: at(ik), note: note || '' })) });
      for (const [rev, , , ik, pc, note] of list) if (ik == null && pc) dciProg.push([no, rev, pc, note]);
    });
  // material control: base MTO, an IFC revision, purchase orders and some receipts
  {
    const byCode = c => (p.tasks.find(t => t.code === c) || {}).id || '';
    const M = [['PIP-CS-8-STD', 'Pipe, carbon steel seamless', '8"', 'A106 Gr.B STD', 'm', 'Piping', 'PP1000', 220, 240, 85],
      ['PIP-CS-10-STD', 'Pipe, carbon steel seamless', '10"', 'A106 Gr.B STD', 'm', 'Piping', 'PP1000', 260, 270, 110],
      ['PIP-CS-12-STD', 'Pipe, carbon steel seamless', '12"', 'A106 Gr.B STD', 'm', 'Piping', 'PP1000', 190, 180, 140],
      ['PIP-CS-16-STD', 'Pipe, carbon steel seamless', '16"', 'A106 Gr.B STD', 'm', 'Piping', 'PP1000', 160, 160, 210],
      ['FLG-WN-8-300', 'Flange, weld neck RF', '8"', 'A105 Class 300', 'each', 'Piping', 'PP1000', 48, 52, 120],
      ['VLV-GATE-6-300', 'Gate valve, flanged RF', '6"', 'Class 300', 'each', 'Piping', 'PP1020', 30, 32, 1450],
      ['VLV-CHK-6-300', 'Swing check valve, flanged RF', '6"', 'Class 300', 'each', 'Piping', 'PP1020', 14, 14, 980],
      ['STL-BEAM-S355', 'Structural steel, beams and columns', '', 'S355', 'MT', 'Structural', 'S1000', 120, 128, 2600],
      ['STL-BRACE-S355', 'Structural steel, bracing', '', 'S355', 'MT', 'Structural', 'S1000', 14, 14, 2400],
      ['CT-LADDER-300', 'Cable ladder, galvanised', '300 mm', 'HDG', 'm', 'Electrical', 'EI1000', 1400, 1450, 38],
      ['CBL-PWR-4C16', 'Power cable, 4 core', '16 mm²', 'XLPE/SWA', 'm', 'Electrical', 'EI1010', 4200, 4500, 24],
      ['CBL-CTL-12C', 'Control cable, 12 core', '1.5 mm²', 'PVC/SWA', 'm', 'Electrical', 'EI1010', 5300, 5000, 9],
      ['INS-PT', 'Pressure transmitter', '', '4-20 mA HART', 'each', 'Instrumentation', 'EI1020', 60, 60, 1650],
      ['INS-PG', 'Pressure gauge, local', '100 mm', 'SS316', 'each', 'Instrumentation', 'EI1020', 20, 0, 140],
      ['INS-TT', 'Temperature transmitter', '', '4-20 mA HART', 'each', 'Instrumentation', 'EI1020', 40, 44, 1200],
      ['CON-E7018', 'Welding electrodes E7018', '3.2 mm', 'AWS A5.1', 'kg', 'Consumables', 'PP1010', null, 900, 6]];
    const m = NX.mci(p);
    const base = M.filter(x => x[7] != null).map(x => ({ code: x[0], desc: x[1], size: x[2], spec: x[3], unit: x[4], disc: x[5], act: byCode(x[6]), qty: x[7] }));
    NX.mtoApply(p, base, true, { rev: '0', d: at(20), reason: 'Base MTO', note: 'From the FEED take-off' });
    NX.mciBase(p); m.base.d = at(20);
    const ifc = M.filter(x => x[8] > 0).map(x => ({ code: x[0], desc: x[1], size: x[2], spec: x[3], unit: x[4], disc: x[5], act: byCode(x[6]), qty: x[8] }));
    NX.mtoApply(p, ifc, true, { rev: '1', d: at(95), reason: 'Design development', note: 'IFC isometrics and cable schedule' });
    // later MTOs by source: a GA drawing (two revisions, the second replaces the first), a site top-up, and the foundation drawings
    { const dId = no => p.docs.find(x => x.no === no).id, L = (...a) => a.map(([code, qty, o]) => ({ code, qty, ...(o || {}) }));
      NX.mtoApply(p, L(['PIP-CS-8-STD', 36], ['PIP-CS-10-STD', 20], ['FLG-WN-8-300', 6], ['VLV-GATE-6-300', 2]), false, { rev: '2', d: at(97), reason: 'Document revision', note: 'Compressor area piping, take-off from the GA', doc: dId('PRJ-PIP-GA-1002'), sname: 'PRJ-PIP-GA-1002', srev: 'B' });
      NX.mtoApply(p, L(['CON-E7018', 150], ['PIP-CS-8-STD', 12]), false, { rev: '3', d: at(100), reason: 'Top-up', note: 'Extra electrodes and pipe for field routing', src: 'Site top-up 1', sname: 'Site top-up 1' });
      NX.mtoApply(p, L(['PIP-CS-8-STD', 40], ['PIP-CS-10-STD', 24], ['FLG-WN-8-300', 8]), false, { rev: '4', d: at(104), reason: 'Document revision', note: 'GA re-issued after client comments: gate valves moved to the main MTO', doc: dId('PRJ-PIP-GA-1002'), sname: 'PRJ-PIP-GA-1002', srev: 'C' });
      NX.mtoApply(p, L(['REB-B500-16', 18.6, { desc: 'Rebar, deformed bar', size: '16 mm', spec: 'B500B', unit: 'MT', disc: 'Civil', act: byCode('C1010') }], ['REB-B500-12', 6.4, { desc: 'Rebar, deformed bar', size: '12 mm', spec: 'B500B', unit: 'MT', disc: 'Civil', act: byCode('C1010') }]), false,
        { rev: '5', d: at(108), reason: 'Document revision', note: 'Foundation reinforcement schedule', doc: dId('PRJ-CIV-FD-6001'), sname: 'PRJ-CIV-FD-6001', srev: '0' }); }
    const id = c => m.items.find(it => it.code === c).id, rate = c => M.find(x => x[0] === c)[9];
    const ms = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { p: v[0] != null ? at(v[0]) : '', f: v[1] != null ? at(v[1]) : '', a: v[2] != null ? at(v[2]) : '' }]));
    const po = (no, supplier, d, lines, mso, rcv) => { const P = { id: 'po-' + NX.uid(), no, supplier, date: at(d), lines: lines.map(([c, q]) => ({ id: 'pl-' + NX.uid(), item: id(c), qty: q, rate: rate(c) })), ms: ms(mso), rcv: [], notes: '' };
      (rcv || []).forEach(([c, q, k]) => P.rcv.push({ id: 'rc-' + NX.uid(), d: at(k), line: P.lines.find(l => l.item === id(c)).id, qty: q, note: '' })); m.pos.push(P); };
    po('PO-1001', 'Coastal Pipe Supply', 32, [['PIP-CS-8-STD', 227], ['PIP-CS-10-STD', 268], ['PIP-CS-12-STD', 196], ['PIP-CS-16-STD', 165], ['FLG-WN-8-300', 48]],
      { placed: [30, null, 32], vdr: [50, null, 55], fat: [90, null, 96], rfs: [105, 112, null], ship: [115, 124, null], dlv: [135, 145, null] });
    po('PO-1002', 'Valve Works', 40, [['VLV-GATE-6-300', 30], ['VLV-CHK-6-300', 14]],
      { placed: [38, null, 40], vdr: [60, null, 74], fat: [120, 150, null], rfs: [130, 160, null], ship: [140, 168, null], dlv: [150, 185, null] });
    po('PO-1003', 'North Steel Fabricators', 25, [['STL-BEAM-S355', 123], ['STL-BRACE-S355', 14.3]],
      { placed: [24, null, 25], vdr: [40, null, 44], fat: [70, null, 76], rfs: [75, null, 82], ship: [78, null, 86], dlv: [80, 125, null] }, [['STL-BEAM-S355', 90, 92], ['STL-BRACE-S355', 14.3, 92]]);
    po('PO-1004', 'Delta Cables', 45, [['CT-LADDER-300', 1470], ['CBL-PWR-4C16', 4410], ['CBL-CTL-12C', 5565]],
      { placed: [44, null, 45], vdr: [55, null, 58], fat: [85, null, 88], rfs: [92, null, 95], ship: [96, null, 99], dlv: [100, null, 104] }, [['CT-LADDER-300', 1470, 104], ['CBL-PWR-4C16', 4410, 104], ['CBL-CTL-12C', 5565, 104]]);
    po('PO-1005', 'Precision Instruments', 70, [['INS-PT', 62], ['INS-PG', 21], ['INS-TT', 41]],
      { placed: [68, null, 70], vdr: [85, null, 90], fat: [130, 132, null], rfs: [140, 142, null], ship: [145, 147, null], dlv: [150, 152, null] });
    const C2 = { 'PO-1001': [['R. Costa', 'orders@coastal-pipe.example', '+1 555 0101'], ['M. Haddad', 'expediting@nexus-project.example', '+1 555 0199']], 'PO-1002': [['L. Fernandes', 'sales@valveworks.example', '+1 555 0102'], ['M. Haddad', 'expediting@nexus-project.example', '+1 555 0199']],
      'PO-1003': [['J. Berg', 'projects@northsteel.example', '+1 555 0103'], ['S. Iyer', 'expediting@nexus-project.example', '+1 555 0198']], 'PO-1004': [['K. Osei', 'cables@delta.example', '+1 555 0104'], ['S. Iyer', 'expediting@nexus-project.example', '+1 555 0198']],
      'PO-1005': [['E. Novak', 'orders@precision-inst.example', '+1 555 0105'], ['M. Haddad', 'expediting@nexus-project.example', '+1 555 0199']] };
    for (const P of m.pos) { const c = C2[P.no]; P.vc = { name: c[0][0], email: c[0][1], phone: c[0][2] }; P.xc = { name: c[1][0], email: c[1][1], phone: c[1][2] }; for (const l of P.lines) l.kind = 'Material'; }
    const sp = (no, arr) => { const P = m.pos.find(o => o.no === no); for (const [kind, code, desc, size, unit, qty, rate] of arr) P.lines.push({ id: 'pl-' + NX.uid(), kind, item: '', code, desc, size, unit, qty, rate, note: '' }); };
    sp('PO-1002', [['Commissioning spare', 'SP-VLV-GSK-6', 'Gasket set for 6" gate and check valves', '6" Class 300', 'set', 8, 45], ['Operating spare', 'SP-VLV-SEAT-6', 'Seat and seal kit, 2-year operation', '6"', 'set', 6, 180]]);
    sp('PO-1005', [['Commissioning spare', 'SP-PT-MAN', '3-valve manifold, spare', 'SS316', 'each', 4, 210], ['Operating spare', 'SP-PT-MOD', 'Transmitter electronics module', '4-20 mA HART', 'each', 3, 620], ['Special tool', 'TL-HART', 'HART communicator', '', 'each', 1, 2800]]);
    const lineOf = (no, c) => { const P = m.pos.find(o => o.no === no); return { po: P.id, line: P.lines.find(l => l.item === id(c)).id, item: id(c) }; };
    const tg = (no, c, qty, n, heat, cert, loc, k) => NX.addTags(p, { ...lineOf(no, c), qty, heat, cert, loc }, n, at(k));
    const tb = [...tg('PO-1003', 'STL-BEAM-S355', 30, 1, 'H-77120', 'MTC-NS-4410', 'Laydown A, row 1', 93), ...tg('PO-1003', 'STL-BEAM-S355', 30, 1, 'H-77121', 'MTC-NS-4411', 'Laydown A, row 2', 93), ...tg('PO-1003', 'STL-BEAM-S355', 30, 1, 'H-77134', 'MTC-NS-4412', 'Laydown A, row 3', 93)];
    tg('PO-1003', 'STL-BRACE-S355', 14.3, 1, 'H-77140', 'MTC-NS-4413', 'Laydown A, row 4', 93);
    const tl = tg('PO-1004', 'CT-LADDER-300', 735, 2, 'B-5521', 'COC-DC-118', 'Store 2, bay 3', 105);
    tg('PO-1004', 'CBL-PWR-4C16', 1102.5, 4, 'DRUM-P', 'TR-DC-2207', 'Cable yard, row 1', 105); tg('PO-1004', 'CBL-CTL-12C', 1113, 4, 'DRUM-C', 'TR-DC-2208', 'Cable yard, row 2', 105);
    m.tags.forEach((t, k) => { if (/^DRUM/.test(t.heat)) t.heat = t.heat + '-' + String(k).padStart(2, '0'); });
    const DW = (no, rev, title, lines) => { const d = { id: 'dw-' + NX.uid(), no, rev, title, lines: lines.map(([c, q]) => ({ item: id(c), qty: q })) }; m.dwgs.push(d); return d; };
    const g1 = DW('PRJ-STR-GA-2001', 'B', 'Pipe rack general arrangement, bays 1 to 4', [['STL-BEAM-S355', 60], ['STL-BRACE-S355', 7]]);
    DW('PRJ-STR-GA-2002', 'A', 'Pipe rack general arrangement, bays 5 to 8', [['STL-BEAM-S355', 68], ['STL-BRACE-S355', 7]]);
    const e1 = DW('PRJ-ELE-CS-3002', 'A', 'Cable schedule and tray layout, rack level 1', [['CT-LADDER-300', 800], ['CBL-PWR-4C16', 2100], ['CBL-CTL-12C', 2400]]);
    DW('PRJ-PIP-ISO-1001-01', 'A', 'Isometric, compressor discharge 8"', [['PIP-CS-8-STD', 60], ['FLG-WN-8-300', 12], ['VLV-GATE-6-300', 2]]);
    const is = (d, tag, item, qty, k, to) => m.issues.push({ id: 'is-' + NX.uid(), d: at(k), item: id(item), qty, tag, dwg: d.id, to, note: '' });
    is(g1, tb[0].id, 'STL-BEAM-S355', 30, 105, 'Steel and lifting crew'); is(g1, tb[1].id, 'STL-BEAM-S355', 30, 105, 'Steel and lifting crew');
    is(e1, tl[0].id, 'CT-LADDER-300', 735, 110, 'E&I crew'); is(e1, tl[1].id, 'CT-LADDER-300', 65, 110, 'E&I crew');
  }
  p.norms = [{ a: 'Pipe supports, fabricate and install', u: 'kg', v: 0.12 }, { a: 'Cable gland and terminate, 4 core power', u: 'each', v: 1.6 }, { a: 'Hydrotest, per test pack', u: 'pack', v: 48 }, { a: 'Grout under baseplate, epoxy', u: 'm³', v: 38 }];
  const note = (c, n) => { const t = p.tasks.find(o => o.code === c); if (t) t.notes = n; };
  note('P1000', 'Long lead: compressor package from the OEM. Weekly expediting call on Tuesdays; FAT witness by client.');
  note('S1000', 'Second steel shipment slipped (PO-1003). Erect bays 1 to 4 first from stock on site.');
  note('PP1020', 'Valves on PO-1002 forecast late; check the MCI tab before starting.');
  note('K1020', 'Contractual milestone: ready for start-up. Liquidated damages apply after the deadline.');
  note('EI1010', 'Pull from drums tagged on the Material ID tab; issue by cable schedule.');
  for (const d of p.docs) for (const r of d.revs) { r.sample = true; r.name = d.no + '_Rev' + r.rev + '.pdf'; r.size = NX.dciSampleFile(p, d, r).length; }
  for (const r of p.mci.revs) r.file = { sample: true, name: 'MTO_Rev' + r.rev + '.csv', size: NX.mtoAtRev(p, r.rev).length };
  // project team, top down
  {
    const by = {}, C = 'EPC contractor';
    [['Daniel Okafor', 'Project Director', 'Management', '', C], ['Maria Lindqvist', 'Project Manager', 'Management', 'Project Director', C],
     ['Hannah Weber', 'Client Representative', 'Client', '', 'Owner (client)'], ['Ravi Menon', 'Engineering Manager', 'Engineering', 'Project Manager', C],
     ['Sofia Costa', 'Procurement Manager', 'Procurement', 'Project Manager', C], ['Tom Brennan', 'Construction Manager', 'Construction', 'Project Manager', C],
     ['Aisha Rahman', 'Project Controls Manager', 'Project controls', 'Project Manager', C], ['Lucas Moreau', 'HSE Manager', 'HSE', 'Project Manager', C],
     ['Priya Nair', 'QA/QC Manager', 'QA/QC', 'Project Manager', C], ['Ken Watanabe', 'Commissioning Manager', 'Commissioning', 'Project Manager', C],
     ['Elena Petrova', 'Lead Process Engineer', 'Engineering', 'Engineering Manager', C], ['Omar Haddad', 'Lead Piping Engineer', 'Engineering', 'Engineering Manager', C], ['Grace Liu', 'Lead Electrical Engineer', 'Engineering', 'Engineering Manager', C],
     ['Marco Rossi', 'Buyer', 'Procurement', 'Procurement Manager', C], ['Fatima Zahra', 'Expediter', 'Procurement', 'Procurement Manager', C],
     ['Jack Murphy', 'Site Manager', 'Construction', 'Construction Manager', C], ['Ahmed Saleh', 'Piping Supervisor', 'Construction', 'Site Manager', C], ['Peter Novak', 'E&I Supervisor', 'Construction', 'Site Manager', C], ['Carlos Mendes', 'Civil Supervisor', 'Construction', 'Site Manager', 'Groundworks Ltd (subcontractor)'],
     ['Nadia Karim', 'Planning Engineer', 'Project controls', 'Project Controls Manager', C], ['Ben Carter', 'Document Controller', 'Project controls', 'Project Controls Manager', C],
     ['Sam Osei', 'HSE Officer', 'HSE', 'HSE Manager', C], ['Ivan Horvat', 'Welding Inspector', 'QA/QC', 'QA/QC Manager', C], ['Mei Tanaka', 'Commissioning Engineer', 'Commissioning', 'Commissioning Manager', C]]
      .forEach(([name, role, dept, up, company]) => { by[role] = NX.orgAdd(p, { name, role, dept, company, parent: up ? by[up].id : '', email: name.toLowerCase().replace(/[^a-z]+/g, '.') + '@example.com' }); });
  }
  // deliverables block in the Scheduler: one activity per revision, linked in sequence and to the activity that needs the document
  NX.dciPlanSchedule(p);
  for (const [no, rev, pc, note] of dciProg) {
    const d = p.docs.find(x => x.no === no), e = d.plan.find(x => x.rev === rev), t = e && p.tasks.find(x => x.id === e.tid); if (!t) continue;
    t.as = at(100); t.rec = [{ d: at(104), v: Math.round(pc / 2), ah: '' }, { d: at(110), v: pc - Math.round(pc / 2), ah: '' }];
    if (note) t.notes = note;
  }
  // issued revisions took their preparation or review time before the issue date
  for (const t of p.tasks) if (t.dciDoc && t.af && t.as === t.af) t.as = ds(dn(t.af) - Math.max(1, Math.round((+t.dur || 1) * 7 / 5) - 1));
  { const S1 = NX.schedule(p); p.tasks.forEach((t, i) => { if (S1.r[i].sum || p.baseline[t.id] || !t.dciDoc) return;
      const d = p.docs.find(x => x.id === t.dciDoc), e = d && d.plan.find(x => x.tid === t.id), f = e && e.pd ? e.pd : ds(S1.ef(i));
      p.baseline[t.id] = { s: ds(dn(f) - Math.max(0, Math.round(S1.r[i].dur * 7 / 5) - 1)), f, d: S1.r[i].dur }; }); }
  NX.wfStarter(p);
  p.exv = NX.EXAMPLE_V;
  p.deadline = ds(NX.schedule(p).finishDate);
  return p;
};

/* Org chart: the project team, top down. Each person reports to one other person (or is at the top). */
NX.ORG_DEPTS = [['Management', '#2563eb'], ['Engineering', '#4f46e5'], ['Procurement', '#0284c7'], ['Construction', '#d97706'], ['HSE', '#16a34a'], ['QA/QC', '#e11d48'], ['Project controls', '#7c3aed'], ['Commissioning', '#0891b2'], ['Client', '#475569'], ['Subcontractor', '#a16207'], ['Other', '#64748b']];
NX.ORG_ROLES = ['Project Director', 'Project Manager', 'Deputy Project Manager', 'Engineering Manager', 'Procurement Manager', 'Construction Manager', 'Site Manager', 'HSE Manager', 'QA/QC Manager', 'Project Controls Manager', 'Commissioning Manager', 'Planning Engineer', 'Cost Engineer', 'Document Controller', 'Lead Process Engineer', 'Lead Mechanical Engineer', 'Lead Piping Engineer', 'Lead Civil / Structural Engineer', 'Lead Electrical Engineer', 'Lead Instrument Engineer', 'Buyer', 'Expediter', 'Logistics Coordinator', 'Materials Controller', 'Piping Supervisor', 'Mechanical Supervisor', 'E&I Supervisor', 'Civil Supervisor', 'Steel Erection Supervisor', 'HSE Officer', 'QC Inspector', 'Welding Inspector', 'Commissioning Engineer', 'Client Representative', 'Foreman', 'Storekeeper'];
NX.orgDept = d => NX.ORG_DEPTS.find(x => x[0] === d) || NX.ORG_DEPTS[NX.ORG_DEPTS.length - 1];
/* ---------- approval workflows: L1, L2, L3 ---------- */
NX.WF_LEVELS = ['L1', 'L2', 'L3'];
NX.WF_TYPES = [
  ['Schedule baseline', 'Approve the schedule before it is baselined', ['Planning Engineer', 'Project Controls Manager', 'Project Manager']],
  ['Progress update', 'Monthly progress, forecast and recovery plan', ['Planning Engineer', 'Project Controls Manager', 'Project Manager']],
  ['Document issue (DCI)', 'Deliverables before they are issued to the client', ['Document Controller', 'Engineering Manager', 'Project Manager']],
  ['Purchase order', 'Commitments to vendors', ['Buyer', 'Procurement Manager', 'Project Director']],
  ['Material issue to site', 'Tagged material released from stores', ['Site Manager', 'Construction Manager', 'Project Manager']],
  ['Inspection and test release', 'ITP hold points and test packs', ['QA/QC Manager', 'Construction Manager', 'Client Representative']],
  ['Change order / variation', 'Scope, cost and time changes', ['Project Controls Manager', 'Project Manager', 'Project Director']]];
NX.EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
NX.wf = p => { p.wf = p.wf || []; if (p.wfSeq == null) p.wfSeq = p.wf.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, '')) || 0), 0); return p.wf; };
NX.wfLevel = o => ({ desig: String((o && o.desig) || '').trim(), name: String((o && o.name) || '').trim(), email: String((o && o.email) || '').trim() });
NX.wfAdd = (p, o = {}) => {
  NX.wf(p); p.wfSeq++;
  const w = { id: 'WF-' + String(p.wfSeq).padStart(2, '0'), name: String(o.name || '').trim(), scope: String(o.scope || '').trim(), levels: [0, 1, 2].map(i => NX.wfLevel((o.levels || [])[i])) };
  p.wf.push(w); return w;
};
// fill an empty level's name and email from the org chart, by designation
NX.wfFill = (p, w) => {
  let n = 0;
  for (const l of w.levels) {
    if (!l.desig || l.name) continue;
    const o = (p.org || []).find(x => x.name && x.role.toLowerCase() === l.desig.toLowerCase());
    if (o) { l.name = o.name; if (!l.email) l.email = o.email || ''; n++; }
  }
  return n;
};
NX.wfStarter = p => {
  const have = new Set(NX.wf(p).map(w => w.name.toLowerCase())), out = [];
  for (const [name, scope, roles] of NX.WF_TYPES) if (!have.has(name.toLowerCase())) { const w = NX.wfAdd(p, { name, scope, levels: roles.map(desig => ({ desig })) }); NX.wfFill(p, w); out.push(w); }
  return out;
};
// what is missing on one level, and on the workflow
NX.wfLevelIssues = l => {
  const m = [];
  if (!l.desig) m.push('designation'); if (!l.name) m.push('name');
  if (!l.email) m.push('email ID'); else if (!NX.EMAIL_RE.test(l.email)) m.push('a valid email ID');
  return m;
};
NX.wfStatus = w => {
  const bad = w.levels.map((l, i) => [NX.WF_LEVELS[i], NX.wfLevelIssues(l)]).filter(x => x[1].length);
  return { ok: !bad.length && !!w.name, done: 3 - bad.length, issues: [...(w.name ? [] : ['Workflow name']), ...bad.map(([k, m]) => k + ': needs ' + m.join(', '))] };
};
NX.wfRows = p => [['ID', 'Workflow', 'Applies to', ...NX.WF_LEVELS.flatMap(k => [k + ' designation', k + ' name', k + ' email ID']), 'Status'],
  ...NX.wf(p).map(w => { const s = NX.wfStatus(w); return [w.id, w.name, w.scope, ...w.levels.flatMap(l => [l.desig, l.name, l.email]), s.ok ? 'Complete' : s.issues.join('; ')]; })];

NX.org = p => { p.org = p.org || []; if (p.orgSeq == null) p.orgSeq = p.org.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, '')) || 0), 0); return p.org; };
NX.orgAdd = (p, o) => {
  NX.org(p); p.orgSeq++;
  const x = { id: 'OR-' + String(p.orgSeq).padStart(3, '0'), name: String(o.name || '').trim(), role: String(o.role || '').trim(), dept: o.dept || 'Other', company: String(o.company || '').trim(), email: String(o.email || '').trim(), phone: String(o.phone || '').trim(), parent: o.parent || '', note: String(o.note || '').trim() };
  p.org.push(x); return x;
};
/* Children by parent; a person whose manager is missing (or who would close a loop) is shown at the top. */
NX.orgTree = p => {
  const L = NX.org(p), ids = new Set(L.map(x => x.id)), kids = new Map(), roots = [];
  const up = x => { const seen = new Set([x.id]); let c = x; while (c && c.parent && ids.has(c.parent)) { if (seen.has(c.parent)) return false; seen.add(c.parent); c = L.find(o => o.id === c.parent); } return true; };
  for (const x of L) { if (x.parent && ids.has(x.parent) && up(x)) { if (!kids.has(x.parent)) kids.set(x.parent, []); kids.get(x.parent).push(x); } else roots.push(x); }
  const depth = (x, d) => Math.max(d, ...(kids.get(x.id) || []).map(k => depth(k, d + 1)));
  const levels = roots.length ? Math.max(...roots.map(r => depth(r, 1))) : 0;
  return { kids, roots, levels };
};
NX.orgSub = (p, id) => { const T = NX.orgTree(p), out = new Set([id]), walk = i => (T.kids.get(i) || []).forEach(k => { out.add(k.id); walk(k.id); }); walk(id); return out; };
NX.orgCanMove = (p, id, parent) => !parent || !NX.orgSub(p, id).has(parent);
NX.orgRemove = (p, id) => { const x = NX.org(p).find(o => o.id === id); if (!x) return; for (const k of p.org) if (k.parent === id) k.parent = x.parent || ''; p.org = p.org.filter(o => o.id !== id); };
NX.orgRows = p => { const L = NX.org(p), nm = id => { const o = L.find(x => x.id === id); return o ? o.name || o.role : ''; };
  return [['ID', 'Name', 'Role', 'Department', 'Reports to', 'Company', 'Email', 'Phone', 'Notes'], ...L.map(x => [x.id, x.name, x.role, x.dept, nm(x.parent), x.company, x.email, x.phone, x.note])]; };
NX.orgTemplateRows = () => [['Name', 'Role', 'Department', 'Reports to', 'Company', 'Email', 'Phone', 'Notes'],
  ['A. Person', 'Project Manager', 'Management', '', 'EPC contractor', '', '', ''], ['B. Person', 'Construction Manager', 'Construction', 'A. Person', 'EPC contractor', '', '', 'Reports to can be a name or a role']];
/* A starting structure for a typical EPC project: roles only, names to fill in. */
NX.ORG_STARTER = [['Project Director', 'Management', ''], ['Project Manager', 'Management', 'Project Director'], ['Engineering Manager', 'Engineering', 'Project Manager'], ['Procurement Manager', 'Procurement', 'Project Manager'], ['Construction Manager', 'Construction', 'Project Manager'], ['Project Controls Manager', 'Project controls', 'Project Manager'], ['HSE Manager', 'HSE', 'Project Manager'], ['QA/QC Manager', 'QA/QC', 'Project Manager'], ['Commissioning Manager', 'Commissioning', 'Project Manager'], ['Planning Engineer', 'Project controls', 'Project Controls Manager'], ['Document Controller', 'Project controls', 'Project Controls Manager'], ['Site Manager', 'Construction', 'Construction Manager']];
NX.orgStarter = (p, company) => { const by = {}; for (const [role, dept, up] of NX.ORG_STARTER) by[role] = NX.orgAdd(p, { name: '', role, dept, company: company || '', parent: up ? by[up].id : '' }); };
/* Upload: one row per person; Reports to is a name or a role. Rows matching an existing name are updated. */
NX.orgFromTable = (p, rows) => {
  const H = (rows[0] || []).map(h => String(h).toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...k) => H.findIndex(h => k.some(x => h === x || h.startsWith(x)));
  const c = { name: col('name', 'fullname', 'person'), role: col('role', 'position', 'title', 'designation'), dept: col('department', 'dept', 'function', 'discipline'), up: col('reportsto', 'reporting', 'manager', 'supervisor', 'lineman'), co: col('company', 'organisation', 'organization', 'employer'), em: col('email', 'mail'), ph: col('phone', 'mobile', 'tel', 'contact'), note: col('notes', 'note', 'remarks') };
  const out = { add: [], upd: [], warn: [] };
  if (c.name < 0 && c.role < 0) { out.warn.push('No Name or Role column found'); return out; }
  rows.slice(1).forEach((r, k) => {
    const g = i => i < 0 ? '' : String(r[i] ?? '').trim();
    const o = { name: g(c.name), role: g(c.role), up: g(c.up), company: g(c.co), email: g(c.em), phone: g(c.ph), note: g(c.note), row: k + 2 };
    if (!o.name && !o.role) return;
    const dv = g(c.dept); if (dv) { const d = NX.ORG_DEPTS.find(x => x[0].toLowerCase() === dv.toLowerCase()); o.dept = d ? d[0] : 'Other'; if (!d) out.warn.push(`Row ${k + 2}: department "${dv}" is shown as Other`); }
    const ex = o.name && NX.org(p).find(x => x.name.toLowerCase() === o.name.toLowerCase());
    if (ex) out.upd.push({ x: ex, o }); else out.add.push(o);
  });
  const all = [...NX.org(p).map(x => ({ name: x.name, role: x.role })), ...out.add];
  for (const o of [...out.add, ...out.upd.map(u => u.o)]) if (o.up && !all.some(x => (x.name && x.name.toLowerCase() === o.up.toLowerCase()) || (x.role && x.role.toLowerCase() === o.up.toLowerCase()))) out.warn.push(`Row ${o.row}: reports to "${o.up}" is not in the list; shown at the top`);
  return out;
};
NX.orgApplyTable = (p, res) => {
  const made = [];
  for (const o of res.add) made.push([NX.orgAdd(p, { ...o, dept: o.dept || 'Other' }), o]);
  for (const { x, o } of res.upd) { for (const f of ['role', 'company', 'email', 'phone', 'note']) if (o[f]) x[f] = o[f]; if (o.dept) x.dept = o.dept; made.push([x, o]); }
  const L = NX.org(p), find = v => { const s = v.toLowerCase(); return L.find(x => x.name && x.name.toLowerCase() === s) || L.find(x => x.role && x.role.toLowerCase() === s); };
  for (const [x, o] of made) if (o.up) { const m = find(o.up); if (m && m.id !== x.id && NX.orgCanMove(p, x.id, m.id)) x.parent = m.id; }
};

/* A user's own copy of an older example: fill the sections that are still empty with the
   current example's sample data. Tasks are matched by activity code; nothing already filled is changed. */
NX.topUpExample = p => {
  if (!p || p.example || p.exFill === NX.EXAMPLE_V || !/gas compression station expansion/i.test(p.name || '')) return [];
  const E = NX.example(), map = {}, done = [];
  for (const t of E.tasks) { const o = (p.tasks || []).find(x => x.code === t.code); map[t.id] = o ? o.id : ''; }
  const fix = v => { let j = JSON.stringify(v); for (const k in map) j = j.split('"' + k + '"').join('"' + map[k] + '"'); return JSON.parse(j); };
  const empty = a => !Array.isArray(a) || !a.length;
  if (empty(p.docs)) { p.docs = fix(E.docs); done.push('DCI documents'); }
  if (!p.mci || empty(p.mci.items)) { p.mci = fix(E.mci); done.push('MCI materials, POs and material tags'); }
  else {
    const m = p.mci, ids = new Set(m.items.map(x => x.id)), fits = E.mci.items.every(x => ids.has(x.id));
    if (fits && empty(m.pos)) { m.pos = fix(E.mci.pos); done.push('purchase orders'); }
    if (fits && empty(m.tags) && empty(m.dwgs) && !empty(m.pos) && m.pos.every(x => E.mci.pos.some(y => y.id === x.id))) {
      m.tags = fix(E.mci.tags); m.dwgs = fix(E.mci.dwgs); m.tagSeq = E.mci.tagSeq; m.issues = (m.issues || []).concat(fix(E.mci.issues.filter(x => x.tag || x.dwg))); done.push('material tags and drawings');
    }
    for (const r of m.revs || []) if (!r.file && E.mci.revs.some(x => x.rev === r.rev)) r.file = fix(E.mci.revs.find(x => x.rev === r.rev).file);
  }
  if (empty(p.norms)) { p.norms = E.norms; done.push('custom norms'); }
  if (empty(p.org)) { p.org = E.org; p.orgSeq = E.orgSeq; done.push('org chart'); }
  if (empty(p.wf)) { p.wf = E.wf; p.wfSeq = E.wfSeq; done.push('approval workflows'); }
  for (const c of E.cals) { const o = (p.cals || []).find(x => x.id === c.id); if (o && empty(o.holidays) && !empty(c.holidays)) { o.holidays = c.holidays; done.push('holidays on ' + o.name); } }
  if (empty(p.people) && !empty(E.people)) { p.people = E.people; p.mpSeq = E.mpSeq; done.push('people'); }
  if (empty(p.equip) && !empty(E.equip)) { p.equip = E.equip; p.eqSeq = E.eqSeq; done.push('equipment'); }
  let n = 0; for (const t of E.tasks) if (t.notes) { const o = (p.tasks || []).find(x => x.code === t.code); if (o && !o.notes) { o.notes = t.notes; n++; } }
  if (n) done.push('activity notes');
  if (!p.currency && E.currency) p.currency = E.currency;
  p.exFill = NX.EXAMPLE_V;
  return done;
};
})();
