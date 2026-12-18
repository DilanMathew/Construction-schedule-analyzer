import * as E from '/engine.js';
import { track } from '/track.js';
import { buildXlsx } from '/xlsx.js';
import { isPro, openUpgrade, planBadge, onLicenseChange } from '/pro.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FREE_ROWS = 10, FREE_CMP_ROWS = 5;
const DCMA_SLUGS = ['missing-logic', 'leads', 'lags', 'relationship-types', 'hard-constraints', 'high-float', 'negative-float', 'high-duration', 'invalid-dates', 'resources', 'missed-tasks', 'critical-path-test', 'cpli', 'bei'];
const S = { health: null, cmp: { A: null, B: null, result: null, nar: null }, baseline: null };

// ---------------------------------------------------------------- tabs
function showTab(name) {
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const t of ['health', 'compare', 'activities']) $(`#tab-${t}`).classList.toggle('hidden', t !== name);
  if (location.hash !== `#${name}` && name !== 'health') history.replaceState(null, '', `#${name}`);
  if (name === 'health' && location.hash) history.replaceState(null, '', location.pathname + location.search);
  if (name === 'activities') renderActivities();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { showTab(b.dataset.tab); track('tab_view', { tab: b.dataset.tab }); }));
const refreshBadge = () => { $('#planBadge').innerHTML = planBadge(); };
refreshBadge();
onLicenseChange(() => { refreshBadge(); if (S.health) renderHealth(); if (S.cmp.result) renderCompare(); });

// ---------------------------------------------------------------- file loading
async function readFile(file) {
  if (!file) return null;
  if (file.size > 200 * 1024 * 1024) throw new Error('File is larger than 200 MB.');
  const buf = await file.arrayBuffer();
  return { name: file.name, size: file.size, text: E.decodeXER(buf) };
}
async function fetchSample(name) {
  const r = await fetch(`/samples/${name}`);
  const buf = await r.arrayBuffer();
  return { name, size: buf.byteLength, text: E.decodeXER(buf), sample: true };
}
function wireDrop(zone, input, onFile) {
  zone.addEventListener('click', () => input.click());
  zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); onFile(e.dataTransfer.files[0]); });
  input.addEventListener('change', () => onFile(input.files[0]));
}
const fail = (el, err) => {
  el.innerHTML = `<div class="err"><b>Could not read this file.</b> ${esc(err.message || err)}<br><span class="small">Make sure it is a Primavera P6 .xer export (File › Export › Primavera PM XER). XML and .mpp files are not supported yet.</span></div>`;
  track('file_error', { msg: String(err.message || err).slice(0, 80) });
};

// ---------------------------------------------------------------- health check
async function runHealth(fileObj, projId) {
  const out = $('#health');
  out.innerHTML = '<p class="muted">Analysing…</p>';
  const t0 = performance.now();
  try {
    const parsed = E.parseXER(fileObj.text);
    const model = E.buildModel(parsed, projId);
    const opts = S.baseline ? { baseline: S.baseline } : {};
    S.health = { file: fileObj, parsed, model, summary: E.summarize(model), dcma: E.dcma14(model, opts), extra: E.extraChecks(model), activities: null };
    renderHealth();
    track(fileObj.sample ? 'sample_run' : 'health_run', { acts: S.health.summary.activities, rels: S.health.summary.relationships, v: parsed.header.version, projects: S.health.summary.projects.length, ms: Math.round(performance.now() - t0), score: S.health.dcma.score });
  } catch (e) { fail(out, e); }
}

const fmtVal = (m) => (m.value == null ? 'n/a' : m.unit === '%' ? `${m.value < 1 && m.value > 0 ? m.value.toFixed(2) : m.value.toFixed(1)}%` : m.unit === 'ratio' ? m.value.toFixed(2) : m.pass ? 'Pass' : 'Fail');
const statusPill = (m) => (m.info ? '<span class="pill info">Info</span>' : m.pass ? '<span class="pill pass">Pass</span>' : '<span class="pill fail">Fail</span>');
const ring = (pct) => {
  const c = pct >= 80 ? '#15803d' : pct >= 50 ? '#b45309' : '#b91c1c';
  return `<svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" stroke-width="3.5"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="${c}" stroke-width="3.5" stroke-dasharray="${pct} 100" transform="rotate(-90 18 18)"/><text x="18" y="21" text-anchor="middle" font-size="9" font-weight="700">${pct}%</text></svg>`;
};

