// Generates two consecutive monthly updates of a fictional compressor-station EPC project
// as valid Primavera P6 XER files (public/samples/*.xer). The data is synthetic and contains
// deliberate quality issues so the demo shows real findings.
// Usage: node tools/make-sample.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const HOL = new Set(['2026-12-25', '2027-01-01', '2026-04-03']);
const START = Date.UTC(2026, 2, 2); // Mon 2 Mar 2026 (NTP)
const WD = []; // working-day index -> epoch ms (midnight UTC)
for (let d = START; WD.length < 900; d += 86400000) {
  const dow = new Date(d).getUTCDay();
  const iso = new Date(d).toISOString().slice(0, 10);
  if (dow !== 0 && dow !== 6 && !HOL.has(iso)) WD.push(d);
}
const at = (i, h) => { const d = new Date(WD[Math.max(0, i)] + h * 3600000); return d.toISOString().slice(0, 16).replace('T', ' '); };
const sDate = (i) => at(i, 8);
const fDate = (i) => at(i - 1, 17); // finish index is exclusive

// code, name, wbs, duration (working days), type, preds ["CODE" | "CODE:SS:5"], resources
const NET = [
  ['M1000', 'Notice to Proceed', 'MS', 0, 'TT_Mile', []],
  ['L1000', 'Project management & supervision (LOE)', 'MS', 0, 'TT_LOE', ['M1000:SS:0']],
  ['E1000', 'Site survey & geotechnical investigation', 'ENG', 10, 'TT_Task', ['M1000']],
  ['E1010', 'Process design basis', 'ENG', 15, 'TT_Task', ['M1000']],
  ['E1020', 'P&IDs — issued for design', 'ENG', 20, 'TT_Task', ['E1010']],
  ['E1030', 'Plot plan & equipment layout', 'ENG', 15, 'TT_Task', ['E1020:SS:5']],
  ['E1040', 'Civil & structural design', 'ENG', 30, 'TT_Task', ['E1000', 'E1030']],
  ['E1050', 'Piping design & isometrics', 'ENG', 40, 'TT_Task', ['E1030']],
  ['E1060', 'Electrical design', 'ENG', 30, 'TT_Task', ['E1020']],
  ['E1070', 'Instrumentation & control design', 'ENG', 35, 'TT_Task', ['E1020']],
  ['E1080', 'Compressor package specification & RFQ', 'ENG', 10, 'TT_Task', ['E1020']],
  ['E1090', 'IFC drawings — civil & structural', 'ENG', 10, 'TT_Task', ['E1040']],
  ['E1100', 'IFC drawings — piping', 'ENG', 10, 'TT_Task', ['E1050']],
  ['E1110', 'IFC drawings — electrical & instrumentation', 'ENG', 10, 'TT_Task', ['E1060', 'E1070']],
  ['M1010', 'Engineering complete', 'MS', 0, 'TT_FinMile', ['E1090', 'E1100', 'E1110']],
  ['P1000', 'Compressor package — bid evaluation & award', 'PRC', 20, 'TT_Task', ['E1080']],
  ['P1010', 'Compressor package — vendor data & manufacture', 'PRC', 120, 'TT_Task', ['P1000']],
  ['P1020', 'Compressor package — FAT & shipping', 'PRC', 25, 'TT_Task', ['P1010']],
  ['P1030', 'Piping bulk materials — order & delivery', 'PRC', 60, 'TT_Task', ['E1050:SS:20']],
  ['P1040', 'Valves & specials — order & delivery', 'PRC', 70, 'TT_Task', ['E1050:SS:25']],
  ['P1050', 'Electrical equipment (MCC, transformers)', 'PRC', 80, 'TT_Task', ['E1060:SS:15']],
  ['P1060', 'Instruments & DCS — order & delivery', 'PRC', 75, 'TT_Task', ['E1070:SS:15']],
  ['P1070', 'Structural steel — fabrication & delivery', 'PRC', 45, 'TT_Task', ['E1090']],
  ['C1000', 'Site mobilisation', 'CIV', 10, 'TT_Task', ['E1000'], ['LAB-CIV']],
  ['C1010', 'Site clearance & grading', 'CIV', 15, 'TT_Task', ['C1000'], ['LAB-CIV', 'EQP']],
  ['C1020', 'Piling', 'CIV', 25, 'TT_Task', ['C1010', 'E1090'], ['LAB-CIV', 'EQP']],
  ['C1030', 'Compressor foundation', 'CIV', 30, 'TT_Task', ['C1020'], ['LAB-CIV']],
  ['C1040', 'Equipment foundations', 'CIV', 20, 'TT_Task', ['C1020:SS:10'], ['LAB-CIV']],
  ['C1050', 'Pipe rack foundations', 'CIV', 15, 'TT_Task', ['C1020:SS:5'], ['LAB-CIV']],
  ['C1060', 'Underground piping & drainage', 'CIV', 20, 'TT_Task', ['C1010', 'E1100'], ['LAB-CIV']],
  ['C1070', 'Control room & MCC building', 'CIV', 50, 'TT_Task', ['C1040'], ['LAB-CIV']],
  ['C1080', 'Roads & paving', 'CIV', 20, 'TT_Task', ['C1060']],
  ['C1090', 'Fencing & landscaping', 'CIV', 15, 'TT_Task', ['C1010']],
  ['C2000', 'Structural steel erection', 'MEC', 30, 'TT_Task', ['C1050', 'P1070'], ['LAB-MEC', 'EQP']],
  ['C2010', 'Compressor package setting', 'MEC', 10, 'TT_Task', ['C1030', 'P1020'], ['LAB-MEC', 'EQP']],
  ['C2020', 'Equipment setting — coolers & scrubbers', 'MEC', 15, 'TT_Task', ['C1040', 'P1040'], ['LAB-MEC']],
  ['C2030', 'Above-ground piping prefabrication', 'MEC', 45, 'TT_Task', ['P1030', 'E1100'], ['LAB-MEC']],
  ['C2040', 'Piping erection', 'MEC', 50, 'TT_Task', ['C2000', 'C2030:SS:15'], ['LAB-MEC']],
  ['C2050', 'Compressor piping tie-ins', 'MEC', 20, 'TT_Task', ['C2010', 'C2040:FF:5'], ['LAB-MEC']],
  ['C2060', 'Hydrotest & reinstatement', 'MEC', 20, 'TT_Task', ['C2050', 'C2040', 'C2020'], ['LAB-MEC']],
  ['C2070', 'Painting & insulation', 'MEC', 25, 'TT_Task', ['C2060:SS:5']],
  ['C3000', 'Cable trays & supports', 'EI', 20, 'TT_Task', ['C2000:SS:10'], ['LAB-EI']],
  ['C3010', 'MCC & transformer installation', 'EI', 15, 'TT_Task', ['C1070', 'P1050'], ['LAB-EI']],
  ['C3020', 'Cable pulling & termination', 'EI', 35, 'TT_Task', ['C3000', 'C3010'], ['LAB-EI']],
  ['C3030', 'Instrument installation', 'EI', 25, 'TT_Task', ['C2040:SS:20', 'P1060'], ['LAB-EI']],
  ['C3040', 'Instrument hook-up & loop checks', 'EI', 25, 'TT_Task', ['C3030', 'C3020'], ['LAB-EI']],
  ['C3050', 'DCS installation', 'EI', 10, 'TT_Task', ['C1070', 'P1060'], ['LAB-EI']],
  ['C3060', 'Earthing & lighting', 'EI', 15, 'TT_Task', ['C3000'], ['LAB-EI']],
  ['K1000', 'Mechanical completion punch list', 'COM', 10, 'TT_Task', ['C2060', 'C2070', 'C3040', 'C3060', 'C1080']],
  ['M1020', 'Mechanical completion', 'MS', 0, 'TT_FinMile', ['K1000']],
  ['K1010', 'Pre-commissioning — flushing & drying', 'COM', 15, 'TT_Task', ['M1020']],
  ['K1020', 'Electrical energisation', 'COM', 5, 'TT_Task', ['C3020', 'C3010']],
  ['K1030', 'Loop checks & function tests', 'COM', 15, 'TT_Task', ['K1020', 'C3050', 'C3040']],
  ['K1040', 'Compressor run-in test', 'COM', 10, 'TT_Task', ['K1010', 'K1030']],
  ['M1030', 'Ready for start-up', 'MS', 0, 'TT_FinMile', ['K1040']],
  ['K1050', 'Performance test', 'COM', 10, 'TT_Task', ['M1030']],
  ['K1060', 'As-built documentation & handover dossier', 'COM', 20, 'TT_Task', ['K1050:SS:0']],
  ['M1040', 'Project completion', 'MS', 0, 'TT_FinMile', ['K1050', 'K1060', 'C1090', 'L1000:FF:0']],
];
const WBS = { MS: 'Key Milestones', ENG: 'Engineering', PRC: 'Procurement', CIV: 'Construction — Civil', MEC: 'Construction — Mechanical', EI: 'Construction — Electrical & Instrumentation', COM: 'Pre-commissioning & Commissioning' };

