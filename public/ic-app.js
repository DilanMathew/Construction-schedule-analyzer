// Intercompany reconciliation page: each pair of group companies, the balance gap and the entries behind it.
import { readAny } from '/readers.js';
import { IC_FIELDS, detectIc, icFromRows, reconcileIc, icSheets } from '/intercompany.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile, bestSheet, fileLine, plural, dmy } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const S = { files: [], res: null, tracked: false };
const dc = (n) => (n ? `${inr(Math.abs(n), 2)} ${n < 0 ? 'Cr' : 'Dr'}` : inr(0));
const guessName = (f) => f.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\b(ledger|intercompany|ic|books?)\b/gi, '').replace(/\s+/g, ' ').trim();

async function load(files) {
  for (const file of files) {
    try {
      const x = await bestSheet(file, detectIc, { readAny });
      x.entity = 'entity' in x.det.map ? '' : guessName(file.name);
      S.files = S.files.filter((y) => y.name !== x.name); S.files.push(x);
      track('file_loaded', { side: 'ic', kind: 'table', ok: x.det.ok ? 1 : 0 });
    } catch (e) { S.files.push({ name: file.name, error: e.message || String(e) }); track('file_error', { side: 'ic', code: 'other' }); }
  }
  S.tracked = false; listFiles(); build();
}

function listFiles() {
  $('#icFiles').innerHTML = S.files.map((x, i) => {
    if (x.error) return fileLine(esc(x.error), true);
    if (!x.det.ok) return fileLine(`<b>${esc(x.name)}</b> · could not find the counterparty and amount columns (${esc(x.det.missing.map((m) => IC_FIELDS.find((f) => f[0] === m)?.[1] || m).join(', '))})`, true);
    const hasEnt = 'entity' in x.det.map;
    return fileLine(`<b>${esc(x.name)}</b> · ${hasEnt ? 'company column found' : `<label class="small">whose books: <input type="text" data-ent="${i}" value="${esc(x.entity)}" style="width:14em" aria-label="Company whose books ${esc(x.name)} are"></label>`}`);
  }).join('') + (S.files.length ? '<p class="small"><button class="link" id="icClear">Remove all files</button></p>' : '');
}

function aliases() {
  const out = {};
  for (const line of $('#icAlias').value.split(/\n+/)) { const m = line.match(/^\s*(.+?)\s*=\s*(.+?)\s*$/); if (m) out[m[1]] = m[2]; }
  return out;
}

