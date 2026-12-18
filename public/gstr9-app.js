// GSTR-9 worksheet page: tables 4 to 9 from a year of GSTR-1, GSTR-3B and GSTR-2B JSON, with typed overrides.
import { readAny } from '/readers.js';
import { buildGstr9, gstr9Sheets, gstr9Due } from '/gstr9.js';
import { fyOf, monthName } from '/returns.js';
import { $, esc, inr, kpi, todayIso, bindDrop, downloadXlsx, fileLine } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const HEADS = ['txval', 'igst', 'cgst', 'sgst', 'cess'];
const S = { files: [], notes: [], over: {}, res: null, tracked: false };
const cur = fyOf(todayIso());
const fys = []; for (let y = +cur.slice(0, 4) - 3; y <= +cur.slice(0, 4); y++) fys.push(`${y}-${String((y + 1) % 100).padStart(2, '0')}`);
const prev = fys[fys.length - 2];
$('#g9Fy').innerHTML = fys.reverse().map((f) => `<option${f === prev ? ' selected' : ''}>${f}</option>`).join('');

const heads = (key) => (key.startsWith('4') ? HEADS : key.startsWith('5') ? ['txval'] : HEADS.slice(1));
const num = (s) => { const t = String(s ?? '').replace(/[₹,\s]/g, ''); if (t === '') return null; const n = Number(t); return Number.isFinite(n) ? n : null; };

async function load(files) {
  for (const f of files) {
    try {
      for (const it of await readAny(f.name, await f.arrayBuffer())) {
        if (it.kind !== 'json') { S.notes.push([it.file, 'not a JSON return file', true]); continue; }
        const list = Array.isArray(it.json?.files) ? it.json.files : [{ name: it.file, json: it.json }];
        for (const x of list) { S.files = S.files.filter((y) => y.name !== x.name); S.files.push(x); }
        S.notes.push([it.file, list.length > 1 ? `${list.length} returns` : 'read', false]);
      }
    } catch (e) { S.notes.push([f.name, e.message || String(e), true]); }
  }
  // Pick the year most of the files belong to.
  const res0 = buildGstr9(S.files);
  if (res0.fy && [...$('#g9Fy').options].some((o) => o.value === res0.fy)) $('#g9Fy').value = res0.fy;
  track('file_loaded', { side: 'gstr9', kind: 'json', ok: S.files.length ? 1 : 0 });
  S.tracked = false;
  render();
}

function compute() { S.res = buildGstr9(S.files, { fy: $('#g9Fy').value, overrides: S.over }); return S.res; }

const cell = (r, h) => {
  if (!heads(r.key).includes(h)) return '<td></td>';
  const v = r.val[h];
  if (r.kind === 'input') return `<td class="num"><input type="text" inputmode="decimal" data-k="${r.key}" data-h="${h}" value="${v ? v : ''}" placeholder="0" aria-label="${r.key} ${h}"${r.overridden ? ' class="fromfile" title="typed by you"' : ''}></td>`;
  return `<td class="num" id="g9-${r.key}-${h}">${inr(v, 2)}</td>`;
};

function checksHtml(res) {
  if (!res.checks.length) return '<p class="muted">Add GSTR-1 and GSTR-3B (and GSTR-2B) files to run the checks.</p>';
  return `<div class="items-scroll"><table class="kv">${res.checks.map((c) => `<tr><td><span class="pill ${c.tone}">${c.tone === 'pass' ? 'agrees' : c.tone === 'fail' ? 'act' : 'check'}</span> ${esc(c.label)}</td><td class="num" style="white-space:normal">${inr(c.a)} vs ${inr(c.b)}</td><td class="num"><b>${inr(c.diff)}</b></td></tr><tr><td colspan="3" class="small muted">${esc(c.note)}</td></tr>`).join('')}</table></div>`;
}

function kpis(res) {
  const due = gstr9Due(res.fy), days = Math.round((Date.parse(due) - Date.parse(todayIso())) / 864e5);
  const c = (i) => res.checks[i];
  const g = (k) => res.rows.find((r) => r.key === k && r.kind !== 'head').val;
  return `${kpi('Due date', due.split('-').reverse().join('-'), days >= 0 ? `${days} day${days === 1 ? '' : 's'} left` : `${-days} days ago`, days >= 0 && days <= 15 ? 'bad' : '')}
    ${kpi('Total turnover (5N)', inr(g('5N').txval), 'including advances')}
    ${kpi('Output tax gap', c(0) ? inr(c(0).diff) : 'n/a', 'GSTR-1 less GSTR-3B', c(0) && c(0).tone !== 'pass' ? 'bad' : c(0) ? 'good' : '')}
    ${kpi('ITC difference (8D)', c(2) ? inr(c(2).diff) : 'n/a', '2B less claimed', c(2) && c(2).tone !== 'pass' ? 'bad' : c(2) ? 'good' : '')}`;
}