function parsePred(s) { const [code, type = 'FS', lag = '0'] = s.split(':'); return { code, type, lag: +lag }; }

// Simple CPM in working-day indices.
function cpm(net, dd, state, cstrs) {
  const acts = new Map(net.map((a) => [a.code, a]));
  const order = []; const seen = new Set();
  const visit = (a) => { if (seen.has(a.code)) return; seen.add(a.code); for (const p of a.preds) if (acts.has(p.code)) visit(acts.get(p.code)); order.push(a); };
  net.forEach(visit);
  const R = new Map();
  for (const a of order) {
    const st = state.get(a.code) || {};
    if (st.af != null) { R.set(a.code, { es: st.as, ef: st.af }); continue; }
    if (a.type === 'TT_LOE') continue;
    const dur = st.rd ?? a.dur;
    let es = st.as != null ? dd : dd, efMin = -Infinity;
    for (const p of a.preds) {
      const r = R.get(p.code); if (!r) continue;
      if (p.type === 'FS') es = Math.max(es, r.ef + p.lag);
      else if (p.type === 'SS') es = Math.max(es, (r.es) + p.lag);
      else if (p.type === 'FF') efMin = Math.max(efMin, r.ef + p.lag);
    }
    if (st.as != null) es = dd;
    if (cstrs[a.code] && cstrs[a.code].type === 'CS_MANDSTART') es = cstrs[a.code].idx;
    const ef = Math.max(es + dur, efMin);
    R.set(a.code, { es: Math.max(es, ef - dur), ef, dur });
  }
  // LOE spans its links
  for (const a of net) if (a.type === 'TT_LOE') {
    const st = state.get(a.code) || {};
    const s = st.as ?? 0;
    const end = Math.max(...[...R.values()].map((r) => r.ef));
    R.set(a.code, { es: s, ef: end, dur: end - Math.max(dd, s), loe: true });
  }
  // backward pass
  const finish = Math.max(...[...R.values()].map((r) => r.ef));
  const succs = new Map(net.map((a) => [a.code, []]));
  for (const a of net) for (const p of a.preds) if (succs.has(p.code)) succs.get(p.code).push({ succ: a.code, ...p });
  for (const a of [...order].reverse()) {
    const r = R.get(a.code); if (!r || (state.get(a.code) || {}).af != null) continue;
    let lf = finish;
    for (const s of succs.get(a.code)) {
      const rs = R.get(s.succ); if (!rs || rs.lf == null) continue;
      if (s.type === 'FS') lf = Math.min(lf, rs.lf - rs.dur - s.lag);
      else if (s.type === 'SS') lf = Math.min(lf, rs.lf - rs.dur - s.lag + r.dur);
      else if (s.type === 'FF') lf = Math.min(lf, rs.lf - s.lag);
    }
    if (cstrs[a.code] && cstrs[a.code].type === 'CS_MEOB') lf = Math.min(lf, cstrs[a.code].idx);
    r.lf = lf; r.tf = lf - r.ef;
    if (r.loe) r.tf = 0;
  }
  return R;
}

