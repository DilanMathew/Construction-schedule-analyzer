// GSTR-9C page: the audited accounts reconciled with GSTR-9 (Tables 5, 7, 9 and 12). GSTR-9's figures come from
// the year's return JSON files or are typed; the books' figures are typed.
import { readAny } from '/readers.js';
import { buildGstr9 } from '/gstr9.js';
import { T5, from9, build9c, gstr9cSheets } from '/gstr9c.js';
import { fyOf } from '/returns.js';
import { $, esc, inr, kpi, todayIso, bindDrop, downloadXlsx, fileLine } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const HEADS = ['igst', 'cgst', 'sgst', 'cess'];
const S = { files: [], notes: [], res: null, tracked: false };
const cur = fyOf(todayIso());
const fys = []; for (let y = +cur.slice(0, 4) - 3; y <= +cur.slice(0, 4); y++) fys.push(`${y}-${String((y + 1) % 100).padStart(2, '0')}`);
const prev = fys[fys.length - 2];
$('#g9cFy').innerHTML = fys.reverse().map((f) => `<option${f === prev ? ' selected' : ''}>${f}</option>`).join('');

const inp = (id, label, attrs = '') => `<label>${label}<input type="text" inputmode="decimal" id="${id}" placeholder="0" ${attrs}></label>`;
const headInputs = (pre, title) => `<p class="small" style="margin:10px 0 4px"><b>${title}</b></p><div class="opts" style="margin:0">${HEADS.map((h) => inp(`${pre}_${h}`, h.toUpperCase())).join('')}</div>`;
$('#g9cForm').innerHTML = `<div class="grid2" style="margin-top:16px">
  <div class="card"><h3 style="margin-top:0">From the audited accounts</h3>
    <div class="opts" style="margin:0">${inp('c_fs', '5A Turnover as per audited accounts (this GSTIN)')}</div>
    <p class="small" style="margin:10px 0 4px"><b>Table 5 adjustments</b> <span class="muted">(change the sign if your practice differs)</span></p>
    <div class="tbl-wrap" style="max-height:none"><table class="inputs"><tbody>${T5.map(([k, label, sign]) => `<tr><td class="small">5${k} ${esc(label)}</td><td><select data-sign="${k}" aria-label="Sign of 5${k}"><option value="1"${sign > 0 ? ' selected' : ''}>+</option><option value="-1"${sign < 0 ? ' selected' : ''}>−</option></select></td><td class="num"><input type="text" inputmode="decimal" data-adj="${k}" placeholder="0" aria-label="5${k}"></td></tr>`).join('')}</tbody></table></div>
    ${headInputs('bt', 'Table 9: tax payable as per the books')}
    <p class="small" style="margin:10px 0 4px"><b>Table 12: ITC</b></p><div class="opts" style="margin:0">${inp('c_itcB', '12A ITC as per the books')}${inp('c_itcP', '12B Booked earlier, claimed this year')}${inp('c_itcN', '12C Booked this year, claimed later')}</div></div>
  <div class="card"><h3 style="margin-top:0">From GSTR-9</h3><p class="small muted" style="margin-top:0">Filled from the JSON files if you drop them; you can type or change any figure.</p>
    <div class="opts" style="margin:0">${inp('g_t', '5Q Turnover in GSTR-9 (5N)')}${inp('g_ex', '7B Exempt, nil, non-GST')}${inp('g_zr', '7C Zero-rated without tax')}${inp('g_rc', '7D Supplies under reverse charge')}${inp('g_tx', '7F Taxable turnover in GSTR-9')}</div>
    ${headInputs('tp', 'Table 9: tax paid as per GSTR-9')}
    <div class="opts" style="margin:10px 0 0">${inp('g_itc', '12E ITC claimed in GSTR-9')}</div></div></div>`;

const num = (id) => { const v = String($(`#${id}`)?.value ?? '').replace(/[₹,\s]/g, ''); return v === '' ? 0 : +v || 0; };
const set = (id, v) => { const el = $(`#${id}`); if (el) el.value = v ? String(Math.round(v * 100) / 100) : ''; };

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
  const r0 = buildGstr9(S.files);
  if (r0.fy && [...$('#g9cFy').options].some((o) => o.value === r0.fy)) $('#g9cFy').value = r0.fy;
  track('file_loaded', { side: 'gstr9c', kind: 'json', ok: S.files.length ? 1 : 0 });
  fill9();
}