function render() {
  $('#g9Files').innerHTML = S.notes.slice(-8).map(([n, t, bad]) => fileLine(`<b>${esc(n)}</b> · ${esc(t)}`, bad)).join('');
  if (!S.files.length) { $('#g9Out').innerHTML = ''; S.res = null; return; }
  const res = compute(), pro = isPro();
  const miss = Object.entries(res.missing).filter(([, m]) => m.length && m.length < 12).map(([k, m]) => `${k.toUpperCase()} missing for ${m.map(monthName).join(', ')}`);
  $('#g9Out').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">GSTR-9, FY ${esc(res.fy)}</h2><span class="small muted">${res.counts.gstr1} GSTR-1 · ${res.counts.gstr3b} GSTR-3B · ${res.counts.gstr2b} GSTR-2B${res.gstin ? ` · ${esc(res.gstin)}` : ''}</span>
    <span class="right"><button class="btn btn-sm btn-ghost" id="g9Reset">Clear typed figures</button> <button class="btn btn-sm" id="g9Export">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4" id="g9Kpis">${kpis(res)}</div>
  ${res.warnings.length || miss.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${[...miss, ...res.warnings].slice(0, 10).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  <h3>Checks</h3><div id="g9Checks">${checksHtml(res)}</div>
  <h3>Worksheet</h3><p class="small muted">Figures in white boxes came from your files or can be typed (a typed figure replaces the file's); grey figures are worked out. Amounts in ₹.</p>
  <div class="tbl-wrap"><table class="inputs"><thead><tr><th>Table</th><th>Description</th><th class="num">Taxable value</th><th class="num">IGST</th><th class="num">CGST</th><th class="num">SGST</th><th class="num">Cess</th><th>Source</th></tr></thead><tbody>
  ${res.rows.map((r) => (r.kind === 'head' ? `<tr><td><b>${r.key}</b></td><td colspan="7"><b>${esc(r.label)}</b></td></tr>` : `<tr><td>${r.key}</td><td>${esc(r.label)}</td>${HEADS.map((h) => cell(r, h)).join('')}<td class="small muted" id="g9src-${r.key}">${esc(r.source)}</td></tr>`)).join('')}
  </tbody></table></div>
  <h3>Month by month</h3>
  <div class="tbl-wrap"><table><thead><tr><th>Month</th><th class="num">GSTR-1 tax</th><th class="num">GSTR-3B output tax</th><th class="num">Gap</th><th class="num">GSTR-2B ITC</th><th class="num">GSTR-3B ITC</th><th class="num">Gap</th></tr></thead><tbody>
  ${res.months.map((m) => { const a = m.g1 !== null && m.b3out !== null ? m.g1 - m.b3out : null, b = m.g2b !== null && m.b3itc !== null ? m.b3itc - m.g2b : null; return `<tr><td>${monthName(m.month)}</td><td class="num">${m.g1 === null ? '<span class="muted">no file</span>' : inr(m.g1)}</td><td class="num">${m.b3out === null ? '<span class="muted">no file</span>' : inr(m.b3out)}</td><td class="num">${a === null ? '' : Math.abs(a) > 1 ? `<b>${inr(a)}</b>` : '0'}</td><td class="num">${m.g2b === null ? '<span class="muted">no file</span>' : inr(m.g2b)}</td><td class="num">${m.b3itc === null ? '<span class="muted">no file</span>' : inr(m.b3itc)}</td><td class="num">${b === null ? '' : Math.abs(b) > 1 ? `<b>${inr(b)}</b>` : '0'}</td></tr>`; }).join('')}
  </tbody></table></div>
  <p class="small muted">A worksheet to check before you file, not the filed return: the portal's auto-filled tables, your books and GSTR-9C (if your turnover needs it) have the last word. An aid, not tax advice.</p>`;
  if (!S.tracked) { track('gstr9_run', { files: S.files.length, g1: res.counts.gstr1, g3b: res.counts.gstr3b, g2b: res.counts.gstr2b, checks_failed: res.checks.filter((c) => c.tone === 'fail').length }); S.tracked = true; }
}

// Typing a figure updates the worked-out rows and the checks without redrawing the inputs.
function refresh() {
  const res = compute();
  for (const r of res.rows) if (r.kind === 'calc') for (const h of heads(r.key)) { const el = document.getElementById(`g9-${r.key}-${h}`); if (el) el.textContent = inr(r.val[h], 2); }
  for (const r of res.rows) if (r.kind === 'input') { const el = document.getElementById(`g9src-${r.key}`); if (el) el.textContent = r.source; }
  $('#g9Checks').innerHTML = checksHtml(res); $('#g9Kpis').innerHTML = kpis(res);
}

bindDrop($('#dropG9'), $('#fileG9'), load);
$('#g9Fy').addEventListener('change', () => { S.tracked = false; render(); });
document.addEventListener('input', (e) => {
  const { k, h } = e.target.dataset || {};
  if (!k || !h) return;
  const row = S.res?.rows.find((r) => r.key === k && r.kind === 'input');
  if (!row) return;
  const base = S.over[k] || { ...row.val };
  base[h] = num(e.target.value) ?? 0;
  S.over[k] = base;
  e.target.classList.add('fromfile'); e.target.title = 'typed by you';
  refresh();
});
document.addEventListener('click', async (e) => {
  if (e.target.id === 'g9Sample') {
    e.preventDefault();
    const b = await (await fetch('/samples/sample-gstr9-bundle.json')).json();
    S.files = b.files; S.notes = [['sample-gstr9-bundle.json', `${b.files.length} returns for FY 2025-26 (fictitious)`, false]]; S.over = {};
    $('#g9Fy').value = '2025-26'; S.tracked = false; track('sample_loaded', { app: 'gstr9' }); render();
  }
  if (e.target.id === 'g9Reset') { S.over = {}; render(); }
  if (e.target.id === 'g9Export' && S.res) {
    if (!isPro()) { openUpgrade('The GSTR-9 worksheet in Excel is a Pro feature.'); return; }
    downloadXlsx(gstr9Sheets(S.res), `2Bmatch-GSTR-9-worksheet-${S.res.fy}.xlsx`); track('export', { what: 'gstr9', rows: S.res.rows.length });
  }
});
onLicenseChange(() => S.files.length && render());