function simulate(net, dd, factors, overrides = {}) {
  // "Actual" execution: CPM from NTP with actual durations.
  const actualNet = net.map((a) => ({ ...a, dur: Math.round(a.dur * (factors[a.code] || 1)) }));
  const R = cpm(actualNet, 0, new Map(), {});
  const state = new Map();
  for (const a of net) {
    if (a.type === 'TT_LOE') { state.set(a.code, { as: 0 }); continue; }
    const r = R.get(a.code);
    const o = overrides[a.code] || {};
    const as = o.as ?? r.es, af = r.ef;
    if (as < dd) {
      if (af <= dd && !o.notDone) state.set(a.code, { as, af: a.dur === 0 ? as : af });
      else state.set(a.code, { as, rd: o.rd ?? Math.max(1, af - dd) });
    }
  }
  return state;
}

function xer(net, dd, state, cstrs, plan, opts) {
  const R = cpm(net, dd, state, cstrs);
  const L = [];
  const T = (name, fields, rows) => { L.push(`%T\t${name}`); L.push(`%F\t${fields.join('\t')}`); for (const r of rows) L.push(`%R\t${fields.map((f) => r[f] ?? '').join('\t')}`); };
  L.push(`ERMHDR\t19.12\t${opts.exportDate}\tProject\tadmin\tPlanner\tdbxDatabaseNoName\tProject Management\tUSD`);
  const clndr = '(0||CalendarData()(  (0||DaysOfWeek()(    (0||1()())    (0||2()(      (0||0(s|08:00|f|12:00)())      (0||1(s|13:00|f|17:00)())))    (0||3()(      (0||0(s|08:00|f|12:00)())      (0||1(s|13:00|f|17:00)())))    (0||4()(      (0||0(s|08:00|f|12:00)())      (0||1(s|13:00|f|17:00)())))    (0||5()(      (0||0(s|08:00|f|12:00)())      (0||1(s|13:00|f|17:00)())))    (0||6()(      (0||0(s|08:00|f|12:00)())      (0||1(s|13:00|f|17:00)())))    (0||7()())))  (0||Exceptions()(' +
    [...HOL].map((d, i) => `    (0||${i}(d|${Math.round(Date.parse(d) / 86400000) + 25569})())`).join('') + ')))';
  T('CALENDAR', ['clndr_id', 'default_flag', 'clndr_name', 'proj_id', 'base_clndr_id', 'last_chng_date', 'clndr_type', 'day_hr_cnt', 'week_hr_cnt', 'month_hr_cnt', 'year_hr_cnt', 'clndr_data'],
    [{ clndr_id: '1', default_flag: 'Y', clndr_name: 'Standard 5-day (8h)', clndr_type: 'CA_Base', day_hr_cnt: '8', week_hr_cnt: '40', month_hr_cnt: '172', year_hr_cnt: '2000', clndr_data: clndr }]);
  T('PROJECT', ['proj_id', 'proj_short_name', 'clndr_id', 'last_recalc_date', 'plan_start_date', 'plan_end_date', 'scd_end_date', 'critical_drtn_hr_cnt', 'critical_path_type', 'def_duration_type', 'export_flag'],
    [{ proj_id: '100', proj_short_name: 'CS-EPC-01', clndr_id: '1', last_recalc_date: sDate(dd), plan_start_date: sDate(0), plan_end_date: '', scd_end_date: fDate(Math.max(...[...R.values()].map((r) => r.ef))), critical_drtn_hr_cnt: '0', critical_path_type: 'CT_TotFloat', def_duration_type: 'DT_FixedDUR2', export_flag: 'Y' }]);
  const wbsRows = [{ wbs_id: '1000', proj_id: '100', proj_node_flag: 'Y', wbs_short_name: 'CS-EPC-01', wbs_name: 'Example Compressor Station EPC (sample data)', parent_wbs_id: '' }];
  let wid = 1001; const wbsId = {};
  for (const [k, v] of Object.entries(WBS)) { wbsId[k] = String(wid); wbsRows.push({ wbs_id: String(wid++), proj_id: '100', proj_node_flag: 'N', wbs_short_name: k, wbs_name: v, parent_wbs_id: '1000' }); }
  T('PROJWBS', ['wbs_id', 'proj_id', 'proj_node_flag', 'wbs_short_name', 'wbs_name', 'parent_wbs_id'], wbsRows);
  T('RSRC', ['rsrc_id', 'rsrc_short_name', 'rsrc_name', 'rsrc_type'], [
    { rsrc_id: '1', rsrc_short_name: 'LAB-CIV', rsrc_name: 'Civil crew', rsrc_type: 'RT_Labor' },
    { rsrc_id: '2', rsrc_short_name: 'LAB-MEC', rsrc_name: 'Mechanical crew', rsrc_type: 'RT_Labor' },
    { rsrc_id: '3', rsrc_short_name: 'LAB-EI', rsrc_name: 'E&I crew', rsrc_type: 'RT_Labor' },
    { rsrc_id: '4', rsrc_short_name: 'EQP', rsrc_name: 'Crane & heavy equipment', rsrc_type: 'RT_Equip' }]);
  const rsrcIdx = { 'LAB-CIV': '1', 'LAB-MEC': '2', 'LAB-EI': '3', EQP: '4' };
  const ids = {}; net.forEach((a, i) => { ids[a.code] = String(5000 + i); });
  const taskRows = [], rsrcRows = []; let trid = 9000;
  for (const a of net) {
    const st = state.get(a.code) || {}; const r = R.get(a.code); const p = plan.get(a.code);
    const status = st.af != null ? 'TK_Complete' : st.as != null ? 'TK_Active' : 'TK_NotStart';
    const ms = a.type === 'TT_Mile' || a.type === 'TT_FinMile';
    const c = cstrs[a.code];
    const row = {
      task_id: ids[a.code], proj_id: '100', wbs_id: wbsId[a.wbs], clndr_id: '1', phys_complete_pct: status === 'TK_Complete' ? '100' : status === 'TK_Active' ? String(Math.round(100 * (1 - (st.rd ?? a.dur) / Math.max(1, a.dur)))) : '0',
      complete_pct_type: 'CP_Drtn', task_type: a.type, duration_type: 'DT_FixedDUR2', status_code: status, task_code: a.code, task_name: a.name,
      total_float_hr_cnt: status === 'TK_Complete' || r?.tf == null ? '' : String(r.tf * 8), free_float_hr_cnt: '',
      remain_drtn_hr_cnt: status === 'TK_Complete' ? '0' : String(((st.rd ?? (r?.loe ? r.dur : a.dur)) || 0) * 8), target_drtn_hr_cnt: String((a.type === 'TT_LOE' ? (p.ef - p.es) : a.dur) * 8),
      cstr_date: c ? (c.type === 'CS_MEOB' ? fDate(c.idx) : sDate(c.idx)) : '', cstr_type: c ? c.type : '',
      act_start_date: st.as != null ? sDate(st.as) : '', act_end_date: st.af != null ? (ms ? sDate(st.af) : fDate(st.af)) : '',
      early_start_date: status === 'TK_Complete' ? '' : sDate(status === 'TK_Active' ? dd : r.es), early_end_date: status === 'TK_Complete' ? '' : (ms && a.type === 'TT_Mile' ? sDate(r.ef) : fDate(r.ef)),
      late_start_date: r?.lf != null && status !== 'TK_Complete' ? sDate(r.lf - (r.dur || 0)) : '', late_end_date: r?.lf != null && status !== 'TK_Complete' ? fDate(r.lf) : '',
      restart_date: status === 'TK_Complete' ? '' : sDate(status === 'TK_Active' ? dd : r.es), reend_date: status === 'TK_Complete' ? '' : fDate(r.ef),
      target_start_date: sDate(p.es), target_end_date: ms && a.type === 'TT_Mile' ? sDate(p.ef) : fDate(p.ef), driving_path_flag: r?.tf === 0 ? 'Y' : 'N',
    };
    taskRows.push(row);
    for (const rs of a.rsrc || []) rsrcRows.push({ taskrsrc_id: String(trid++), task_id: ids[a.code], proj_id: '100', rsrc_id: rsrcIdx[rs], target_qty: String(a.dur * 8 * 4), remain_qty: String((st.rd ?? a.dur) * 8 * 4) });
  }
  T('TASK', Object.keys(taskRows[0]), taskRows);
  const predRows = []; let pid = 20000;
  for (const a of net) for (const p of a.preds) if (ids[p.code]) predRows.push({ task_pred_id: String(pid++), task_id: ids[a.code], pred_task_id: ids[p.code], proj_id: '100', pred_proj_id: '100', pred_type: 'PR_' + p.type, lag_hr_cnt: String(p.lag * 8) });
  T('TASKPRED', ['task_pred_id', 'task_id', 'pred_task_id', 'proj_id', 'pred_proj_id', 'pred_type', 'lag_hr_cnt'], predRows);
  T('TASKRSRC', ['taskrsrc_id', 'task_id', 'proj_id', 'rsrc_id', 'target_qty', 'remain_qty'], rsrcRows);
  L.push('%E');
  return L.join('\r\n') + '\r\n';
}