const ACT_COLS = [['code', 'Activity ID'], ['name', 'Name'], ['wbs', 'WBS'], ['status', 'Status'], ['start', 'Start'], ['finish', 'Finish'], ['tf', 'TF (d)'], ['rd', 'RD (d)']];
const REL_COLS = [['pred', 'Predecessor'], ['predName', 'Predecessor name'], ['succ', 'Successor'], ['succName', 'Successor name'], ['type', 'Type'], ['lag', 'Lag (d)']];
function colsFor(items, kind) {
  const base = kind === 'rel' ? REL_COLS : ACT_COLS;
  const extra = []; const first = items[0] || {};
  for (const k of ['missing', 'issue', 'constraint', 'constraintDate', 'baselineFinish', 'from', 'to', 'delta', 'slip', 'prevFinish', 'tfFrom', 'tfTo', 'plannedStart', 'nowStart', 'plannedFinish', 'nowFinish', 'actualStart', 'actualFinish', 'field'])
    if (k in first && !base.some(([b]) => b === k)) extra.push([k, k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())]);
  return [...base.filter(([k]) => k in first || items.length === 0), ...extra];
}
function table(items, kind, limit) {
  if (!items.length) return '<p class="muted small">Nothing found.</p>';
  const cols = colsFor(items, kind);
  const rows = (arr) => arr.map((r) => `<tr>${cols.map(([k]) => `<td>${esc(r[k] ?? '')}</td>`).join('')}</tr>`).join('');
  const head = `<thead><tr>${cols.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead>`;
  if (items.length <= limit) return `<div class="tbl-wrap"><table>${head}<tbody>${rows(items)}</tbody></table></div>`;
  return `<div class="tbl-wrap" style="max-height:none"><table>${head}<tbody>${rows(items.slice(0, limit))}</tbody></table></div>
    <div class="locked"><div class="blur"><div class="tbl-wrap"><table>${head}<tbody>${rows(items.slice(limit, limit + 6))}</tbody></table></div></div>
    <div class="unlock"><div class="card center"><strong>${items.length - limit} more ${kind === 'rel' ? 'relationships' : 'activities'}</strong><p class="small muted">See every finding and export them to Excel with Pro.</p><button class="btn btn-sm" data-upgrade data-reason="See all ${items.length} findings and export them to Excel.">Unlock all findings</button></div></div></div>`;
}