/** Puts GSTR-9's figures from the files into the form. */
function fill9() {
  $('#g9cFiles').innerHTML = S.notes.map(([n, m, bad]) => fileLine(`<b>${esc(n)}</b> · ${esc(m)}`, bad)).join('');
  if (!S.files.length) { render(); return; }
  const g = buildGstr9(S.files, { fy: $('#g9cFy').value });
  const f = from9(g);
  if (g.gstin && !$('#g9cGstin').value) $('#g9cGstin').value = g.gstin;
  set('g_t', f.turnover); set('g_ex', f.exempt); set('g_zr', f.zeroRated); set('g_rc', f.rcm); set('g_tx', f.taxable); set('g_itc', f.itc);
  for (const h of HEADS) set(`tp_${h}`, f.taxPaid[h]);
  S.g9 = f;
  render();
}

function compute() {
  const adj = {}, signs = {};
  document.querySelectorAll('[data-adj]').forEach((el) => { adj[el.dataset.adj] = +String(el.value).replace(/[₹,\s]/g, '') || 0; });
  document.querySelectorAll('[data-sign]').forEach((el) => { signs[el.dataset.sign] = +el.value; });
  return build9c({ fsTurnover: num('c_fs'), adj, signs, turnover9: num('g_t'), t7: { B: num('g_ex'), C: num('g_zr'), D: num('g_rc') }, taxable9: num('g_tx'),
    taxPaid9: Object.fromEntries(HEADS.map((h) => [h, num(`tp_${h}`)])), booksTax: Object.fromEntries(HEADS.map((h) => [h, num(`bt_${h}`)])),
    itcBooks: num('c_itcB'), itcPrior: num('c_itcP'), itcNext: num('c_itcN'), itc9: num('g_itc') });
}

