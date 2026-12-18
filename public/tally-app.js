// Excel to Tally XML page: bank statement, voucher sheet or sales/purchase register to Tally import files.
import { readAny } from '/readers.js';
import { LEDGER_FIELDS, detectLedger, ledgerEntries } from '/match2.js';
import { bankVouchers, vouchersXml, mastersXml, checkVouchers, VCH_FIELDS, detectVoucherSheet, sheetVouchers, REG_FIELDS, detectRegister, registerVouchers, ledgersFor, registerParents, guessParents } from '/tallyxml.js';
import { $, esc, inr, dmy, kpi, bindDrop, table, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, downloadText } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE_VCH = 25, RK = 'bm_tally_rules';
const MODES = {
  bank: { fields: LEDGER_FIELDS, detect: detectLedger, sample: 'sample-bank-statement.csv' },
  journal: { fields: VCH_FIELDS, detect: detectVoucherSheet, sample: 'sample-journal.csv' },
  sales: { fields: REG_FIELDS, detect: detectRegister, sample: 'sample-sales-register.csv' },
  purchase: { fields: REG_FIELDS, detect: detectRegister, sample: 'sample-purchase-tally.csv' },
};
const S = { file: null, vouchers: [], masters: [], tracked: false };
const mode = () => $('#txMode').value;
const saved = (() => { try { return JSON.parse(localStorage.getItem(RK)) || null; } catch { return null; } })();
$('#txRules').value = saved?.rules ?? 'charges|chgs|chrg = Bank Charges\ninterest|int.pd|int cr = Interest Received\nsalary = Salaries\ngst = GST Payable\nrent = Rent\natm|cash wdl = Cash';
$('#txBank').value = saved?.bank ?? 'Bank';
$('#txCompany').value = saved?.company ?? '';

function rules() {
  return $('#txRules').value.split('\n').map((l) => l.split('=')).filter((p) => p.length >= 2).flatMap(([m, ...rest]) => {
    const ledger = rest.join('=').trim();
    return [{ match: m.trim(), ledger }]; // "a|b" and /regex/ are both handled by ledgerFor
  }).filter((r) => r.match && r.ledger);
}

function showMode() {
  const m = mode();
  document.querySelectorAll('[data-mode]').forEach((el) => { el.style.display = el.dataset.mode.split(' ').includes(m) ? '' : 'none'; });
  $('#txDropLabel').textContent = { bank: 'Bank statement', journal: 'Voucher sheet', sales: 'Sales register', purchase: 'Purchase register' }[m];
}

async function load(files) {
  try { S.file = await bestSheet(files[0], MODES[mode()].detect, { readAny }); track('file_loaded', { side: `tally_${mode()}`, kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'tally', code: 'other' }); }
  S.tracked = false; build();
}