function build() {
  const entries = S.files.filter((x) => !x.error && x.det.ok).flatMap((x) => icFromRows(x.rows, x.det, { entity: x.entity }));
  if (!entries.length) { $('#icOut').innerHTML = ''; S.res = null; return; }
  const res = reconcileIc(entries, { aliases: aliases(), window: Math.max(0, +$('#icWindow').value || 0), tolerance: Math.max(0, +$('#icTol').value || 0) });
  S.res = res;
  const s = res.summary, pro = isPro();
  if (res.entities.length < 2) { $('#icOut').innerHTML = '<div class="card" style="margin-top:16px"><p class="small" style="margin:0">Only one company found. Add the other companies\' ledgers, or name whose books each file is.</p></div>'; return; }
  const ents = res.entities;
  const pairOf = (a, b) => res.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
  const detail = [];
  for (const p of res.pairs.filter((x) => !x.ok)) {
    for (const e of p.onlyA) detail.push([esc(`${p.a} / ${p.b}`), `Only in ${esc(p.a)}'s books`, dmy(e.date), esc(e.ref), esc(e.desc), dc(e.amt)]);
    for (const e of p.onlyB) detail.push([esc(`${p.a} / ${p.b}`), `Only in ${esc(p.b)}'s books`, dmy(e.date), esc(e.ref), esc(e.desc), dc(e.amt)]);
    for (const x of p.amountDiffs) detail.push([esc(`${p.a} / ${p.b}`), 'Same reference, different amount', dmy(x.a.date), esc(x.a.ref), `${esc(p.a)} ${dc(x.a.amt)} · ${esc(p.b)} ${dc(x.b.amt)}`, inr(x.gap, 2)]);
  }
  $('#icOut').innerHTML = `<div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Intercompany position</h2><span class="small muted">${plural(s.entries, 'entry', 'entries')} · ${plural(ents.length, 'company', 'companies')}</span>
    <span class="right"><button class="btn btn-sm" id="icExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">${kpi('Pairs that agree', `${s.pairs - s.open} of ${s.pairs}`, '', s.open ? 'bad' : 'good')}${kpi('Gross difference', inr(s.gross), 'sum of the pair gaps', s.gross ? 'bad' : '')}
    ${kpi('Items to clear', String(detail.length), 'entries on one side, amount gaps')}${kpi('Third-party entries', String(res.thirdParties.length), 'not a group company')}</div>
  <h3>Balances: each company's books (row) with each counterparty (column)</h3>
  <div class="tbl-wrap"><table><thead><tr><th>Books of</th>${ents.map((e) => `<th class="num">${esc(e)}</th>`).join('')}</tr></thead><tbody>
  ${ents.map((a, i) => `<tr><td><b>${esc(a)}</b></td>${ents.map((b, j) => { if (i === j) return '<td class="num muted">-</td>'; const p = pairOf(a, b); const v = res.matrix[i][j]; return `<td class="num">${v ? dc(v) : '<span class="muted">nil</span>'}${p && !p.ok ? ' <span class="pill fail">gap</span>' : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
  <h3>Pairs</h3>
  ${table(['Company A', 'Company B', "A's books", "B's books", 'Difference', 'Matched entries', ''],
    res.pairs.map((p) => [esc(p.a), esc(p.b), dc(p.balA), dc(p.balB), inr(p.diff, 2), `${p.matched} of ${p.entriesA + p.entriesB}`, `<span class="pill ${p.ok ? 'pass' : 'fail'}">${p.ok ? 'agrees' : 'does not agree'}</span>`]), { num: [2, 3, 4] })}
  ${detail.length ? `<h3>What explains the differences</h3>${table(['Pair', 'Item', 'Date', 'Reference', 'Narration', 'Amount'], detail, { num: [5], limit: FREE, pro, what: 'items', reason: 'Every item behind every gap, in Excel.' })}` : ''}
  ${res.thirdParties.length ? `<details class="card" style="margin-top:14px"><summary><strong>Counterparties that are not group companies</strong> <span class="small muted">(${res.thirdParties.length})</span></summary><p class="small">If one of these is a group company under another name, add an alias such as "<i>${esc(res.thirdParties[0].party)} = ${esc(ents[0])}</i>".</p>
    ${table(['Counterparty', 'Balance'], res.thirdParties.slice(0, 50).map((t) => [esc(t.party), dc(t.amt)]), { num: [1] })}</details>` : ''}
  <p class="small muted">A debit (receivable, advance or loan given) is positive in the company's own books. For each pair, A's balance plus B's balance should be nil. Usual causes of a gap: goods or cash in transit, a bill booked by one side only, TDS, and exchange differences.</p>`;
  if (!S.tracked) { track('ic_run', { companies: ents.length, pairs: s.pairs, open: s.open }); S.tracked = true; }
}

bindDrop($('#dropIc'), $('#fileIc'), load);
['#icWindow', '#icTol', '#icAlias'].forEach((id) => $(id).addEventListener('input', build));
document.addEventListener('input', (e) => {
  const i = e.target.dataset?.ent;
  if (i !== undefined && S.files[+i]) { S.files[+i].entity = e.target.value.trim(); build(); }
});
document.addEventListener('click', async (e) => {
  if (e.target.id === 'icClear') { S.files = []; listFiles(); build(); }
  if (e.target.id === 'icSample') { e.preventDefault(); S.files = []; await load([await sampleFile('sample-intercompany.csv')]); }
  if (e.target.id === 'icExport' && S.res) {
    if (!isPro()) { openUpgrade('The intercompany matrix, every pair and every item behind a gap in Excel is a Pro feature.'); return; }
    downloadXlsx(icSheets(S.res), '2Bmatch-intercompany-reconciliation.xlsx'); track('export', { what: 'ic', rows: S.res.pairs.length });
  }
});
onLicenseChange(build);