function renderHealth() {
  const H = S.health; if (!H) return;
  const pro = isPro(); const lim = pro ? Infinity : FREE_ROWS;
  const s = H.summary, d = H.dcma;
  const projSel = s.projects.length > 1 ? `<label for="projSel">Project in this file</label><select id="projSel">${s.projects.map((p) => `<option value="${esc(p.id)}"${p.id === H.model.projId ? ' selected' : ''}>${esc(p.code)} — ${esc(p.name)} (${p.taskCount} activities)</option>`).join('')}</select>` : '';
  const fd = H.extra.floatDistribution; const fmax = Math.max(1, ...fd.map((b) => b.count));
  $('#health').innerHTML = `
  <div class="card" style="margin-top:16px">
    <div class="score">${ring(d.score)}<div><h2 style="margin:0">${esc(s.project)} <span class="small muted">${esc(s.code)}</span></h2>
      <div class="muted">${esc(H.file.name)} · P6 ${esc(s.p6Version)} · data date <b>${esc(s.dataDate)}</b> · forecast finish <b>${esc(s.finish)}</b></div>
      <div><b>${d.passed} of ${d.scored}</b> applicable DCMA checks met</div></div>
      <div class="right toolbar no-print"><button class="btn btn-sm btn-ghost" id="xlsHealth">Export Excel</button><button class="btn btn-sm btn-ghost" id="printHealth">Print / PDF</button><button class="btn btn-sm btn-ghost" id="blBtn">${S.baseline ? 'Baseline loaded ✓' : 'Use baseline XER'}</button><input type="file" id="blFile" accept=".xer" hidden></div>
    </div>
    ${projSel}
    <div class="grid4" style="margin-top:14px">
      <div class="kpi"><div class="l">Activities</div><div class="v">${s.activities}</div><div class="small muted">${s.notStarted} not started · ${s.inProgress} in progress · ${s.completed} complete</div></div>
      <div class="kpi"><div class="l">Relationships</div><div class="v">${s.relationships}</div></div>
      <div class="kpi"><div class="l">Critical (TF ≤ 0)</div><div class="v">${s.critical}</div></div>
      <div class="kpi"><div class="l">Calendars used</div><div class="v">${s.calendars}</div></div>
    </div>
  </div>
  <h2>DCMA 14-point assessment</h2>
  <div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>#</th><th>Check</th><th>Threshold</th><th>Result</th><th>Count</th><th>Status</th></tr></thead><tbody>
  ${d.metrics.map((m) => `<tr class="metric-row" data-m="${m.id}"><td>${m.id}</td><td><b>${esc(m.name)}</b><div class="small muted">${esc(m.desc)}</div></td><td>${esc(m.threshold)}</td><td><b>${fmtVal(m)}</b></td><td>${m.of ? `${m.count} / ${m.of}` : ''}</td><td>${statusPill(m)}</td></tr>
    <tr class="hidden" id="mrow-${m.id}"><td></td><td colspan="5">${table(m.items, m.kind, lim)}<p class="small"><a href="/dcma/${DCMA_SLUGS[m.id - 1]}" target="_blank">How to fix this in P6 →</a></p></td></tr>`).join('')}
  </tbody></table></div>
  <p class="small muted">Click a check to see the activities behind it. ${pro ? '' : `Free plan shows the first ${FREE_ROWS} findings per check.`}</p>
  <h2>More logic checks</h2>
  ${H.extra.checks.map((c) => `<details class="findings"${c.total && c.severity === 'warn' ? '' : ''}><summary>${esc(c.name)}: <b>${c.total}</b> ${c.total ? `<span class="pill ${c.severity === 'warn' ? 'warn' : 'info'}">${c.severity === 'warn' ? 'Review' : 'Info'}</span>` : '<span class="pill pass">OK</span>'}</summary><p class="small muted">${esc(c.desc)}</p>${table(c.items, c.kind, lim)}</details>`).join('')}
  <h2>Total float distribution (incomplete activities, days)</h2>
  <div class="card">${fd.map((b) => `<div class="bar"><span style="width:60px">${b.label}</span><span class="b" style="width:${Math.round(320 * b.count / fmax)}px;${b.label === '< 0' ? 'background:#b91c1c' : b.label === '> 44' ? 'background:#b45309' : ''}"></span><span>${b.count}</span></div>`).join('')}</div>
  <div class="callout no-print"><b>Have last month’s update too?</b> <a href="#compare" id="goCompare">Compare the two files</a> to see what changed and get a draft narrative.</div>`;
  for (const r of document.querySelectorAll('.metric-row')) r.addEventListener('click', () => $(`#mrow-${r.dataset.m}`).classList.toggle('hidden'));
  $('#projSel')?.addEventListener('change', (e) => runHealth(H.file, e.target.value));
  $('#goCompare').addEventListener('click', (e) => { e.preventDefault(); if (!S.cmp.B) { S.cmp.B = H.file; $('#nameB').textContent = H.file.name; } showTab('compare'); });
  $('#xlsHealth').addEventListener('click', () => (isPro() ? exportHealth() : openUpgrade('Export every finding to Excel with Pro.')));
  $('#printHealth').addEventListener('click', () => (isPro() ? (track('export', { kind: 'print_health' }), openAllAndPrint()) : openUpgrade('Print a full PDF report with Pro.')));
  $('#blBtn').addEventListener('click', () => (isPro() ? $('#blFile').click() : openUpgrade('Use a separate baseline XER for BEI and missed tasks with Pro.')));
  $('#blFile').addEventListener('change', async (e) => {
    try { const f = await readFile(e.target.files[0]); S.baseline = E.baselineFromModel(E.buildModel(E.parseXER(f.text))); runHealth(H.file, H.model.projId); track('baseline_loaded'); } catch (err) { alert(`Baseline file could not be read: ${err.message}`); }
  });
  H.activities = null;
}
function openAllAndPrint() {
  document.querySelectorAll('[id^="mrow-"]').forEach((r) => r.classList.remove('hidden'));
  document.querySelectorAll('details.findings').forEach((d) => { d.open = true; });
  setTimeout(() => window.print(), 100);
}

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const rowsOf = (items, kind) => { const cols = colsFor(items, kind); return [cols.map(([, l]) => l), ...items.map((r) => cols.map(([k]) => r[k] ?? ''))]; };
const safeName = (s) => String(s).replace(/[^\w.-]+/g, '_').slice(0, 60);

