// Three-way match page: purchase orders, goods receipts and supplier invoices; bills to hold, GRNI and open POs.
import { readAny } from '/readers.js';
import { PO_FIELDS, GRN_FIELDS, INV_FIELDS, TW_CHECKS, detectPo, detectGrn, detectInv, linesFromRows, threeWay, threeWaySheets } from '/threeway.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const SIDES = {
  po: { detect: detectPo, fields: PO_FIELDS, out: '#twPoFile', what: 'PO line', need: 'PO number, item, quantity and rate' },
  grn: { detect: detectGrn, fields: GRN_FIELDS, out: '#twGrnFile', what: 'receipt line', need: 'PO number, item and quantity' },
  inv: { detect: detectInv, fields: INV_FIELDS, out: '#twInvFile', what: 'invoice line', need: 'invoice number, item and quantity' },
};
const S = { file: {}, lines: {}, res: null, filter: '', tracked: false };

async function load(side, files) {
  try { S.file[side] = await bestSheet(files[0], SIDES[side].detect, { readAny }); track('file_loaded', { side: `threeway_${side}`, kind: 'table', ok: S.file[side].det.ok ? 1 : 0 }); }
  catch (e) { S.file[side] = { error: e.message || String(e) }; track('file_error', { side: `threeway_${side}`, code: 'other' }); }
  S.tracked = false; S.filter = ''; parse(side);
}
function parse(side) {
  const x = S.file[side], sd = SIDES[side];
  if (!x) return;
  if (x.error) { $(sd.out).innerHTML = fileLine(esc(x.error), true); S.lines[side] = null; build(); return; }
  S.lines[side] = x.det.ok ? linesFromRows(x.rows, x.det) : null;
  $(sd.out).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.lines[side] ? plural(S.lines[side].length, sd.what) : `could not find the ${sd.need} columns: pick them below`}`, !S.lines[side]) + mapperHtml(side, x.rows, x.det, sd.fields);
  build();
}

function build() {
  const { po, grn, inv } = S.lines;
  if (!po || !inv) { $('#twOut').innerHTML = po || inv ? '<p class="small muted" style="margin-top:18px">Add the purchase orders and the supplier invoices (and the goods receipts) to match.</p>' : ''; S.res = null; return; }
  const res = threeWay(po, grn || [], inv, { qtyTol: Math.max(0, +$('#twQty').value || 0), priceTol: Math.max(0, +$('#twPrice').value || 0) });
  S.res = res;
  const s = res.summary, pro = isPro();
  const list = S.filter ? res.flags.filter((f) => f.check === S.filter) : res.flags;
  $('#twOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Three-way match</h2><span class="small muted">${plural(s.lines, 'PO line')} · invoices ${inr(s.invoiced)}${grn ? '' : ' · <b>no goods receipts added</b>'}</span>
    <span class="right"><button class="btn btn-sm" id="twExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Hold', inr(s.heldValue), `${plural(s.held, 'line')} with an exception`, s.held ? 'bad' : 'good')}${kpi('Clear to pay', inr(s.clearValue), `${plural(s.matched, 'line')} matched`, 'good')}
    ${kpi('Billed beyond receipt or price', inr(s.overbilled), 'to recover or query', s.overbilled ? 'bad' : '')}${kpi('Received, not billed', inr(s.grni), `accrue · open POs ${inr(s.openPo)}`)}</div>
  <p class="small" style="margin-top:12px">${Object.entries(res.counts).filter(([, n]) => n).map(([k, n]) => `<button class="link" data-twf="${k}"><span class="pill ${TW_CHECKS[k].tone}">${n}</span> ${esc(TW_CHECKS[k].label)}</button>`).join(' &nbsp; ') || 'Every line matches.'}
    ${S.filter ? ' &nbsp; <button class="link" data-twf="">Show all</button>' : ''}</p>
  ${list.length ? table(['Check', 'PO', 'Item', 'Vendor', 'Ordered', 'Received', 'Invoiced', 'PO rate', 'Invoice rate', 'Qty', 'Amount'],
    list.map((f) => [`<span class="pill ${TW_CHECKS[f.check].tone}">${esc(TW_CHECKS[f.check].label)}</span>${f.inv ? `<br><span class="small muted">${esc(f.inv.doc)}${f.note ? ` · ${esc(f.note)}` : ''}</span>` : f.note ? `<br><span class="small muted">${esc(f.note)}</span>` : ''}`,
      esc(f.line.po || '—'), `${esc(f.line.item)}${f.line.desc ? `<br><span class="small muted">${esc(f.line.desc)}</span>` : ''}`, esc(f.line.vendor), f.line.ordered, f.line.received, f.line.invoiced, inr(f.line.poRate, 2), inr(f.line.invRate, 2), f.qty ?? '', inr(f.amount)]),
    { num: [4, 5, 6, 7, 8, 9, 10], limit: FREE, pro, what: 'exceptions', reason: 'Every exception and every matched line in Excel.' }) : ''}
  <p class="small muted">Lines are matched on PO number and item code. Quantities are compared with the totals received and invoiced for the PO line; the invoice rate is the average for the line. A hold is a line to query with the buyer or supplier before payment, not a finding.</p>`;
  if (!S.tracked) { track('threeway_run', { lines: s.lines, held: s.held }); S.tracked = true; }
}

bindDrop($('#dropPo'), $('#filePo'), (f) => load('po', f));
bindDrop($('#dropGrn'), $('#fileGrn'), (f) => load('grn', f));
bindDrop($('#dropInv'), $('#fileInv'), (f) => load('inv', f));
for (const side of Object.keys(SIDES)) onMapChange(side, () => S.file[side]?.det, SIDES[side].fields, () => parse(side));
['#twQty', '#twPrice'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('click', async (e) => {
  const f = e.target.closest?.('[data-twf]');
  if (f) { S.filter = f.dataset.twf; build(); return; }
  if (e.target.id === 'twSample') {
    e.preventDefault();
    const [p, g, i] = await Promise.all([sampleFile('sample-po.csv'), sampleFile('sample-grn.csv'), sampleFile('sample-supplier-invoices.csv')]);
    await load('po', [p]); await load('grn', [g]); await load('inv', [i]);
  }
  if (e.target.id === 'twExport' && S.res) {
    if (!isPro()) { openUpgrade('Every three-way match exception and line in Excel is a Pro feature.'); return; }
    downloadXlsx(threeWaySheets(S.res), '2Bmatch-three-way-match.xlsx'); track('export', { what: 'threeway', rows: S.res.flags.length });
  }
});
onLicenseChange(build);
