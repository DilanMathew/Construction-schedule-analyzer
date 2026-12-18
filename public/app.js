// 2Bmatch app: load GSTR-2B and purchase register files, map columns, reconcile, review, export.
// All file processing happens in this tab. Analytics send counts only, never file contents or names.
import { readAny } from '/readers.js';
import * as R from '/recon.js';
import { parseTallyXml } from '/tally.js';
import { buildXlsx } from '/xlsx.js';
import { track } from '/track.js';
import { isPro, planBadge, openUpgrade, onLicenseChange } from '/pro.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n, d = 0) => R.fmtINR(n, d);
const FREE_ROWS = 10;
const BOOK_FIELDS = R.FIELDS.filter(([f]) => !['pos', 'rc', 'itcavl', 'reason', 'period', 'filed', 'uqc'].includes(f));
// The same screen reconciles purchases (GSTR-2B) or sales (GSTR-1); the page sets data-mode.
const MODE = document.querySelector('[data-mode]')?.dataset.mode === 'sales' ? 'sales' : 'purchase';
const SALES = MODE === 'sales';
const ST = R.statusText(MODE);
const T = SALES ? { portal: 'GSTR-1', p: 'GSTR-1', party: 'Customer', parties: 'Customers', credit: 'Tax', register: 'sales register' }
  : { portal: 'GSTR-2B', p: '2B', party: 'Supplier', parties: 'Suppliers', credit: 'ITC', register: 'purchase register' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const periodLabel = (p) => (/^\d{6}$/.test(p) ? `${MONTHS[+p.slice(0, 2) - 1]} ${p.slice(2)}` : p);

const state = { g2b: [], books: [], result: null, filter: 'all', search: '', tab: 'docs', shown: 200, sample: false };

// ---------------------------------------------------------------- file loading
function errCode(e) {
  const m = String(e.message || e);
  return /Save As/.test(m) ? 'xls' : /password/.test(m) ? 'password' : /ZIP/.test(m) ? 'zip' : /JSON/.test(m) ? 'json' : /unsupported/i.test(m) ? 'unsupported' : 'other';
}

async function load2b(files) {
  for (const f of files) {
    const entry = { file: f.name, records: [], meta: {}, notes: [], error: null };
    try {
      const items = await readAny(f.name, await f.arrayBuffer());
      for (const it of items) {
        if (it.kind === 'json') {
          const { records, meta } = R.parseGstrJson(it.json, it.file);
          entry.records.push(...records);
          entry.meta = { ...meta, ...entry.meta };
          if (!records.length) entry.notes.push(`${it.file}: no B2B or credit/debit note documents found`);
        } else {
          let sheets = R.gstrSheets(it.sheets);
          if (!sheets.length) sheets = it.sheets;
          for (const sh of sheets) {
            const det = R.detectColumns(sh.rows, { mode: MODE });
            if (!det.ok) { if (R.gstrSheets(it.sheets).length) entry.notes.push(`Sheet "${sh.name}": columns not recognised, skipped`); continue; }
            const recs = R.tableToRecords(sh.rows, det, { src: '2b', file: it.file, sheet: sh.name, mode: MODE });
            entry.records.push(...recs);
          }
        }
      }
      if (!entry.records.length) throw new Error(`${f.name}: no ${T.portal} documents found. Use the JSON download, or the Excel download with its B2B sheets.`);
      track('file_loaded', { side: '2b', kind: items[0].kind, n: entry.records.length });
    } catch (e) {
      entry.error = String(e.message || e);
      track('file_error', { side: '2b', code: errCode(e) });
    }
    state.g2b.push(entry);
  }
  render2bList(); refreshRun();
}

function bestSheet(sheets) {
  let best = 0, bestScore = -1;
  sheets.forEach((s, i) => { const d = R.detectColumns(s.rows, { mode: MODE }); const sc = d.score + (d.ok ? 100 : 0); if (sc > bestScore) { best = i; bestScore = sc; } });
  return best;
}

async function loadBooks(files) {
  for (const f of files) {
    const entry = { file: f.name, sheets: [], sheet: 0, det: null, records: [], error: null };
    try {
      const items = await readAny(f.name, await f.arrayBuffer());
      for (const it of items) {
        if (it.kind === 'tallyxml') {
          const t = parseTallyXml(it.text, { mode: MODE, file: it.file });
          entry.tally = { skipped: (entry.tally?.skipped || 0) + t.skipped };
          entry.records.push(...t.records);
        } else if (it.kind === 'table') entry.sheets.push(...it.sheets.map((s) => ({ ...s, file: it.file })));
      }
      if (entry.tally) {
        if (!entry.records.length) throw new Error(`${f.name}: no ${SALES ? 'sales or credit note' : 'purchase, debit note or GST journal'} vouchers found in this Tally XML.`);
        entry.det = { ok: true };
        track('file_loaded', { side: 'books', kind: 'tallyxml', n: entry.records.length, ok: 1 });
      } else {
        if (!entry.sheets.length) throw new Error(`${f.name}: no spreadsheet found. Export the ${T.register} to Excel (.xlsx), CSV or Tally XML.`);
        entry.sheet = bestSheet(entry.sheets);
        applyDetection(entry);
        track('file_loaded', { side: 'books', kind: 'table', n: entry.records.length, ok: entry.det.ok ? 1 : 0 });
      }
    } catch (e) {
      entry.error = String(e.message || e);
      track('file_error', { side: 'books', code: errCode(e) });
    }
    state.books.push(entry);
  }
  renderBooksList(); renderMonths(); refreshRun();
  const bad = state.books.find((b) => b.det && !b.det.ok);
  if (bad) openMapping(state.books.indexOf(bad));
}

function applyDetection(entry) {
  const sh = entry.sheets[entry.sheet];
  entry.det = R.detectColumns(sh.rows, { mode: MODE });
  parseBooks(entry);
}
function parseBooks(entry) {
  const sh = entry.sheets[entry.sheet];
  entry.records = entry.det.headerRow >= 0 ? R.tableToRecords(sh.rows, entry.det, { src: 'books', file: entry.file, sheet: sh.name, mode: MODE }) : [];
}

// ---------------------------------------------------------------- file lists and mapping
function render2bList() {
  $('#list2b').innerHTML = state.g2b.map((e, i) => {
    if (e.error) return `<div class="fileitem bad"><span>${esc(e.error)}</span><button class="link" data-rm2b="${i}" aria-label="Remove">✕</button></div>`;
    const inv = e.records.filter((r) => r.kind === 'INV').length, notes = e.records.length - inv;
    const periods = [...new Set(e.records.map((r) => r.period).filter(Boolean))].map(periodLabel);
    return `<div class="fileitem"><span><b>${esc(e.file)}</b> · ${inv} invoice${inv === 1 ? '' : 's'}${notes ? `, ${notes} note${notes === 1 ? '' : 's'}` : ''}${periods.length ? ` · ${esc(periods.slice(0, 4).join(', '))}${periods.length > 4 ? '…' : ''}` : ''}${e.meta.gstin ? ` · your GSTIN ${esc(e.meta.gstin)}` : ''}${e.notes.length ? `<br><span class="small muted">${esc(e.notes.join(' · '))}</span>` : ''}</span><button class="link" data-rm2b="${i}" aria-label="Remove">✕</button></div>`;
  }).join('');
}

function renderBooksList() {
  $('#listBooks').innerHTML = state.books.map((e, i) => {
    if (e.error) return `<div class="fileitem bad"><span>${esc(e.error)}</span><button class="link" data-rmbooks="${i}" aria-label="Remove">✕</button></div>`;
    if (e.tally) return `<div class="fileitem"><span><b>${esc(e.file)}</b> · Tally XML · ${e.records.length} voucher${e.records.length === 1 ? '' : 's'}${e.tally.skipped ? ` · ${e.tally.skipped} other voucher${e.tally.skipped === 1 ? '' : 's'} skipped` : ''} <span class="pill pass">read</span></span><button class="link" data-rmbooks="${i}" aria-label="Remove">✕</button></div>`;
    const d = e.det;
    const status = d.ok ? `<span class="pill pass">columns found</span>` : `<span class="pill fail">check columns</span>`;
    const sheetSel = e.sheets.length > 1 ? ` · sheet <select data-sheet="${i}" class="inline">${e.sheets.map((s, j) => `<option value="${j}"${j === e.sheet ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : '';
    return `<div class="fileitem"><span><b>${esc(e.file)}</b>${sheetSel} · ${e.records.length} document${e.records.length === 1 ? '' : 's'} ${status} <button class="link" data-map="${i}">${d.ok ? 'review columns' : 'set columns'}</button></span><button class="link" data-rmbooks="${i}" aria-label="Remove">✕</button></div>`;
  }).join('');
}

function openMapping(i) {
  const e = state.books[i];
  if (!e || e.error || e.tally) return;
  const sh = e.sheets[e.sheet];
  const width = Math.max(...sh.rows.slice(0, 60).map((r) => r.length), 0);
  const hdr = e.det.headerRow;
  const opts = (sel) => `<option value="">(none)</option>${Array.from({ length: width }, (_, c) => `<option value="${c}"${sel === c ? ' selected' : ''}>${esc(colLabel(sh, hdr, c))}</option>`).join('')}`;
  const cur = (f) => (f in e.det.map ? (Array.isArray(e.det.map[f]) ? e.det.map[f][0] : e.det.map[f]) : null);
  const extra = (f) => (Array.isArray(e.det.map[f]) ? ` <span class="small muted">+ ${e.det.map[f].length - 1} more column${e.det.map[f].length > 2 ? 's' : ''} added together</span>` : '');
  const prev = e.records.slice(0, 5);
  $('#mapping').innerHTML = `<div class="card" style="margin-top:14px"><div class="toolbar" style="margin-top:0"><h3 style="margin:0">Columns in ${esc(e.file)}</h3><button class="link right" id="closeMap">Close</button></div>
  ${e.det.ok ? '' : `<div class="err">We could not find ${e.det.missing.map((f) => R.FIELDS.find((x) => x[0] === f)[1]).join(' and ') || 'the tax columns'}. Pick the right columns below.</div>`}
  <div class="opts"><label>Header row<input type="number" id="hdrRow" min="1" max="${Math.min(sh.rows.length, 60)}" value="${hdr + 1}"></label></div>
  <div class="mapgrid">${BOOK_FIELDS.map(([f, label, req]) => `<label>${esc(label)}${req ? ' *' : ''}<select data-field="${f}">${opts(cur(f))}</select>${extra(f)}</label>`).join('')}</div>
  <h4>Preview</h4>${prev.length ? `<div class="tbl-wrap" style="max-height:220px"><table><thead><tr><th>GSTIN</th><th>${T.party}</th><th>Doc no.</th><th>Type</th><th>Date</th><th>Taxable</th><th>IGST</th><th>CGST</th><th>SGST</th></tr></thead><tbody>${prev.map((r) => `<tr><td>${esc(r.gstin)}</td><td>${esc(r.name)}</td><td>${esc(r.inv)}</td><td>${r.kind}</td><td>${R.fmtDate(r.date)}</td><td>${inr(r.taxable, 2)}</td><td>${inr(r.igst, 2)}</td><td>${inr(r.cgst, 2)}</td><td>${inr(r.sgst, 2)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No rows read yet with these columns.</p>'}
  </div>`;
  $('#closeMap').onclick = () => { $('#mapping').innerHTML = ''; };
  $('#hdrRow').onchange = (ev) => {
    const r = Math.max(1, +ev.target.value) - 1;
    const d = R.detectColumns([...Array(r).fill([]), ...sh.rows.slice(r)], { mode: MODE });
    e.det = { ...d, headerRow: r };
    parseBooks(e); renderBooksList(); renderMonths(); refreshRun(); openMapping(i);
    track('mapping_edit', { what: 'header' });
  };
  $('#mapping').querySelectorAll('select[data-field]').forEach((sel) => sel.addEventListener('change', () => {
    const f = sel.dataset.field;
    if (sel.value === '') delete e.det.map[f]; else e.det.map[f] = +sel.value;
    e.det.missing = R.FIELDS.filter(([x, , req]) => req && !(x in e.det.map)).map(([x]) => x);
    e.det.ok = !e.det.missing.length && ['igst', 'cgst', 'sgst', 'totaltax'].some((x) => x in e.det.map);
    parseBooks(e); renderBooksList(); renderMonths(); refreshRun(); openMapping(i);
    track('mapping_edit', { what: f });
  }));
}
const letter = (c) => { let s = ''; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };
function colLabel(sh, hdr, c) {
  const a = (sh.rows[hdr] || [])[c], b = (sh.rows[hdr - 1] || [])[c];
  return `${letter(c)}: ${String(a ?? b ?? '').slice(0, 40)}`;
}

function allBooks() { return state.books.flatMap((e) => (e.error ? [] : e.records)); }
function all2b() { return state.g2b.flatMap((e) => (e.error ? [] : e.records)); }

function renderMonths() {
  const sel = $('#optMonth'); const cur = sel.value;
  const months = [...new Set(allBooks().map((r) => r.date?.slice(0, 7)).filter(Boolean))].sort();
  sel.innerHTML = `<option value="">All dates${months.length ? ` (${months.length} month${months.length > 1 ? 's' : ''})` : ''}</option>${months.map((m) => `<option value="${m}"${m === cur ? ' selected' : ''}>${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}</option>`).join('')}`;
}

function refreshRun() {
  const ok = allBooks().length && all2b().length;
  $('#run').disabled = !ok;
  $('#runHint').innerHTML = ok ? `${allBooks().length} books documents · ${all2b().length} ${T.portal} documents` : 'Add both files to start. No files? <a href="#" id="trySample">Try the sample data</a>.';
}

// ---------------------------------------------------------------- reconcile and render
function run() {
  const month = $('#optMonth').value;
  const books = allBooks().filter((r) => !month || (r.date || '').startsWith(month));
  const g2b = all2b();
  const t0 = performance.now();
  state.result = R.reconcile(books, g2b, { tolerance: Math.max(0, +$('#optTol').value || 0), dateDays: Math.max(0, +$('#optDays').value || 0), crossPan: $('#optPan').checked });
  state.filter = 'all'; state.search = ''; state.shown = 200; state.tab = 'docs';
  const s = state.result.summary;
  track(state.sample ? 'sample_run' : 'recon_run', { mode: MODE, books: books.length, g2b: g2b.length, rate: s.matchRate, months: new Set(g2b.map((r) => r.period)).size, ms: Math.round(performance.now() - t0) });
  renderResults();
  $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function meta() {
  const m = state.g2b.find((e) => e.meta?.gstin)?.meta || {};
  const periods = [...new Set(all2b().map((r) => r.period).filter(Boolean))].sort((a, b) => a.slice(2) + a.slice(0, 2) < b.slice(2) + b.slice(0, 2) ? -1 : 1).map(periodLabel);
  return { gstin: m.gstin || '', periods: periods.join(', '), tolerance: +$('#optTol').value || 0 };
}

function kpi(label, value, sub = '', cls = '') { return `<div class="kpi ${cls}"><div class="l">${label}</div><div class="v">${value}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`; }

function renderResults() {
  const res = state.result; if (!res) return;
  const s = res.summary; const pro = isPro();
  const chips = [['all', 'All', res.rows.length], ...R.STATUS_ORDER.filter((k) => s.counts[k]).map((k) => [k, ST[k].label, s.counts[k]])];
  $('#results').innerHTML = `
  <div class="toolbar" style="margin-top:26px"><h2 style="margin:0">Results</h2><span class="small muted">${s.books} books documents · ${s.g2b} ${T.portal} documents · ${s.matchRate}% of books matched${meta().periods ? ` · ${T.p}: ${esc(meta().periods)}` : ''}</span>
    <span class="right toolbar" style="margin:0"><button class="btn btn-sm" id="exportX">Excel report${pro ? '' : ' (Pro)'}</button><button class="btn btn-sm btn-ghost" id="printR">Print</button></span></div>
  <div class="grid5">
    ${SALES ? `${kpi('Tax as per books', inr(s.itcBooks))}${kpi('Tax as per GSTR-1', inr(s.itc2b))}
    ${kpi('Tax matched', inr(s.claimable), 'lower of books and GSTR-1, matched documents', 'good')}
    ${kpi('Tax not reported', inr(s.atRisk), `${s.counts.missing2b} not in GSTR-1 · ${s.counts.mismatch + s.counts.gstin} mismatched · ${s.counts.dup} duplicate`, 'bad')}`
    : `${kpi('ITC as per books', inr(s.itcBooks))}${kpi('ITC as per GSTR-2B', inr(s.itc2b))}
    ${kpi('ITC claimable', inr(s.claimable), 'lower of books and 2B, matched documents', 'good')}
    ${kpi('ITC at risk', inr(s.atRisk), `${s.counts.missing2b} not in 2B · ${s.counts.mismatch + s.counts.gstin} mismatched · ${s.counts.dup} duplicate`, 'bad')}`}
    ${kpi(`In ${T.p}, not in books`, inr(s.unclaimed), `${s.counts.missingbooks} document${s.counts.missingbooks === 1 ? '' : 's'}`)}
  </div>
  <div class="tabs" role="tablist">
    <button role="tab" data-rtab="docs" aria-selected="${state.tab === 'docs'}">Documents</button>
    <button role="tab" data-rtab="suppliers" aria-selected="${state.tab === 'suppliers'}">${T.parties} (${res.suppliers.length})</button>
    ${SALES ? '' : `<button role="tab" data-rtab="followups" aria-selected="${state.tab === 'followups'}">Supplier follow-ups</button>`}
  </div>
  <div id="rtab-docs" class="${state.tab === 'docs' ? '' : 'hidden'}">
    <div class="chips">${chips.map(([k, l, n]) => `<button class="chip${state.filter === k ? ' on' : ''}" data-filter="${k}">${esc(l)} <b>${n}</b></button>`).join('')}
      <input type="search" id="q" placeholder="Search ${T.party.toLowerCase()}, GSTIN or document no." value="${esc(state.search)}"></div>
    <div id="docTable"></div>
  </div>
  <div id="rtab-suppliers" class="${state.tab === 'suppliers' ? '' : 'hidden'}"></div>
  <div id="rtab-followups" class="${state.tab === 'followups' ? '' : 'hidden'}"></div>
  <p class="small muted">Results are an aid to reconciliation, matched automatically from your files. ${SALES ? 'Check them before filing or amending GSTR-1.' : 'Check them before claiming, deferring or rejecting ITC.'}</p>`;
  renderDocs(); renderSuppliers(); if (!SALES) renderFollowups();
}

function lockBox(n, what) {
  return `<div class="locked"><div class="blur"><table><tbody>${'<tr><td>██████████</td><td>████████████████</td><td>██████</td><td>████████</td><td>██████</td></tr>'.repeat(4)}</tbody></table></div>
  <div class="unlock"><div class="card"><strong>${n} more ${what}</strong><p class="small muted">${SALES ? 'See every row and export the Excel report with Pro.' : 'See every row, export the Excel report and send supplier follow-ups with Pro.'}</p><button class="btn" data-upgrade="rows" data-reason="Full lists, the Excel report and supplier follow-ups for this reconciliation.">Unlock with Pro</button></div></div></div>`;
}

function filteredRows() {
  const q = state.search.trim().toUpperCase();
  return state.result.rows.filter((r) => (state.filter === 'all' || r.status === state.filter)
    && (!q || `${r.gstin} ${r.name} ${r.b?.inv || ''} ${r.g?.inv || ''}`.toUpperCase().includes(q)));
}

function renderDocs() {
  const rows = filteredRows(); const pro = isPro();
  let visible = rows, hidden = 0;
  if (!pro) {
    const per = {}; visible = [];
    for (const r of rows) { per[r.status] = (per[r.status] || 0) + 1; if (per[r.status] <= FREE_ROWS) visible.push(r); }
    hidden = rows.length - visible.length;
  }
  const page = visible.slice(0, state.shown);
  const two = (a, b, f = (x) => x) => (a === b || b === undefined || b === null ? esc(f(a)) : `${esc(f(a))}<br><span class="muted">${esc(f(b))}</span>`);
  $('#docTable').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="docs"><thead><tr><th>Status</th><th>${T.party}</th><th>Document<br><span class="muted">books / ${T.p}</span></th><th>Date</th><th class="num">Taxable</th><th class="num">${T.credit} books</th><th class="num">${T.credit} ${T.p}</th><th>Notes and suggested action</th></tr></thead><tbody>
  ${page.map((r) => `<tr><td><span class="pill ${ST[r.status].tone}">${ST[r.status].label}</span>${r.kind !== 'INV' ? `<div class="small muted">${r.kind === 'CN' ? 'Credit note' : 'Debit note'}</div>` : ''}</td>
    <td>${esc(r.name) || '<span class="muted">(no name)</span>'}<div class="small muted">${esc(r.gstin) || 'no GSTIN'}</div></td>
    <td>${r.b && r.g ? two(r.b.inv, r.g.inv === r.b.inv ? undefined : r.g.inv) : esc((r.b || r.g).inv)}</td>
    <td>${r.b && r.g ? two(R.fmtDate(r.b.date), r.g.date === r.b.date ? undefined : R.fmtDate(r.g.date)) : R.fmtDate((r.b || r.g).date)}</td>
    <td class="num">${r.b && r.g ? two(inr(r.b.taxable), Math.abs(r.b.taxable - r.g.taxable) < 0.5 ? undefined : inr(r.g.taxable)) : inr((r.b || r.g).taxable)}</td>
    <td class="num">${r.b ? inr(r.itcBooks) : '<span class="muted">–</span>'}</td><td class="num">${r.g ? inr(r.itc2b) : '<span class="muted">–</span>'}</td>
    <td class="small">${r.note ? `${esc(r.note)}<br>` : ''}<span class="muted">${esc(ST[r.status].action)}</span></td></tr>`).join('')}
  </tbody></table></div>${visible.length > state.shown ? `<p><button class="btn btn-ghost btn-sm" id="more">Show ${Math.min(200, visible.length - state.shown)} more</button></p>` : ''}${hidden ? lockBox(hidden, 'rows') : ''}` : '<p class="muted">No documents in this view.</p>';
}

function renderSuppliers() {
  const res = state.result; const pro = isPro();
  const list = pro ? res.suppliers : res.suppliers.slice(0, 5);
  $('#rtab-suppliers').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>${T.party}</th><th class="num">Documents</th><th class="num">With issues</th><th class="num">Not in ${T.p}</th><th class="num">Mismatch</th><th class="num">Not in books</th><th class="num">${T.credit} books</th><th class="num">${T.credit} ${T.p}</th><th class="num">${SALES ? 'Tax not reported' : 'ITC at risk'}</th></tr></thead><tbody>
  ${list.map((x) => `<tr><td>${esc(x.name) || '<span class="muted">(no name)</span>'}<div class="small muted">${esc(x.gstin)}</div></td><td class="num">${x.docs}</td><td class="num">${x.issues}</td><td class="num">${x.missing2b}</td><td class="num">${x.mismatch}</td><td class="num">${x.missingbooks}</td><td class="num">${inr(x.itcBooks)}</td><td class="num">${inr(x.itc2b)}</td><td class="num"><b>${inr(x.atRisk)}</b></td></tr>`).join('')}
  </tbody></table></div>${!pro && res.suppliers.length > 5 ? lockBox(res.suppliers.length - 5, T.parties.toLowerCase()) : ''}`;
}

function renderFollowups() {
  const pro = isPro();
  const m = meta();
  const ourName = localStorage.getItem('bm_ourname') || '';
  const fu = R.followUps(state.result, { ourGstin: m.gstin, ourName, period: m.periods });
  state.followups = fu;
  if (!fu.length) { $('#rtab-followups').innerHTML = '<p class="muted">Nothing to chase: every books document is in GSTR-2B with matching values.</p>'; return; }
  const visible = pro ? fu : fu.slice(0, 1);
  $('#rtab-followups').innerHTML = `<div class="opts"><label>Your business name (used in the messages, kept in this browser)<input type="text" id="ourName" value="${esc(ourName)}" placeholder="e.g. Sharma Traders"></label></div>
  <p class="small muted">${fu.length} supplier${fu.length > 1 ? 's' : ''} to contact, sorted by GST involved. Copy a message, or open it in your email or WhatsApp. Nothing is sent by 2Bmatch.</p>
  ${visible.map((f, i) => `<div class="card fu"><div class="toolbar" style="margin-top:0"><strong>${esc(f.name || f.gstin)}</strong><span class="small muted">${esc(f.gstin)} · ${f.rows.length} document${f.rows.length > 1 ? 's' : ''} · GST ${inr(f.atRisk)}</span>
    <span class="right toolbar" style="margin:0"><button class="btn btn-sm btn-ghost" data-copy="${i}">Copy</button><a class="btn btn-sm btn-ghost" data-fuev="email" href="mailto:?subject=${encodeURIComponent(f.subject)}&body=${encodeURIComponent(f.body)}">Email</a><a class="btn btn-sm btn-ghost" data-fuev="whatsapp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(f.body)}">WhatsApp</a></span></div>
    <div class="small"><b>Subject:</b> ${esc(f.subject)}</div><pre class="msg">${esc(f.body)}</pre></div>`).join('')}
  ${!pro && fu.length > 1 ? lockBox(fu.length - 1, 'supplier messages') : ''}`;
}

async function exportExcel() {
  if (!isPro()) { openUpgrade(SALES ? 'The Excel report (summary, all documents, not in GSTR-1, mismatches, not in books, customers) is a Pro feature.' : 'The Excel report (7 sheets: summary, all documents, not in 2B, mismatches, not in books, suppliers, follow-ups) is a Pro feature.'); return; }
  const m = meta();
  const sheets = R.exportSheets(state.result, { followups: SALES ? [] : state.followups || [], meta: m, mode: MODE });
  const blob = buildXlsx(sheets);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `2Bmatch-${SALES ? 'sales-' : ''}reconciliation${m.gstin ? `-${m.gstin}` : ''}${$('#optMonth').value ? `-${$('#optMonth').value}` : ''}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  track('export', { rows: state.result.rows.length });
}

// ---------------------------------------------------------------- sample
async function loadSample() {
  state.sample = true; state.g2b = []; state.books = [];
  const get = async (u, name) => { const r = await fetch(u); const b = await r.blob(); return new File([b], name); };
  if (SALES) {
    await load2b([await get('/samples/sample-gstr1.json', 'sample-gstr1.json')]);
    await loadBooks([await get('/samples/sample-sales-register.csv', 'sample-sales-register.csv')]);
  } else {
    await load2b([await get('/samples/sample-gstr2b.json', 'sample-gstr2b.json')]);
    await loadBooks([await get('/samples/sample-purchase-register.xlsx', 'sample-purchase-register.xlsx')]);
  }
  $('#mapping').innerHTML = '';
  run();
}

// ---------------------------------------------------------------- wiring
function setupDrop(drop, input, handler) {
  drop.addEventListener('click', () => input.click());
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files.length) { state.sample = false; handler([...e.dataTransfer.files]); } });
  input.addEventListener('change', () => { if (input.files.length) { state.sample = false; handler([...input.files]); input.value = ''; } });
}

setupDrop($('#drop2b'), $('#file2b'), load2b);
setupDrop($('#dropBooks'), $('#fileBooks'), loadBooks);
$('#run').addEventListener('click', run);
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a'); if (!t) return;
  if (t.id === 'trySample') { e.preventDefault(); loadSample(); return; }
  if (t.dataset.rm2b !== undefined) { state.g2b.splice(+t.dataset.rm2b, 1); render2bList(); refreshRun(); return; }
  if (t.dataset.rmbooks !== undefined) { state.books.splice(+t.dataset.rmbooks, 1); $('#mapping').innerHTML = ''; renderBooksList(); renderMonths(); refreshRun(); return; }
  if (t.dataset.map !== undefined) { openMapping(+t.dataset.map); return; }
  if (t.dataset.filter) { state.filter = t.dataset.filter; state.shown = 200; renderResults(); return; }
  if (t.dataset.rtab) { state.tab = t.dataset.rtab; renderResults(); if (t.dataset.rtab !== 'docs') track('tab_view', { tab: t.dataset.rtab }); return; }
  if (t.id === 'more') { state.shown += 200; renderDocs(); return; }
  if (t.id === 'exportX') { exportExcel(); return; }
  if (t.id === 'printR') { window.print(); track('print'); return; }
  if (t.dataset.copy !== undefined) {
    const f = state.followups[+t.dataset.copy];
    try { await navigator.clipboard.writeText(`Subject: ${f.subject}\n\n${f.body}`); t.textContent = 'Copied'; } catch { t.textContent = 'Select and copy'; }
    track('followup_copy', { via: 'copy' }); return;
  }
  if (t.dataset.fuev) track('followup_copy', { via: t.dataset.fuev });
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset?.sheet !== undefined) { const en = state.books[+t.dataset.sheet]; en.sheet = +t.value; applyDetection(en); renderBooksList(); renderMonths(); refreshRun(); if (!en.det.ok) openMapping(+t.dataset.sheet); }
  if (t.id === 'ourName') { localStorage.setItem('bm_ourname', t.value.trim()); renderFollowups(); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') { state.search = e.target.value; state.shown = 200; renderDocs(); }
});

const badge = () => { $('#planBadge').innerHTML = planBadge(); };
badge();
onLicenseChange(() => { badge(); if (state.result) renderResults(); });
const params = new URLSearchParams(location.search);
if (params.has('sample')) loadSample();
if (params.has('trial')) openUpgrade('Try every Pro feature free for 7 days.');
