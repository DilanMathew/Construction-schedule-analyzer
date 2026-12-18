// Practice compliance tracker: clients, the returns due each month, and their status. Stored in this browser only.
import { readAny } from '/readers.js';
import { detectBy } from '/cols.js';
import { monthBoard, boardSheets, monthName, addMonths, GST_TYPES } from '/compliance.js';
import { validateGstin, cleanGstin } from '/recon.js';
import { $, esc, dmy, kpi, todayIso, bindDrop, downloadXlsx, downloadText, bestSheet, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 5, CK = 'bm_cc_clients', DK = 'bm_cc_done', XK = 'bm_cc_custom';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let clients = get(CK, []), done = get(DK, {}), filter = 'all', tracked = false;
$('#ccCustom').value = localStorage.getItem(XK) ?? '';
const today = todayIso();
$('#ccMonth').value = today.slice(0, 7);
$('#ccType').innerHTML = Object.entries(GST_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
const save = () => { localStorage.setItem(CK, JSON.stringify(clients)); localStorage.setItem(DK, JSON.stringify(done)); };

const custom = () => $('#ccCustom').value.split('\n').map((l) => l.split('=')).filter((p) => p.length === 2 && p[0].trim() && +p[1]).map(([n, d]) => ({ name: n.trim(), day: Math.min(31, Math.max(1, +d)) }));
const withCustom = (c) => ({ ...c, custom: c.other ? custom() : [] });

function addClient(c) {
  if (!isPro() && clients.length >= FREE) { openUpgrade(`The free plan tracks ${FREE} clients. Pro tracks every client.`); return false; }
  clients.push({ id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, ...c });
  save(); return true;
}

function renderClients() {
  $('#ccClients').innerHTML = clients.length ? `<div class="tbl-wrap"><table><thead><tr><th>Client</th><th>GSTIN</th><th>GST</th><th>Other tasks</th><th></th></tr></thead><tbody>${clients.map((c) => `<tr><td>${esc(c.name)}</td><td><code>${esc(c.gstin || '')}</code></td>
    <td><select data-ctype="${c.id}" aria-label="GST type">${Object.entries(GST_TYPES).map(([k, v]) => `<option value="${k}"${c.gst === k ? ' selected' : ''}>${v}</option>`).join('')}</select>${c.gst === 'monthly' || c.gst === 'qrmp' ? ` <label class="small"><input type="checkbox" data-c9c="${c.id}"${c.audit9c ? ' checked' : ''}> 9C</label>` : ''}</td>
    <td><input type="checkbox" data-cother="${c.id}"${c.other ? ' checked' : ''} aria-label="Apply your recurring tasks"></td><td><button class="link" data-cdel="${c.id}">Remove</button></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="small muted">No clients yet. Add one above, import a list, or try the sample.</p>';
  $('#ccCount').textContent = `${plural(clients.length, 'client')}${isPro() ? '' : ` (free: up to ${FREE})`}`;
}

function renderBoard() {
  const ym = $('#ccMonth').value || today.slice(0, 7);
  const b = monthBoard(clients.map(withCustom), ym, done, today);
  const rows = b.rows.filter((r) => filter === 'all' || (filter === 'pending' ? r.status === 'pending' : r.late));
  $('#ccBoard').innerHTML = `<div class="toolbar"><h2 style="margin:0">Due in ${monthName(ym)}</h2>
    <span class="small"><button class="link" data-month="-1">← previous</button> · <button class="link" data-month="1">next →</button></span>
    <span class="right"><select id="ccFilter" aria-label="Show"><option value="all"${filter === 'all' ? ' selected' : ''}>All</option><option value="pending"${filter === 'pending' ? ' selected' : ''}>Pending</option><option value="late"${filter === 'late' ? ' selected' : ''}>Overdue</option></select>
    <button class="btn btn-sm" id="ccExport">Excel${isPro() ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Returns due', b.total)}${kpi('Done', b.done, '', 'good')}${kpi('Pending', b.pending)}${kpi('Overdue', b.late, '', b.late ? 'bad' : 'good')}</div>
  ${rows.length ? `<div class="tbl-wrap" style="margin-top:12px"><table><thead><tr><th>Due</th><th>Client</th><th>Return</th><th>Period</th><th>Status</th><th>Done on</th></tr></thead><tbody>${rows.map((r) => `<tr${r.late ? ' style="background:var(--badbg)"' : ''}>
    <td>${dmy(r.due)}${r.late ? ' <span class="pill fail">overdue</span>' : r.missed ? ' <span class="pill">window closed</span>' : ''}</td><td>${esc(r.name)}</td><td>${esc(r.form)}${r.note ? `<div class="small muted">${esc(r.note)}</div>` : ''}</td><td>${esc(r.period)}</td>
    <td><select data-st="${r.client}|${esc(r.key)}" aria-label="Status"><option value="pending"${r.status === 'pending' ? ' selected' : ''}>Pending</option><option value="done"${r.status === 'done' ? ' selected' : ''}>Filed</option><option value="nil"${r.status === 'nil' ? ' selected' : ''}>Filed (nil)</option><option value="na"${r.status === 'na' ? ' selected' : ''}>Not needed</option></select></td>
    <td>${r.on ? `${dmy(r.on)}${r.lateFiled ? ' <span class="pill warn">late</span>' : ''}` : ''}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="muted">${clients.length ? 'Nothing to show for this filter.' : 'Add clients to see their returns.'}</p>`}
  <p class="small muted">Standard due dates under the CGST Act and Rules. Extensions notified by CBIC override them: check the GST portal's notices. Late fee and interest: <a href="/tools/gst-late-fee-interest-calculator">calculator</a>.</p>`;
  if (!tracked && clients.length) { track('practice_run', { clients: clients.length, due: b.total }); tracked = true; }
  return b;
}

const render = () => { renderClients(); renderBoard(); };

async function importClients(files) {
  try {
    const FIELDS = [['name', 'Client name', true], ['gstin', 'GSTIN'], ['type', 'Return type']];
    const P = { name: [[/^(client|party|name|client name|trade name|legal name|business name)$/, 10], [/name/, 6]], gstin: [[/gstin|gstn|gst ?no/, 10]], type: [[/frequency|type|scheme|filing/, 8]] };
    const x = await bestSheet(files[0], (rows) => detectBy(rows, FIELDS, P, { name: /gstin|type/ }), { readAny });
    if (!x.det.ok) throw new Error(`${files[0].name}: could not find a client name column.`);
    let added = 0, skipped = 0;
    for (let i = x.det.headerRow + 1; i < x.rows.length; i++) {
      const r = x.rows[i] || [], name = String(r[x.det.map.name] ?? '').trim();
      if (!name) continue;
      const gstin = cleanGstin(r[x.det.map.gstin]), t = String(r[x.det.map.type] ?? '').toLowerCase();
      const gst = /qrmp|quarter/.test(t) ? 'qrmp' : /compos|cmp/.test(t) ? 'composition' : /none|unreg/.test(t) ? 'none' : 'monthly';
      if (clients.some((c) => (gstin && c.gstin === gstin) || c.name === name)) { skipped++; continue; }
      if (!addClient({ name, gstin, gst })) break;
      added++;
    }
    $('#ccImportFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${plural(added, 'client')} added${skipped ? ` · ${skipped} already there` : ''}`);
    track('file_loaded', { side: 'practice', kind: 'table', ok: 1 });
  } catch (e) { $('#ccImportFile').innerHTML = fileLine(esc(e.message || e), true); }
  render();
}

bindDrop($('#dropCc'), $('#fileCc'), importClients);
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset?.st) { const [id, ...k] = t.dataset.st.split('|'); const key = `${id}|${k.join('|')}`; if (t.value === 'pending') delete done[key]; else done[key] = { status: t.value, on: done[key]?.on || today }; save(); renderBoard(); }
  if (t.dataset?.ctype) { const c = clients.find((x) => x.id === t.dataset.ctype); c.gst = t.value; save(); render(); }
  if (t.dataset?.c9c) { const c = clients.find((x) => x.id === t.dataset.c9c); c.audit9c = t.checked; save(); renderBoard(); }
  if (t.dataset?.cother) { const c = clients.find((x) => x.id === t.dataset.cother); c.other = t.checked; save(); renderBoard(); }
  if (t.id === 'ccFilter') { filter = t.value; renderBoard(); }
  if (t.id === 'ccMonth') renderBoard();
  if (t.id === 'ccCustom') { localStorage.setItem(XK, t.value); renderBoard(); }
  if (t.id === 'ccRestore' && t.files[0]) {
    t.files[0].text().then((s) => { const d = JSON.parse(s); if (Array.isArray(d.clients)) { clients = d.clients; done = d.done || {}; save(); render(); } }).catch(() => alert('Not a 2Bmatch backup file.'));
  }
});
document.addEventListener('click', async (e) => {
  const t = e.target;
  if (t.id === 'ccAdd') {
    e.preventDefault();
    const name = $('#ccName').value.trim(), gstin = cleanGstin($('#ccGstin').value);
    if (!name) { $('#ccName').focus(); return; }
    if (gstin && !validateGstin(gstin).ok && !confirm('This GSTIN does not pass the check-digit test. Add anyway?')) return;
    if (addClient({ name, gstin, gst: $('#ccType').value })) { $('#ccName').value = ''; $('#ccGstin').value = ''; render(); }
  }
  if (t.dataset?.cdel) { const c = clients.find((x) => x.id === t.dataset.cdel); if (c && confirm(`Remove ${c.name}?`)) { clients = clients.filter((x) => x.id !== c.id); save(); render(); } }
  if (t.dataset?.month) { $('#ccMonth').value = addMonths($('#ccMonth').value || today.slice(0, 7), +t.dataset.month); renderBoard(); }
  if (t.id === 'ccExport') {
    if (!isPro()) { openUpgrade('The monthly compliance sheet in Excel is a Pro feature.'); return; }
    const ym = $('#ccMonth').value; downloadXlsx(boardSheets(monthBoard(clients.map(withCustom), ym, done, today), ym), `2Bmatch-due-${ym}.xlsx`); track('export', { what: 'practice' });
  }
  if (t.id === 'ccBackup') { e.preventDefault(); downloadText(JSON.stringify({ clients, done }, null, 1), '2Bmatch-practice-backup.json', 'application/json'); }
  if (t.id === 'ccSample') {
    e.preventDefault();
    if (clients.length && !confirm('Add three demo clients to your list?')) return;
    [{ name: 'Demo Traders', gstin: '27ZZZFT2003Z1ZU', gst: 'monthly' }, { name: 'Demo Services LLP', gstin: '09ZZZFS2004Z1ZS', gst: 'qrmp' }, { name: 'Demo Kirana', gstin: '', gst: 'composition' }].forEach((c) => addClient(c));
    render();
  }
});
onLicenseChange(render);
render();
