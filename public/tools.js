// Small calculators: GSTIN validator and section 16(4) ITC time limit. Everything runs locally.
import { validateGstin, cleanGstin, STATES, parseDate, fmtDate } from '/recon.js';
import { track } from '/track.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const g = document.getElementById('gstinTool');
if (g) {
  const run = () => {
    const list = document.getElementById('gstins').value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 2000);
    if (!list.length) { document.getElementById('gstinOut').innerHTML = ''; return; }
    const rows = list.map((raw) => {
      const v = validateGstin(raw), c = cleanGstin(raw);
      const st = STATES[c.slice(0, 2)] || STATES[+c.slice(0, 2)] || '';
      return `<tr><td><code>${esc(raw)}</code></td><td>${v.ok ? '<span class="pill pass">Valid format</span>' : `<span class="pill fail">Invalid</span> <span class="small">${esc(v.reason)}</span>`}</td><td>${esc(st)}</td><td>${c.length === 15 ? `<code>${esc(c.slice(2, 12))}</code>` : ''}</td></tr>`;
    });
    const ok = list.filter((x) => validateGstin(x).ok).length;
    document.getElementById('gstinOut').innerHTML = `<p><b>${ok}</b> of ${list.length} valid.</p><div class="tbl-wrap"><table><thead><tr><th>GSTIN</th><th>Result</th><th>State</th><th>PAN</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
    track('gstin_check', { n: list.length });
  };
  document.getElementById('checkGstin').addEventListener('click', run);
}

const t = document.getElementById('itcTool');
if (t) {
  const out = document.getElementById('itcOut');
  const calc = () => {
    const d = parseDate(document.getElementById('invDate').value);
    if (!d) { out.innerHTML = '<span class="muted">Enter a date like 15-04-2026.</span>'; return; }
    const y = +d.slice(0, 4), m = +d.slice(5, 7);
    const fyStart = m >= 4 ? y : y - 1;
    let last = `${fyStart + 1}-11-30`;
    const ann = parseDate(document.getElementById('annDate').value);
    const byAnnual = ann && ann < last && ann > d;
    if (byAnnual) last = ann;
    const days = Math.ceil((Date.parse(last) - Date.now()) / 864e5);
    out.innerHTML = `Financial year <b>${fyStart}-${String(fyStart + 1).slice(2)}</b>. Last date to claim ITC: <b>${fmtDate(last)}</b>${byAnnual ? ' (annual return date)' : ' (30 November after year end)'}. ${days >= 0 ? `<span class="pill ${days < 60 ? 'warn' : 'pass'}">${days} day${days === 1 ? '' : 's'} left</span>` : '<span class="pill fail">Time limit has passed</span>'}${fyStart <= 2020 ? '<p class="small muted">Special relaxations apply to FY 2017-18 to 2020-21 (section 16(5)). Check with your adviser.</p>' : ''}`;
    track('itc_limit_calc');
  };
  ['invDate', 'annDate'].forEach((id) => document.getElementById(id).addEventListener('input', calc));
  const today = new Date(); document.getElementById('invDate').value = `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(2, '0')}-${today.getFullYear()}`;
  calc();
}
