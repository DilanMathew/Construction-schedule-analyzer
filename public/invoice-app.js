// GST invoice maker: tax invoice, bill of supply, credit/debit note, proforma, quotation, delivery challan.
// Everything stays in this browser (localStorage); nothing is sent anywhere. Analytics send counts only.
import { computeInvoice, DOC_TYPES, stateCode, stateName, nextNumber, fyTag, eInvoiceJson, REGISTER_HEAD, registerRows } from '/invoice.js';
import { STATES, validateGstin } from '/recon.js';
import { $, esc, inr, todayIso, downloadXlsx, downloadText } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const PK = 'bm_inv_profile', SK = 'bm_inv_saved';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const RATES = [0, 0.25, 3, 5, 12, 18, 28, 40];
const UNITS = ['NOS', 'PCS', 'KGS', 'MTR', 'LTR', 'BOX', 'SET', 'BAG', 'TON', 'SQM', 'HRS', 'OTH'];
let profile = load(PK, {});
let saved = load(SK, []);
let editing = null; // id of the saved invoice being edited
let items = [];
let tracked = false;

const stateOpts = (sel) => `<option value="">Select</option>${Object.entries(STATES).filter(([k]) => +k < 97).map(([k, v]) => { const c = String(k).padStart(2, '0'); return `<option value="${c}"${c === sel ? ' selected' : ''}>${c} · ${esc(v)}</option>`; }).join('')}`;
$('#invPos').innerHTML = stateOpts('');
$('#bizState').innerHTML = stateOpts('');
$('#custState').innerHTML = stateOpts('');
$('#invType').innerHTML = Object.entries(DOC_TYPES).map(([k, v]) => `<option value="${k}">${v.title}</option>`).join('');
$('#unitList').innerHTML = UNITS.map((u) => `<option value="${u}">`).join('');

const BIZ = ['bizName', 'bizGstin', 'bizAddress', 'bizCity', 'bizPin', 'bizState', 'bizPhone', 'bizEmail', 'bizBank', 'bizUpi', 'bizTerms'];
$('#invForm').addEventListener('submit', (e) => e.preventDefault());
const CUST = ['custName', 'custGstin', 'custAddress', 'custCity', 'custPin', 'custState', 'custPhone'];
BIZ.forEach((id) => { if (profile[id] !== undefined) $(`#${id}`).value = profile[id]; });

function suggestNo(type = $('#invType').value, date = $('#invDate').value || todayIso()) {
  const same = saved.filter((s) => s.type === type).sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0));
  return same.length ? nextNumber(same[same.length - 1].no) : `${DOC_TYPES[type].prefix}/${fyTag(date)}/0001`;
}

function newInvoice() {
  editing = null;
  $('#invDate').value = todayIso();
  $('#invDue').value = '';
  $('#invNo').value = suggestNo();
  CUST.forEach((id) => { $(`#${id}`).value = ''; });
  $('#invPos').value = ''; $('#invRcm').checked = false; $('#invRefNo').value = ''; $('#invRefDate').value = ''; $('#invNotes').value = '';
  items = [{ desc: '', hsn: '', qty: 1, unit: 'NOS', rate: '', disc: '', gst: 18 }];
  renderItems(); render();
}

function renderItems() {
  $('#invItems').innerHTML = items.map((it, i) => `<tr data-i="${i}">
    <td><input data-f="desc" value="${esc(it.desc)}" placeholder="Item or service" aria-label="Description"></td>
    <td><input data-f="hsn" value="${esc(it.hsn)}" placeholder="HSN/SAC" inputmode="numeric" aria-label="HSN or SAC" style="width:88px"></td>
    <td><input data-f="qty" type="number" step="any" min="0" value="${esc(it.qty)}" aria-label="Quantity" style="width:70px"></td>
    <td><input data-f="unit" list="unitList" value="${esc(it.unit)}" aria-label="Unit" style="width:64px"></td>
    <td><input data-f="rate" type="number" step="any" min="0" value="${esc(it.rate)}" aria-label="Rate" style="width:96px"></td>
    <td><input data-f="disc" type="number" step="any" min="0" max="100" value="${esc(it.disc)}" placeholder="0" aria-label="Discount %" style="width:56px"></td>
    <td><select data-f="gst" aria-label="GST rate">${RATES.map((r) => `<option value="${r}"${+it.gst === r ? ' selected' : ''}>${r}%</option>`).join('')}</select></td>
    <td class="num" data-total="${i}"></td>
    <td><button class="link" data-rm="${i}" aria-label="Remove line" title="Remove line">✕</button></td></tr>`).join('');
}

