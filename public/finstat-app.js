// Financial statements page: a trial balance into a Schedule III balance sheet and profit and loss, with ratios.
import { readAny } from '/readers.js';
import { TB_FIELDS, detectTb, tbFromRows, buildStatements, finstatSheets, LINES, lineOf } from '/finstat.js';
import { $, esc, inr, kpi, bindDrop, downloadXlsx, sampleFile, bestSheet, mapperHtml, onMapChange, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const S = { file: null, ledgers: null, map: {}, res: null, tracked: false };

async function load(files) {
  try { S.file = await bestSheet(files[0], detectTb, { readAny }); track('file_loaded', { side: 'tb', kind: 'table', ok: S.file.det.ok ? 1 : 0 }); }
  catch (e) { S.file = { error: e.message || String(e) }; track('file_error', { side: 'tb', code: 'other' }); }
  S.tracked = false; S.map = {}; parse();
}

function parse() {
  const x = S.file;
  if (!x) return;
  if (x.error) { $('#fsFile').innerHTML = fileLine(esc(x.error), true); S.ledgers = null; build(); return; }
  S.ledgers = x.det.ok ? tbFromRows(x.rows, x.det) : null;
  $('#fsFile').innerHTML = fileLine(`<b>${esc(x.name)}</b> · ${S.ledgers ? plural(S.ledgers.length, 'ledger') : 'could not find the ledger and debit/credit columns: pick them below'}`, !S.ledgers) + mapperHtml('fs', x.rows, x.det, TB_FIELDS);
  build();
}

const row = (label, v, bold = false) => `<tr><td>${bold ? `<b>${label}</b>` : label}</td><td class="num">${bold ? `<b>${inr(v)}</b>` : inr(v)}</td></tr>`;
const head = (label) => `<tr><td colspan="2"><b>${label}</b></td></tr>`;
const opts = (k) => LINES.map((l) => `<option value="${l.key}"${l.key === k ? ' selected' : ''}>${esc(l.label)}</option>`).join('');

function build() {
  if (!S.ledgers || !S.ledgers.length) { $('#fsOut').innerHTML = ''; S.res = null; return; }
  const res = buildStatements(S.ledgers, { map: S.map, closingStock: +$('#fsClosing').value || 0, nature: $('#fsNature').value });
  S.res = res;
  const pro = isPro(), p = res.pl, L = (k) => esc(lineOf(k).label);
  const date = $('#fsDate').value ? dmy($('#fsDate').value) : '';
  const bs = `<table class="kv">${head('Equity and liabilities')}${head("Shareholders' funds")}${row(L('capital'), res.el.capital)}${row(L('reserves'), res.el.reserves)}
    ${head('Non-current liabilities')}${['ltBorrow', 'dtl', 'ltOther', 'ltProv'].filter((k) => res.el[k]).map((k) => row(L(k), res.el[k])).join('')}
    ${head('Current liabilities')}${['stBorrow', 'payables', 'otherCl', 'stProv'].filter((k) => res.el[k]).map((k) => row(L(k), res.el[k])).join('')}${row('Total', res.totalEl, true)}
    ${head('Assets')}${head('Non-current assets')}${['ppe', 'intangibles', 'cwip', 'ncInvest', 'dta', 'ltLoans', 'otherNca'].filter((k) => res.as[k]).map((k) => row(L(k), res.as[k])).join('')}
    ${head('Current assets')}${['curInvest', 'inventory', 'receivables', 'cash', 'stLoans', 'otherCa'].filter((k) => res.as[k]).map((k) => row(L(k), res.as[k])).join('')}${row('Total', res.totalA, true)}</table>`;
  const pl = `<table class="kv">${row(`I. ${L('revenue')}`, p.revenue)}${row(`II. ${L('otherIncome')}`, p.otherIncome)}${row('III. Total income', p.totalIncome, true)}${head('IV. Expenses')}
    ${Object.entries(p.exp).filter(([, v]) => v).map(([k, v]) => row(L(k), v)).join('')}${row('Total expenses', p.totalExp, true)}${row('V. Profit before tax', p.pbt, true)}
    ${row('VI. Tax expense: current tax', p.tax)}${p.deferredTax ? row('Deferred tax', p.deferredTax) : ''}${row('VII. Profit for the year', p.pat, true)}</table>`;
  $('#fsOut').innerHTML = `<div style="margin-top:22px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><h2 style="margin:0">${esc($('#fsEntity').value || 'Financial statements')}</h2><span class="small muted">${date ? `as at ${date}` : ''}</span>
    <span class="no-print" style="margin-left:auto"><button class="btn btn-sm btn-ghost" id="fsPrint">Print</button> <button class="btn btn-sm" id="fsExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4 no-print">${kpi('Revenue from operations', inr(p.revenue))}${kpi('Profit for the year', inr(p.pat), p.revenue ? `${(p.pat / p.revenue * 100).toFixed(1)}% of revenue` : '', p.pat < 0 ? 'bad' : '')}
    ${kpi('Total assets', inr(res.totalA))}${kpi('Balance sheet', Math.abs(res.unbalanced) <= 1 ? 'Balances' : `Out by ${inr(res.unbalanced)}`, '', Math.abs(res.unbalanced) <= 1 ? 'good' : 'bad')}</div>
  ${res.warnings.length ? `<div class="card" style="margin-top:12px"><ul class="small" style="margin:0">${res.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : ''}
  <div class="grid2" style="margin-top:12px"><div class="card"><h3 style="margin-top:0">Balance sheet${date ? ` as at ${date}` : ''}</h3>${bs}</div><div class="card"><h3 style="margin-top:0">Statement of profit and loss</h3>${pl}
    <h3>Ratios</h3><table class="kv">${res.ratios.map(([n, v, how]) => `<tr><td>${esc(n)}<br><span class="small muted">${esc(how)}</span></td><td class="num">${v === null ? 'n/a' : v}</td></tr>`).join('')}</table></div></div>
  <h3 class="no-print">Where each ledger went</h3><p class="small muted no-print">Guessed from the group and the ledger name. Move a ledger by choosing another line; the statements update.</p>
  <div class="tbl-wrap no-print"><table><thead><tr><th>Ledger</th><th>Group</th><th class="num">Balance</th><th>Shown under</th></tr></thead><tbody>
  ${res.ledgers.map((l) => `<tr><td>${esc(l.name)}</td><td class="small muted">${esc(l.group)}</td><td class="num">${inr(Math.abs(l.balance))} ${l.balance >= 0 ? 'Dr' : 'Cr'}</td><td><select data-led="${esc(l.name)}" aria-label="Line for ${esc(l.name)}">${opts(l.line)}</select>${l.auto ? '' : ' <span class="pill info">set by you</span>'}</td></tr>`).join('')}
  </tbody></table></div>
  <p class="small muted">A draft in the Schedule III (Division I) layout: add notes, previous-year figures and the required disclosures. An aid, not an audit.</p>`;
  if (!S.tracked) { track('finstat_run', { ledgers: S.ledgers.length, balanced: Math.abs(res.unbalanced) <= 1 ? 1 : 0, warnings: res.warnings.length }); S.tracked = true; }
}

bindDrop($('#dropFs'), $('#fileFs'), load);
onMapChange('fs', () => S.file?.det, TB_FIELDS, parse);
['#fsClosing', '#fsEntity', '#fsDate'].forEach((id) => $(id).addEventListener('input', build));
$('#fsNature').addEventListener('change', build);
document.addEventListener('change', (e) => { const n = e.target.dataset?.led; if (n !== undefined && S.ledgers) { S.map[n] = e.target.value; build(); } });
document.addEventListener('click', async (e) => {
  if (e.target.id === 'fsSample') {
    e.preventDefault();
    $('#fsEntity').value = 'Demo Engineering Pvt Ltd'; $('#fsDate').value = '2026-03-31'; $('#fsClosing').value = 1520000; $('#fsNature').value = 'manufacturing';
    await load([await sampleFile('sample-trial-balance.csv')]);
  }
  if (e.target.id === 'fsPrint') window.print();
  if (e.target.id === 'fsExport' && S.res) {
    if (!isPro()) { openUpgrade('The balance sheet, profit and loss, ratios and mapping in Excel are a Pro feature.'); return; }
    downloadXlsx(finstatSheets(S.res, { entity: $('#fsEntity').value, period: $('#fsDate').value ? dmy($('#fsDate').value) : '' }), '2Bmatch-financial-statements.xlsx'); track('export', { what: 'finstat', rows: S.res.ledgers.length });
  }
});
onLicenseChange(build);