function exportHealth() {
  const H = S.health;
  const d = E.dcma14(H.model, S.baseline ? { baseline: S.baseline } : {});
  const x = E.extraChecks(H.model);
  const sheets = [
    { name: 'Summary', rows: [['Item', 'Value'], ['Project', H.summary.project], ['Project ID', H.summary.code], ['File', H.file.name], ['Data date', H.summary.dataDate], ['Forecast finish', H.summary.finish], ['Activities', H.summary.activities], ['Relationships', H.summary.relationships], ['DCMA checks met', `${d.passed} of ${d.scored}`], ['Generated by', 'XERcheck'], ['Generated at', new Date().toISOString()]] },
    { name: 'DCMA 14', rows: [['#', 'Check', 'Threshold', 'Result', 'Count', 'Of', 'Status', 'Description'], ...d.metrics.map((m) => [m.id, m.name, m.threshold, fmtVal(m), m.count, m.of, m.info ? 'Info' : m.pass ? 'Pass' : 'Fail', m.desc])] },
    ...d.metrics.filter((m) => m.items.length).map((m) => ({ name: `${m.id} ${m.name}`, rows: rowsOf(m.items, m.kind) })),
    ...x.checks.filter((c) => c.items.length).map((c) => ({ name: c.name, rows: rowsOf(c.items, c.kind) })),
    { name: 'Activities', rows: rowsOf(E.activityTable(H.model), 'act') },
  ];
  download(buildXlsx(sheets), `XERcheck_${safeName(H.summary.code)}_${H.summary.dataDate}.xlsx`);
  track('export', { kind: 'xlsx_health' });
}