function current() {
  const v = (id) => $(`#${id}`).value.trim();
  const seller = { name: v('bizName'), gstin: v('bizGstin').toUpperCase(), address: v('bizAddress'), city: v('bizCity'), pin: v('bizPin'), state: v('bizState') || stateCode(v('bizGstin')), phone: v('bizPhone'), email: v('bizEmail') };
  const buyer = { name: v('custName'), gstin: v('custGstin').toUpperCase(), address: v('custAddress'), city: v('custCity'), pin: v('custPin'), state: v('custState') || stateCode(v('custGstin')), phone: v('custPhone') };
  return { type: $('#invType').value, no: v('invNo'), date: v('invDate'), due: v('invDue'), pos: v('invPos') || buyer.state || seller.state, reverseCharge: $('#invRcm').checked,
    refNo: v('invRefNo'), refDate: v('invRefDate'), notes: $('#invNotes').value, seller, buyer, items: items.map((x) => ({ ...x })), roundOff: true };
}

const d = (iso) => (iso ? iso.split('-').reverse().join('-') : '');
const lines = (...a) => a.filter(Boolean).map(esc).join('<br>');

function preview(inv, res) {
  const t = res.totals, taxed = DOC_TYPES[res.type].tax, inter = res.inter;
  const taxHead = !taxed ? '' : inter ? '<th class="num">IGST</th>' : '<th class="num">CGST</th><th class="num">SGST</th>';
  const s = inv.seller, b = inv.buyer;
  const upi = profile.bizUpi && res.type !== 'challan' && res.type !== 'quote' ? `upi://pay?pa=${encodeURIComponent(profile.bizUpi)}&pn=${encodeURIComponent(s.name)}&am=${t.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.no)}` : '';
  return `<div class="inv">
  <div class="inv-head"><div>${profile.logo ? `<img src="${profile.logo}" alt="" class="inv-logo">` : ''}<div class="inv-seller"><b>${esc(s.name || 'Your business name')}</b><br>${lines(s.address, [s.city, s.pin].filter(Boolean).join(' '))}${s.gstin ? `<br>GSTIN: <b>${esc(s.gstin)}</b>` : ''}${res.sellerState ? `<br>State: ${esc(stateName(res.sellerState))} (${res.sellerState})` : ''}${s.phone || s.email ? `<br>${lines([s.phone, s.email].filter(Boolean).join(' · '))}` : ''}</div></div>
  <div class="inv-title"><h2>${esc(res.title)}</h2><div class="small muted">Original for recipient</div></div></div>
  <div class="inv-meta"><div><span class="muted">Bill to</span><br><b>${esc(b.name || '—')}</b><br>${lines(b.address, [b.city, b.pin].filter(Boolean).join(' '))}${b.gstin ? `<br>GSTIN: <b>${esc(b.gstin)}</b>` : '<br><span class="muted">Unregistered</span>'}${b.state ? `<br>State: ${esc(stateName(stateCode(b.state)))} (${stateCode(b.state)})` : ''}</div>
  <div><table class="kv"><tr><td>No.</td><td><b>${esc(inv.no)}</b></td></tr><tr><td>Date</td><td>${d(inv.date)}</td></tr>${inv.due ? `<tr><td>Due</td><td>${d(inv.due)}</td></tr>` : ''}
  ${taxed ? `<tr><td>Place of supply</td><td>${res.pos ? `${esc(res.posName)} (${res.pos})` : '—'}</td></tr><tr><td>Reverse charge</td><td>${inv.reverseCharge ? 'Yes' : 'No'}</td></tr>` : ''}
  ${(res.type === 'credit' || res.type === 'debit') && inv.refNo ? `<tr><td>Against invoice</td><td>${esc(inv.refNo)}${inv.refDate ? ` dt. ${d(inv.refDate)}` : ''}</td></tr>` : ''}</table></div></div>
  <div class="items-scroll"><table class="inv-items"><thead><tr><th>#</th><th>Description</th><th>HSN/SAC</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Disc.</th><th class="num">Taxable</th>${taxed ? '<th class="num">GST</th>' : ''}${taxHead}<th class="num">Amount</th></tr></thead><tbody>
  ${res.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.desc)}</td><td>${esc(l.hsn)}</td><td class="num">${l.qty || ''} ${esc(l.unit)}</td><td class="num">${inr(l.rate, 2)}</td><td class="num">${l.disc ? inr(l.disc, 2) : ''}</td><td class="num">${inr(l.value, 2)}</td>${taxed ? `<td class="num">${l.gst}%</td>` : ''}${!taxed ? '' : inter ? `<td class="num">${inr(l.igst, 2)}</td>` : `<td class="num">${inr(l.cgst, 2)}</td><td class="num">${inr(l.sgst, 2)}</td>`}<td class="num">${inr(l.total, 2)}</td></tr>`).join('')}</tbody></table></div>
  <div class="inv-foot"><div><div class="small"><span class="muted">Amount in words</span><br><b>${esc(res.words)}</b></div>
  ${inv.reverseCharge && taxed ? '<p class="small"><b>Tax on this supply is payable by the recipient under reverse charge.</b></p>' : ''}
  ${profile.bizBank ? `<p class="small"><span class="muted">Bank</span><br>${lines(...profile.bizBank.split('\n'))}</p>` : ''}${upi ? `<p class="small"><span class="muted">UPI</span> ${esc(profile.bizUpi)} · <a href="${esc(upi)}" class="no-print">pay link</a></p>` : ''}
  ${inv.notes || profile.bizTerms ? `<p class="small"><span class="muted">Notes and terms</span><br>${lines(...`${inv.notes || ''}\n${profile.bizTerms || ''}`.split('\n'))}</p>` : ''}</div>
  <div><table class="kv tot"><tr><td>Taxable value</td><td class="num">${inr(t.value, 2)}</td></tr>${taxed ? (inter ? `<tr><td>IGST</td><td class="num">${inr(t.igst, 2)}</td></tr>` : `<tr><td>CGST</td><td class="num">${inr(t.cgst, 2)}</td></tr><tr><td>SGST/UTGST</td><td class="num">${inr(t.sgst, 2)}</td></tr>`) : ''}
  ${t.cess ? `<tr><td>Cess</td><td class="num">${inr(t.cess, 2)}</td></tr>` : ''}${t.roundOff ? `<tr><td>Round off</td><td class="num">${inr(t.roundOff, 2)}</td></tr>` : ''}<tr class="grand"><td>Total</td><td class="num">${inr(t.total, 2)}</td></tr></table>
  <div class="inv-sign">For <b>${esc(s.name || 'your business')}</b><br><br><br>Authorised signatory</div></div></div>
  ${isPro() ? '' : '<div class="inv-brand small muted">Made with 2Bmatch · free GST invoice maker</div>'}</div>`;
}

function render() {
  const inv = current();
  const res = computeInvoice(inv);
  res.lines.forEach((l, i) => { const c = document.querySelector(`[data-total="${i}"]`); if (c) c.textContent = inr(l.total, 2); });
  $('#invPreview').innerHTML = preview(inv, res);
  const warn = [...res.warnings];
  if (inv.seller.gstin && !validateGstin(inv.seller.gstin).ok) warn.push('Check your GSTIN.');
  $('#invWarn').innerHTML = warn.length ? `<ul class="small" style="margin:0">${[...new Set(warn)].map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : '';
  $('#invWarn').style.display = warn.length ? '' : 'none';
  document.querySelectorAll('.ref-only').forEach((el) => { el.style.display = inv.type === 'credit' || inv.type === 'debit' ? '' : 'none'; });
  renderSaved();
  return { inv, res };
}

