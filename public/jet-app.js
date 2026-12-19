// Journal entry testing page: exception tests on the general ledger, users, and Benford's first-digit test.
import { readAny } from '/readers.js';
import { parseDate } from '/recon.js';
import { JET_FIELDS, JET_TESTS, detectJet, glFromRows, testJournals, jetSheets } from '/jet.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { file: null, lines: null, res: null, filter: '', tracked: false };

async function load(files) {
  try { S.file = await bestSheet(files[0], detectJet, { readAny }); track('file_loaded', { side: 'jet', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'jet', code: 'other' }); }
  S.tracked = false; S.filter = ''; parse();
}
function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#jtFile').innerHTML = fileLine(esc(x.error), true); S.lines = null; build(); return; }
  S.lines = x.det.ok ? glFromRows(x.rows, x.det) : null;
  if (S.lines?.length && !$('#jtEnd').value) { const last = S.lines.map((l) => l.date).filter(Boolean).sort().pop(); if (last) { const [y, m] = last.split('-').map(Number); $('#jtEnd').value = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); } }
  $('#jtFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.lines ? plural(S.lines.length, 'line') : 'could not find the voucher, date and account columns: pick them below'}`, !S.lines) + mapperHtml('jt', x.rows, x.det, JET_FIELDS);
  build();
}

function benfordSvg(b) {
  const w = 460, h = 180, pad = 26, bw = (w - pad * 2) / 9, max = Math.max(0.35, ...b.rows.map((r) => r.actual));
  const y = (v) => h - pad - (v / max) * (h - pad * 2);
  const bars = b.rows.map((r, k) => `<rect x="${pad + k * bw + 6}" y="${y(r.actual)}" width="${bw - 12}" height="${h - pad - y(r.actual)}" fill="#4338ca" rx="2"><title>Digit ${r.digit}: ${(r.actual * 100).toFixed(1)}% (expected ${(r.expected * 100).toFixed(1)}%)</title></rect><text x="${pad + k * bw + bw / 2}" y="${h - 8}" text-anchor="middle" font-size="12" fill="#475569">${r.digit}</text>`).join('');
  const line = b.rows.map((r, k) => `${k ? 'L' : 'M'}${pad + k * bw + bw / 2},${y(r.expected)}`).join(' ');
  const dots = b.rows.map((r, k) => `<circle cx="${pad + k * bw + bw / 2}" cy="${y(r.expected)}" r="3" fill="#dc2626"/>`).join('');
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="First digits of amounts against Benford's law" style="max-width:${w}px;width:100%"><line x1="${pad}" y1="${h - pad}" x2="${w - pad}" y2="${h - pad}" stroke="#cbd5e1"/>${bars}<path d="${line}" fill="none" stroke="#dc2626" stroke-width="2"/>${dots}</svg>
    <p class="small muted" style="margin:4px 0 0"><span style="color:#4338ca">■</span> your amounts &nbsp; <span style="color:#dc2626">●</span> Benford's law</p>`;
}

