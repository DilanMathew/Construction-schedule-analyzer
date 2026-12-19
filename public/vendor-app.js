// Vendor master audit page: duplicate vendors, employee bank accounts, GSTIN, PAN, IFSC and MSME checks.
import { readAny } from '/readers.js';
import { VM_FIELDS, EMP_FIELDS, VM_CHECKS, detectVendors, detectEmployees, partiesFromRows, auditVendors, vendorSheets } from '/vendormaster.js';
import { $, esc, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const SIDES = { vm: { detect: detectVendors, fields: VM_FIELDS, out: '#vmFile', what: 'vendor' }, em: { detect: detectEmployees, fields: EMP_FIELDS, out: '#emFile', what: 'employee' } };
const S = { file: {}, parties: {}, res: null, filter: '', tracked: false };

async function load(side, files) {
  try { S.file[side] = await bestSheet(files[0], SIDES[side].detect, { readAny }); track('file_loaded', { side: side === 'vm' ? 'vendors' : 'employees', kind: 'table', ok: S.file[side].det.ok ? 1 : 0 }); }
  catch (e) { S.file[side] = { error: e.message || String(e) }; track('file_error', { side: side === 'vm' ? 'vendors' : 'employees', code: 'other' }); }
  S.tracked = false; S.filter = ''; parse(side);
}
function parse(side) {
  const x = S.file[side], sd = SIDES[side];
  if (!x) return;
  if (x.error) { $(sd.out).innerHTML = fileLine(esc(x.error), true); S.parties[side] = null; build(); return; }
  S.parties[side] = x.det.ok ? partiesFromRows(x.rows, x.det) : null;
  $(sd.out).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.parties[side] ? plural(S.parties[side].length, sd.what) : 'could not find the name column: pick it below'}`, !S.parties[side]) + mapperHtml(side, x.rows, x.det, sd.fields);
  build();
}

function build() {
  const vendors = S.parties.vm;
  if (!vendors || !vendors.length) { $('#vmOut').innerHTML = ''; S.res = null; return; }
  const res = auditVendors(vendors, { employees: S.parties.em || [], nameMin: Math.min(1, Math.max(0.5, (+$('#vmMin').value || 85) / 100)) });
  S.res = res;
  const s = res.summary, pro = isPro();
  const list = S.filter ? res.found.filter((f) => f.check === S.filter) : res.found.filter((f) => VM_CHECKS[f.check].tone !== 'info');
  $('#vmOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Vendor master findings</h2><span class="small muted">${plural(s.vendors, 'vendor')}${s.employees ? ` · checked against ${plural(s.employees, 'employee')}` : ' · add the employee master for the employee check'}</span>
    <span class="right"><button class="btn btn-sm" id="vmExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Vendors to fix or review', `${s.flagged} of ${s.vendors}`, '', s.flagged ? 'bad' : 'good')}${kpi('Serious', s.serious, 'shared bank, employee link, GSTIN', s.serious ? 'bad' : 'good')}
    ${kpi('Employee bank or PAN', res.counts.employeeBank, '', res.counts.employeeBank ? 'bad' : 'good')}${kpi('MSME vendors', s.msme, `${res.counts.msmeNoUdyam} without a valid Udyam number`)}</div>
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-vmf="${k}"><span class="pill ${VM_CHECKS[k].tone}">${n}</span> ${esc(VM_CHECKS[k].label)}</button>`).join(' &nbsp; ') || 'Nothing to flag.'}
    ${S.filter ? ' &nbsp; <button class="link" data-vmf="">Back to the main list</button>' : ''}</p>
  ${list.length ? table(['Check', 'Code', 'Vendor', 'PAN', 'GSTIN', 'Bank account', 'IFSC', 'Note'],
    list.map((f) => [`<span class="pill ${VM_CHECKS[f.check].tone}">${esc(VM_CHECKS[f.check].label)}</span>`, esc(f.code), esc(f.name), esc(f.pan), `<span class="small">${esc(f.gstin)}</span>`, esc(f.account), esc(f.ifsc), `<span class="small">${esc(f.note)}</span>`]),
    { limit: FREE, pro, what: 'findings', reason: 'Every vendor master finding in Excel, to send for correction.' }) : ''}
  <p class="small muted">Bank accounts are compared without leading zeros and with the bank's IFSC prefix. Names are compared after removing words such as Pvt, Ltd and M/s. Vendor codes that share one PAN and have different GSTINs (one per State) are not duplicates. GSTINs are checked offline for format, State code, PAN and check digit, not for whether they are active.</p>`;
  if (!S.tracked) { track('vendor_run', { vendors: s.vendors, flagged: s.flagged }); S.tracked = true; }
}

bindDrop($('#dropVm'), $('#fileVm'), (f) => load('vm', f));
bindDrop($('#dropEm'), $('#fileEm'), (f) => load('em', f));
for (const side of Object.keys(SIDES)) onMapChange(side, () => S.file[side]?.det, SIDES[side].fields, () => parse(side));
$('#vmMin').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-vmf]');
  if (f) { S.filter = f.dataset.vmf; build(); return; }
  if (e.target.id === 'vmSample') {
    e.preventDefault();
    const [v, m] = await Promise.all([sampleFile('sample-vendor-master.csv'), sampleFile('sample-employee-master.csv')]);
    await load('em', [m]); await load('vm', [v]);
  }
  if (e.target.id === 'vmExport' && S.res) {
    if (!isPro()) { openUpgrade('Every vendor master finding in Excel is a Pro feature.'); return; }
    downloadXlsx(vendorSheets(S.res), '2Bmatch-vendor-master-audit.xlsx'); track('export', { what: 'vendor', rows: S.res.found.length });
  }
});
onLicenseChange(build);