const base = NET.map(([code, name, wbs, dur, type, preds, rsrc]) => ({ code, name, wbs, dur, type, preds: preds.map(parsePred), rsrc }));
const plan = cpm(base, 0, new Map(), {});
const factors = { E1050: 1.3, P1010: 1.12, C1020: 1.2, E1070: 1.15 };

// ---- Update 05
const DD5 = 150;
const s5 = simulate(base, DD5, factors);
// Contractual Mechanical Completion (Finish On or Before): 3 days of float left at update 05.
const MC_DEADLINE_IDX = cpm(base, DD5, s5, {}).get('M1020').ef + 3;
const CSTR5 = { M1020: { type: 'CS_MEOB', idx: MC_DEADLINE_IDX } };
const x5 = xer(base, DD5, s5, CSTR5, plan, { exportDate: new Date(WD[DD5]).toISOString().slice(0, 10) });

// ---- Update 06 (one month later) with revisions and some bad practice to detect
const DD6 = DD5 + 21;
const net6 = structuredClone(base);
const find = (c) => net6.find((a) => a.code === c);
find('C2040').dur = 60;                                     // duration increase on near-critical piping erection
find('C1090').preds = [parsePred('C1010')];                  // unchanged; successor link removed below -> open end
find('M1040').preds = find('M1040').preds.filter((p) => p.code !== 'C1090');
find('K1060').preds = [parsePred('K1050:SS:-2')];            // a lead (negative lag)
find('C3010').preds.push(parsePred('C3050:FS:3'));            // new logic with a lag
const iC1080 = net6.findIndex((a) => a.code === 'C1080');     // replace roads & paving with a revised scope
net6.splice(iC1080, 1, { code: 'C1085', name: 'Roads, paving & surface drainage (revised scope)', wbs: 'CIV', dur: 30, type: 'TT_Task', preds: [parsePred('C1060')], rsrc: ['LAB-CIV'] });
find('K1000').preds = find('K1000').preds.map((p) => (p.code === 'C1080' ? parsePred('C1085') : p));
net6.splice(net6.findIndex((a) => a.code === 'C2070') + 1, 0,
  { code: 'C2075', name: 'Additional pipe supports (change order CO-07)', wbs: 'MEC', dur: 15, type: 'TT_Task', preds: [parsePred('C2040:SS:20')], rsrc: ['LAB-MEC'] });