function renderSaved() {
  if (!saved.length) { $('#invSaved').innerHTML = '<p class="small muted">Saved documents appear here. They stay in this browser.</p>'; return; }
  const list = [...saved].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.savedAt || 0) - (a.savedAt || 0));
  $('#invSaved').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>No.</th><th>Date</th><th>Type</th><th>Customer</th><th class="num">Total</th><th></th></tr></thead><tbody>
  ${list.map((s) => { const r = computeInvoice(s); return `<tr${s.id === editing ? ' style="background:var(--brandbg)"' : ''}><td>${esc(s.no)}</td><td>${d(s.date)}</td><td>${esc(r.title)}</td><td>${esc(s.buyer?.name || '')}</td><td class="num">${inr(r.totals.total, 2)}</td>
  <td><button class="link" data-open="${s.id}">Open</button> · <button class="link" data-copy="${s.id}">Copy</button> · <button class="link" data-del="${s.id}">Delete</button></td></tr>`; }).join('')}</tbody></table></div>`;
}

function fill(inv, asCopy = false) {
  editing = asCopy ? null : inv.id;
  $('#invType').value = inv.type; $('#invDate').value = asCopy ? todayIso() : inv.date; $('#invDue').value = asCopy ? '' : inv.due || '';
  $('#invNo').value = asCopy ? suggestNo(inv.type) : inv.no;
  const b = inv.buyer || {};
  $('#custName').value = b.name || ''; $('#custGstin').value = b.gstin || ''; $('#custAddress').value = b.address || ''; $('#custCity').value = b.city || ''; $('#custPin').value = b.pin || '';
  $('#custState').value = stateCode(b.state) || ''; $('#custPhone').value = b.phone || '';
  $('#invPos').value = stateCode(inv.pos) || ''; $('#invRcm').checked = !!inv.reverseCharge; $('#invRefNo').value = inv.refNo || ''; $('#invRefDate').value = inv.refDate || ''; $('#invNotes').value = inv.notes || '';
  items = (inv.items || []).map((x) => ({ ...x }));
  if (!items.length) items = [{ desc: '', hsn: '', qty: 1, unit: 'NOS', rate: '', disc: '', gst: 18 }];
  renderItems(); render();
  window.scrollTo({ top: $('#invForm').offsetTop - 80, behavior: 'smooth' });
}

function saveProfile() { BIZ.forEach((id) => { profile[id] = $(`#${id}`).value; }); localStorage.setItem(PK, JSON.stringify(profile)); }