// ---------------------------------------------------------------- activities viewer
let actState = { q: '', status: '', page: 0 };
function renderActivities() {
  const H = S.health; const el = $('#activities');
  if (!H) { el.innerHTML = '<p class="muted">Load a file in the Health check tab to browse its activities.</p>'; return; }
  if (!H.activities) H.activities = E.activityTable(H.model);
  const ql = actState.q.toLowerCase();
  const rows = H.activities.filter((a) => (!actState.status || a.status === actState.status) && (!ql || `${a.code} ${a.name} ${a.wbs}`.toLowerCase().includes(ql)));
  const per = 100, pages = Math.max(1, Math.ceil(rows.length / per)); actState.page = Math.min(actState.page, pages - 1);
  const cols = [['code', 'Activity ID'], ['name', 'Name'], ['wbs', 'WBS'], ['type', 'Type'], ['status', 'Status'], ['od', 'OD'], ['rd', 'RD'], ['start', 'Start'], ['finish', 'Finish'], ['ps', 'Planned start'], ['pf', 'Planned finish'], ['tf', 'TF'], ['preds', 'Preds'], ['succs', 'Succs'], ['constraint', 'Constraint'], ['cal', 'Calendar']];
  el.innerHTML = `<div class="toolbar"><input type="text" id="actQ" placeholder="Search ID, name or WBS" value="${esc(actState.q)}" style="max-width:320px"><select id="actS" style="max-width:180px"><option value="">All statuses</option>${['Not Started', 'In Progress', 'Completed'].map((s) => `<option${actState.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select><span class="muted small">${rows.length} activities · page ${actState.page + 1}/${pages}</span><span class="right"><button class="btn btn-sm btn-ghost" id="prevP"${actState.page ? '' : ' disabled'}>‹ Prev</button> <button class="btn btn-sm btn-ghost" id="nextP"${actState.page < pages - 1 ? '' : ' disabled'}>Next ›</button></span></div>
  <div class="tbl-wrap" style="max-height:70vh"><table><thead><tr>${cols.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${rows.slice(actState.page * per, actState.page * per + per).map((r) => `<tr>${cols.map(([k]) => `<td>${esc(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const q = $('#actQ'); q.addEventListener('input', () => { actState.q = q.value; actState.page = 0; renderActivities(); $('#actQ').focus(); $('#actQ').setSelectionRange(q.value.length, q.value.length); });
  $('#actS').addEventListener('change', (e) => { actState.status = e.target.value; actState.page = 0; renderActivities(); });
  $('#prevP').addEventListener('click', () => { actState.page--; renderActivities(); });
  $('#nextP').addEventListener('click', () => { actState.page++; renderActivities(); });
}

// ---------------------------------------------------------------- compare
async function setCmp(side, fileObj) {
  if (!fileObj) return;
  S.cmp[side] = fileObj; $(`#name${side}`).textContent = `${fileObj.name} (${Math.round(fileObj.size / 1024)} KB)`;
  if (S.cmp.A && S.cmp.B) runCompare();
}
function runCompare() {
  const out = $('#compare');
  out.innerHTML = '<p class="muted">Comparing…</p>';
  try {
    const pa = E.parseXER(S.cmp.A.text), pb = E.parseXER(S.cmp.B.text);
    const mb = E.buildModel(pb);
    const pa1 = E.listProjects(pa).find((p) => p.code === mb.project.code);
    const ma = E.buildModel(pa, pa1 ? pa1.id : undefined);
    if (ma.project.dataDate && mb.project.dataDate && ma.project.dataDate > mb.project.dataDate) {
      [S.cmp.A, S.cmp.B] = [S.cmp.B, S.cmp.A]; $('#nameA').textContent = S.cmp.A.name; $('#nameB').textContent = S.cmp.B.name;
      return runCompare();
    }
    S.cmp.result = E.compareModels(ma, mb);
    S.cmp.nar = E.narrative(S.cmp.result);
    S.cmp.models = { ma, mb };
    renderCompare();
    track('compare_run', { acts: S.cmp.result.b.activities, sample: !!(S.cmp.A.sample && S.cmp.B.sample), slip: S.cmp.result.finishSlipWd });
  } catch (e) { fail(out, e); }
}

const CMP_SECTIONS = [
  ['slips', 'Activities that moved later', 'act'], ['gains', 'Activities that moved earlier', 'act'], ['started', 'Started this period', 'act'], ['completed', 'Completed this period', 'act'],
  ['missedStarts', 'Missed forecast starts', 'act'], ['missedFinishes', 'Missed forecast finishes', 'act'], ['added', 'Activities added', 'act'], ['deleted', 'Activities deleted', 'act'],
  ['durChanged', 'Original duration changes', 'act'], ['relAdded', 'Relationships added', 'rel'], ['relDeleted', 'Relationships deleted', 'rel'], ['relChanged', 'Relationships changed', 'rel'],
  ['cstrChanged', 'Constraint changes', 'act'], ['calChanged', 'Calendar changes', 'act'], ['typeChanged', 'Activity type changes', 'act'], ['renamed', 'Renamed activities', 'act'],
  ['retroActuals', 'Changed actual dates (retroactive)', 'act'], ['erosion', 'Float erosion', 'act'], ['critIn', 'Joined the critical path', 'act'], ['critOut', 'Left the critical path', 'act'], ['criticalPath', 'Current critical/driving path', 'act'],
];
function renderCompare() {
  const c = S.cmp.result; if (!c) return;
  const pro = isPro(); const lim = pro ? Infinity : FREE_CMP_ROWS;
  const slip = c.finishSlipWd || 0;
  const k = (l, v, sub = '', color = '') => `<div class="kpi"><div class="l">${l}</div><div class="v"${color ? ` style="color:${color}"` : ''}>${v}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  const narLines = S.cmp.nar.split('\n');
  const cut = narLines.findIndex((l) => l.startsWith('## 2.'));
  $('#compare').innerHTML = `
  <div class="card" style="margin-top:16px"><h2 style="margin-top:0">${esc(c.b.project)}</h2><div class="muted">Data date ${esc(c.a.dataDate)} → <b>${esc(c.b.dataDate)}</b> (${c.periodDays ?? '?'} days)</div>
  <div class="grid4" style="margin-top:12px">
    ${k('Forecast finish', esc(c.b.finish), `was ${esc(c.a.finish)}`)}
    ${k('Finish movement', `${slip > 0 ? '+' : ''}${slip} wd`, `${c.finishSlipCd ?? 0} calendar days`, slip > 0 ? '#b91c1c' : slip < 0 ? '#15803d' : '')}
    ${k('Progress', `${c.started.length} / ${c.completed.length}`, 'started / completed')}
    ${k('DCMA checks met', `${c.b.score}%`, `was ${c.a.score}%`)}
    ${k('Added / deleted', `${c.added.length} / ${c.deleted.length}`, 'activities')}
    ${k('Logic changes', c.relAdded.length + c.relDeleted.length + c.relChanged.length, `${c.relAdded.length} added · ${c.relDeleted.length} deleted · ${c.relChanged.length} changed`)}
    ${k('Duration / constraint changes', `${c.durChanged.length} / ${c.cstrChanged.length}`)}
    ${k('Changed actual dates', c.retroActuals.length, 'should be 0', c.retroActuals.length ? '#b91c1c' : '')}
  </div>
  <div class="toolbar no-print" style="margin-top:12px"><button class="btn btn-sm" id="xlsCmp">Export Excel</button><button class="btn btn-sm btn-ghost" id="docCmp">Narrative to Word</button><button class="btn btn-sm btn-ghost" id="printCmp">Print / PDF</button></div></div>
  <h2>Draft narrative</h2>
  ${pro ? `<textarea class="narr" id="narr">${esc(S.cmp.nar)}</textarea><div class="toolbar"><button class="btn btn-sm btn-ghost" id="copyNar">Copy</button><span class="small muted">Edit freely. This is a starting draft built from the two files.</span></div>`
    : `<div class="card"><pre style="white-space:pre-wrap;margin:0;font:14px/1.55 ui-monospace,Menlo,Consolas,monospace">${esc(narLines.slice(0, cut > 0 ? cut : 8).join('\n'))}</pre></div>
       <div class="locked"><div class="blur card"><pre style="white-space:pre-wrap;margin:0">${esc(narLines.slice(cut > 0 ? cut : 8, (cut > 0 ? cut : 8) + 14).join('\n'))}</pre></div>
       <div class="unlock"><div class="card center"><strong>The full narrative is ready</strong><p class="small muted">Progress, schedule movement, revisions, quality and recommended actions. Editable, with Word and Excel export.</p><button class="btn btn-sm" data-upgrade data-reason="Get the full narrative draft, every change table and Word/Excel export.">Unlock with Pro, or try 7 days free</button></div></div></div>`}
  <h2>What changed</h2>
  ${CMP_SECTIONS.map(([key, label, kind]) => { const items = c[key] || []; return `<details class="findings"${items.length && ['slips', 'retroActuals', 'missedStarts', 'added', 'deleted'].includes(key) ? ' open' : ''}><summary>${label}: <b>${items.length}</b></summary>${table(items, kind, lim)}</details>`; }).join('')}`;
  if (pro) {
    $('#copyNar').addEventListener('click', async () => { await navigator.clipboard.writeText($('#narr').value); $('#copyNar').textContent = 'Copied ✓'; track('export', { kind: 'copy_narrative' }); });
    track('narrative_view', { pro: true });
  }
  $('#xlsCmp').addEventListener('click', () => (isPro() ? exportCompare() : openUpgrade('Export the full comparison to Excel with Pro.')));
  $('#docCmp').addEventListener('click', () => (isPro() ? exportWord() : openUpgrade('Export the narrative to Word with Pro.')));
  $('#printCmp').addEventListener('click', () => (isPro() ? (document.querySelectorAll('#compare details').forEach((d) => { d.open = true; }), track('export', { kind: 'print_compare' }), setTimeout(() => window.print(), 100)) : openUpgrade('Print the full comparison with Pro.')));
}
function exportCompare() {
  const c = S.cmp.result;
  const sheets = [
    { name: 'Summary', rows: [['Item', 'Previous', 'Current'], ['Project', c.a.project, c.b.project], ['Data date', c.a.dataDate, c.b.dataDate], ['Forecast finish', c.a.finish, c.b.finish], ['Finish movement (wd)', '', c.finishSlipWd], ['Activities', c.a.activities, c.b.activities], ['DCMA checks met %', c.a.score, c.b.score]] },
    { name: 'Narrative', rows: [['Narrative'], ...(($('#narr')?.value) || S.cmp.nar).split('\n').map((l) => [l])] },
    ...CMP_SECTIONS.filter(([k]) => (c[k] || []).length).map(([k, label, kind]) => ({ name: label, rows: rowsOf(c[k], kind) })),
    { name: 'DCMA trend', rows: [['#', 'Check', 'Previous', 'Current'], ...c.dcmaB.map((m, i) => [m.id, m.name, fmtVal(c.dcmaA[i]), fmtVal(m)])] },
  ];
  download(buildXlsx(sheets), `XERcheck_compare_${safeName(c.b.project)}_${c.b.dataDate}.xlsx`);
  track('export', { kind: 'xlsx_compare' });
}
function exportWord() {
  const text = ($('#narr')?.value) || S.cmp.nar;
  const htmlBody = text.split('\n').map((l) => (l.startsWith('# ') ? `<h1>${esc(l.slice(2))}</h1>` : l.startsWith('## ') ? `<h2>${esc(l.slice(3))}</h2>` : l.startsWith('- ') ? `<li>${esc(l.slice(2))}</li>` : l.trim() ? `<p>${esc(l).replace(/^_(.*)_$/, '<i>$1</i>')}</p>` : '')).join('\n');
  const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial;font-size:11pt}h1{font-size:16pt}h2{font-size:13pt;color:#0f766e}</style></head><body>${htmlBody}</body></html>`;
  download(new Blob(['\ufeff', doc], { type: 'application/msword' }), `Schedule_narrative_${safeName(S.cmp.result.b.project)}_${S.cmp.result.b.dataDate}.doc`);
  track('export', { kind: 'doc_narrative' });
}

// ---------------------------------------------------------------- wiring
wireDrop($('#drop1'), $('#file1'), async (f) => { try { const o = await readFile(f); S.baseline = null; runHealth(o); } catch (e) { fail($('#health'), e); } });
wireDrop($('#dropA'), $('#fileA'), async (f) => { try { setCmp('A', await readFile(f)); } catch (e) { fail($('#compare'), e); } });
wireDrop($('#dropB'), $('#fileB'), async (f) => { try { setCmp('B', await readFile(f)); } catch (e) { fail($('#compare'), e); } });
$('#trySample').addEventListener('click', async (e) => { e.preventDefault(); runHealth(await fetchSample('sample-update-06.xer')); });
$('#trySampleCmp').addEventListener('click', async (e) => {
  e.preventDefault();
  S.cmp.A = await fetchSample('sample-update-05.xer'); $('#nameA').textContent = 'sample-update-05.xer';
  S.cmp.B = await fetchSample('sample-update-06.xer'); $('#nameB').textContent = 'sample-update-06.xer';
  runCompare();
});
const params = new URLSearchParams(location.search);
const hash = location.hash.slice(1);
if (['compare', 'activities'].includes(hash)) showTab(hash);
if (params.get('sample')) { fetchSample('sample-update-06.xer').then((o) => runHealth(o)); }
if (params.get('trial')) setTimeout(() => openUpgrade('Try every Pro feature free for 7 days.'), 300);
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['compare', 'activities', 'health'].includes(h)) showTab(h); });
