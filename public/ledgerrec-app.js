// Party ledger reconciliation page: our ledger of a supplier or customer vs their statement of our account.
import { readAny } from '/readers.js';
import { LEDGER_FIELDS, detectLedger, ledgerEntries } from '/match2.js';
import { ledgerRec, ledgerRecSheets, confirmationText, hint } from '/bankrec.js';
import { $, esc, inr, dmy, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, todayIso } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { ours: null, theirs: null, res: null, tracked: false };
const SIDES = { ours: { drop: '#dropOurs', input: '#fileOurs', out: '#oursFile', flip: false }, theirs: { drop: '#dropTheirs', input: '#fileTheirs', out: '#theirsFile', flip: true } };
const dc = (n) => `${inr(Math.abs(n), 2)} ${n < 0 ? 'Cr' : n > 0 ? 'Dr' : ''}`;
$('#lrAsOf').value = todayIso();

async function load(side, files) {
  try { S[side] = await bestSheet(files[0], detectLedger, { readAny }); track('file_loaded', { side: `ledger_${side}`, kind: 'table', ok: S[side].det.ok ? 1 : 0 }); }
  catch (e) { S[side] = { error: e.message || String(e) }; track('file_error', { side: `ledger_${side}`, code: 'other' }); }
  parse(side);
}

function parse(side) {
  const x = S[side], cfg = SIDES[side];
  if (!x) return;
  if (x.error) { $(cfg.out).innerHTML = fileLine(esc(x.error), true); x.data = null; build(); return; }
  x.data = x.det.ok ? ledgerEntries(x.rows, x.det, { flip: cfg.flip, docs: true }) : null;
  const n = x.data ? x.data.entries.length : 0;
  $(cfg.out).innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${x.data ? plural(n, 'entry', 'entries') : 'could not find the date and amount columns: pick them below'}`, !n) + mapperHtml(side, x.rows, x.det, LEDGER_FIELDS);
  build();
}

function build() {
  if (!S.ours?.data || !S.theirs?.data) { $('#lrOut').innerHTML = ''; S.res = null; return; }
  const res = ledgerRec(S.ours.data, S.theirs.data, { window: +$('#lrWindow').value || 30 });
  S.res = res;
  const pro = isPro();
  const H = ['Date', 'Particulars', 'Reference', 'Amount (our side)', 'Likely reason'];
  const rows = (list) => list.map((e) => [dmy(e.date), esc(e.desc), esc(e.ref), dc(e.amt), esc(hint(e))]);
  const sumL = (l) => l.reduce((s, e) => s + e.amt, 0);
  $('#lrOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Ledger reconciliation</h2><span class="small muted">${res.counts.ours} of our entries, ${res.counts.theirs} of theirs · ${res.pairs.length + res.groups.length} matched</span>
    <span class="right"><button class="btn btn-sm btn-ghost" id="lrLetter">Confirmation letter</button> <button class="btn btn-sm" id="lrExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Balance in our books', dc(res.ourBal))}${kpi('Balance in their statement', dc(res.theirBal))}${kpi('Gap', inr(Math.abs(res.theirBal - res.ourBal), 2), `${res.onlyA.length + res.onlyB.length + res.diffs.length} items explain ${inr(Math.abs(res.explained - res.ourBal), 2)}`, Math.abs(res.theirBal - res.ourBal) > 0.5 ? 'bad' : 'good')}
  ${kpi('Not explained', inr(res.unexplained, 2), res.unexplained ? (res.openingGap ? `opening balances differ by ${inr(Math.abs(res.openingGap), 2)}` : 'check the periods match') : 'fully explained', res.unexplained ? 'bad' : 'good')}</div>
  <p class="small muted">Amounts as in our books: Dr means they owe us, Cr means we owe them. Their statement is read as a mirror (their debit is our credit).</p>
  <h3>Only in our books (${res.onlyA.length})</h3>${res.onlyA.length ? table(H, rows(res.onlyA), { num: [3], limit: FREE, pro, what: 'entries', reason: 'Every entry and the Excel reconciliation.' }) + `<p class="small">Total ${dc(sumL(res.onlyA))}</p>` : '<p class="muted">None.</p>'}
  <h3>Only in their statement (${res.onlyB.length})</h3>${res.onlyB.length ? table(H, rows(res.onlyB), { num: [3], limit: FREE, pro, what: 'entries', reason: 'Every entry and the Excel reconciliation.' }) + `<p class="small">Total ${dc(sumL(res.onlyB))}</p>` : '<p class="muted">None.</p>'}
  <h3>Same document, different amount (${res.diffs.length})</h3>${res.diffs.length ? table(['Reference', 'Our date', 'Our amount', 'Their date', 'Their amount', 'Difference'], res.diffs.map((x) => [esc(x.a.ref || x.b.ref), dmy(x.a.date), dc(x.a.amt), dmy(x.b.date), dc(x.b.amt), inr(x.diff, 2)]), { num: [2, 4, 5], limit: FREE, pro, what: 'documents' }) : '<p class="muted">None.</p>'}
  <div id="lrLetterBox"></div>
  <p class="small muted">Entries match on the document or reference number and amount, or on the amount within ${+$('#lrWindow').value || 30} days. An aid, not advice.</p>`;
  if (!S.tracked) { track('ledgerrec_run', { ours: res.counts.ours, theirs: res.counts.theirs, open: res.onlyA.length + res.onlyB.length, diffs: res.diffs.length }); S.tracked = true; }
}

for (const side of Object.keys(SIDES)) {
  bindDrop($(SIDES[side].drop), $(SIDES[side].input), (f) => { S.tracked = false; load(side, f); });
  onMapChange(side, () => S[side]?.det, LEDGER_FIELDS, () => parse(side));
}
$('#lrWindow').addEventListener('input', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'lrSample') { e.preventDefault(); $('#lrParty').value = 'Demo Steel Traders'; await load('ours', [await sampleFile('sample-ledger-ours.csv')]); await load('theirs', [await sampleFile('sample-ledger-theirs.csv')]); }
  if (e.target.id === 'lrExport' && S.res) {
    if (!isPro()) { openUpgrade('The ledger reconciliation in Excel is a Pro feature.'); return; }
    downloadXlsx(ledgerRecSheets(S.res, { party: $('#lrParty').value, asOf: $('#lrAsOf').value }), '2Bmatch-ledger-reconciliation.xlsx'); track('export', { what: 'ledgerrec' });
  }
  if (e.target.id === 'lrLetter' && S.res) {
    const text = confirmationText(S.res, { party: $('#lrParty').value, asOf: $('#lrAsOf').value });
    $('#lrLetterBox').innerHTML = `<h3>Balance confirmation request</h3><textarea rows="12" style="width:100%" spellcheck="false">${esc(text)}</textarea><p class="small"><a href="mailto:?subject=${encodeURIComponent('Confirmation of balance')}&body=${encodeURIComponent(text)}">Open in email</a></p>`;
  }
});
onLicenseChange(build);