function saveInvoice() {
  const inv = current();
  if (!inv.no) { alert('Enter a document number.'); return null; }
  const clash = saved.find((s) => s.no === inv.no && s.type === inv.type && s.id !== editing && fyTag(s.date || todayIso()) === fyTag(inv.date || todayIso()));
  if (clash && !confirm(`${inv.no} is already used this financial year. Save anyway?`)) return null;
  const rec = { ...inv, id: editing || `i${Date.now().toString(36)}`, savedAt: Date.now() };
  saved = saved.filter((s) => s.id !== rec.id).concat(rec);
  localStorage.setItem(SK, JSON.stringify(saved));
  editing = rec.id;
  track('invoice_saved', { type: inv.type, lines: inv.items.length, n: saved.length });
  render();
  return rec;
}

document.addEventListener('input', (e) => {
  const row = e.target.closest('#invItems tr');
  if (row && e.target.dataset.f) { items[+row.dataset.i][e.target.dataset.f] = e.target.value; render(); return; }
  if (e.target.closest('#invForm')) {
    if (e.target.id === 'bizGstin' && /^\d{2}/.test(e.target.value)) $('#bizState').value = e.target.value.slice(0, 2);
    if (e.target.id === 'custGstin' && /^\d{2}/.test(e.target.value)) { $('#custState').value = e.target.value.slice(0, 2); $('#invPos').value = e.target.value.slice(0, 2); }
    if (BIZ.includes(e.target.id)) saveProfile();
    render();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'invType' && !editing) $('#invNo').value = suggestNo();
  if (e.target.dataset?.f === 'gst') { const row = e.target.closest('tr'); items[+row.dataset.i].gst = +e.target.value; }
  if (e.target.id === 'custState' && !$('#invPos').value) $('#invPos').value = e.target.value;
  if (e.target.id === 'bizLogo' && e.target.files[0]) {
    const f = e.target.files[0];
    if (f.size > 200000) { alert('Choose a logo under 200 KB.'); return; }
    const r = new FileReader(); r.onload = () => { profile.logo = r.result; localStorage.setItem(PK, JSON.stringify(profile)); render(); }; r.readAsDataURL(f);
  }
  if (e.target.closest('#invForm')) { if (BIZ.includes(e.target.id)) saveProfile(); render(); }
});
document.addEventListener('click', (e) => {
  const t = e.target;
  if (t.id === 'invAdd') { e.preventDefault(); const last = items[items.length - 1] || {}; items.push({ desc: '', hsn: '', qty: 1, unit: last.unit || 'NOS', rate: '', disc: '', gst: last.gst ?? 18 }); renderItems(); render(); }
  if (t.dataset?.rm !== undefined) { e.preventDefault(); items.splice(+t.dataset.rm, 1); if (!items.length) items.push({ desc: '', hsn: '', qty: 1, unit: 'NOS', rate: '', disc: '', gst: 18 }); renderItems(); render(); }
  if (t.id === 'invNew') { e.preventDefault(); newInvoice(); }
  if (t.id === 'invSave') { e.preventDefault(); saveInvoice(); }
  if (t.id === 'invPrint') {
    e.preventDefault();
    if (!$('#invNo').value.trim()) { alert('Enter a document number.'); return; }
    saveInvoice();
    if (!tracked) { track('calc_use', { what: 'invoice' }); tracked = true; }
    document.body.classList.add('print-invoice'); window.print(); setTimeout(() => document.body.classList.remove('print-invoice'), 500);
  }
  if (t.id === 'invLogoClear') { e.preventDefault(); delete profile.logo; localStorage.setItem(PK, JSON.stringify(profile)); render(); }
  if (t.dataset?.open) { e.preventDefault(); const s = saved.find((x) => x.id === t.dataset.open); if (s) fill(s); }
  if (t.dataset?.copy) { e.preventDefault(); const s = saved.find((x) => x.id === t.dataset.copy); if (s) fill(s, true); }
  if (t.dataset?.del) { e.preventDefault(); const s = saved.find((x) => x.id === t.dataset.del); if (s && confirm(`Delete ${s.no}?`)) { saved = saved.filter((x) => x.id !== s.id); localStorage.setItem(SK, JSON.stringify(saved)); if (editing === s.id) editing = null; render(); } }
  if (t.id === 'invEinv') {
    e.preventDefault();
    if (!isPro()) { openUpgrade('The e-invoice JSON for the IRP is a Pro feature.'); return; }
    const { inv, res } = render();
    const out = eInvoiceJson(inv, res);
    if (out.errors.length) { alert(`Fix these first:\n- ${out.errors.join('\n- ')}`); return; }
    downloadText(JSON.stringify([out.json], null, 2), `e-invoice-${inv.no.replace(/[^\w-]+/g, '_')}.json`, 'application/json');
    track('export', { what: 'einvoice' });
  }
  if (t.id === 'invRegister') {
    e.preventDefault();
    if (!saved.length) { alert('Save a document first.'); return; }
    if (!isPro()) { openUpgrade('The sales register of your saved documents, in Excel, is a Pro feature.'); return; }
    downloadXlsx([{ name: 'Sales register', rows: [REGISTER_HEAD, ...registerRows(saved)] }], '2Bmatch-sales-register.xlsx');
    track('export', { what: 'invoice_register', rows: saved.length });
  }
  if (t.id === 'invBackup') { e.preventDefault(); downloadText(JSON.stringify({ profile, saved }, null, 1), '2Bmatch-invoices-backup.json', 'application/json'); }
  if (t.id === 'invSample') {
    e.preventDefault();
    const demo = { bizName: 'Demo Engineering Works', bizGstin: '27ZZZFD2001Z1ZC', bizAddress: 'Plot 12, MIDC Bhosari', bizCity: 'Pune', bizPin: '411026', bizState: '27', bizPhone: '', bizEmail: '', bizBank: 'Demo Bank · A/c 000111222333 · IFSC DEMO0000123', bizUpi: '', bizTerms: 'Payment within 30 days.' };
    Object.entries(demo).forEach(([k, v]) => { if (!$(`#${k}`).value) $(`#${k}`).value = v; });
    saveProfile(); profile = load(PK, {});
    fill({ type: 'tax', date: todayIso(), buyer: { name: 'Demo Buyer Pvt Ltd', gstin: '29ZZZCB2002Z1ZF', address: '45, 2nd Cross, Peenya', city: 'Bengaluru', pin: '560058', state: '29' }, pos: '29',
      items: [{ desc: 'MS bracket, 50 mm', hsn: '7326', qty: 200, unit: 'NOS', rate: 85, disc: 5, gst: 18 }, { desc: 'Fabrication labour', hsn: '998898', qty: 16, unit: 'HRS', rate: 450, disc: '', gst: 18 }, { desc: 'Freight', hsn: '996511', qty: 1, unit: 'OTH', rate: 1800, disc: '', gst: 18 }] }, true);
  }
});
onLicenseChange(render);
newInvoice();
