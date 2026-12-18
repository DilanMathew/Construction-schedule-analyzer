// Return comparison page: GSTR-1 vs GSTR-3B liability and GSTR-2B vs GSTR-3B ITC for a financial year.
// JSON files are read in this tab; figures can also be typed or pasted. Analytics send counts only.
import { readAny } from '/readers.js';
import { returnKind, gstr1Liability, gstr2bItc, gstr3bFigures, compareReturns, fyMonths, fyOf, monthName, returnsSheets } from '/returns.js';
import { $, esc, inr, kpi, todayIso, bindDrop, downloadXlsx } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const COLS = [['g1', 'GSTR-1 tax'], ['b3out', 'GSTR-3B output tax'], ['g2b', 'GSTR-2B ITC'], ['b3itc', 'GSTR-3B ITC (4A)']];
const state = { values: {}, src: {}, files: [], res: null, gstin: '', tracked: false };

const thisFy = fyOf(todayIso());
const fys = []; for (let y = +thisFy.slice(0, 4) - 3; y <= +thisFy.slice(0, 4); y++) fys.push(`${y}-${String((y + 1) % 100).padStart(2, '0')}`);
$('#retFy').innerHTML = fys.reverse().map((f) => `<option${f === thisFy ? ' selected' : ''}>${f}</option>`).join('');

