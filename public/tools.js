// Small tools: bulk GSTIN checker and section 16(4) ITC time limit. Everything runs locally.
import { validateGstin, cleanGstin, STATES, parseDate, fmtDate } from '/recon.js';
import { track } from '/track.js';
import { gstinReport, extractGstins } from '/gstcheck.js';
import { readAny } from '/readers.js';
import { buildXlsx } from '/xlsx.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const g = document.getElementById('gstinTool');
if (g) {
  const FREE = 100;
  let last = null;
  const show = (list, source, ignored = 0) => {
    if (!list.length) { document.getElementById('gstinOut').innerHTML = '<p class="muted">No GSTINs found.</p>'; return; }
    const pro = isPro();
    const { rows, summary: s } = gstinReport(list.slice(0, 20000));
    last = rows;
    const shown = pro ? rows : rows.slice(0, FREE);
    document.getElementById('gstinOut').innerHTML = `<p><b>${s.valid}</b> valid and <b>${s.invalid}</b> invalid of ${s.unique} unique GSTIN${s.unique === 1 ? '' : 's'}${s.repeats ? ` · ${s.repeats} repeated` : ''}${s.multiPan ? ` · ${s.multiPan} PAN${s.multiPan === 1 ? ' has' : 's have'} several GSTINs` : ''}${ignored ? ` · ${ignored} line${ignored === 1 ? '' : 's'} ignored (no GSTIN)` : ''}.
      <button class="btn btn-sm btn-ghost" id="gstinX" style="margin-left:8px">Excel${pro ? '' : ' (Pro)'}</button></p>
    <div class="tbl-wrap"><table><thead><tr><th>GSTIN</th><th>Result</th><th>State</th><th>PAN</th><th>Holder type</th><th>Notes</th></tr></thead><tbody>${shown.map((r) => `<tr><td><code>${esc(r.input)}</code></td>
      <td>${r.ok ? '<span class="pill pass">Valid format</span>' : `<span class="pill fail">Invalid</span> <span class="small">${esc(r.reason)}</span>`}</td><td>${esc(r.state)}</td><td>${r.pan ? `<code>${esc(r.pan)}</code>` : ''}</td><td class="small">${esc(r.entity)}</td>
      <td class="small">${[r.repeat ? 'repeat' : '', r.samePan > 1 ? `${r.samePan} GSTINs on this PAN` : ''].filter(Boolean).join(' · ')}</td></tr>`).join('')}</tbody></table></div>
    ${!pro && rows.length > FREE ? `<p class="small"><b>${rows.length - FREE} more.</b> <button class="link" data-upgrade="gstin" data-reason="Check any number of GSTINs and download the results.">Check all with Pro</button></p>` : ''}
    <p class="small muted">A valid format means the GSTIN is well formed. To see whether a registration is active, use Search Taxpayer on the GST portal.</p>`;
    track('gstin_check', { n: list.length, source });
  };
  document.getElementById('checkGstin').addEventListener('click', () => {
    const text = document.getElementById('gstins').value;
    const ignored = text.split(/\r?\n/).filter((l) => l.trim() && !extractGstins(l).length).length;
    show(extractGstins(text), 'paste', ignored);
  });
  document.getElementById('gstinFile').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const items = await readAny(f.name, await f.arrayBuffer());
      show(extractGstins(items.flatMap((it) => (it.kind === 'table' ? it.sheets.map((sh) => sh.rows) : []))), 'file');
    } catch (err) { document.getElementById('gstinOut').innerHTML = `<div class="err">${esc(err.message || err)}</div>`; }
    e.target.value = '';
  });
  document.addEventListener('click', (e) => {
    if (e.target.id !== 'gstinX' || !last) return;
    if (!isPro()) { openUpgrade('Download the GSTIN check as Excel with Pro.'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(buildXlsx([{ name: 'GSTIN check', rows: [['Input', 'GSTIN', 'Valid', 'Reason', 'State', 'PAN', 'Holder type', 'Repeat', 'GSTINs on PAN'],
      ...last.map((r) => [r.input, r.gstin, r.ok ? 'Yes' : 'No', r.reason, r.state, r.pan, r.entity, r.repeat ? 'Yes' : '', r.samePan || ''])] }]));
    a.download = '2Bmatch-GSTIN-check.xlsx'; document.body.appendChild(a); a.click(); a.remove();
    track('export', { what: 'gstin', rows: last.length });
  });
  onLicenseChange(() => { if (last) document.getElementById('checkGstin').click(); });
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