function build() {
  localStorage.setItem(RK, JSON.stringify({ rules: $('#txRules').value, bank: $('#txBank').value, company: $('#txCompany').value }));
  const x = S.file, m = mode();
  if (!x) { $('#txOut').innerHTML = ''; return; }
  if (x.error) { $('#txFile').innerHTML = fileLine(esc(x.error), true); $('#txOut').innerHTML = ''; S.vouchers = []; return; }
  let vouchers = [], masters = [], note = '';
  if (x.det.ok) {
    if (m === 'bank') {
      const data = ledgerEntries(x.rows, x.det, { flip: true });
      vouchers = bankVouchers(data.entries, { bank: $('#txBank').value.trim() || 'Bank', rules: rules(), fallback: $('#txFallback').value.trim() || 'Suspense' });
      const unmapped = vouchers.filter((v) => v.ledger === ($('#txFallback').value.trim() || 'Suspense')).length;
      note = unmapped ? `${plural(unmapped, 'line')} matched no rule and went to "${esc($('#txFallback').value.trim() || 'Suspense')}". Add rules for them.` : 'Every line matched a rule.';
      if ($('#txMasters').checked) masters = ledgersFor(vouchers, { parents: guessParents(vouchers, { [$('#txBank').value.trim() || 'Bank']: 'Bank Accounts' }) });
    } else if (m === 'journal') {
      vouchers = sheetVouchers(x.rows, x.det, { defaultType: $('#txVchType').value });
      if ($('#txMasters').checked) masters = ledgersFor(vouchers, { parents: guessParents(vouchers) });
    }
    if (masters.length && (m === 'bank' || m === 'journal')) note += `${note ? ' ' : ''}The ledgers file guesses each ledger's group from its name: check the groups, or skip the file for ledgers Tally already has.`;
    else {
      const names = { main: $('#txMain').value.trim(), igst: $('#txIgst').value.trim(), cgst: $('#txCgst').value.trim(), sgst: $('#txSgst').value.trim(), cess: '', roundOff: $('#txRound').value.trim() };
      const out = registerVouchers(x.rows, x.det, { kind: m, names });
      vouchers = out.vouchers;
      if ($('#txMasters').checked) masters = ledgersFor(vouchers, { partyParent: m === 'sales' ? 'Sundry Debtors' : 'Sundry Creditors', parents: registerParents(out.ledgers, m) });
      if (masters.length) note = 'Ledger groups: party ledgers under Sundry Debtors or Creditors, tax under Duties & Taxes. Check them before importing.';
    }
  }
  S.vouchers = vouchers; S.masters = masters;
  const errs = checkVouchers(vouchers);
  $('#txFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${x.det.ok ? plural(vouchers.length, 'voucher') : 'could not find the needed columns: pick them below'}`, !vouchers.length) + mapperHtml('tx', x.rows, x.det, MODES[m].fields);
  if (!vouchers.length) { $('#txOut').innerHTML = ''; return; }
  const pro = isPro();
  const amt = (v) => v.lines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0);
  const types = {}; vouchers.forEach((v) => { types[v.type] = (types[v.type] || 0) + 1; });
  $('#txOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Tally vouchers</h2><span class="small muted">${Object.entries(types).map(([k, n]) => `${n} ${esc(k)}`).join(' · ')}</span>
    <span class="right">${masters.length ? `<button class="btn btn-sm btn-ghost" id="txGetMasters">Ledgers XML (${masters.length})</button> ` : ''}<button class="btn btn-sm" id="txGet">Vouchers XML${!pro && vouchers.length > FREE_VCH ? ` (first ${FREE_VCH} free)` : ''}</button></span></div>
  <div class="grid4">${kpi('Vouchers', vouchers.length)}${kpi('Total debits', inr(vouchers.reduce((s, v) => s + amt(v), 0), 2))}${kpi('Errors', errs.length, errs.length ? 'fix before importing' : 'every voucher balances', errs.length ? 'bad' : 'good')}${kpi('Ledgers used', new Set(vouchers.flatMap((v) => v.lines.map((l) => l.ledger))).size)}</div>
  ${note ? `<p class="small">${note}</p>` : ''}${errs.length ? `<div class="card"><ul class="small" style="margin:0">${errs.slice(0, 20).map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : ''}
  ${table(['Date', 'Type', 'No. / ref', 'Debit', 'Credit', 'Amount', 'Narration'], vouchers.slice(0, 200).map((v) => [dmy(v.date), esc(v.type), esc(v.no || v.ref || ''), esc(v.lines.filter((l) => l.amount > 0).map((l) => l.ledger).join(', ')), esc(v.lines.filter((l) => l.amount < 0).map((l) => l.ledger).join(', ')), inr(amt(v), 2), esc(v.narration || '')]), { num: [5] })}
  ${vouchers.length > 200 ? `<p class="small muted">Showing the first 200 of ${vouchers.length}.</p>` : ''}
  <p class="small muted">Ledgers named here must exist in Tally with the same spelling, or be created first (import the ledgers XML before the vouchers). Import into a test company or after a backup: TallyPrime: Import › Transactions (Masters for ledgers); Tally.ERP 9: Import of Data › Vouchers.</p>`;
  if (!S.tracked) { track('tally_run', { mode: m, vouchers: vouchers.length, errors: errs.length }); S.tracked = true; }
}

function get(masters = false) {
  const company = $('#txCompany').value.trim();
  if (masters) { downloadText(mastersXml(S.masters, company), `tally-ledgers-${mode()}.xml`, 'application/xml'); track('export', { what: 'tally_masters', rows: S.masters.length }); return; }
  let list = S.vouchers;
  if (!isPro() && list.length > FREE_VCH) {
    if (!confirm(`The free plan exports the first ${FREE_VCH} vouchers. Pro exports all ${list.length}. Download the first ${FREE_VCH}?`)) { openUpgrade('Export every voucher to Tally with Pro.'); return; }
    list = list.slice(0, FREE_VCH);
  }
  downloadText(vouchersXml(list, company), `tally-${mode()}-vouchers.xml`, 'application/xml');
  track('export', { what: 'tally_vouchers', rows: list.length });
}

bindDrop($('#dropTx'), $('#fileTx'), load);
onMapChange('tx', () => S.file?.det, () => MODES[mode()].fields, build);
$('#txMode').addEventListener('change', () => { showMode(); if (S.file && !S.file.error) { S.file.det = MODES[mode()].detect(S.file.rows); } build(); });
document.addEventListener('input', (e) => { if (e.target.closest('#txOpts')) build(); });
document.addEventListener('click', async (e) => {
  if (e.target.id === 'txGet') get(false);
  if (e.target.id === 'txGetMasters') get(true);
  if (e.target.id === 'txSample') { e.preventDefault(); await load([await sampleFile(MODES[mode()].sample)]); }
});
onLicenseChange(build);
showMode();
