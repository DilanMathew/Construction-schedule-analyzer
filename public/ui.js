// Shared browser helpers for the suite's module pages: drop zones, tables with a free-row limit, downloads.
import { buildXlsx } from '/xlsx.js';
import { fmtINR } from '/recon.js';

export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const inr = (n, dec = 0) => (n === null || n === undefined || n === '' ? '' : fmtINR(n, dec));
export const dmy = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('-') : '');
export const kpi = (label, value, sub = '', cls = '') => `<div class="kpi ${cls}"><div class="l">${label}</div><div class="v">${value}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Wires a drop zone and its hidden file input. onFiles receives an array of File. */
export function bindDrop(drop, input, onFiles) {
  drop.addEventListener('click', (e) => { if (e.target.tagName !== 'A') input.click(); });
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); });
  input.addEventListener('change', () => { if (input.files.length) onFiles([...input.files]); input.value = ''; });
}

/**
 * A table. head: labels; rows: arrays of cell HTML (already escaped); num: indexes of numeric columns.
 * Without Pro only `limit` rows show, with a prompt to see the rest.
 */
export function table(head, rows, { num = [], limit = Infinity, pro = true, what = 'rows', reason = '' } = {}) {
  const shown = pro ? rows : rows.slice(0, limit);
  const n = new Set(num);
  return `<div class="tbl-wrap"><table><thead><tr>${head.map((h, i) => `<th${n.has(i) ? ' class="num"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>
  ${shown.map((r) => `<tr>${r.map((v, i) => `<td${n.has(i) ? ' class="num"' : ''}>${v ?? ''}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>${!pro && rows.length > limit ? `<p class="small"><b>${rows.length - limit} more ${what}.</b> <button class="link" data-upgrade="rows" data-reason="${esc(reason)}">See all with Pro</button></p>` : ''}`;
}

/** Saves sheets as an .xlsx download. */
export function downloadXlsx(sheets, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(buildXlsx(sheets));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Fetches a sample file from /samples/ as a File. */
export async function sampleFile(name) {
  const b = await (await fetch(`/samples/${name}`)).blob();
  return new File([b], name);
}

/** Reads a file and returns the sheet whose header `detect` scores best: { name, rows, det, sheet }. */
export async function bestSheet(file, detect, { readAny }) {
  const items = await readAny(file.name, await file.arrayBuffer());
  const sheets = items.flatMap((it) => (it.kind === 'table' ? it.sheets : []));
  if (!sheets.length) throw new Error(`${file.name}: no spreadsheet found. Save it as Excel (.xlsx) or CSV.`);
  let best = null;
  for (const sh of sheets) { const det = detect(sh.rows); if (!best || det.score > best.det.score) best = { name: file.name, sheet: sh.name, rows: sh.rows, det }; }
  return best;
}

/** A collapsible column-mapping card. key namespaces the selects (data-map="key:field"). */
export function mapperHtml(key, rows, det, fields) {
  if (!det || det.headerRow < 0) return '';
  const labels = (rows[det.headerRow] || []).map((v, i) => [i, String(v ?? '').trim() || `Column ${i + 1}`]);
  const opt = (f) => `<option value="">(none)</option>${labels.map(([i, l]) => `<option value="${i}"${det.map[f] === i ? ' selected' : ''}>${esc(l)}</option>`).join('')}`;
  return `<details class="card" style="margin-top:10px"${det.ok ? '' : ' open'}><summary><strong>Columns</strong> <span class="small muted">(change if a column was read wrongly)</span></summary>
    <div class="mapgrid" style="margin-top:8px">${fields.map(([f, l, req]) => `<label>${esc(l)}${req ? ' *' : ''}<select data-map="${key}:${f}">${opt(f)}</select></label>`).join('')}</div></details>`;
}

/** Wires mapping selects of `key`: updates det.map and det.missing, then calls onChange. */
export function onMapChange(key, getDet, fields, onChange) {
  document.addEventListener('change', (e) => {
    const m = e.target.dataset?.map;
    if (!m || !m.startsWith(`${key}:`)) return;
    const det = getDet(); if (!det) return;
    const f = m.slice(key.length + 1);
    if (e.target.value === '') delete det.map[f]; else det.map[f] = +e.target.value;
    const fl = typeof fields === 'function' ? fields() : fields;
    det.missing = fl.filter(([x, , q]) => q && !(x in det.map)).map(([x]) => x);
    det.ok = !det.missing.length;
    onChange();
  });
}

export const fileLine = (html, bad = false) => `<div class="fileitem${bad ? ' bad' : ''}"><span>${html}</span></div>`;
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Saves text as a download. */
export function downloadText(text, name, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Reads numeric inputs by id into an object. */
export const numVal = (id) => { const v = document.getElementById(id)?.value; return v === '' || v === undefined ? 0 : +v || 0; };