find('K1000').preds.push(parsePred('C2075'));
const CSTR6 = { ...CSTR5, C3050: { type: 'CS_MANDSTART', idx: DD6 + 40 } }; // hard constraint added
const s6 = simulate(net6, DD6, { ...factors, P1010: 1.2 }, {});
// Retroactive change to a reported actual date and out-of-sequence progress
if (s6.get('E1050')?.as != null) s6.get('E1050').as -= 2;
if (!s6.get('C3030')) s6.set('C3030', { as: DD6 - 4, rd: 22 });
const plan6 = new Map(plan); plan6.set('C1085', plan.get('C1080')); plan6.set('C2075', { es: plan.get('C2040').es + 20, ef: plan.get('C2040').es + 35 });
const x6 = xer(net6, DD6, s6, CSTR6, plan6, { exportDate: new Date(WD[DD6]).toISOString().slice(0, 10) });

mkdirSync('public/samples', { recursive: true });
writeFileSync('public/samples/sample-update-05.xer', x5);
writeFileSync('public/samples/sample-update-06.xer', x6);
console.log('DD5', new Date(WD[DD5]).toISOString().slice(0, 10), 'DD6', new Date(WD[DD6]).toISOString().slice(0, 10), 'MC deadline', new Date(WD[MC_DEADLINE_IDX]).toISOString().slice(0, 10));