function grid() {
  const months = fyMonths($('#retFy').value);
  $('#retGrid').innerHTML = `<div class="tbl-wrap"><table class="inputs"><thead><tr><th>Month</th>${COLS.map(([, l]) => `<th class="num">${l} (₹)</th>`).join('')}</tr></thead><tbody>
  ${months.map((m) => `<tr><td>${monthName(m)}</td>${COLS.map(([k]) => { const v = state.values[m]?.[k]; const s = state.src[m]?.[k]; return `<td class="num"><input type="text" inputmode="decimal" data-m="${m}" data-k="${k}" value="${v ?? ''}" aria-label="${monthName(m)} ${k}"${s ? ` title="From ${esc(s)}" class="fromfile"` : ''}></td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div>`;
  compute();
}

const num = (s) => { const t = String(s ?? '').replace(/[₹,\s]/g, ''); if (t === '') return null; const n = Number(t.replace(/^\((.*)\)$/, '-$1')); return Number.isFinite(n) ? n : null; };

function compute() {
  const months = fyMonths($('#retFy').value);
  const res = compareReturns(months, state.values, { tolerance: Math.max(0, +$('#retTol').value || 0) });
  state.res = res;
  const pro = isPro();
  if (!res.filled) { $('#retOut').innerHTML = '<p class="muted">Drop the JSON files, or type the figures for a month in two columns, to see the gaps.</p>'; return; }
  const pill = (f, kind) => ({ short: '<span class="pill fail">3B lower</span>', excess: kind === 'liab' ? '<span class="pill warn">3B higher</span>' : '<span class="pill fail">over-claimed</span>', unclaimed: '<span class="pill info">not claimed</span>', ok: '<span class="pill pass">matches</span>', '': '' }[f]);
  const gap = (v, p) => (v === null ? '' : `${inr(v)}${p !== null && p !== undefined ? ` <span class="small muted">${p}%</span>` : ''}`);
  const t = res.totals;
  $('#retOut').innerHTML = `
  <div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Comparison, FY ${esc($('#retFy').value)}</h2><span class="small muted">${res.filled} month${res.filled === 1 ? '' : 's'} with figures</span>
    <span class="right"><button class="btn btn-sm" id="retExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">
    ${kpi('Months GSTR-3B paid less than GSTR-1', res.flagged.short, res.flagged.short ? `gap ${inr(res.rows.filter((r) => r.liabFlag === 'short').reduce((a, r) => a + r.liab, 0))}: DRC-01B risk` : 'no shortfall', res.flagged.short ? 'bad' : 'good')}
    ${kpi('Months GSTR-3B claimed more ITC than GSTR-2B', res.flagged.excess, res.flagged.excess ? `excess ${inr(res.rows.filter((r) => r.itcFlag === 'excess').reduce((a, r) => a + r.itc, 0))}: DRC-01C risk` : 'no excess claim', res.flagged.excess ? 'bad' : 'good')}
    ${kpi('Liability gap for the year', inr(t.liab), 'GSTR-1 less GSTR-3B')}
    ${kpi('ITC gap for the year', inr(t.itc), 'GSTR-3B less GSTR-2B')}
  </div>
  <div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Month</th><th class="num">GSTR-1</th><th class="num">GSTR-3B output</th><th class="num">Gap</th><th></th><th class="num">GSTR-2B ITC</th><th class="num">GSTR-3B ITC</th><th class="num">Gap</th><th></th></tr></thead><tbody>
  ${res.rows.filter((r) => r.g1 !== null || r.b3out !== null || r.g2b !== null || r.b3itc !== null).map((r) => `<tr><td>${monthName(r.month)}</td><td class="num">${inr(r.g1)}</td><td class="num">${inr(r.b3out)}</td><td class="num">${gap(r.liab, r.liabPct)}</td><td>${pill(r.liabFlag, 'liab')}</td>
    <td class="num">${inr(r.g2b)}</td><td class="num">${inr(r.b3itc)}</td><td class="num">${gap(r.itc, r.itcPct)}</td><td>${pill(r.itcFlag, 'itc')}</td></tr>`).join('')}
  <tr><td><b>Total</b></td><td class="num"><b>${inr(t.g1)}</b></td><td class="num"><b>${inr(t.b3out)}</b></td><td class="num"><b>${inr(t.liab)}</b></td><td></td><td class="num"><b>${inr(t.g2b)}</b></td><td class="num"><b>${inr(t.b3itc)}</b></td><td class="num"><b>${inr(t.itc)}</b></td><td></td></tr>
  </tbody></table></div>
  <p class="small muted">A positive liability gap means GSTR-3B paid less tax than GSTR-1 reports; a positive ITC gap means GSTR-3B claimed more than GSTR-2B shows. Many gaps are timing (amendments, credit notes, ITC taken in a later month): explain them in the reply to an intimation, or pay through DRC-03. An aid, not tax advice.</p>`;
  if (!state.tracked) { track('returns_run', { filled: res.filled, files: state.files.length, short: res.flagged.short, excess: res.flagged.excess }); state.tracked = true; }
}

function setVal(m, k, v, src) {
  (state.values[m] ||= {})[k] = v;
  if (src) (state.src[m] ||= {})[k] = src; else if (state.src[m]) delete state.src[m][k];
}

async function load(files) {
  const notes = [];
  for (const f of files) {
    try {
      const items = await readAny(f.name, await f.arrayBuffer());
      for (const it of items) {
        if (it.kind !== 'json') { notes.push([it.file, 'not a JSON return file: type its figures in the grid instead', true]); continue; }
        ingest(it.file, it.json, notes);
      }
    } catch (e) { notes.push([f.name, e.message || String(e), true]); }
  }
  render(notes);
}

function ingest(name, json, notes) {
  const kind = returnKind(json);
  if (!kind) { notes.push([name, 'not a GSTR-1, GSTR-2B or GSTR-3B JSON', true]); return; }
  const x = kind === 'gstr1' ? gstr1Liability(json) : kind === 'gstr2b' ? gstr2bItc(json) : gstr3bFigures(json);
  if (!x.month) { notes.push([name, 'no return period in the file', true]); return; }
  if (!state.files.length) { const fy = fyOf(`${x.month}-01`); if ([...$('#retFy').options].some((o) => o.value === fy)) $('#retFy').value = fy; }
  if (x.gstin) state.gstin = x.gstin;
  state.files.push({ name, kind, month: x.month });
  let detail = '';
  if (kind === 'gstr1') { setVal(x.month, 'g1', x.total, name); detail = `GSTR-1 ${monthName(x.month)}: tax ${inr(x.total)}${x.amendments ? ` · ${x.amendments} amended document${x.amendments === 1 ? '' : 's'} not added` : ''}${x.rcm ? ` · ${x.rcm} reverse-charge invoice${x.rcm === 1 ? '' : 's'} left out` : ''}`; }
  if (kind === 'gstr2b') { setVal(x.month, 'g2b', x.total, name); detail = `GSTR-2B ${monthName(x.month)}: ITC ${inr(x.total)}${x.unavailable ? ` · ${x.unavailable} marked ITC not available` : ''}${x.amended ? ` · ${x.amended} amended not added` : ''}${x.other.length ? ` · ${x.other.join(', ').toUpperCase()} not added: add them by hand` : ''}`; }
  if (kind === 'gstr3b') { setVal(x.month, 'b3out', x.outTotal, name); setVal(x.month, 'b3itc', x.itcTotal, name); detail = `GSTR-3B ${monthName(x.month)}: output tax ${inr(x.outTotal)}, ITC ${inr(x.itcTotal)}`; }
  notes.push([name, detail, false]);
}

function render(notes = []) {
  if (notes.length) $('#retFiles').innerHTML = notes.map(([n, t, bad]) => `<div class="fileitem${bad ? ' bad' : ''}"><span><b>${esc(n)}</b> · ${esc(t)}</span></div>`).join('') + $('#retFiles').innerHTML;
  grid();
}

bindDrop($('#dropRet'), $('#fileRet'), load);
$('#retFy').addEventListener('change', grid);
$('#retTol').addEventListener('input', compute);
document.addEventListener('change', (e) => {
  const { m, k } = e.target.dataset || {};
  if (!m || !k) return;
  setVal(m, k, num(e.target.value), null);
  e.target.classList.remove('fromfile'); e.target.removeAttribute('title');
  compute();
});
// Paste a column of numbers from Excel into one cell: it fills down from that month.
document.addEventListener('paste', (e) => {
  const { m, k } = e.target.dataset || {};
  if (!m || !k) return;
  const lines = (e.clipboardData?.getData('text') || '').split(/\r?\n/).map((l) => l.split('\t')).filter((l) => l.some((c) => c.trim()));
  if (lines.length < 2 && (lines[0] || []).length < 2) return;
  e.preventDefault();
  const months = fyMonths($('#retFy').value); const keys = COLS.map(([c]) => c);
  const r0 = months.indexOf(m), c0 = keys.indexOf(k);
  lines.forEach((cells, i) => cells.forEach((c, j) => { if (months[r0 + i] && keys[c0 + j]) setVal(months[r0 + i], keys[c0 + j], num(c), null); }));
  grid();
});
document.addEventListener('click', async (e) => {
  if (e.target.id === 'retExport') {
    if (!state.res) return;
    if (!isPro()) { openUpgrade('The return comparison Excel is a Pro feature.'); return; }
    downloadXlsx(returnsSheets(state.res, { fy: $('#retFy').value, gstin: state.gstin }), `2Bmatch-return-comparison-FY${$('#retFy').value}.xlsx`);
    track('export', { what: 'returns', rows: state.res.filled });
  }
  if (e.target.id === 'retClear') { e.preventDefault(); state.values = {}; state.src = {}; state.files = []; $('#retFiles').innerHTML = ''; grid(); }
  if (e.target.id === 'retSample') {
    e.preventDefault();
    const b = await (await fetch('/samples/sample-returns-bundle.json')).json();
    const notes = []; for (const f of b.files) ingest(f.name, f.json, notes);
    render(notes);
  }
});
onLicenseChange(compute);
grid();