const row = (k, label, v, strong = false) => `<tr><td>${k}</td><td>${strong ? `<b>${label}</b>` : label}</td><td class="num">${strong ? `<b>${inr(v, 2)}</b>` : inr(v, 2)}</td></tr>`;
function render() {
  if (!num('c_fs') && !num('g_t')) { $('#g9cOut').innerHTML = '<p class="small muted" style="margin-top:16px">Type the turnover from the audited accounts, and drop the return files or type GSTR-9\'s turnover, to see the reconciliation.</p>'; S.res = null; return; }
  const res = compute();
  S.res = res;
  const pro = isPro(), T = res.t5, V = res.t7, I = res.t12;
  const gst = $('#g9cGstin').value.trim().toUpperCase();
  $('#g9cOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">GSTR-9C for ${esc($('#g9cFy').value)}</h2><span class="small muted">${gst ? esc(gst) + ' · ' : ''}${res.summary.open ? `${res.summary.open} of 4 checks open` : 'all four reconciled'}</span>
    <span class="right no-print"><button class="btn btn-sm btn-ghost" id="g9cPrint">Print</button> <button class="btn btn-sm" id="g9cExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${res.checks.map((c) => kpi(`${c.key} ${c.key === '9' ? 'Tax' : c.key === '5R' ? 'Turnover' : c.key === '7G' ? 'Taxable turnover' : 'ITC'}`, inr(c.diff), c.ok ? 'reconciled' : 'unreconciled', c.ok ? 'good' : 'bad')).join('')}</div>
  <div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${res.checks.map((c) => `<li><b>${esc(c.label)}:</b> ${esc(c.note)}</li>`).join('')}</ul></div>
  <div class="grid2" style="margin-top:6px"><div><h3>Table 5: turnover</h3><div class="tbl-wrap" style="max-height:none"><table><tbody>${row('5A', 'Turnover as per audited accounts', T.A)}
    ${T.rows.filter((x) => x.amount).map((x) => row(`5${x.key}`, `${esc(x.label)} (${x.sign > 0 ? '+' : '−'})`, x.signed)).join('')}
    ${row('5P', 'Annual turnover after adjustments', T.P, true)}${row('5Q', 'Turnover in GSTR-9', T.Q)}${row('5R', 'Unreconciled turnover (Q − P)', T.R, true)}</tbody></table></div></div>
  <div><h3>Table 7: taxable turnover</h3><div class="tbl-wrap" style="max-height:none"><table><tbody>${row('7A', 'Annual turnover after adjustments', V.A)}${row('7B', 'Exempt, nil-rated, non-GST, no supply', V.B)}${row('7C', 'Zero-rated without tax', V.C)}
    ${row('7D', 'Supplies under reverse charge', V.D)}${row('7E', 'Taxable turnover as per adjustments', V.E, true)}${row('7F', 'Taxable turnover in GSTR-9', V.F)}${row('7G', 'Unreconciled taxable turnover (F − E)', V.G, true)}</tbody></table></div></div></div>
  <div class="grid2"><div><h3>Table 9: tax</h3><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Head</th><th class="num">Payable per books</th><th class="num">Paid per GSTR-9</th><th class="num">Difference</th></tr></thead><tbody>
    ${res.t9.map((x) => `<tr><td>${x.head.toUpperCase()}</td><td class="num">${inr(x.books, 2)}</td><td class="num">${inr(x.paid, 2)}</td><td class="num">${Math.abs(x.diff) > 1 ? `<b>${inr(x.diff, 2)}</b>` : inr(x.diff, 2)}</td></tr>`).join('')}</tbody></table></div></div>
  <div><h3>Table 12: ITC</h3><div class="tbl-wrap" style="max-height:none"><table><tbody>${row('12A', 'ITC as per the books', I.A)}${row('12B', 'Booked earlier, claimed this year (+)', I.B)}${row('12C', 'Booked this year, claimed later (−)', I.C)}
    ${row('12D', 'ITC as per books after adjustments', I.D, true)}${row('12E', 'ITC claimed in GSTR-9', I.E)}${row('12F', 'Unreconciled ITC (E − D)', I.F, true)}</tbody></table></div></div></div>
  <p class="small muted">A working paper for the self-certified reconciliation. Explain what remains in Tables 6, 8, 10 and 13, and pay tax still due through DRC-03 with interest. Check the instructions for your year: an aid, not legal advice.</p>`;
  if (!S.tracked && num('c_fs') && num('g_t')) { track('gstr9c_run', { files: S.files.length, open: res.summary.open }); S.tracked = true; }
}

bindDrop($('#dropG9c'), $('#fileG9c'), load);
$('#g9cFy').addEventListener('change', fill9);
$('#g9cForm').addEventListener('input', render);
$('#g9cForm').addEventListener('change', render);
$('#g9cGstin').addEventListener('input', render);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'g9cSample') {
    e.preventDefault();
    const b = await (await fetch('/samples/sample-gstr9-bundle.json')).json();
    S.files = b.files; S.notes = [['sample-gstr9-bundle.json', `${b.files.length} returns for FY 2025-26 (fictitious)`, false]];
    $('#g9cFy').value = '2025-26'; $('#g9cGstin').value = '';
    fill9();
    const f = S.g9;
    set('c_fs', f.turnover + 350000); document.querySelector('[data-adj="H"]').value = '350000';
    for (const h of HEADS) set(`bt_${h}`, f.taxPaid[h] + (h === 'cgst' || h === 'sgst' ? 4500 : 0));
    set('c_itcB', f.itc + 15000); set('c_itcP', 0); set('c_itcN', 15000);
    render();
  }
  if (e.target.id === 'g9cPrint') window.print();
  if (e.target.id === 'g9cExport' && S.res) {
    if (!isPro()) { openUpgrade('The GSTR-9C tables in Excel are a Pro feature.'); return; }
    downloadXlsx(gstr9cSheets(S.res, { gstin: $('#g9cGstin').value.trim().toUpperCase(), fy: $('#g9cFy').value }), `2Bmatch-GSTR-9C-${$('#g9cFy').value}.xlsx`); track('export', { what: 'gstr9c', rows: 4 });
  }
});
onLicenseChange(render);
render();