function build() {
  if (!S.lines || !S.lines.length) { $('#jtOut').innerHTML = ''; S.res = null; return; }
  const holidays = $('#jtHol').value.split(/[\n,;]+/).map((v) => parseDate(v.trim())).filter(Boolean);
  const res = testJournals(S.lines, { periodEnd: $('#jtEnd').value, closeDays: Math.max(0, +$('#jtClose').value || 0), holidays, saturday: $('#jtSat').checked, roundTo: Math.max(0, +$('#jtRound').value || 0),
    roundMin: Math.max(0, +$('#jtRound').value || 0), limit: Math.max(0, +$('#jtLimit').value || 0), rarePct: Math.max(0, +$('#jtRare').value || 0) });
  S.res = res;
  const s = res.summary, b = res.benford, pro = isPro();
  const list = S.filter ? res.found.filter((f) => f.test === S.filter) : res.found;
  const tone = { fail: 'bad', warn: '', info: '' };
  $('#jtOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Entries to look at</h2><span class="small muted">${plural(s.lines, 'line')} in ${plural(s.vouchers, 'voucher')}</span>
    <span class="right"><button class="btn btn-sm" id="jtExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Vouchers flagged', `${s.flagged} of ${s.vouchers}`, 'by the fail and warn tests', s.flagged ? 'bad' : 'good')}${kpi('Unbalanced vouchers', res.counts.unbalanced, '', res.counts.unbalanced ? 'bad' : 'good')}
    ${kpi('Entered after the close', res.counts.afterClose, $('#jtEnd').value ? `period end ${dmy($('#jtEnd').value)}` : 'set the period end', res.counts.afterClose ? 'bad' : '')}${kpi('Benford', esc(b.verdict), b.n ? `MAD ${b.mad} · ${b.n} amounts` : '', tone[b.verdict === 'nonconformity' ? 'fail' : 'info'])}</div>
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-jtf="${k}"><span class="pill ${JET_TESTS[k].tone}">${n}</span> ${esc(JET_TESTS[k].label)}</button>`).join(' &nbsp; ') || 'No exceptions.'}
    ${S.filter ? ' &nbsp; <button class="link" data-jtf="">Show all</button>' : ''}</p>
  ${list.length ? table(['Test', 'Voucher', 'Date', 'Entered', 'Account', 'Debit', 'Credit', 'User', 'Narration', 'Note'],
    list.map((f) => [`<span class="pill ${JET_TESTS[f.test].tone}">${esc(JET_TESTS[f.test].label)}</span>`, esc(f.voucher), dmy(f.date), dmy(f.posted), esc(f.account), inr(f.dr), inr(f.cr), esc(f.user), `<span class="small">${esc(f.narration)}</span>`, `<span class="small">${esc(f.note)}</span>`]),
    { num: [5, 6], limit: FREE, pro, what: 'exceptions', reason: 'Every exception, the Benford table and the user summary in Excel, for the audit file.' }) : ''}
  <div class="grid2" style="margin-top:18px"><div><h3 style="margin-top:0">Benford's first-digit test</h3>${b.n ? benfordSvg(b) : ''}<p class="small">${b.n < 300 ? `Only ${b.n} amounts of ₹10 or more: Benford's test needs at least 300.` : `Mean absolute deviation ${b.mad}: <b>${esc(b.verdict)}</b> (Nigrini: up to 0.006 close, 0.012 acceptable, 0.015 marginal). Chi-square ${b.chi} ${b.chiFail ? 'is above' : 'is within'} the 5% limit of 15.51.`}</p></div>
  <div><h3 style="margin-top:0">Who posted</h3>${table(['User', 'Lines', 'Vouchers', 'Rare'], res.users.map((u) => [esc(u.user), u.lines, u.vouchers, u.rare ? '<span class="pill warn">rare</span>' : '']), { num: [1, 2] })}</div></div>
  <p class="small muted">Manual journals are voucher types such as Journal, JV or Adjustment. A flag is an entry to ask about and vouch, not a finding. Record the population, the tests and the follow-up in the audit file (SA 230).</p>`;
  if (!S.tracked) { track('jet_run', { lines: s.lines, flagged: s.flagged }); S.tracked = true; }
}

bindDrop($('#dropJt'), $('#fileJt'), load);
onMapChange('jt', () => S.file?.det, JET_FIELDS, parse);
['#jtEnd', '#jtClose', '#jtLimit', '#jtRound', '#jtRare', '#jtSat', '#jtHol'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-jtf]');
  if (f) { S.filter = f.dataset.jtf; build(); return; }
  if (e.target.id === 'jtSample') { e.preventDefault(); $('#jtEnd').value = '2026-03-31'; $('#jtClose').value = 7; $('#jtLimit').value = 100000; $('#jtHol').value = '26-01-2026, 04-03-2026'; await load([await sampleFile('sample-gl-entries.csv')]); }
  if (e.target.id === 'jtExport' && S.res) {
    if (!isPro()) { openUpgrade('Every journal exception, the Benford table and the user summary in Excel are a Pro feature.'); return; }
    downloadXlsx(jetSheets(S.res), '2Bmatch-journal-entry-testing.xlsx'); track('export', { what: 'jet', rows: S.res.found.length });
  }
});
onLicenseChange(build);
