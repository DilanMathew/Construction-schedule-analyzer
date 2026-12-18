// Invoice series check page: rule 46 number checks, missing numbers and GSTR-1 Table 13 (documents issued).
// The register is read in this tab; analytics send counts only.
import { readAny } from '/readers.js';
import * as R from '/recon.js';
import { parseTallyXml } from '/tally.js';
import { seriesReport, table13, seriesSheets, monthName, NATURE, fmtNo } from '/docseries.js';
import { $, esc, dmy, kpi, bindDrop, table, downloadXlsx, sampleFile } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const state = { docs: [], files: [], rep: null };

async function load(files) {
  state.docs = []; state.files = [];
  for (const f of files) {
    try {
      const items = await readAny(f.name, await f.arrayBuffer());
      let n = 0, cancelled = 0;
      for (const it of items) {
        if (it.kind === 'tallyxml') {
          const t = parseTallyXml(it.text, { mode: 'sales', file: it.file });
          state.docs.push(...t.records.map((r) => ({ inv: r.inv, date: r.date, kind: r.kind })));
          state.docs.push(...t.cancelled.map((c) => ({ inv: c.inv, date: R.parseDate(c.date), kind: c.kind, cancelled: true })));
          n += t.records.length; cancelled += t.cancelled.length;
        } else if (it.kind === 'table') {
          let best = null;
          for (const sh of it.sheets) { const det = R.detectColumns(sh.rows, { mode: 'sales' }); const sc = det.score + ('inv' in det.map ? 50 : 0) + ('date' in det.map ? 30 : 0); if (!best || sc > best.sc) best = { sh, det, sc }; }
          if (!best || !('inv' in best.det.map)) throw new Error(`${it.file}: no invoice or voucher number column found.`);
          if (!('date' in best.det.map)) throw new Error(`${it.file}: no date column found.`);
          const recs = R.tableToRecords(best.sh.rows, best.det, { src: 'books', mode: 'sales', file: it.file, sheet: best.sh.name });
          for (const r of recs) {
            const cx = /\bcancel/i.test(r.name) || (r.taxable === 0 && r.tax === 0 && !r.total);
            state.docs.push({ inv: r.inv, date: r.date, kind: r.kind, cancelled: cx || undefined });
            if (cx) cancelled++; else n++;
          }
        } else throw new Error(`${it.file}: use the sales register (Excel, CSV or Tally XML), not a GST portal file. GSTR-1 JSON lacks B2C invoice numbers.`);
      }
      state.files.push({ name: f.name, n, cancelled });
      track('file_loaded', { side: 'series', kind: items[0]?.kind || '', n });
    } catch (e) {
      state.files.push({ name: f.name, error: e.message || String(e) });
      track('file_error', { side: 'series', code: /Save As/.test(e.message) ? 'xls' : 'other' });
    }
  }
  $('#serFile').innerHTML = state.files.map((x) => `<div class="fileitem${x.error ? ' bad' : ''}"><span><b>${esc(x.name)}</b> · ${x.error ? esc(x.error) : `${x.n} documents${x.cancelled ? ` and ${x.cancelled} cancelled` : ''}`}</span></div>`).join('');
  if (!state.docs.length) { $('#serOut').innerHTML = ''; state.rep = null; return; }
  state.rep = seriesReport(state.docs);
  const months = state.rep.months;
  $('#serMonth').innerHTML = months.map((m) => `<option value="${m}">${monthName(m)}</option>`).join('');
  $('#serMonth').value = months[months.length - 1] || '';
  build();
  const rp = state.rep;
  track('series_run', { docs: rp.docs, series: rp.series.length, errors: rp.counts.error, missing: rp.series.reduce((a, s) => a + s.missing.length, 0) });
}

function build() {
  const rep = state.rep; if (!rep) return;
  const pro = isPro();
  const m = $('#serMonth').value;
  const t13 = m ? table13(rep, m) : [];
  const missing = rep.series.reduce((a, s) => a + s.missing.length, 0);
  const tone = { error: 'fail', warn: 'warn', info: 'info' };
  $('#serOut').innerHTML = `
  <div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Invoice series</h2><span class="small muted">${rep.docs} documents · ${rep.series.length} series</span>
    <span class="right"><button class="btn btn-sm" id="serExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">
    ${kpi('Numbers breaking rule 46', rep.counts.error, 'over 16 characters, other characters, or repeated', rep.counts.error ? 'bad' : 'good')}
    ${kpi('Missing numbers', missing, 'gaps inside a series')}
    ${kpi('Out of date order', rep.series.reduce((a, s) => a + s.outOfOrder, 0), 'later number, earlier date')}
    ${kpi('Series found', rep.series.length, [...new Set(rep.series.map((s) => NATURE[s.kind]))].join(', '))}
  </div>
  <h3>GSTR-1 Table 13: documents issued in ${m ? monthName(m) : '—'}</h3>
  ${t13.length ? table(['Nature of document', 'Sr. No. From', 'Sr. No. To', 'Total number', 'Cancelled', 'Net issued'],
    t13.map((r) => [esc(r.nature), esc(r.from), esc(r.to), r.total, `${r.cancelled}${r.missing ? ` <span class="small muted">(${r.missing} missing from the file)</span>` : ''}`, r.net]), { num: [3, 4, 5] }) : '<p class="muted">No dated documents this month.</p>'}
  <p class="small muted">"Cancelled" counts numbers marked cancelled plus numbers missing from your file inside the range. If a missing number was issued, find it before filing.</p>
  <h3>Number checks (${rep.issues.length})</h3>
  ${rep.issues.length ? table(['', 'Number', 'Date', 'Problem'], rep.issues.map((x) => [`<span class="pill ${tone[x.level]}">${x.level}</span>`, esc(x.inv), dmy(x.date), esc(x.text)]), { limit: FREE, pro, what: 'checks', reason: 'Every check, every missing number and the Excel report.' }) : '<p><span class="pill pass">No problems found</span></p>'}
  <h3>Series</h3>
  ${table(['Series', 'Document', 'FY', 'From', 'To', 'Documents', 'Missing'], rep.series.map((s) => [esc(s.name), esc(NATURE[s.kind]), esc(s.fy || '—'), esc(fmtNo(s.tpl, s.min, s.width)), esc(fmtNo(s.tpl, s.max, s.width)), s.docs.length, s.missing.length]), { num: [5, 6] })}
  <p class="small muted">An aid for rule 46 and GSTR-1 Table 13, built from your register. Check it before filing.</p>`;
}

function exportX() {
  if (!state.rep) return;
  if (!isPro()) { openUpgrade('The invoice series Excel (Table 13 for every month, checks and missing numbers) is a Pro feature.'); return; }
  downloadXlsx(seriesSheets(state.rep), '2Bmatch-invoice-series.xlsx');
  track('export', { what: 'series', rows: state.rep.docs });
}

bindDrop($('#dropSer'), $('#fileSer'), load);
$('#serMonth').addEventListener('change', build);
document.addEventListener('click', async (e) => {
  if (e.target.id === 'serExport') exportX();
  if (e.target.id === 'serSample') { e.preventDefault(); load([await sampleFile('sample-sales-series.csv')]); }
});
onLicenseChange(build);
