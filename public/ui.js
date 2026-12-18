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
