// Supplier filing scorecard page: several months of GSTR-2B, graded by how much ITC arrived late.
// Files are read in this tab; analytics send counts only.
import { readAny } from '/readers.js';
import * as R from '/recon.js';
import { supplierScorecard, scorecardSheets, monthName } from '/scorecard.js';
import { $, esc, inr, kpi, bindDrop, table, downloadXlsx, sampleFile } from '/ui.js';
import { track } from '/track.js';
import { isPro, openUpgrade, onLicenseChange } from '/pro.js';

const FREE = 10;
const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const state = { files: [], res: null };

async function load(files) {
  for (const f of files) {
    const entry = { name: f.name, records: [], period: '', error: null };
    try {
      const items = await readAny(f.name, await f.arrayBuffer());
      for (const it of items) {
        if (it.kind === 'json') {
          const { records, meta } = R.parseGstrJson(it.json, it.file);
          entry.records.push(...records); entry.period ||= meta.period;
        } else if (it.kind === 'table') {
          let sheets = R.gstrSheets(it.sheets); if (!sheets.length) sheets = it.sheets;
          for (const sh of sheets) {
            const det = R.detectColumns(sh.rows, { mode: 'purchase' });
            if (det.ok) entry.records.push(...R.tableToRecords(sh.rows, det, { src: '2b', file: it.file, sheet: sh.name }));
          }
        }
      }
      if (!entry.records.length) throw new Error(`${f.name}: no GSTR-2B documents found. Use the GSTR-2B JSON or Excel download.`);
      track('file_loaded', { side: 'scorecard', kind: 'json', n: entry.records.length });
    } catch (e) {
      entry.error = e.message || String(e);
      track('file_error', { side: 'scorecard', code: 'other' });
    }
    state.files.push(entry);
  }
  build(true);
}

function build(track_ = false) {
  const ok = state.files.filter((x) => !x.error);
  $('#scFiles').innerHTML = state.files.map((x, i) => `<div class="fileitem${x.error ? ' bad' : ''}"><span><b>${esc(x.name)}</b> · ${x.error ? esc(x.error) : `${x.records.length} documents`}</span><button class="link" data-rmsc="${i}" aria-label="Remove">✕</button></div>`).join('');
  if (!ok.length) { $('#scOut').innerHTML = ''; state.res = null; return; }
  const res = supplierScorecard(ok);
  state.res = res;
  const pro = isPro(), t = res.totals;
  const tone = { A: 'pass', B: 'info', C: 'warn', D: 'fail' };
  $('#scOut').innerHTML = `
  <div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Supplier scorecard</h2><span class="small muted">GSTR-2B for ${res.months.map(monthName).join(', ') || '—'}${res.dupes ? ` · ${res.dupes} repeated documents counted once` : ''}</span>
    <span class="right"><button class="btn btn-sm" id="scExport">Excel${pro ? '' : ' (Pro)'}</button></span></div>
  <div class="grid4">
    ${kpi('ITC that arrived on time', `${t.onTime}%`, `of ${inr(t.itc)} across ${t.suppliers} suppliers`, t.onTime >= 95 ? 'good' : 'bad')}
    ${kpi('ITC that arrived late', inr(t.lateItc), 'supplier filed after its own month')}
    ${kpi('Suppliers graded C or D', t.grades.C + t.grades.D, `A ${t.grades.A} · B ${t.grades.B} · C ${t.grades.C} · D ${t.grades.D}`, t.grades.C + t.grades.D ? 'bad' : 'good')}
    ${kpi('Months compared', res.months.length, res.months.length < 2 ? 'add more months for a fair grade' : '')}
  </div>
  <h3>Suppliers, most late ITC first</h3>
  ${table(['Supplier', 'GSTIN', 'Grade', 'On time', 'ITC (net)', 'Arrived late', 'Late docs', 'Longest delay', 'Usual filing day'],
    res.suppliers.map((s) => [esc(s.name), `<code>${esc(s.gstin)}</code>`, `<span class="pill ${tone[s.grade]}">${s.grade}</span>`, `${s.onTime}%`, inr(s.itc), inr(s.lateItc), s.lateDocs, s.maxLag ? `${s.maxLag} month${s.maxLag === 1 ? '' : 's'}` : '', s.avgDay ? nth(s.avgDay) : '']),
    { num: [3, 4, 5, 6], limit: FREE, pro, what: 'suppliers', reason: 'Every supplier and the Excel scorecard.' })}
  <p class="small muted">Grade A: 98% or more of a supplier's ITC reached your GSTR-2B for its own month; B 90%; C 75%; D below. "Usual filing day" is the average day of the next month on which the supplier filed GSTR-1. Based only on the files given: an aid for follow-up, not a rating of any business.</p>`;
  if (track_) track('scorecard_run', { files: ok.length, months: res.months.length, suppliers: t.suppliers, late: t.grades.C + t.grades.D });
}

bindDrop($('#dropSc'), $('#fileSc'), load);
document.addEventListener('click', async (e) => {
  const rm = e.target.closest('[data-rmsc]');
  if (rm) { state.files.splice(+rm.dataset.rmsc, 1); build(); return; }
  if (e.target.id === 'scExport') {
    if (!state.res) return;
    if (!isPro()) { openUpgrade('The supplier scorecard Excel is a Pro feature.'); return; }
    downloadXlsx(scorecardSheets(state.res), '2Bmatch-supplier-scorecard.xlsx');
    track('export', { what: 'scorecard', rows: state.res.suppliers.length });
  }
  if (e.target.id === 'scSample') {
    e.preventDefault();
    state.files = [];
    load(await Promise.all(['092026', '102026', '112026'].map((p) => sampleFile(`sample-2b-${p}.json`))));
  }
});
onLicenseChange(() => build());
