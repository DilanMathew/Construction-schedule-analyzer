/* Nexus scheduler app: grid + Gantt, progress entry, dashboard, checks, norms, settings, storage. */
(function(){
'use strict';
const NX = window.NX;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 0) => Number.isFinite(+v) ? (+v).toLocaleString('en-GB', { maximumFractionDigits: d }) : '';
const pct = v => v == null || !Number.isFinite(v) ? 'n/a' : (v * 100).toFixed(1) + '%';
const D = NX.fmtD;

/* ---------- storage: this browser, plus the viewer's account when available ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
const Store = {
  db: null, uid: null, cloud: 'pending', ready: false,
  index() { return LS.get('nx.index', []); },
  load(id) { return LS.get('nx.p.' + id, null); },
  // project ID: 0001, 0002 … numbered automatically and never reused; the stock example is 0000
  peekNo() {
    const max = Store.index().reduce((m, x) => Math.max(m, parseInt(String(x.no || '').replace(/\D/g, '')) || 0), 0);
    return Math.max(max, +LS.get('nx.pseq', 0) || 0) + 1;
  },
  fmtNo: n => String(n).padStart(4, '0'),
  nextNo() { const n = Store.peekNo(); LS.set('nx.pseq', n); return Store.fmtNo(n); },
  numberAll() {
    const idx = Store.index(); if (idx.every(x => x.no)) return;
    for (const x of [...idx].reverse()) {
      if (x.no) continue; const p = Store.load(x.id); if (!p) continue;
      x.no = p.no || (p.example ? Store.fmtNo(0) : Store.nextNo()); p.no = x.no; LS.set('nx.p.' + p.id, p); LS.set('nx.index', idx);
    }
  },
  put(p, local) {
    p.updated = Date.now();
    if (!p.no) p.no = p.example ? Store.fmtNo(0) : Store.nextNo();
    const idx = Store.index().filter(x => x.id !== p.id);
    idx.unshift({ id: p.id, no: p.no, pmEmail: (p.pm && p.pm.email) || '', name: p.name, updated: p.updated, n: p.tasks.length, example: !!p.example });
    LS.set('nx.index', idx); LS.set('nx.p.' + p.id, p);
    if (!local) Store.push(p);
  },
  remove(id) {
    LS.set('nx.index', Store.index().filter(x => x.id !== id)); LS.del('nx.p.' + id);
    if (Store.db && Store.uid) Store.db.collection('data/users/' + Store.uid).doc(id).delete().catch(() => {});
  },
  timers: {},
  push(p) {
    if (!Store.db || !Store.uid || p.example) return;
    clearTimeout(Store.timers[p.id]);
    Store.timers[p.id] = setTimeout(async () => {
      try {
        await Store.db.collection('data/users/' + Store.uid).doc(p.id).set({ name: p.name, updated: p.updated, json: JSON.stringify(p) });
        Store.cloud = 'ok';
      } catch (e) { Store.cloud = 'error'; }
      App.status();
    }, 1500);
  },
  async connect() {
    try {
      if (!window.claude || !window.claude.use) { Store.cloud = 'off'; App.status(); return; }
      const t = setTimeout(() => { if (Store.cloud === 'pending') { Store.cloud = 'off'; App.status(); } }, 10000);
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) { clearTimeout(t); Store.cloud = 'off'; App.status(); return; }
      Store.db = db; Store.uid = await user.id();
      const snap = await db.collection('data/users/' + Store.uid).get();
      clearTimeout(t);
      let changed = false;
      const idx = Store.index();
      for (const d of snap.docs) {
        const v = d.data(); if (!v || !v.json) continue;
        const loc = idx.find(x => x.id === d.id);
        if (!loc || (v.updated || 0) > (loc.updated || 0)) {
          try { const p = JSON.parse(v.json); Store.put(p, true); changed = true; } catch (e) {}
        }
      }
      Store.cloud = 'ok'; App.status();
      if (changed && App.p) { const fresh = Store.load(App.p.id); if (fresh && fresh.updated > App.p.updated) { if (NX.topUpExample(fresh).length) Store.put(fresh); App.p = fresh; App.recalc(); App.render(); } }
    } catch (e) { Store.cloud = 'off'; App.status(); }
  }
};

/* ---------- downloads ---------- */
async function saveFile(name, data, textFallback) {
  let dl = null;
  try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) {}
  if (dl) {
    try { await dl.save({ filename: name, data }); App.toast('Saved ' + name); return; }
    catch (e) { if (e && e.code === 'declined') { App.toast('Download cancelled'); return; } }
  }
  if (!(window.claude && window.claude.use)) {
    try {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      App.toast('Downloaded ' + name); return;
    } catch (e) {}
  }
  if (textFallback != null) App.dialog('Copy ' + name, `<p>Downloads are not available in this view. Copy the contents and save them as <b>${esc(name)}</b>.</p><textarea class="copybox" readonly>${esc(textFallback)}</textarea>`, [['Copy', async () => { try { await navigator.clipboard.writeText(textFallback); App.toast('Copied'); } catch (e) { App.toast('Copy was blocked; select the text and copy it'); } return false; }]]);
  else App.toast('Downloads are not available in this view. Try CSV and copy it instead.');
}
/* Uploaded document files: IndexedDB in this browser, memory if IndexedDB is blocked. */
const Files = {
  mem: new Map(), persistent: null,
  db() {
    if (this._p) return this._p;
    return this._p = new Promise(res => {
      try {
        const r = indexedDB.open('nexus-files', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => { this.persistent = true; res(r.result); };
        r.onerror = r.onblocked = () => { this.persistent = false; res(null); };
      } catch (e) { this.persistent = false; res(null); }
    });
  },
  async tx(mode, fn) {
    const d = await this.db(); if (!d) throw new Error('no-idb');
    return new Promise((res, rej) => { const t = d.transaction('files', mode), r = fn(t.objectStore('files')); t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error); });
  },
  async put(k, v) { try { return await this.tx('readwrite', s => s.put(v, k)); } catch (e) { if (e && e.name === 'QuotaExceededError') throw e; this.mem.set(k, v); } },
  async get(k) { try { const v = await this.tx('readonly', s => s.get(k)); if (v) return v; } catch (e) {} return this.mem.get(k) || null; },
  async del(k) { this.mem.delete(k); try { await this.tx('readwrite', s => s.delete(k)); } catch (e) {} },
  async keys() { let ks = []; try { ks = await this.tx('readonly', s => s.getAllKeys()) || []; } catch (e) {} return [...new Set([...ks, ...this.mem.keys()])]; },
  /* Delete stored files that no saved project, and no undo step, still refers to. */
  async gc() {
    const refs = new Set(), add = q => { (q && q.docs || []).forEach(d => (d.revs || []).forEach(r => r.key && refs.add(r.key))); ((q && q.mci && q.mci.revs) || []).forEach(r => r.file && r.file.key && refs.add(r.file.key)); };
    for (const x of Store.index()) add(Store.load(x.id));
    add(App.p);
    const und = App.undo.join('') + App.redo.join('');
    for (const k of await this.keys()) if (!refs.has(k) && !und.includes(k)) await this.del(k);
  }
};
const fmtSize = b => !(b > 0) ? '' : b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(b < 10240 ? 1 : 0) + ' KB' : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB';
let XLSXp = null;
const loadXLSX = () => XLSXp || (XLSXp = new Promise((ok, no) => {
  if (window.XLSX) return ok(window.XLSX);
  const srcs = ['js/xlsx.full.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
  const next = () => {
    if (!srcs.length) { XLSXp = null; return no(new Error('Could not load the Excel library')); }
    const s = document.createElement('script'); s.src = srcs.shift();
    s.onload = () => window.XLSX ? ok(window.XLSX) : next(); s.onerror = next;
    document.head.appendChild(s);
  };
  next();
}));

/* ---------- grid columns ---------- */
const COLS = [
  { k: 'n', h: '#', w: 38, cls: 'c-n' },
  { k: 'wbs', h: 'WBS', w: 58, cls: 'c-w' },
  { k: 'code', h: 'Code', w: 84, ed: 'text' },
  { k: 'name', h: 'Activity', w: 250, ed: 'text', cls: 'c-name' },
  { k: 'dur', h: 'Dur', w: 50, ed: 'num', leaf: 1, cls: 'r' },
  { k: 'start', h: 'Start', w: 84, ed: 'date', leaf: 1 },
  { k: 'finish', h: 'Finish', w: 84 },
  { k: 'tf', h: 'Float', w: 50, cls: 'r' },
  { k: 'preds', h: 'Predecessors', w: 130, ed: 'text', leaf: 1 },
  { k: 'cal', h: 'Calendar', w: 116, ed: 'cal', leaf: 1 },
  { k: 'qty', h: 'Qty', w: 66, ed: 'num', leaf: 1, cls: 'r', est: 1 },
  { k: 'unit', h: 'Unit', w: 64, ed: 'text', leaf: 1, est: 1 },
  { k: 'norm', h: 'Norm', w: 190, ed: 'pick', leaf: 1, est: 1, cls: 'dd' },
  { k: 'pf', h: 'Factor', w: 54, ed: 'num', leaf: 1, cls: 'r', est: 1 },
  { k: 'crew', h: 'Crew', w: 130, ed: 'pick', leaf: 1, est: 1, cls: 'dd' },
  { k: 'mh', h: 'MH', w: 70, ed: 'num', leaf: 1, cls: 'r' },
  { k: 'pct', h: '%', w: 52, cls: 'r' }
];
const TAB_ICONS = {"manual": "<path d=\"M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z\"/><path d=\"M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5\"/><path d=\"M8 7h8M8 11h6\"/>", "appr": "<circle cx=\"5\" cy=\"12\" r=\"2.5\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/><circle cx=\"19\" cy=\"12\" r=\"2.5\"/><path d=\"M7.5 12h2M14.5 12h2\"/><path d=\"m16.5 5 1.6 1.6L21 3.7\"/>", "org": "<rect x=\"9\" y=\"3\" width=\"6\" height=\"5\" rx=\"1.2\"/><rect x=\"3\" y=\"16\" width=\"6\" height=\"5\" rx=\"1.2\"/><rect x=\"15\" y=\"16\" width=\"6\" height=\"5\" rx=\"1.2\"/><path d=\"M12 8v4M6 16v-4h12v4\"/>", "settings": "<path d=\"M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z\"/><path d=\"M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z\"/>", "calendars": "<rect x=\"3\" y=\"4.5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 9.5h18M8 2.5v4M16 2.5v4\"/><path d=\"M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2\"/>", "schedule": "<path d=\"M3 5h8M7 12h10M11 19h10\"/><path d=\"M3 5v0M3 3v18\"/>", "progress": "<path d=\"M3 20h18\"/><path d=\"M6 16v-4M11 16V8M16 16v-6M21 16V4\"/>", "checks": "<path d=\"M9 11l3 3 8-8\"/><path d=\"M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9\"/>", "dash": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"9\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"5\" rx=\"1.5\"/><rect x=\"14\" y=\"12\" width=\"7\" height=\"9\" rx=\"1.5\"/><rect x=\"3\" y=\"16\" width=\"7\" height=\"5\" rx=\"1.5\"/>", "norms": "<path d=\"M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z\"/><path d=\"M4 19.5A2 2 0 0 0 6 21h13\"/><path d=\"M9 7h6M9 11h6\"/>", "dci": "<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z\"/><path d=\"M14 3v5h5\"/><path d=\"M9 13h6M9 17h4\"/>", "mci": "<path d=\"M21 8 12 3 3 8v8l9 5 9-5Z\"/><path d=\"m3 8 9 5 9-5M12 13v8\"/>", "po": "<path d=\"M6 3h12v18l-3-2-3 2-3-2-3 2Z\"/><path d=\"M9 8h6M9 12h6M9 16h3\"/>", "mid": "<path d=\"M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9Z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.5\"/>", "manpower": "<circle cx=\"9\" cy=\"8\" r=\"3.2\"/><path d=\"M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5\"/><path d=\"M16 4.5a3 3 0 0 1 0 6M18 14.8c1.8.7 3 2.6 3 5.2\"/>"};
const ROW = 28;
const ZOOM = { day: 22, week: 5, month: 1.4 };

const App = window.NXApp = {
  p: null, S: null, sel: new Set(), cur: null, col: 3, tab: 'settings', zoom: 'week', undo: [], redo: [], collapsed: new Set(),
  critOnly: false, q: '', est: true, root: null, editing: null,

  /* ---------- lifecycle ---------- */
  paintTheme() {
    const b = $('#nx-theme', App.root); if (!b) return;
    const dark = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    b.innerHTML = dark ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg><span>Light</span>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/></svg><span>Dark</span>';
    b.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  },
  mount(root) {
    App.root = root;
    { const th = LS.get('nx.theme', ''); if (th === 'light' || th === 'dark') document.documentElement.dataset.theme = th; }
    App.insp = innerWidth > 900 && LS.get('nx.insp', true) !== false;
    root.innerHTML = App.shell() + '<div id="nx-login" class="login" hidden></div>';
    setTimeout(() => App.paintTheme(), 0);
    App.bind();
    const last = LS.get('nx.last', null);
    const p = last && Store.load(last);
    if (p && !(p.example && p.exv !== NX.EXAMPLE_V && !p.exEdited)) App.open(p); else App.open(App.makeExample());
    Store.connect();
    App.gate();
  },
  makeExample() {
    const old = Store.index().find(x => x.example);
    if (old) { const o = Store.load(old.id); if (o && o.exEdited) return o; Store.remove(old.id); }
    const p = NX.example(); p.example = true; Store.put(p, true); return p;
  },
  open(p) {
    if (!App.locked() && !App.canSee(p)) { const v = App.vis()[0]; p = v ? Store.load(v.id) : App.makeExample(); }
    Store.numberAll(); if (!p.no) { const x = Store.index().find(i => i.id === p.id); if (x && x.no) p.no = x.no; }
    App.oz = null; App.ocenter = true; App.orgCol = new Set(); App.odept = ''; App.oq = '';
    const filled = NX.topUpExample(p);
    if (filled.length) { Store.put(p); setTimeout(() => App.toast('Sample data added to your copy: ' + filled.join(', ')), 300); }
    App.p = p; App.sel.clear(); App.cur = null; App.undo = []; App.redo = []; App.collapsed.clear();
    LS.set('nx.last', p.id);
    App.recalc(); App.render();
    clearTimeout(App._gc); App._gc = setTimeout(() => Files.gc(), 3000);
  },
  recalc() { NX.useStatuses(App.p); App.S = NX.schedule(App.p); },
  // dd/mm/yy date box with a calendar button (the native date input follows the computer's locale)
  isoToDmy(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1].slice(2)}` : ''; },
  dmyToIso(t) {
    t = String(t || '').trim(); if (!t) return '';
    const m = /^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{2}|\d{4})$/.exec(t); if (!m) return null;
    const d = +m[1], mo = +m[2], y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    const dt = new Date(Date.UTC(y, mo - 1, d)); if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  },
  dmyHTML(attrs, iso) { return `<span class="dmy"><input type="text" class="dmy-t" inputmode="numeric" placeholder="dd/mm/yy" maxlength="10" autocomplete="off" value="${App.isoToDmy(iso)}" ${attrs}><button type="button" class="dmy-cal" tabindex="-1" title="Pick from a calendar" aria-label="Pick from a calendar"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg></button><input type="date" class="dmy-n" tabindex="-1" aria-hidden="true" value="${iso || ''}"></span>`; },
  dmyBind(el) {
    if (el.dataset.dmy) return; el.dataset.dmy = 1;
    el.addEventListener('click', e => { const b = e.target.closest('.dmy-cal'); if (!b) return; e.preventDefault(); const w = b.closest('.dmy'), n = w.querySelector('.dmy-n'); n.value = App.dmyToIso(w.querySelector('.dmy-t').value) || ''; try { n.showPicker(); } catch (er) { n.focus(); n.click(); } });
    el.addEventListener('change', e => {
      if (e.target.matches('.dmy-n')) { const t = e.target.closest('.dmy').querySelector('.dmy-t'); t.value = App.isoToDmy(e.target.value); t.classList.remove('bad'); return; }
      if (e.target.matches('.dmy-t')) { const v = App.dmyToIso(e.target.value); e.target.classList.toggle('bad', v === null); if (v) e.target.value = App.isoToDmy(v); }
    });
  },
  // project names are unique in this browser (case and spaces ignored)
  nameTaken(name, except) { const k = String(name || '').trim().replace(/\s+/g, ' ').toLowerCase(); return !!k && Store.index().some(x => x.id !== except && String(x.name || '').trim().replace(/\s+/g, ' ').toLowerCase() === k); },
  uniqName(name, except) { let n = String(name || '').trim() || 'Project'; const b = n.replace(/ \(\d+\)$/, ''); for (let i = 2; App.nameTaken(n, except); i++) n = `${b} (${i})`; return n; },
  commit(fn, label) {
    if (!App.canEdit(App.p)) { App.toast('View only: this project is not assigned to you. Ask an admin for access.'); return false; }
    if (App.p.locked && label !== 'progress' && label !== 'settings' && label !== 'dci') { App.toast('The schedule is locked. Unlock it in the toolbar to change tasks.'); return false; }
    const before = JSON.stringify(App.p);
    const r = fn(App.p);
    if (r === false) return false;
    App.undo.push(before); if (App.undo.length > 60) App.undo.shift(); App.redo = [];
    // edits stay in the project they are made in, the example included; an edited example is kept when a newer one ships
    if (App.p.example) App.p.exEdited = true;
    Store.put(App.p); App.recalc(); App.render(); return true;
  },
  doUndo(redo) {
    const from = redo ? App.redo : App.undo, to = redo ? App.undo : App.redo;
    if (!from.length) return;
    to.push(JSON.stringify(App.p));
    App.p = JSON.parse(from.pop()); Store.put(App.p); App.recalc(); App.render();
  },
  status() {
    const el = $('#nx-save', App.root); if (!el) return;
    const m = { ok: 'Saved to your account and this browser', error: 'Saved in this browser; account sync failed', off: 'Saved in this browser only', pending: 'Saved in this browser' };
    el.textContent = m[Store.cloud] || m.off;
  },
  toast(msg) {
    const t = $('#nx-toast', App.root); t.textContent = msg; t.classList.add('on');
    clearTimeout(App._tt); App._tt = setTimeout(() => t.classList.remove('on'), 3200);
  },
  dialog(title, html, actions) {
    const d = $('#nx-dlg', App.root);
    d.innerHTML = `<form method="dialog" class="dlg"><h3>${esc(title)}</h3><div class="dlg-b">${html}</div><div class="dlg-f">${(actions || []).map((a, i) => `<button type="button" class="btn ${i === 0 ? 'pri' : ''}" data-a="${i}">${esc(a[0])}</button>`).join('')}<button type="button" class="btn" data-a="x">Close</button></div></form>`;
    d.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b) { if (e.target === d) d.close(); return; }
      if (b.dataset.a === 'x') return d.close();
      const keep = await actions[+b.dataset.a][1](d);
      if (keep !== false) d.close();
    };
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    return d;
  },

  /* ---------- shell ---------- */
  shell() {
    return `<div class="nx">
<header class="nx-top">
  <span class="brand">${window.NX_LOGO || ''}<span>Nexus</span></span>
  <nav class="tabs" role="tablist">
  ${[['settings', 'Project setup'], ['calendars', 'Project calendar'], ['org', 'Org chart'], ['appr', 'Approval workflows'], ['manpower', 'Resources'], ['schedule', 'Scheduler'], ['progress', 'Progress'], ['checks', 'Schedule check'], ['dash', 'Dashboard'], ['norms', 'Norms'], ['dci', 'DCI'], ['mci', 'MCI'], ['po', 'PO'], ['mid', 'Material ID'], ['manual', 'Manual']].map(([k, l]) => `<button role="tab" data-tab="${k}" class="t-${k}"${k === 'appr' ? ' title="Who approves what: L1, L2 and L3 approvers"' : k === 'org' ? ' title="Project organogram: who reports to whom"' : k === 'dci' ? ' title="Document control index"' : k === 'mci' ? ' title="Material control index"' : k === 'po' ? ' title="Purchase orders"' : k === 'mid' ? ' title="Material identification: tags, drawings and issues to site"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICONS[k]}</svg><span${k === 'appr' ? ' class="tl" data-short="Approvals"' : ''}>${l}</span></button>`).join('')}
  </nav>
  <div class="acct" id="nx-acct"></div>
  <button class="btn ic theme" data-act="theme" id="nx-theme" title="Switch between light and dark mode" aria-label="Switch between light and dark mode"></button>
  <input type="file" id="nx-file" accept=".xer,.xml,.csv,.txt,.tsv,.xlsx,.xls,.json" hidden>
</header>
<div class="projbar">
  <label for="nx-psel" class="pbl">Project</label>
  <select id="nx-psel" aria-label="Choose the project to work on"></select>
  <span class="pbt" id="nx-pbt"></span>
</div>
<div id="nx-banner" class="banner" hidden></div>
<section class="pane" data-pane="schedule">
  <div class="toolbar">
    <div class="grp"><button class="btn" data-act="add" title="Add activity below (Insert)">+ Activity</button><button class="btn" data-act="addm">+ Milestone</button></div>
    <div class="grp"><button class="btn ic" data-act="outdent" title="Outdent (Shift+Tab)">⇤</button><button class="btn ic" data-act="indent" title="Indent (Tab)">⇥</button><button class="btn ic" data-act="up" title="Move up">↑</button><button class="btn ic" data-act="down" title="Move down">↓</button><button class="btn" data-act="del" title="Delete (Del)">Delete</button></div>
    <div class="grp"><label class="sr" for="nx-lt">Link type</label><select id="nx-lt"><option value="FS">Finish → Start</option><option value="SS">Start → Start</option><option value="FF">Finish → Finish</option><option value="SF">Start → Finish</option></select>
      <label class="lag">Lag <input id="nx-lag" type="number" value="0" step="1"> d</label><button class="btn" data-act="link" title="Link the selected activities in row order">Link</button><button class="btn" data-act="unlink">Unlink</button></div>
    <div class="grp"><button class="btn ic" data-act="undo" title="Undo (Ctrl+Z)">↶</button><button class="btn ic" data-act="redo" title="Redo (Ctrl+Y)">↷</button></div>
    <div class="grp seg">${['day', 'week', 'month'].map(z => `<button class="btn" data-zoom="${z}">${z[0].toUpperCase() + z.slice(1)}</button>`).join('')}</div>
    <div class="grp"><label class="chk"><input type="checkbox" id="nx-crit"> Critical only</label><label class="chk"><input type="checkbox" id="nx-est" checked> Estimate columns</label></div>
    <div class="grp"><input id="nx-q" type="search" placeholder="Find activity" aria-label="Find activity"></div>
    <div class="grp"><button class="btn" data-act="insp" title="Show or hide the details panel">Details panel</button><button class="btn" data-act="iox" title="Import a P6, MS Project, Excel or CSV schedule, or export this one">Import / export</button></div>
    <div class="grp"><label class="lag" title="The date progress is measured to">Data date <input id="nx-status" type="date"></label><label class="lag" title="How the finish of activities in progress is forecast">Forecast <select class="fc-sel" aria-label="Forecast remaining work from"><option value="plan">Planned rate</option><option value="rate">Actual rate</option></select></label><button class="btn" data-act="baseline">Set baseline</button><button class="btn" data-act="lock" id="nx-lockb">Lock</button></div>
  </div>
  <div id="nx-lockmsg" class="lockmsg" hidden>The schedule is locked. Progress can still be recorded; unlock it to change activities, dates, links or man-hours. <button class="btn" data-act="lock">Unlock</button></div>
  <div class="sbody">
  <div class="split">
    <div class="gridp" id="nx-gridp"><table class="grid" id="nx-grid"></table></div>
    <div class="ganttp" id="nx-ganttp"><div class="gh" id="nx-gh"></div><svg id="nx-gs" class="gs"></svg></div>
  </div>
  <aside class="insp" id="nx-detail" aria-label="Activity details"></aside>
  </div>
</section>
<section class="pane" data-pane="progress"></section>
<section class="pane" data-pane="manpower"></section>
<section class="pane" data-pane="calendars"></section>
<section class="pane" data-pane="dash"></section>
<section class="pane" data-pane="checks"></section>
<section class="pane" data-pane="norms"></section>
<section class="pane" data-pane="dci"></section>
<section class="pane" data-pane="mci"></section>
<section class="pane" data-pane="po"></section>
<section class="pane" data-pane="mid"></section>
<section class="pane" data-pane="org"></section>
<section class="pane" data-pane="appr"></section>
<section class="pane" data-pane="settings"></section>
<section class="pane" data-pane="manual"></section>
<p class="foot">${window.NX_INCLAUDE ? 'Your projects are stored in this browser and, when you are signed in to Claude, in your account.' : 'Your projects are stored only in this browser.'} Export a backup to keep your own copy.</p>
<dialog id="nx-dlg"></dialog>
<div id="nx-toast" class="toast" role="status"></div>
</div>`;
  },

  bind() {
    const R = App.root;
    R.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]');
      if (t) { App.tab = t.dataset.tab; App.render(); return; }
      const z = e.target.closest('[data-zoom]');
      if (z) { App.zoom = z.dataset.zoom; App.renderSchedule(); return; }
      const a = e.target.closest('[data-act]');
      if (a) { App.act(a.dataset.act, a, e); return; }
    });
    $('#nx-psel', R).addEventListener('change', e => { const v = e.target.value; if (v === '__ex') { App.open(App.makeExample()); App.render(); return; } if (v === App.p.id) return; const q = Store.load(v); if (q) { App.open(q); App.render(); App.toast('Opened ' + q.name); } });
    $('#nx-crit', R).addEventListener('change', e => { App.critOnly = e.target.checked; App.renderSchedule(); });
    $('#nx-est', R).addEventListener('change', e => { App.est = e.target.checked; App.renderSchedule(); });
    $('#nx-q', R).addEventListener('input', e => { App.q = e.target.value.trim().toLowerCase(); App.renderSchedule(); });
    R.addEventListener('change', e => { const f = e.target.closest('.fc-sel'); if (!f) return; const v = f.value === 'rate' ? 'rate' : 'plan'; App.commit(p => { if ((p.fcMode || 'plan') === v) return false; p.fcMode = v; }, 'progress'); App.toast(v === 'rate' ? 'Forecasting remaining work at each activity’s actual rate' : 'Forecasting remaining work at the planned rate'); });
    $('#nx-status', R).addEventListener('change', e => { if (e.target.value) App.commit(p => { p.status = e.target.value; }, 'settings'); });
    R.addEventListener('change', e => { if (e.target.classList && e.target.classList.contains('dd-in') && e.target.value) App.commit(p => { p.status = e.target.value; }, 'settings'); });
    $('#nx-file', R).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) App.importFile(f); });
    // grid + gantt scroll sync
    const gp = $('#nx-gridp', R), gt = $('#nx-ganttp', R);
    let lock = false;
    gp.addEventListener('scroll', () => { if (lock) return; lock = true; gt.scrollTop = gp.scrollTop; lock = false; });
    gt.addEventListener('scroll', () => { if (lock) return; lock = true; gp.scrollTop = gt.scrollTop; lock = false; });
    // grid interactions
    const grid = $('#nx-grid', R);
    grid.addEventListener('click', e => {
      const tw = e.target.closest('.tw'); const tr = e.target.closest('tr[data-id]');
      if (tw && tr) { const id = tr.dataset.id; App.collapsed.has(id) ? App.collapsed.delete(id) : App.collapsed.add(id); App.renderSchedule(); return; }
      if (!tr) return;
      const td = e.target.closest('td'); App.col = td ? +td.dataset.c : App.col;
      App.openInsp(); App.select(tr.dataset.id, e.shiftKey, e.ctrlKey || e.metaKey);
      if (e.target.closest('[data-pick]') && td) App.edit(tr.dataset.id, +td.dataset.c);
    });
    grid.addEventListener('dblclick', e => { const td = e.target.closest('td[data-c]'); if (td) App.edit(td.parentNode.dataset.id, +td.dataset.c); });
    $('#nx-gs', R).addEventListener('click', e => { const g = e.target.closest('[data-id]'); if (g) { App.openInsp(); App.select(g.dataset.id, e.shiftKey, e.ctrlKey || e.metaKey); } });
    document.addEventListener('keydown', App.key);
    document.addEventListener('paste', App.paste);
  },

  /* Clicking a row or bar brings the details panel up if it was hidden. */
  openInsp() { if (App.insp) return; App.insp = true; if (innerWidth > 900) LS.set('nx.insp', true); },
  select(id, range, toggle) { App._ifk = null;
    if (range && App.cur) {
      const ids = App.visible().map(i => App.p.tasks[i].id);
      const a = ids.indexOf(App.cur), b = ids.indexOf(id);
      if (a >= 0 && b >= 0) { App.sel = new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)); }
    } else if (toggle) { App.sel.has(id) ? App.sel.delete(id) : App.sel.add(id); }
    else App.sel = new Set([id]);
    App.cur = id;
    App.paintSel(); App.renderDetail();
  },
  paintSel() {
    for (const tr of $$('#nx-grid tr[data-id]', App.root)) { tr.classList.toggle('sel', App.sel.has(tr.dataset.id)); tr.classList.toggle('cur', tr.dataset.id === App.cur); }
    for (const td of $$('#nx-grid td.ac', App.root)) td.classList.remove('ac');
    const td = $(`#nx-grid tr[data-id="${App.cur}"] td[data-c="${App.col}"]`, App.root); if (td) td.classList.add('ac');
    for (const g of $$('#nx-gs .row-bg', App.root)) g.classList.toggle('sel', App.sel.has(g.dataset.id));
  },

  key(e) {
    if (!App.root || !App.root.isConnected || App.root.closest('[hidden]') || App.tab !== 'schedule') return;
    if ($('#nx-dlg', App.root).open) return;
    const tag = (e.target.tagName || '').toLowerCase();
    const inField = tag === 'input' || tag === 'select' || tag === 'textarea';
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === 'z') { e.preventDefault(); App.doUndo(e.shiftKey); return; }
    if ((e.ctrlKey || e.metaKey) && !inField && e.key.toLowerCase() === 'y') { e.preventDefault(); App.doUndo(true); return; }
    if (inField || !App.cur) return;
    const vis = App.visible().map(i => App.p.tasks[i].id), k = vis.indexOf(App.cur);
    const cols = App.cols();
    const ci = cols.findIndex(c => COLS.indexOf(c) === App.col);
    if (e.key === 'ArrowDown' && k < vis.length - 1) { e.preventDefault(); App.select(vis[k + 1], e.shiftKey); App.scrollTo(vis[k + 1]); }
    else if (e.key === 'ArrowUp' && k > 0) { e.preventDefault(); App.select(vis[k - 1], e.shiftKey); App.scrollTo(vis[k - 1]); }
    else if (e.key === 'ArrowRight' && ci < cols.length - 1) { e.preventDefault(); App.col = COLS.indexOf(cols[ci + 1]); App.paintSel(); }
    else if (e.key === 'ArrowLeft' && ci > 0) { e.preventDefault(); App.col = COLS.indexOf(cols[ci - 1]); App.paintSel(); }
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); App.edit(App.cur, App.col); }
    else if (e.key === 'Tab') { e.preventDefault(); App.act(e.shiftKey ? 'outdent' : 'indent'); }
    else if (e.key === 'Delete') { e.preventDefault(); App.act('del'); }
    else if (e.key === 'Insert') { e.preventDefault(); App.act('add'); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { if (COLS[App.col].ed) { e.preventDefault(); App.edit(App.cur, App.col, e.key); } }
  },
  scrollTo(id) {
    const tr = $(`#nx-grid tr[data-id="${id}"]`, App.root); if (!tr) return;
    const gp = $('#nx-gridp', App.root), top = tr.offsetTop, h = gp.clientHeight;
    if (top < gp.scrollTop + 40) gp.scrollTop = top - 40; else if (top + ROW > gp.scrollTop + h) gp.scrollTop = top + ROW - h;
  },

  paste(e) {
    if (!App.root || !App.root.isConnected || App.root.closest('[hidden]') || App.tab !== 'schedule') return;
    const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea') return;
    const text = (e.clipboardData || window.clipboardData).getData('text'); if (!text) return;
    const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim()); if (!lines.length) return;
    e.preventDefault();
    const cols = App.cols(); let ci = Math.max(0, cols.findIndex(c => COLS.indexOf(c) === App.col));
    if (!cols[ci].ed) ci = cols.findIndex(c => c.k === 'name');
    App.commit(p => {
      let at = App.cur ? p.tasks.findIndex(t => t.id === App.cur) : p.tasks.length - 1;
      const lvl = at >= 0 ? p.tasks[at].lvl : 0;
      let made = 0;
      for (const line of lines) {
        const cells = line.split('\t');
        let t;
        if (made === 0 && at >= 0 && lines.length === 1 && cells.length === 1) t = p.tasks[at];
        else { t = NX.newTask({ lvl, name: '' }); p.tasks.splice(++at, 0, t); }
        cells.forEach((v, j) => { const c = cols[ci + j]; if (c && c.ed) App.setCell(p, t, c.k, v.trim(), true); });
        if (!t.name) t.name = 'New activity';
        made++;
      }
      NX.fixCodes(p);
      App.toast(`Pasted ${lines.length} row${lines.length > 1 ? 's' : ''}`);
    });
  },

  /* ---------- visible rows ---------- */
  visible() {
    const { p, S } = App; const out = []; let hideBelow = Infinity;
    for (let i = 0; i < p.tasks.length; i++) {
      const t = p.tasks[i];
      if (t.lvl > hideBelow) continue; hideBelow = Infinity;
      if (S.r[i].sum && App.collapsed.has(t.id)) hideBelow = t.lvl;
      if (App.critOnly && !S.r[i].crit) continue;
      if (App.q && !(t.name + ' ' + t.code).toLowerCase().includes(App.q)) continue;
      out.push(i);
    }
    return out;
  },
  cols() { return COLS.filter(c => App.est || !c.est); },

  cellText(i, c) {
    const { p, S } = App, t = p.tasks[i], x = S.r[i];
    switch (c.k) {
      case 'n': return i + 1;
      case 'wbs': return S.st.wbs[i];
      case 'code': return t.code;
      case 'name': return t.name;
      case 'dur': return x.dur + (NX.autoDur(t, p) && x.mh > 0 && !x.sum ? '*' : '');
      case 'start': return D(S.es(i)) + (x.as ? ' A' : t.cstr ? ' ' + t.cstr[0] : '');
      case 'finish': return D(S.ef(i)) + (x.af ? ' A' : '');
      case 'tf': return x.done ? '' : x.tf;
      case 'preds': return App.predStr(t.id);
      case 'cal': return x.sum ? '' : NX.calOf(p, t).name;
      case 'qty': return x.sum ? '' : t.qty ? num(t.qty, 2) : '';
      case 'unit': return x.sum ? '' : t.unit;
      case 'norm': return x.sum || t.type === 'milestone' ? '' : App.normName(t);
      case 'pf': return x.sum || !t.norm ? '' : t.pf;
      case 'crew': { if (x.sum || t.type === 'milestone') return ''; const n = NX.taskCrew(p, t); return t.crewName ? `${t.crewName}${(t.crewQty || 1) > 1 ? ' ×' + t.crewQty : ''} · ${n}` : n ? n + ' people' : ''; }
      case 'mh': return x.mh ? num(x.mh) : '';
      case 'pct': return x.sum || x.mh || x.dur || x.pct ? (x.pct * 100).toFixed(x.pct > 0 && x.pct < 0.1 ? 1 : 0) + '%' : '';
    }
    return '';
  },
  predStr(id) {
    const codeOf = new Map(App.p.tasks.map(t => [t.id, t.code]));
    return App.p.links.filter(l => l.s === id).map(l => NX.predText(l, codeOf.get(l.p))).join(', ');
  },

  /* ---------- editing ---------- */
  edit(id, c, first) {
    const col = COLS[c]; if (!col || !col.ed) return;
    const i = App.p.tasks.findIndex(t => t.id === id), t = App.p.tasks[i], x = App.S.r[i];
    if (col.leaf && x.sum) { App.toast('Summary rows add up their activities. Edit the activities under them.'); return; }
    if (col.k === 'dur' && t.type === 'milestone') { App.toast('Milestones have zero duration.'); return; }
    if (App.p.locked) { App.toast('The schedule is locked. Unlock it in the toolbar to change it.'); return; }
    const td = $(`#nx-grid tr[data-id="${id}"] td[data-c="${c}"]`, App.root); if (!td) return;
    if (col.ed === 'pick') { if (t.type === 'milestone') return; return App.pick(td, col.k, id, first); }
    let v = { code: t.code, name: t.name, dur: x.dur, start: NX.ds(App.S.es(i)), preds: App.predStr(id), qty: t.qty || '', unit: t.unit, norm: t.norm || '', pf: t.pf, crew: t.crewName || t.crew || '', mh: x.mh ? Math.round(x.mh * 10) / 10 : '' }[col.k];
    if (first != null) v = first;
    if (col.ed === 'cal') v = NX.calOf(App.p, t).id;
    const inp = document.createElement(col.ed === 'cal' ? 'select' : 'input');
    if (col.ed === 'cal') { inp.innerHTML = App.p.cals.map(c => `<option value="${esc(c.id)}">${esc(c.name)}${c.id === App.p.defCal ? ' (default)' : ''}</option>`).join(''); inp.addEventListener('change', () => finish(true)); }
    else inp.type = col.ed === 'date' ? 'date' : 'text';
    inp.className = 'ced'; inp.value = v ?? '';
    if (col.ed === 'num') inp.inputMode = 'decimal';
    if (col.k === 'norm' || col.k === 'crew') { inp.type = 'text'; inp.setAttribute('list', 'nx-dl-' + col.k); let dl = $('#nx-dl-' + col.k, App.root); if (!dl) { dl = document.createElement('datalist'); dl.id = 'nx-dl-' + col.k; App.root.appendChild(dl); } dl.innerHTML = (col.k === 'norm' ? App.normLib().map(n => n.label) : NX.crews(App.p).map(c => c.name)).map(o => `<option value="${esc(o)}">`).join(''); inp.title = col.k === 'norm' ? 'Type a norm or search the norms library' : 'Type a crew size or choose a crew from Resources'; }
    td.textContent = ''; td.appendChild(inp); inp.focus();
    if (first == null && inp.select && inp.type !== 'date' && col.ed !== 'cal') inp.select();
    let done = false;
    const finish = (save, move) => {
      if (done) return; done = true;
      const nv = inp.value.trim();
      if (save && String(nv) !== String(v ?? '')) App.commit(p => App.setCell(p, p.tasks[i], col.k, nv));
      else App.renderSchedule();
      if (move) { const vis = App.visible().map(j => App.p.tasks[j].id), k = vis.indexOf(id); if (vis[k + 1]) App.select(vis[k + 1]); }
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); finish(true, true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } else if (e.key === 'Tab') { e.preventDefault(); finish(true); } e.stopPropagation(); });
    inp.addEventListener('blur', () => finish(true));
  },
  normLib() {
    if (!App._nlib) { const L = []; (window.NX_NORMS || []).forEach((g, gi) => g.r.forEach((r, ri) => L.push({ id: gi + '-' + ri, g: g.t || g.s, r }))); App._nlib = L; }
    const own = (App.p.norms || []).map((r, k) => ({ id: 'c' + k, g: 'This project', r: [r.a, r.u, r.v] }));
    return [...own, ...App._nlib].map(n => ({ ...n, label: `${n.r[0]} · ${n.r[2]} MH/${n.r[1]}` }));
  },
  /* The norm an activity uses, as shown in the grid. */
  normName(t) {
    if (t.nsrc === 'direct' || !(+t.norm > 0)) return t.nsrc === 'direct' && (+t.mh > 0) ? 'Manual' : '';
    const n = t.nlib && App.normLib().find(o => o.id === t.nlib);
    return n && +n.r[2] === +t.norm ? n.r[0] : `Own · ${num(t.norm, 3)} MH/${t.unit || 'unit'}`;
  },
  /* Dropdown for the Norm and Crew cells and the details panel: norms come from the Norms tab (this
     project's own first, then the library), crews from Resources. Picking one recalculates man-hours
     and, with a crew, the duration. */
  pick(anchor, kind, id, first) {
    App.closePick();
    const p = App.p, t = p.tasks.find(o => o.id === id); if (!t) return;
    const items = kind === 'norm'
      ? [{ v: '__direct', l: 'Manual', s: 'Type the man-hours yourself', g: '' }, { v: '__own', l: 'Own norm…', s: 'Type MH per unit', g: '' },
        ...App.normLib().map(n => ({ v: n.id, l: n.r[0], s: `${n.r[2]} MH/${n.r[1]}`, g: n.g, on: t.nlib === n.id && +t.norm === +n.r[2] }))]
      : [{ v: '__size', l: 'Type a crew size…', s: 'Number of people', g: '' },
        ...NX.crews(p).map(c => ({ v: c.name, l: c.name, s: `${c.size} ${c.size === 1 ? 'person' : 'people'}`, g: 'Crews from Resources', on: t.crewName === c.name }))];
    const box = document.createElement('div'); box.className = 'npick'; box.setAttribute('role', 'dialog');
    box.innerHTML = `<input type="search" class="npq" placeholder="${kind === 'norm' ? `Search ${items.length - 2} norms` : 'Search crews'}" aria-label="Search">
      <div class="npl" role="listbox"></div>${kind === 'crew' && !NX.crews(p).length ? '<p class="hint">Make crews on the Resources tab to choose them here.</p>' : ''}`;
    document.body.appendChild(box); App._pick = box;
    const r = anchor.getBoundingClientRect(), W = Math.min(420, innerWidth - 16);
    box.style.width = W + 'px'; box.style.left = Math.max(8, Math.min(r.left, innerWidth - W - 8)) + 'px';
    const below = innerHeight - r.bottom - 12, h = Math.min(380, Math.max(below, r.top - 12));
    box.style.maxHeight = h + 'px';
    if (below >= Math.min(260, h)) box.style.top = r.bottom + 2 + 'px'; else box.style.bottom = innerHeight - r.top + 2 + 'px';
    const q = box.querySelector('.npq'), list = box.querySelector('.npl');
    let hits = [], k = 0;
    const draw = () => {
      const w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      hits = items.filter(o => !w.length || w.every(x => (o.l + ' ' + o.s + ' ' + o.g).toLowerCase().includes(x)));
      k = Math.max(0, Math.min(k, hits.length - 1));
      let g0 = null;
      list.innerHTML = hits.map((o, j) => { const gh = o.g !== g0 && o.g ? `<div class="npg">${esc(o.g)}</div>` : ''; g0 = o.g; return `${gh}<div class="npo${j === k ? ' act' : ''}${o.on ? ' on' : ''}" role="option" data-j="${j}"><span>${esc(o.l)}</span><small>${esc(o.s)}</small></div>`; }).join('') || '<p class="hint" style="padding:8px">Nothing matches.</p>';
    };
    const choose = o => {
      if (!o) return;
      App.closePick();
      if (o.v === '__own' || o.v === '__size') {
        const cur = o.v === '__own' ? (+t.norm || '') : (+t.crew || '');
        const html = `<label class="f">${o.v === '__own' ? `MH per ${esc(t.unit || 'unit')}` : 'People in the crew'}<input id="np-n" type="number" min="0" step="${o.v === '__own' ? 'any' : '1'}" value="${esc(cur)}"></label>`;
        const d = App.dialog(o.v === '__own' ? 'Own norm' : 'Crew size', html, [['Apply', dd => {
          const n = +dd.querySelector('#np-n').value; if (!(n > 0)) { App.toast('Enter a number above 0'); return false; }
          App.commit(pp => { const tt = pp.tasks.find(x => x.id === id); if (o.v === '__own') { tt.norm = n; tt.nsrc = 'own'; tt.nlib = ''; if (!tt.pf) tt.pf = 1; } else { tt.crew = Math.round(n); tt.crewName = ''; tt.autoDur = true; } });
          App.pickToast(id);
        }]]);
        setTimeout(() => { const f = d.querySelector('#np-n'); f && f.focus(); }, 30);
        return;
      }
      App.commit(pp => {
        const tt = pp.tasks.find(x => x.id === id); if (!tt) return false;
        if (kind === 'norm') {
          if (o.v === '__direct') { const i = pp.tasks.indexOf(tt); tt.mh = Math.round((App.S.r[i].mh || 0) * 10) / 10; tt.norm = 0; tt.nlib = ''; tt.nsrc = 'direct'; }
          else { const n = App.normLib().find(x => x.id === o.v); App.applyNorm(tt, n); if (tt.autoDur === false && NX.taskCrew(pp, tt)) tt.autoDur = true; }
        } else { const c = NX.crews(pp).find(x => x.name === o.v); tt.crewName = c.name; tt.crewQty = tt.crewQty || 1; tt.crew = c.size * tt.crewQty; tt.autoDur = true; }
      });
      App.pickToast(id);
    };
    q.addEventListener('input', () => { k = 0; draw(); });
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); k = Math.min(k + 1, hits.length - 1); draw(); list.querySelector('.act')?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); k = Math.max(k - 1, 0); draw(); list.querySelector('.act')?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(hits[k]); }
      else if (e.key === 'Escape') { e.preventDefault(); App.closePick(); }
      e.stopPropagation();
    });
    list.addEventListener('mousedown', e => e.preventDefault());
    list.addEventListener('click', e => { const o = e.target.closest('[data-j]'); if (o) choose(hits[+o.dataset.j]); });
    if (first != null && first.length === 1) q.value = first;
    const on = items.findIndex(o => o.on); if (on >= 0 && !q.value) k = on;
    draw(); q.focus(); list.querySelector('.act')?.scrollIntoView({ block: 'center' });
    setTimeout(() => { App._pickOut = e => { if (!box.contains(e.target)) App.closePick(); }; document.addEventListener('mousedown', App._pickOut, true); }, 0);
  },
  closePick() {
    if (App._pickOut) document.removeEventListener('mousedown', App._pickOut, true);
    App._pickOut = null; if (App._pick) { App._pick.remove(); App._pick = null; }
  },
  pickToast(id) {
    const { p, S } = App, i = p.tasks.findIndex(t => t.id === id); if (i < 0) return;
    const t = p.tasks[i], x = S.r[i], crew = NX.taskCrew(p, t);
    if (+t.norm > 0 && !(+t.qty > 0)) return App.toast('Enter the quantity to get the man-hours and duration');
    if (!crew) return App.toast(`${num(x.mh, 1)} MH. Choose a crew to calculate the duration.`);
    App.toast(NX.autoDur(t, p) ? `${num(x.mh, 1)} MH ÷ (${crew} people × ${num(NX.calHpd(NX.calOf(p, t)), 2)} h/day) = ${x.dur} days` : `${num(x.mh, 1)} MH; duration is fixed at ${x.dur} days`);
  },
  /* Bring an activity to a cumulative fraction complete on a date by recording the difference. */
  setPct(t, f, d, ah) {
    const full = +t.qty > 0 ? +t.qty : 100, cur = NX.pctAt(t, NX.dn(d));
    const v = Math.round((Math.max(0, Math.min(1, f)) - cur) * full * 1000) / 1000;
    if (!v && (ah === '' || ah == null)) return;
    t.rec = t.rec || []; t.rec.push({ d, v, ah: ah ?? '' });
  },
  applyNorm(t, n) { t.nlib = n.id; t.nsrc = 'lib'; t.norm = +n.r[2]; t.unit = n.r[1]; if (!t.pf) t.pf = 1; if (/^New activity$/.test(t.name)) t.name = n.r[0]; },
  insertTask(p, t) {
    let at = App.cur ? p.tasks.findIndex(o => o.id === App.cur) : p.tasks.length - 1;
    let lvl = at >= 0 ? p.tasks[at].lvl : 0;
    if (at >= 0 && App.S.r[at] && App.S.r[at].sum && !App.collapsed.has(p.tasks[at].id)) lvl++;
    else if (at >= 0) at = App.rowsBlock(p, at) - 1;
    t.lvl = lvl; p.tasks.splice(at + 1, 0, t); return t;
  },
  /* New activity: norms library, crew from Resources and the duration worked out as in fixed units per time. */
  newActivity() {
    const p = App.p, S = App.S;
    if (p.locked) return App.toast('The schedule is locked. Unlock it in the toolbar to change it.');
    const NL = App.normLib(), crews = NX.crews(p), cals = NX.cals(p);
    const cur = App.cur && p.tasks.find(t => t.id === App.cur), curI = cur ? p.tasks.indexOf(cur) : -1;
    const leaves = p.tasks.filter((t, i) => !S.r[i].sum);
    const html = `<p class="hint">Pick a norm and enter the quantity to get the man-hours, then choose a crew: the duration is man-hours ÷ (crew size × productive hours per day), as with fixed units per time. Choose Fixed duration to see the crew you would need instead.</p>
      <div class="mpf na">
        <label class="w2">Activity name<input id="na-name" required placeholder="e.g. Pipe erection, area 200"></label>
        <label>Activity code<input id="na-code" placeholder="Automatic"></label>
        <label class="w3">Norm (search the library)<input id="na-norm" list="na-norms" placeholder="Type to search, e.g. pipe erection, weld, cable"><datalist id="na-norms">${NL.map(n => `<option value="${esc(n.label)}">${esc(n.g)}</option>`).join('')}</datalist></label>
        <label>Scope quantity<input id="na-qty" type="number" min="0" step="any"></label>
        <label>Unit<input id="na-unit" list="nx-units" placeholder="m, MT, each…"></label>
        <label>Norm (MH per unit)<input id="na-nv" type="number" min="0" step="any"></label>
        <label>Productivity factor<input id="na-pf" type="number" min="0" step="0.05" value="1" title="1 = norm as is; above 1 = harder conditions"></label>
        <label>Man-hours<input id="na-mh" type="number" min="0" step="any" title="Quantity × norm × factor, or type it if there is no norm"></label>
        <label>Calendar<select id="na-cal">${cals.map(c => `<option value="${esc(c.id)}" ${c.id === (cur && cur.cal || p.defCal) ? 'selected' : ''}>${esc(c.name)} · ${num(NX.calHpd(c), 2)} h/day</option>`).join('')}</select></label>
        <label class="w2">Crew (from Resources)<select id="na-crew"><option value="">Type a crew size</option>${crews.map(c => `<option value="${esc(c.name)}">${esc(c.name)} · ${c.size} ${c.size === 1 ? 'person' : 'people'}${Object.keys(c.crafts).length ? ' (' + esc(Object.entries(c.crafts).map(([k, n]) => n + ' ' + k).join(', ')) + ')' : ''}</option>`).join('')}</select></label>
        <label>Number of crews<input id="na-cq" type="number" min="1" step="1" value="1"></label>
        <label>Crew size (units)<input id="na-cs" type="number" min="0" step="1"></label>
        <label>Duration type<select id="na-dt"><option value="units">Fixed crew: calculate duration</option><option value="dur">Fixed duration: crew needed</option></select></label>
        <label>Duration (days)<input id="na-dur" type="number" min="1" step="1" value="5"></label>
        <label class="w3">Predecessor (finish to start)<select id="na-pred"><option value="">None</option>${leaves.map(t => `<option value="${esc(t.id)}" ${cur && t.id === cur.id && !S.r[curI].sum ? 'selected' : ''}>${esc(((t.code ? t.code + ' ' : '') + t.name).slice(0, 80))}</option>`).join('')}</select></label>
      </div>
      <div class="wbox" id="na-calc" aria-live="polite"></div>
      <datalist id="nx-units">${['m', 'm²', 'm³', 'MT', 't', 'kg', 'each', 'nos', 'set', 'lot', 'inch-dia', 'joint', 'loop', 'sheet', 'doc'].map(u => `<option value="${u}">`).join('')}</datalist>`;
    const dlg = App.dialog('New activity', html, [['Add activity', d => {
      const g = s => d.querySelector(s), name = g('#na-name').value.trim();
      if (!name) { App.toast('Enter the activity name'); g('#na-name').focus(); return false; }
      const code = g('#na-code').value.trim();
      if (code && p.tasks.some(t => t.code === code)) { App.toast(`Code ${code} is already used`); return false; }
      const st = calc(), nm = st.norm;
      let id;
      App.commit(pp => {
        const t = NX.newTask({ name, code, type: 'task', qty: st.q, unit: g('#na-unit').value.trim(), norm: st.nv, pf: st.pf, mh: st.nv > 0 && st.q > 0 ? 0 : st.mh, crew: st.crew, dur: st.dur || 1, cal: g('#na-cal').value === pp.defCal ? '' : g('#na-cal').value });
        if (nm) { t.nlib = nm.id; t.nsrc = 'lib'; } else if (st.nv > 0) t.nsrc = 'own'; else t.nsrc = 'direct';
        if (g('#na-crew').value) { t.crewName = g('#na-crew').value; t.crewQty = st.cq; }
        t.autoDur = st.units;
        App.insertTask(pp, t); NX.fixCodes(pp); id = t.id;
        const pr = g('#na-pred').value; if (pr) pp.links.push({ p: pr, s: t.id, type: 'FS', lag: 0 });
        App.sel = new Set([t.id]); App.cur = t.id;
      });
      setTimeout(() => App.scrollTo(id), 0);
      App.toast(`Added ${name}: ${num(st.mh, 1)} MH, ${st.dur} days`);
    }]]);
    const g = s => dlg.querySelector(s);
    const calc = () => {
      const lab = g('#na-norm').value, norm = NL.find(n => n.label === lab) || null;
      const q = +g('#na-qty').value || 0, nv = +g('#na-nv').value || 0, pf = g('#na-pf').value === '' ? 1 : +g('#na-pf').value || 0;
      let mh = q > 0 && nv > 0 ? q * nv * pf : +g('#na-mh').value || 0;
      const c = crews.find(o => o.name === g('#na-crew').value), cq = Math.max(1, Math.round(+g('#na-cq').value || 1));
      const crew = c ? c.size * cq : Math.max(0, Math.round(+g('#na-cs').value || 0));
      const hpd = NX.calHpd(cals.find(o => o.id === g('#na-cal').value) || cals[0]), units = g('#na-dt').value === 'units';
      const dur = units ? NX.calcDur(mh, crew, hpd) || Math.max(1, +g('#na-dur').value || 1) : Math.max(1, Math.round(+g('#na-dur').value || 1));
      return { norm, q, nv, pf, mh, c, cq, crew, hpd, units, dur, need: mh > 0 ? mh / (dur * hpd) : 0 };
    };
    const show = () => {
      const st = calc();
      g('#na-mh').readOnly = st.q > 0 && st.nv > 0; if (st.q > 0 && st.nv > 0) g('#na-mh').value = Math.round(st.mh * 10) / 10;
      g('#na-cq').disabled = !st.c; g('#na-cs').readOnly = !!st.c; if (st.c) g('#na-cs').value = st.crew;
      g('#na-dur').readOnly = st.units && st.mh > 0 && st.crew > 0; if (st.units && st.mh > 0 && st.crew > 0) g('#na-dur').value = st.dur;
      const mhTxt = st.q > 0 && st.nv > 0 ? `${num(st.q, 2)} ${esc(g('#na-unit').value || 'units')} × ${num(st.nv, 3)} MH × ${st.pf} = <b>${num(st.mh, 1)} MH</b>` : st.mh > 0 ? `<b>${num(st.mh, 1)} MH</b> entered` : 'Enter a quantity and a norm, or the man-hours.';
      const durTxt = st.units ? (st.mh > 0 && st.crew > 0 ? `${num(st.mh, 1)} MH ÷ (${st.crew} people × ${num(st.hpd, 2)} h/day) = <b>${st.dur} working days</b>` : 'Choose a crew (or type a crew size) to calculate the duration.')
        : (st.mh > 0 ? `${num(st.mh, 1)} MH over ${st.dur} days at ${num(st.hpd, 2)} h/day needs <b>${num(st.need, 1)} people</b>${st.crew ? ` (the crew has ${st.crew})` : ''}` : 'Enter the man-hours to see the crew needed.');
      g('#na-calc').innerHTML = mhTxt + '<br>' + durTxt;
    };
    g('#na-norm').addEventListener('input', () => {
      const n = NL.find(o => o.label === g('#na-norm').value); if (!n) return show();
      g('#na-nv').value = n.r[2]; g('#na-unit').value = n.r[1]; if (!g('#na-name').value.trim()) g('#na-name').value = n.r[0]; show();
    });
    for (const s of ['#na-qty', '#na-nv', '#na-pf', '#na-mh', '#na-cq', '#na-cs', '#na-dur', '#na-unit']) g(s).addEventListener('input', show);
    for (const s of ['#na-crew', '#na-cal', '#na-dt']) g(s).addEventListener('change', show);
    show(); setTimeout(() => g('#na-name').focus(), 30);
  },
  setCell(p, t, k, v, quiet) {
    const n = v === '' ? 0 : parseFloat(String(v).replace(/,/g, ''));
    switch (k) {
      case 'code': { if (!v) return; if (p.tasks.some(o => o !== t && o.code === v)) { if (!quiet) App.toast(`Code ${v} is already used`); return; } t.code = v; break; }
      case 'name': t.name = v || t.name; break;
      case 'dur': if (Number.isFinite(n) && n >= 0) { t.dur = Math.round(n); if (NX.autoDur(t, p)) { t.autoDur = false; if (!quiet) App.toast('Duration typed, so it is no longer calculated from man-hours'); } } break;
      case 'start': if (!v) { if (t.cstr === 'SNET') { t.cstr = ''; t.cdate = ''; } } else if (NX.dn(v) != null) { t.cstr = 'SNET'; t.cdate = v.slice(0, 10); } break;
      case 'preds': {
        const byCode = new Map(p.tasks.map(o => [o.code, o]));
        const list = NX.parsePreds(v), bad = list.filter(x => !byCode.has(x.code) || byCode.get(x.code) === t);
        if (bad.length && !quiet) App.toast('Unknown code: ' + bad.map(x => x.code).join(', '));
        p.links = p.links.filter(l => l.s !== t.id);
        for (const x of list) { const a = byCode.get(x.code); if (a && a !== t) p.links.push({ p: a.id, s: t.id, type: x.type, lag: x.lag }); }
        break;
      }
      case 'norm': {
        const nm = App.normLib().find(o => o.label === v || o.r[0].toLowerCase() === String(v).toLowerCase());
        if (nm) { App.applyNorm(t, nm); break; }
        if (Number.isFinite(n) && n >= 0) { t.norm = n; t.nsrc = n ? 'own' : 'direct'; t.nlib = ''; } else if (!quiet) App.toast('No norm called ' + v); break;
      }
      case 'crew': {
        const c = NX.crews(p).find(o => o.name.toLowerCase() === String(v).replace(/\s*\(\d+\)$/, '').trim().toLowerCase());
        if (c) { t.crewName = c.name; t.crewQty = t.crewQty || 1; t.crew = c.size * t.crewQty; break; }
        if (Number.isFinite(n) && n >= 0) { t.crew = n; t.crewName = ''; } else if (!quiet) App.toast('No crew called ' + v + ' on the Resources tab'); break;
      }
      case 'qty': if (Number.isFinite(n) && n >= 0) t[k] = n; break;
      case 'pf': if (Number.isFinite(n) && n >= 0) t.pf = v === '' ? 1 : n; break;
      case 'unit': t.unit = v; break;
      case 'cal': { const cs = NX.cals(p), c = cs.find(o => o.id === v) || cs.find(o => o.name.toLowerCase() === String(v).replace(/\s*\(default\)$/i, '').trim().toLowerCase()); if (c) t.cal = c.id === p.defCal ? '' : c.id; else if (!quiet) App.toast('No calendar called ' + v); break; }
      case 'mh': if (Number.isFinite(n) && n >= 0) { if (t.qty > 0 && t.norm > 0 && t.nsrc !== 'direct') { if (!quiet) App.toast('Man-hours come from quantity × norm × factor. Clear the norm to type man-hours.'); } else t.mh = n; } break;
    }
  },

  /* ---------- actions ---------- */
  rowsBlock(p, i) { let j = i + 1; while (j < p.tasks.length && p.tasks[j].lvl > p.tasks[i].lvl) j++; return j; },
  act(a, el, e) {
    const R = App.root, p = App.p;
    const selIdx = () => p.tasks.map((t, i) => App.sel.has(t.id) ? i : -1).filter(i => i >= 0);
    switch (a) {
      case 'add': case 'addm': {
        if (a === 'add' && e) return App.newActivity();
        App.commit(p => {
          const t = App.insertTask(p, NX.newTask({ type: a === 'addm' ? 'milestone' : 'task', dur: a === 'addm' ? 0 : 5, name: a === 'addm' ? 'New milestone' : 'New activity' }));
          NX.fixCodes(p); App.sel = new Set([t.id]); App.cur = t.id; App.col = 3;
        });
        setTimeout(() => { App.scrollTo(App.cur); App.edit(App.cur, 3); }, 0);
        break;
      }
      case 'indent': case 'outdent': {
        const ix = selIdx(); if (!ix.length) return App.toast('Select one or more rows first');
        App.commit(p => { for (const i of ix) { const t = p.tasks[i]; if (a === 'indent') { const prev = i > 0 ? p.tasks[i - 1].lvl : -1; if (t.lvl <= prev) t.lvl++; } else if (t.lvl > 0) t.lvl--; } });
        break;
      }
      case 'up': case 'down': {
        if (!App.cur) return App.toast('Select a row first');
        App.commit(p => {
          const i = p.tasks.findIndex(t => t.id === App.cur), j = App.rowsBlock(p, i), blk = p.tasks.slice(i, j);
          if (a === 'up') { let k = i - 1; while (k > 0 && p.tasks[k].lvl > blk[0].lvl) k--; if (k < 0) return false; p.tasks.splice(i, blk.length); p.tasks.splice(k, 0, ...blk); }
          else { if (j >= p.tasks.length) return false; const nj = App.rowsBlock(p, j); p.tasks.splice(i, blk.length); p.tasks.splice(nj - blk.length, 0, ...blk); }
        });
        break;
      }
      case 'del': {
        const ix = selIdx(); if (!ix.length) return App.toast('Select one or more rows first');
        const gone = new Set(); for (const i of ix) for (let j = i; j < App.rowsBlock(p, i); j++) gone.add(p.tasks[j].id);
        App.commit(p => { p.tasks = p.tasks.filter(t => !gone.has(t.id)); p.links = p.links.filter(l => !gone.has(l.p) && !gone.has(l.s)); });
        App.sel.clear(); App.cur = null; App.toast(`Deleted ${gone.size} row${gone.size > 1 ? 's' : ''}. Undo with Ctrl+Z.`); App.renderDetail();
        break;
      }
      case 'link': {
        const ix = selIdx().filter(i => !App.S.r[i].sum);
        if (ix.length < 2) return App.toast('Select two or more activities (Ctrl or Shift + click), then Link');
        const type = $('#nx-lt', R).value, lag = Math.round(+$('#nx-lag', R).value || 0);
        App.commit(p => { for (let k = 1; k < ix.length; k++) { const a1 = p.tasks[ix[k - 1]].id, b1 = p.tasks[ix[k]].id; p.links = p.links.filter(l => !(l.p === a1 && l.s === b1)); p.links.push({ p: a1, s: b1, type, lag }); } });
        break;
      }
      case 'unlink': {
        if (App.sel.size < 1) return App.toast('Select activities first');
        App.commit(p => { const n0 = p.links.length; p.links = p.links.filter(l => !(App.sel.has(l.p) && App.sel.has(l.s)) && !(App.sel.size === 1 && (App.sel.has(l.p) || App.sel.has(l.s)))); if (p.links.length === n0) { App.toast('No links between the selected activities'); return false; } });
        break;
      }
      case 'undo': App.doUndo(false); break;
      case 'redo': App.doUndo(true); break;
      case 'baseline': {
        const S = App.S, had = !!p.baseline;
        App.dialog(had ? 'Baseline' : 'Set baseline', `<p>${had ? `A baseline was set on ${esc(D(p.baselineAt || p.status))}. ` : ''}The baseline keeps today's planned dates for every activity, so the Gantt shows slippage and the S-curve has a fixed plan to measure against.</p>`,
          [[had ? 'Replace baseline' : 'Set baseline', () => { App.commit(p => { const B = {}; p.tasks.forEach((t, i) => { if (!S.r[i].sum) B[t.id] = { s: NX.ds(S.es(i)), f: NX.ds(S.ef(i)), d: S.r[i].dur }; }); p.baseline = B; p.baselineAt = p.status; }, 'settings'); App.toast('Baseline set'); }],
          ...(had ? [['Clear baseline', () => { App.commit(p => { p.baseline = null; }, 'settings'); }]] : [])]);
        break;
      }
      case 'lock': App.commit(p => { p.locked = !p.locked; }, 'settings'); break;
      case 'theme': { const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); const nx = cur === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = nx; LS.set('nx.theme', nx); App.paintTheme(); App.render(); break; }
      case 'insp': App.insp = !App.insp; LS.set('nx.insp', App.insp); App.renderDetail(); break;
      case 'projects':  App.projects(); break;
      case 'import': $('#nx-file', R).click(); break;
      case 'x-csv': { const t = NX.toCSV(NX.scheduleRows(App.S)); saveFile(App.fname('csv'), t, t); } break;
      case 'x-xml': { const t = NX.toMSPXML(App.S); saveFile(App.fname('xml'), t, t); } break;
      case 'x-json': { const t = JSON.stringify(p, null, 1); saveFile(App.fname('json'), t, t); } break;
      case 'x-tplc': { const t = NX.toCSV(NX.templateRows()); saveFile('nexus-import-template.csv', t, t); } break;
      case 'x-xlsx': case 'x-tpl': App.toast('Building the workbook…');
        loadXLSX().then(X => saveFile(a === 'x-tpl' ? 'nexus-import-template.xlsx' : App.fname('xlsx'), new Uint8Array(a === 'x-tpl' ? NX.templateXLSX(X) : NX.toXLSX(App.S, X)))).catch(err => App.toast(err.message));
        break;
      case 'example':  App.open(App.makeExample()); App.tab = 'schedule'; App.render(); break;
      case 'blank': { App.newBlank(); break; }
      case 'iox': {
        const d = App.dialog('Import and export', `<p class="hint">Import opens a file as a new project: Primavera P6 .xer, MS Project XML, Excel (.xlsx), CSV or a Nexus .json backup. Exports are of the project open now: ${esc(App.p.name)}.</p>
          <div class="pc" style="margin:6px 0 12px"><button class="btn pri" data-act="import">Import a file…</button></div>
          <div class="xg">
            <button class="xb" data-act="x-xlsx"><b>Excel report (.xlsx)</b><span>Dashboard, schedule, text Gantt, critical path, man-hours, S-curve, resources</span></button>
            <button class="xb" data-act="x-csv"><b>Schedule as CSV</b><span>Opens in any spreadsheet app</span></button>
            <button class="xb" data-act="x-xml"><b>MS Project XML</b><span>For MS Project, ProjectLibre or Primavera</span></button>
            <button class="xb" data-act="x-json"><b>Project backup (.json)</b><span>Keep a copy or move it to another device</span></button>
            <button class="xb" data-act="x-tpl"><b>Blank import template (.xlsx)</b><span>Fill in your WBS and import it back</span></button>
            <button class="xb" data-act="x-tplc"><b>Blank import template (.csv)</b><span>Same headings as plain text</span></button>
          </div>`, []);
        d.querySelector('.dlg-b').addEventListener('click', e2 => { if (e2.target.closest('[data-act]')) setTimeout(() => d.open && d.close(), 0); });
        break;
      }
      case 'goto': { const id = el.dataset.id; App.openInsp(); App.tab = 'schedule'; App.critOnly = false; App.q = ''; App.render(); App.select(id); App.scrollTo(id); break; }
      case 'apply-norm': App.applyNormTab(el.dataset.n); break;
    }
  },
  fname(ext) { return (App.p.name || 'schedule').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) + '.' + ext; },
  newBlank() {
    const p = NX.newProject(App.uniqName('New project'));
    p.tasks.push(NX.newTask({ name: 'Project start', type: 'milestone', dur: 0 }));
    NX.fixCodes(p); Store.put(p); App.open(p); App.tab = 'schedule'; App.render(); App.toast('New project created. Add activities with + Activity, or paste rows from Excel.');
  },
  projects() {
    const idx = Store.index();
    const html = `<div class="plist">${idx.length ? idx.map(x => `<div class="pi"><div><b>${esc(x.name)}</b><span>${x.n} rows · edited ${esc(new Date(x.updated).toLocaleDateString())}${x.id === App.p.id ? ' · open now' : ''}</span></div><div class="pa"><button type="button" class="btn" data-po="${esc(x.id)}">Open</button><button type="button" class="btn" data-pd="${esc(x.id)}">Duplicate</button><button type="button" class="btn danger" data-px="${esc(x.id)}">Delete</button></div></div>`).join('') : '<p>No projects yet.</p>'}</div>`;
    const d = App.dialog('Projects', html, [['New blank project', () => { App.newBlank(); }], ['Open the example', () => { App.act('example'); }]]);
    d.querySelector('.plist').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.po) { const p = Store.load(b.dataset.po); if (p) { App.open(p); d.close(); } }
      if (b.dataset.pd) { const p = Store.load(b.dataset.pd); if (p) { p.id = NX.uid(); p.name = App.uniqName(p.name + ' (copy)', p.id); p.no = ''; p.example = false; Store.put(p); d.close(); App.open(p); App.toast('Duplicated'); } }
      if (b.dataset.px) { if (b.dataset.sure) { Store.remove(b.dataset.px); if (b.dataset.px === App.p.id) { const nx = Store.index()[0]; App.open(nx ? Store.load(nx.id) : App.makeExample()); } d.close(); App.projects(); Files.gc(); } else { b.dataset.sure = 1; b.textContent = 'Confirm delete'; } }
    });
  },
  async importFile(f) {
    try {
      const name = f.name.replace(/\.[^.]+$/, ''), ext = (f.name.split('.').pop() || '').toLowerCase();
      let p;
      if (ext === 'xlsx' || ext === 'xls') { const X = await loadXLSX(); const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: false }); const ws = wb.Sheets[wb.SheetNames.find(n => /sched/i.test(n)) || wb.SheetNames[0]]; p = NX.fromTable(X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' }), name); }
      else {
        const text = await f.text();
        if (ext === 'xer' || text.startsWith('ERMHDR')) p = NX.fromXER(text);
        else if (ext === 'xml' || text.trimStart().startsWith('<')) p = NX.fromMSPXML(text);
        else if (ext === 'json') { p = JSON.parse(text); if (!p || !Array.isArray(p.tasks)) throw new Error('This JSON file is not a Nexus backup.'); p.id = NX.uid(); p.no = ''; p.example = false; }
        else p = NX.fromTable(NX.csvParse(text), name);
      }
      if (!p.tasks.length) throw new Error('No activities were found in that file.');
      const taken = n => App.nameTaken(n) || App.reqs().some(r => r.status === 'pending' && r.type === 'create' && r.name.toLowerCase() === n.toLowerCase());
      let nm = String(p.name || 'Imported project').trim(); for (let i = 2; taken(nm); i++) nm = `${String(p.name || 'Imported project').trim().replace(/ \(\d+\)$/, '')} (${i})`;
      const pm0 = App.pmOf(p);
      App.dialog('Send the imported project for approval', `<p>Read ${p.tasks.length} activities and ${p.links.length} links from ${esc(f.name)}. New projects are created once the Project Manager approves.</p>
        <div class="mpf uform"><label class="w2">Project name <input id="im-n" value="${esc(nm)}"></label><label>Project Manager (approver) <input id="im-pm" value="${esc(pm0.name)}"></label><label>Project Manager email <input id="im-pme" type="email" value="${esc(pm0.email)}"></label></div>`,
      [['Send for approval', d => {
        const v = id => d.querySelector(id).value.trim(), name = v('#im-n').replace(/\s+/g, ' ');
        if (!name || taken(name)) { App.toast(name ? `A project called ${name} already exists or is waiting for approval` : 'Enter the project name'); return false; }
        if (!v('#im-pm')) { App.toast('Enter the Project Manager'); return false; }
        if (!NX.EMAIL_RE.test(v('#im-pme'))) { App.toast("Enter the Project Manager's email"); return false; }
        if (App.selfPM(v('#im-pme'))) { App.toast('The Project Manager email cannot be your own'); return false; }
        p.no = ''; p.example = false;
        const r = App.reqAdd({ type: 'create', no: '', name, pm: { name: v('#im-pm'), email: v('#im-pme') }, data: { project: p, file: f.name } });
        setTimeout(() => { App.tab = 'settings'; App.render(); App.toast(`${r.id} sent to ${r.pm.name} for approval`); }, 0);
      }]]);
    } catch (err) { App.dialog('Import failed', `<p>${esc(err.message || err)}</p><p>Nexus reads Primavera P6 .xer, MS Project XML, Excel (.xlsx), CSV and Nexus .json backups. Native .mpp files must first be saved as XML from MS Project or ProjectLibre.</p>`); }
  },

  /* ---------- render ---------- */
  render() {
    const R = App.root, p = App.p;
    $$('[data-tab]', R).forEach(b => b.setAttribute('aria-selected', b.dataset.tab === App.tab));
    $$('.pane', R).forEach(s => s.hidden = s.dataset.pane !== App.tab);
    $('.projbar', R).hidden = App.tab === 'settings' || App.tab === 'manual';
    { const idx = App.vis(), list = idx.some(x => x.id === p.id) ? idx : [{ id: p.id, name: p.name, n: p.tasks.length }, ...idx];
      $('#nx-psel', R).innerHTML = list.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${x.no ? esc(x.no) + ' - ' : ''}${esc(x.name)}</option>`).join('') + (p.example ? '' : '<option value="__ex">Open the example project</option>');
      $('#nx-pbt', R).textContent = { settings: 'Create a new project or change this one', calendars: 'Calendars for this project', manpower: 'Labour and equipment for this project', schedule: 'Activities, logic and Gantt chart', progress: 'Record progress for this project', checks: 'Quality checks on this schedule', dash: 'Progress and performance of this project', norms: 'Apply man-hour norms to this project', dci: 'Drawings and documents for this project', mci: 'Materials, purchase orders and deliveries for this project', po: 'Purchase orders, vendors and expediting for this project', mid: 'Tag received material and issue it to site by drawing', org: 'Who is who on this project, from the top down', appr: 'Who approves what on this project, level by level' }[App.tab] || ''; }
    const bn = $('#nx-banner', R);
    bn.hidden = !p.example || App.tab !== 'schedule';
    bn.innerHTML = p.example ? `<b>This is an example project</b> with made-up data, so you can see how Nexus works. <button class="btn" data-act="blank">Start my own project</button> <button class="btn" data-act="import">Import a file</button>` : '';
    App.status();
    ({ schedule: App.renderSchedule, progress: App.renderProgress, manpower: App.renderManpower, calendars: App.renderCalendars, dash: App.renderDash, checks: App.renderChecks, norms: App.renderNorms, dci: App.renderDci, mci: App.renderMci, po: App.renderPo, mid: App.renderMid, org: App.renderOrg, appr: App.renderAppr, settings: App.renderSettings, manual: App.renderManual })[App.tab]();
  },

  renderSchedule() {
    App.closePick();
    const R = App.root, { p, S } = App;
    $('#nx-status', R).value = p.status || ''; $$('.fc-sel', R).forEach(o => { o.value = p.fcMode === 'rate' ? 'rate' : 'plan'; });
    $('#nx-lockmsg', R).hidden = !p.locked;
    $('#nx-lockb', R).textContent = p.locked ? 'Unlock' : 'Lock';
    $$('[data-zoom]', R).forEach(b => b.setAttribute('aria-pressed', b.dataset.zoom === App.zoom));
    $('#nx-crit', R).checked = App.critOnly; $('#nx-est', R).checked = App.est;
    const vis = App.visible(), cols = App.cols();
    const head = `<colgroup>${cols.map(c => `<col style="width:${c.w}px">`).join('')}</colgroup><thead><tr>${cols.map(c => `<th class="${c.cls || ''}" title="${c.k === 'dur' ? 'Working days; * = from crew and man-hours' : c.k === 'tf' ? 'Total float, working days' : ''}">${c.h}</th>`).join('')}</tr></thead>`;
    const body = vis.map(i => {
      const t = p.tasks[i], x = S.r[i];
      const cls = [x.sum ? 'sum' : '', x.crit ? 'crit' : '', x.done ? 'done' : '', t.type === 'milestone' && !x.sum ? 'mile' : '', 'l' + Math.min(t.lvl, 6)].join(' ');
      return `<tr data-id="${esc(t.id)}" class="${cls}">${cols.map(c => {
        const ci = COLS.indexOf(c); let v = esc(App.cellText(i, c));
        if (c.k === 'name') v = `<span class="ind" style="width:${t.lvl * 14}px"></span>${x.sum ? `<span class="tw">${App.collapsed.has(t.id) ? '▸' : '▾'}</span>` : t.type === 'milestone' ? '<span class="dm">◆</span>' : ''}${v}`;
        if (c.k === 'tf' && x.tf < 0 && !x.done) v = `<b class="neg">${v}</b>`;
        if (c.ed === 'pick' && !x.sum && t.type !== 'milestone') v = `<span class="ddv">${v || `<i>${c.k === 'norm' ? 'Choose norm' : 'Choose crew'}</i>`}</span><button type="button" class="ddb" data-pick="${c.k}" tabindex="-1" aria-label="${c.k === 'norm' ? 'Choose a norm' : 'Choose a crew'}">▾</button>`;
        return `<td data-c="${ci}" class="${c.cls || ''}${c.ed && !(c.leaf && x.sum) ? ' e' : ''}">${v}</td>`;
      }).join('')}</tr>`;
    }).join('');
    $('#nx-grid', R).innerHTML = head + `<tbody>${body || `<tr><td colspan="${cols.length}" class="empty">${p.tasks.length ? 'No activities match the filter.' : 'No activities yet. Click + Activity or paste rows from Excel.'}</td></tr>`}</tbody>`;
    App.drawGantt(vis);
    App.paintSel(); App.renderDetail();
  },

  drawGantt(vis) {
    const R = App.root, { p, S } = App, cal = S.cal;
    const ppd = ZOOM[App.zoom];
    let d0 = S.startDate, d1 = S.finishDate;
    const dl = NX.dn(p.deadline); if (dl != null) d1 = Math.max(d1, dl);
    const st = NX.dn(p.status); if (st != null) { d0 = Math.min(d0, st); d1 = Math.max(d1, st); }
    if (p.baseline) for (const k in p.baseline) { const b = p.baseline[k]; d0 = Math.min(d0, NX.dn(b.s)); d1 = Math.max(d1, NX.dn(b.f)); }
    d0 -= App.zoom === 'month' ? 31 : 7; while (NX.dow(d0) !== 1) d0--;
    d1 += App.zoom === 'month' ? 90 : App.zoom === 'week' ? 35 : 14;
    const W = Math.max(400, (d1 - d0) * ppd), H = Math.max(vis.length, 1) * ROW;
    const X = d => (d - d0) * ppd;
    // header: two tiers
    let top = '', bot = '';
    const M = NX.MON;
    if (App.zoom === 'month') {
      for (let y = new Date(d0 * NX.DAY).getUTCFullYear(); ; y++) { const a = Math.max(d0, Math.floor(Date.UTC(y, 0, 1) / NX.DAY)), b = Math.min(d1, Math.floor(Date.UTC(y + 1, 0, 1) / NX.DAY)); if (a >= d1) break; top += `<div class="t1" style="left:${X(a)}px;width:${X(b) - X(a)}px">${y}</div>`; }
      for (let d = d0; d < d1;) { const dt = new Date(d * NX.DAY), y = dt.getUTCFullYear(), m = dt.getUTCMonth(); const nx = Math.floor(Date.UTC(y, m + 1, 1) / NX.DAY); bot += `<div class="t2" style="left:${X(d)}px;width:${X(Math.min(nx, d1)) - X(d)}px">${M[m][0]}</div>`; d = nx; }
    } else {
      for (let d = d0; d < d1;) { const dt = new Date(d * NX.DAY), y = dt.getUTCFullYear(), m = dt.getUTCMonth(); const nx = Math.floor(Date.UTC(y, m + 1, 1) / NX.DAY); const w = X(Math.min(nx, d1)) - X(d); top += `<div class="t1" style="left:${X(d)}px;width:${w}px">${w > 50 ? M[m] + ' ' + y : w > 22 ? M[m] : ''}</div>`; d = nx; }
      if (App.zoom === 'week') for (let d = d0; d < d1; d += 7) bot += `<div class="t2" style="left:${X(d)}px;width:${7 * ppd}px">${new Date(d * NX.DAY).getUTCDate()}</div>`;
      else for (let d = d0; d < d1; d++) bot += `<div class="t2${cal.isWork(d) ? '' : ' nw'}" style="left:${X(d)}px;width:${ppd}px">${new Date(d * NX.DAY).getUTCDate()}</div>`;
    }
    const gh = $('#nx-gh', R); gh.style.width = W + 'px'; gh.innerHTML = `<div class="tr1">${top}</div><div class="tr2">${bot}</div>`;
    const svg = $('#nx-gs', R); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.style.width = W + 'px'; svg.style.height = H + 'px';
    const rowOf = new Map(vis.map((i, k) => [i, k]));
    let g = '';
    // non-working shading (day view), month lines
    if (App.zoom === 'day') { for (let d = d0; d < d1; d++) if (!cal.isWork(d)) g += `<rect x="${X(d)}" y="0" width="${ppd}" height="${H}" class="nw"/>`; }
    else if (App.zoom === 'week') { for (let d = d0; d < d1; d += 7) g += `<line x1="${X(d)}" x2="${X(d)}" y1="0" y2="${H}" class="vl"/>`; }
    vis.forEach((i, k) => { g += `<rect class="row-bg" data-id="${esc(p.tasks[i].id)}" x="0" y="${k * ROW}" width="${W}" height="${ROW}"/>`; });
    // baseline
    const B = p.baseline;
    vis.forEach((i, k) => {
      const t = p.tasks[i], x = S.r[i], y = k * ROW;
      if (B && B[t.id]) { const bs = NX.dn(B[t.id].s), bf = NX.dn(B[t.id].f); g += `<rect class="bl" x="${X(bs)}" y="${y + ROW - 8}" width="${Math.max(2, X(bf + 1) - X(bs))}" height="4"/>`; }
      const a = S.es(i), b = S.ef(i);
      const xa = X(a), xb = X(b + (x.dur || x.sum ? 1 : 0));
      if (x.sum) g += `<path class="sumb" data-id="${esc(t.id)}" d="M${xa} ${y + 8}H${xb}V${y + 17}L${xb - 5} ${y + 13}H${xa + 5}L${xa} ${y + 17}Z"/>`;
      else if (t.type === 'milestone' || !x.dur) g += `<path class="ms${x.crit ? ' c' : ''}${x.done ? ' d' : ''}" data-id="${esc(t.id)}" d="M${xa} ${y + 6}l7 8-7 8-7-8z"/>`;
      else {
        const w = Math.max(3, xb - xa);
        g += `<rect class="bar${x.crit ? ' c' : ''}${x.done ? ' d' : ''}" data-id="${esc(t.id)}" x="${xa}" y="${y + 6}" width="${w}" height="${ROW - 14}" rx="2"/>`;
        if (x.pct > 0 && !x.done) g += `<rect class="pg" x="${xa}" y="${y + 6}" width="${w * x.pct}" height="${ROW - 14}" rx="2" pointer-events="none"/>`;
      }
      const lx = (t.type === 'milestone' && !x.sum ? xa + 10 : xb + 6);
      g += `<text x="${lx}" y="${y + 18}" class="gl">${esc(App.zoom === 'month' ? t.code : t.name)}</text>`;
    });
    // links
    let lk = '';
    for (const l of S.links) {
      const ka = rowOf.get(l.a), kb = rowOf.get(l.b); if (ka == null || kb == null) continue;
      const xa1 = X(S.es(l.a)), xa2 = X(S.ef(l.a) + (S.r[l.a].dur ? 1 : 0)), xb1 = X(S.es(l.b)), xb2 = X(S.ef(l.b) + (S.r[l.b].dur ? 1 : 0));
      const fromX = l.type === 'SS' || l.type === 'SF' ? xa1 : xa2, toX = l.type === 'FF' || l.type === 'SF' ? xb2 : xb1;
      const y1 = ka * ROW + ROW / 2, y2 = kb * ROW + ROW / 2, dn = y2 > y1 ? 1 : -1;
      const into = l.type === 'FF' || l.type === 'SF' ? -1 : 1;
      let d;
      if (into > 0 && toX - fromX >= 10) d = `M${fromX} ${y1}H${toX - 4}V${y2 - dn * 7}`;
      else if (into < 0 && fromX - toX >= 10) d = `M${fromX} ${y1}H${toX + 4}V${y2 - dn * 7}`;
      else { const ox = fromX + (l.type === 'SS' || l.type === 'SF' ? -6 : 6), mid = y2 - dn * ROW / 2; d = `M${fromX} ${y1}H${ox}V${mid}H${toX - into * 10}V${y2}H${toX - into * 2}`; }
      const c = S.r[l.a].crit && S.r[l.b].crit ? ' c' : '';
      lk += `<path class="lk${c}" d="${d}"/>`;
      if (d.endsWith(`V${y2 - dn * 7}`)) lk += `<path class="ah${c}" d="M${toX - into * 4 - 4} ${y2 - dn * 7}l4 ${dn * 6}l4 ${-dn * 6}z"/>`;
      else lk += `<path class="ah${c}" d="M${toX} ${y2}l${-into * 6} -4v8z"/>`;
    }
    let lines = '';
    if (st != null) lines += `<line class="stl" x1="${X(st + 1)}" x2="${X(st + 1)}" y1="0" y2="${H}"/>`;
    if (dl != null) lines += `<line class="dll" x1="${X(dl + 1)}" x2="${X(dl + 1)}" y1="0" y2="${H}"/>`;
    svg.innerHTML = `<g>${g}</g><g>${lk}</g><g>${lines}</g>`;
    $('#nx-ganttp', R).dataset.d0 = d0;
  },

  renderDetail() {
    const el = $('#nx-detail', App.root); if (!el) return;
    const { p, S } = App;
    const pane = $('[data-pane=schedule]', App.root);
    pane.classList.toggle('noinsp', !App.insp);
    const tb = $('[data-act=insp]', App.root); if (tb) tb.classList.toggle('on', !!App.insp);
    if (!App.insp) { el.innerHTML = ''; return; }
    const fk = App._ifk && Date.now() - App._ifk.t < 3000 && App._ifk.id === App.cur ? App._ifk : null;
    const i = p.tasks.findIndex(t => t.id === App.cur);
    const head = (a, b) => `<div class="ih"><div><span class="eyebrow">${a}</span>${b ? `<h3>${b}</h3>` : ''}</div><button class="btn ic sm" data-act="insp" title="Hide the details panel" aria-label="Hide the details panel">×</button></div>`;
    if (i < 0) {
      el.innerHTML = head('Details', 'No activity selected') + `<div class="isec"><p class="hint">Click a row in the grid or a bar in the Gantt chart to see and edit its details here: name, quantity and man-hours, crew, dates, constraints, progress and links.</p>
        <p class="kv2"><span>Activities</span><b>${S.r.filter(x => !x.sum).length}</b></p><p class="kv2"><span>Total man-hours</span><b>${num(S.totMH)}</b></p><p class="kv2"><span>Progress</span><b>${pct(S.overall)}</b></p><p class="kv2"><span>Finish</span><b>${esc(D(S.finishDate))}</b></p></div>`;
      return;
    }
    const many = p.tasks.map((o, j) => App.sel.has(o.id) && !S.r[j].sum && o.type !== 'milestone' ? j : -1).filter(j => j >= 0);
    if (App.sel.size > 1) {
      const mh = many.reduce((a, j) => a + S.r[j].mh, 0), em = many.reduce((a, j) => a + S.r[j].emh, 0);
      el.innerHTML = head('Details', `${App.sel.size} rows selected`) + `<div class="isec">
        <p class="kv2"><span>Activities</span><b>${many.length}</b></p><p class="kv2"><span>Man-hours</span><b>${num(mh, 1)}</b></p><p class="kv2"><span>Complete</span><b>${pct(mh ? em / mh : 0)}</b></p>
        <div class="f2"><label class="f">Date<input id="ib-d" type="date" value="${esc(p.status || NX.today())}"></label><label class="f">Set % complete for all<input id="ib-p" type="number" min="0" max="100" step="5"></label></div>
        <button class="btn sm pri" id="ib-go"${many.length ? '' : ' disabled'}>Apply</button></div>`;
      $('#ib-go', el).onclick = () => {
        const d = $('#ib-d', el).value, v = $('#ib-p', el).value;
        if (!d) return App.toast('Pick a date'); if (v === '' || +v < 0 || +v > 100) return App.toast('Enter a percentage from 0 to 100');
        const ids = many.map(j => p.tasks[j].id);
        App.commit(pp => { for (const id of ids) App.setPct(pp.tasks.find(o => o.id === id), +v / 100, d); if (NX.dn(d) > NX.dn(pp.status)) pp.status = d; }, 'progress');
        App.toast(`Set ${many.length} activit${many.length > 1 ? 'ies' : 'y'} to ${+v}%`);
      };
      return;
    }
    const t = p.tasks[i], x = S.r[i], leaf = !x.sum, ms = t.type === 'milestone';
    const nlab = n => `${n.r[0]} · ${n.r[2]} MH/${n.r[1]}`;
    const lib = []; (window.NX_NORMS || []).forEach((g, gi) => g.r.forEach((r, ri) => lib.push({ id: gi + '-' + ri, g: g.t || g.s, path: g.s && g.t ? `${g.s} › ${g.t}` : g.t || g.s, r })));
    const own = (p.norms || []).map((r, k) => ({ id: 'c' + k, g: 'This project', path: 'This project › My norms', r: [r.a, r.u, r.v] }));
    const allN = [...own, ...lib];
    const mode = t.nsrc || (+t.norm > 0 ? (t.nlib ? 'lib' : 'own') : 'direct');
    const calc = NX.calOf(p, t), hpd = NX.calHpd(calc);
    const crewN = NX.taskCrew(p, t), crews = NX.crews(p), auto = NX.autoDur(t, p);
    const totMH = S.totMH || 0, pf = t.pf === '' || t.pf == null ? 1 : +t.pf;
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(v) === String(cur ?? '') ? 'selected' : ''}>${esc(l)}</option>`;
    const cstrs = [['', 'None'], ['SNLT', 'Start on or before'], ['FNET', 'Finish on or after'], ['FNLT', 'Finish on or before'], ['MSO', 'Must start on'], ['MFO', 'Must finish on']];
    const preds = p.links.filter(l => l.s === t.id), succs = p.links.filter(l => l.p === t.id);
    const anc = new Set(); { let lv = t.lvl; for (let j = i - 1; j >= 0 && lv > 0; j--) if (p.tasks[j].lvl < lv) { anc.add(p.tasks[j].id); lv = p.tasks[j].lvl; } }
    const others = p.tasks.map((o, j) => [o, j]).filter(([o, j]) => o.id !== t.id && !S.r[j].sum && !anc.has(o.id));
    const linkRow = l => `<div class="lrow" data-l="${p.links.indexOf(l)}"><select data-lk="p" aria-label="Predecessor">${others.map(([o, j]) => opt(o.id, `${j + 1}. ${(o.code ? o.code + ' ' : '') + o.name}`.slice(0, 60), l.p)).join('')}</select>
      <select data-lk="type" aria-label="Link type">${['FS', 'SS', 'FF', 'SF'].map(k => opt(k, k, l.type || 'FS')).join('')}</select><input data-lk="lag" type="number" step="1" value="${esc(l.lag || 0)}" aria-label="Lag in working days" title="Lag (working days, negative = lead)"><button type="button" class="btn ic sm danger" data-lk="rm" title="Remove link" aria-label="Remove link">×</button></div>`;
    const bl = p.baseline && p.baseline[t.id];
    const todate = (t.rec || []).reduce((s, r) => s + (+r.v || 0), 0), q = +t.qty || 0;
    const plan = leaf && S.statusIdx != null ? (x.ef <= x.es ? (S.statusIdx >= x.es ? 1 : 0) : Math.max(0, Math.min(1, (S.statusIdx - x.es + 1) / (x.ef - x.es)))) : 0;
    const pst = x.done ? ['Finished', 'ok'] : x.pct <= 0 ? (plan > 0 ? ['Should have started', 'bad'] : ['Not started', '']) : x.pct + 0.05 < plan ? ['Behind plan', 'bad'] : x.pct > plan + 0.05 ? ['Ahead of plan', 'ok'] : ['On plan', 'ok'];
    const curN = mode === 'lib' ? allN.find(n => n.id === t.nlib) : null;
    const unit = t.unit || (curN && curN.r[1]) || 'unit';
    const nkids = leaf ? 0 : (() => { let c = 0; for (let j = i + 1; j < p.tasks.length && p.tasks[j].lvl > t.lvl; j++) if (!S.r[j].sum) c++; return c; })();
    const prate = q > 0 && x.dur ? q / x.dur : 0, arate = x.fcRate ? x.fcRate * (q > 0 ? q : 100) : 0, u = q > 0 ? esc(t.unit || '') : '%';
    const fcLine = leaf && !ms && x.started && !x.done ? `<div class="wbox">Forecast finish <b>${esc(D(S.ef(i)))}</b> · ${x.fcRem ?? '?'} working days left at the ${p.fcMode === 'rate' && x.fcRate ? 'actual' : 'planned'} rate${arate ? ` · actual <b>${num(arate, 2)}</b> ${u}/day` : ''}${prate || (p.fcMode === 'rate' && x.dur) ? ` · planned ${num(q > 0 ? prate : 100 / x.dur, 2)} ${u}/day` : ''}</div>` : '';
    const statusBox = fcLine + `<div class="wbox">Planned by status date: <b>${pct(plan)}</b> · Status: <b class="pst ${pst[1]}">${pst[0]}</b>${x.mh ? ` · Earned <b>${num(x.emh, 0)}</b> MH` : ''}</div>`;
    const effort = !leaf ? `<div class="wbox">Rolled up from ${nkids} activities: <b>${num(x.mh, 0)}</b> man-hours (<b>${(x.weight * 100).toFixed(2)}%</b> of the project), <b>${x.dur}</b> working days, <b>${pct(x.pct)}</b> complete.</div>`
      : ms ? '' : `<fieldset class="isec"><legend>Quantity &amp; man-hours</legend>
      <div class="f2"><label class="f">Unit of measure<input data-k="unit" value="${esc(t.unit || '')}" placeholder="m, m³, MT, each…" list="nx-units"></label>
      <label class="f">Scope quantity<input data-k="qty" type="number" min="0" step="any" value="${esc(t.qty || '')}"></label></div>
      <span class="fl">Man-hours from</span>
      <div class="pills" role="radiogroup" aria-label="Man-hours from">${[['direct', 'Entered directly'], ['lib', 'Library norm'], ['own', 'Own norm']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${mode === k}" class="pill${mode === k ? ' on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div>
      ${mode === 'lib' ? `<label class="f">Library norm (type to search ${allN.length} norms)<input data-k="nsearch" type="search" list="nx-nl" value="${curN ? esc(nlab(curN)) : ''}" placeholder="e.g. butt weld, cable, concrete" autocomplete="off"></label>
        <datalist id="nx-nl">${allN.map(n => `<option value="${esc(nlab(n))}">${esc(n.path)}</option>`).join('')}</datalist>
        ${curN ? `<p class="hint" style="margin:0">${esc(curN.path)}</p>` : ''}` : ''}
      ${mode === 'own' ? `<div class="f2" style="align-items:end"><label class="f">Own norm (MH per ${esc(unit)})<input data-k="norm" type="number" min="0" step="any" value="${esc(t.norm || '')}"></label><button type="button" class="btn" data-act="savenorm" title="Add this rate to the project's norms on the Norms tab"${+t.norm > 0 ? '' : ' disabled'}>Save to library</button></div>` : ''}
      ${mode !== 'direct' ? `<label class="f">Activity productivity factor<input data-k="pf" type="number" min="0.1" max="5" step="0.05" value="${esc(pf)}"></label>
        <div class="wbox">${num(q, 2)} ${esc(unit)} × ${+t.norm > 0 ? num(t.norm, 3) : '?'} MH/${esc(unit)}${pf !== 1 ? ` × ${pf} factor` : ''} = <b>${num(x.mh, 1)} MH</b></div>` : ''}
      <div class="f2"><label class="f">Man-hours<input data-k="mh" type="number" min="0" step="any" value="${esc(x.mh ? Math.round(x.mh * 10) / 10 : '')}"${mode !== 'direct' ? ' title="Typing here switches to Entered directly"' : ''}></label>
        <label class="f">Crew size<input data-k="crew" type="number" min="0" step="1" value="${esc(crewN || '')}"${t.crewName ? ` title="${esc(t.crewName)} from Resources; typing a size replaces it"` : ''}></label></div>
      <div class="wbox">Weightage: <b>${(x.weight * 100).toFixed(2)}%</b> of the project (${num(x.mh, 1)} of ${num(totMH)} MH)</div>
      <label class="chk"><input type="checkbox" data-k="effort"${auto ? ' checked' : ''}> Calculate duration from man-hours</label>
      ${auto ? `<div class="wbox">${num(x.mh, 1)} MH ÷ (${crewN} crew × ${num(hpd, 2)} h/day) = <b>${x.dur} working days</b></div>` : ''}
    </fieldset>`;
    const progress = !leaf ? '' : `<fieldset class="isec iprog"><legend>Progress</legend>
      <div class="pbar big"><i style="width:${Math.round(x.pct * 100)}%"></i></div>
      <div class="wbox">${q > 0 && !ms ? `<b>${num(todate, 2)}</b> of ${num(q, 2)} ${esc(t.unit || '')} done · ` : ''}<b>${pct(x.pct)}</b> complete${x.as ? ` · Started <b>${esc(D(x.as))}</b>` : ''}${x.af ? ` · Finished <b>${esc(D(x.af))}</b>` : ''}</div>
      ${statusBox}
      <button type="button" class="btn pri" data-act="go-progress">Update progress</button>
    </fieldset>`;
    el.innerHTML = head(`Row ${i + 1} · WBS ${esc(S.st.wbs[i])}${!leaf ? ' · Summary' : ms ? ' · Milestone' : ''}`, '') + `
    <div class="isec">
      <label class="f">Name<input data-k="name" value="${esc(t.name)}"></label>
      ${leaf ? `<div class="f3 fid"><label class="f">Code<input data-k="code" value="${esc(t.code)}"></label>
        <label class="f">Type<select data-k="type">${opt('task', 'Activity', t.type || 'task')}${opt('milestone', 'Milestone', t.type)}</select></label>
        <label class="f">Calendar<select data-k="cal">${p.cals.map(c => opt(c.id === p.defCal ? '' : c.id, c.name + ' · ' + num(NX.calHpd(c), 2) + ' h', t.cal && t.cal !== p.defCal && p.cals.some(c2 => c2.id === t.cal) ? t.cal : '')).join('')}</select></label></div>` : ''}
    </div>
    ${effort}
    <fieldset class="isec"><legend>Dates</legend>
      ${leaf ? `<div class="f2"><label class="f">Duration (days)<input data-k="dur" type="number" min="0" step="1" value="${esc(x.dur)}"${ms || auto ? ' disabled' : ''}${auto ? ' title="Calculated from man-hours and crew"' : ''}></label>
      <label class="f">Start no earlier than<input data-k="snet" type="date" value="${esc(t.cstr === 'SNET' ? t.cdate : '')}"></label></div>` : ''}
      <div class="wbox">Scheduled <b>${esc(D(S.es(i)))}</b> → <b>${esc(D(S.ef(i)))}</b> · ${x.done ? 'Finished' : x.crit ? '<span class="cpill">Critical path</span>' : `Total float <b>${x.tf} d</b>`}${bl ? `<br>Baseline ${esc(D(bl.s))} → ${esc(D(bl.f))}${NX.dn(bl.f) !== NX.dn(NX.ds(S.ef(i))) ? ` (${(() => { const dd = NX.dn(NX.ds(S.ef(i))) - NX.dn(bl.f); return (dd > 0 ? '+' : '') + dd; })()} d)` : ''}` : ''}</div>
      ${leaf ? `<details class="imore"${t.cstr && t.cstr !== 'SNET' ? ' open' : ''}><summary>Other constraint</summary><div class="f2"><label class="f">Constraint<select data-k="cstr">${cstrs.map(([k, l]) => opt(k, l, t.cstr === 'SNET' ? '' : t.cstr)).join('')}</select></label>
      <label class="f">Date<input data-k="cdate" type="date" value="${esc(t.cstr && t.cstr !== 'SNET' ? t.cdate : '')}" ${!t.cstr || t.cstr === 'SNET' ? 'disabled' : ''}></label></div></details>` : ''}
    </fieldset>
    ${leaf ? `<fieldset class="isec"><legend>Predecessors</legend>
      <div class="links">${preds.map(linkRow).join('') || '<p class="hint" style="margin:0">No predecessors. This activity starts at the project start or its own date.</p>'}</div>
      <button type="button" class="btn" data-act="addlink"${others.length ? '' : ' disabled'}>+ Add predecessor</button>
      <p class="hint" style="margin:0">FS finish→start · SS start→start · FF finish→finish · SF start→finish. Lag in working days.${succs.length ? '<br>Successors: ' + succs.map(l => { const j = p.tasks.findIndex(o => o.id === l.s); return j < 0 ? '' : `<button type="button" class="lnk il" data-act="goto" data-id="${esc(l.s)}">${j + 1}</button>`; }).join(', ') : ''}</p>
    </fieldset>` : ''}
    ${progress}
    ${leaf && !ms ? `<label class="f isec">Resource / crew name<input data-k="res" list="nx-crl" value="${esc(t.crewName || t.resource || '')}" placeholder="${crews.length ? 'Choose a crew from Resources or type a name' : 'Crew or subcontractor'}"></label>
      <datalist id="nx-crl">${crews.map(c => `<option value="${esc(c.name)}">${c.size} ${c.size === 1 ? 'person' : 'people'}</option>`).join('')}</datalist>` : ''}
    <label class="f isec">Notes<textarea data-k="notes" rows="3">${esc(t.notes || '')}</textarea></label>
    <datalist id="nx-units">${['m', 'm²', 'm³', 'MT', 't', 'kg', 'each', 'nos', 'set', 'lot', 'inch-dia', 'joint', 'lm', 'loop', 'sheet', 'day'].map(u => `<option value="${u}">`).join('')}</datalist>`;
    const id = t.id;
    const upd = (fn, label) => setTimeout(() => App.commit(pp => { const tt = pp.tasks.find(o => o.id === id); if (!tt) return false; return fn(tt, pp); }, label), 0);
    if (!el._fi) el._fi = el.addEventListener('focusin', e => { const k = e.target.dataset && (e.target.dataset.k || e.target.dataset.lk); if (k) App._ifk = { k: e.target.dataset.k ? 'k:' + k : 'lk:' + k, l: e.target.closest('[data-l]')?.dataset.l, t: Date.now(), id: App.cur }; }) || 1;
    const PROG = new Set(['as', 'af', 'notes']);
    el.onchange = e => {
      const f = e.target, k = f.dataset.k;
      if (f.dataset.lk) { const li = +f.closest('[data-l]').dataset.l; return upd((tt, pp) => { const l = pp.links[li]; if (!l) return false; if (f.dataset.lk === 'type') l.type = f.value; else if (f.dataset.lk === 'p') { if (pp.links.some(o => o !== l && o.p === f.value && o.s === l.s)) { App.toast('That link is already there'); setTimeout(() => App.renderDetail(), 0); return false; } l.p = f.value; } else l.lag = Math.round(+f.value || 0); }); }
      if (!k) return;
      const v = f.type === 'checkbox' ? f.checked : f.value;
      if (k === 'nsearch' && !String(v).trim()) return;
      upd((tt, pp) => {
        switch (k) {
          case 'mh': if (+tt.norm > 0 || tt.nsrc !== 'direct') { tt.nsrc = 'direct'; tt.norm = 0; tt.nlib = ''; } App.setCell(pp, tt, k, String(v).trim()); break;
          case 'nsearch': { const n = allN.find(o => nlab(o) === String(v).trim()) || allN.find(o => o.r[0].toLowerCase() === String(v).trim().toLowerCase()); if (!n) { App.toast('Pick a norm from the list'); return false; } App.applyNorm(tt, { id: n.id, r: n.r }); App._ifk = { k: 'k:qty', t: Date.now(), id }; break; }
          case 'name': case 'code': case 'dur': case 'qty': case 'unit': App.setCell(pp, tt, k, String(v).trim()); if (k === 'dur') tt.autoDur = false; break;
          case 'crew': tt.crewName = ''; tt.crewQty = ''; App.setCell(pp, tt, 'crew', String(v).trim()); break;
          case 'res': { const nm = String(v).trim(), c = NX.crews(pp).find(o => o.name === nm); if (c) { tt.crewName = c.name; tt.crewQty = 1; tt.crew = c.size; tt.resource = ''; App.toast(`Crew size set to ${c.size} from Resources`); } else { if (tt.crewName) { tt.crew = NX.taskCrew(pp, tt); tt.crewName = ''; } tt.resource = nm; } break; }
          case 'effort': if (v) { tt.autoDur = true; if (!NX.taskCrew(pp, tt)) { tt.crew = 1; App.toast('Crew set to 1. Change it to match your gang size.'); } } else { tt.autoDur = false; tt.dur = S.r[i].dur; } break;
          case 'norm': tt.norm = Math.max(0, +v || 0); tt.nsrc = 'own'; tt.nlib = ''; if (!tt.pf) tt.pf = 1; break;
          case 'pf': tt.pf = v === '' ? 1 : Math.min(5, Math.max(0.1, +v || 1)); break;
          case 'type': tt.type = v; if (v === 'milestone') tt.dur = 0; else if (!tt.dur) tt.dur = 1; break;
          case 'cal': tt.cal = v; break;
          case 'snet': if (v) { tt.cstr = 'SNET'; tt.cdate = v; } else if (tt.cstr === 'SNET') { tt.cstr = ''; tt.cdate = ''; } break;
          case 'cstr': tt.cstr = v; if (!v) tt.cdate = ''; else if (!tt.cdate) tt.cdate = NX.ds(S.es(i)); break;
          case 'cdate': tt.cdate = v; break;
          case 'notes': tt.notes = v; break;
          case 'as': tt.as = v; if (!v) tt.af = ''; break;
          case 'af': tt.af = v; if (v && !tt.as) tt.as = NX.ds(S.es(i)); break;
        }
      }, PROG.has(k) ? 'progress' : undefined);
    };
    el.onclick = e => {
      const m = e.target.closest('[data-mode]');
      if (m) return upd(tt => { const md = m.dataset.mode; if (md === 'direct') { tt.mh = Math.round(x.mh * 10) / 10; tt.norm = 0; tt.nlib = ''; } else if (md === 'own') { tt.nlib = ''; if (!(+tt.norm > 0) && +tt.qty > 0 && x.mh > 0) tt.norm = Math.round(x.mh / tt.qty * 10000) / 10000; if (!tt.pf) tt.pf = 1; } else { App._ifk = { k: 'k:nsearch', t: Date.now(), id }; } tt.nsrc = md; });
      const r = e.target.closest('[data-lk=rm]');
      if (r) { const li = +r.closest('[data-l]').dataset.l; return upd((tt, pp) => { pp.links.splice(li, 1); }); }
      if (e.target.closest('[data-act=addlink]')) return upd((tt, pp) => {
        const cand = others.map(([o]) => o).filter(o => !pp.links.some(l => l.p === o.id && l.s === tt.id)); if (!cand.length) { App.toast('No other activity is available to link'); return false; }
        const prev = [...others].reverse().find(([o, j]) => j < i && cand.includes(o)); const pick = prev ? prev[0] : cand[cand.length - 1];
        pp.links.push({ p: pick.id, s: tt.id, type: 'FS', lag: 0 });
      });
      if (e.target.closest('[data-act=go-progress]')) { App.tab = 'progress'; App.pf = 'all'; App.pq = ''; App._pgo = id; App._psl = null; App.poff = 0; App.render(); return; }
      if (e.target.closest('[data-act=savenorm]')) return upd((tt, pp) => { const nm = +tt.norm; if (!(nm > 0)) return false; pp.norms = pp.norms || []; const ex = pp.norms.findIndex(o => o.a === tt.name && o.u === (tt.unit || 'unit')); if (ex >= 0) pp.norms[ex].v = nm; else pp.norms.push({ a: tt.name, u: tt.unit || 'unit', v: nm }); tt.nsrc = 'lib'; tt.nlib = 'c' + (ex >= 0 ? ex : pp.norms.length - 1); App.toast('Saved to the Norms tab under This project'); });
    };
    if (fk && !el.contains(document.activeElement)) { const sel = fk.k.startsWith('k:') ? `[data-k="${fk.k.slice(2)}"]` : `[data-l="${fk.l}"] [data-lk="${fk.k.slice(3)}"]`; const n = $(sel, el); if (n) n.focus(); }
  },

  /* ---------- user manual ---------- */
  renderManual() {
    const el = $('[data-pane=manual]', App.root);
    const ol = a => `<ol>${a.map(x => `<li>${x}</li>`).join('')}</ol>`, ul = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
    const T = (k, l) => `<button type="button" class="mtab" data-goto="${k}">${l}</button>`;
    const S = [
      ['start', 'Getting started', `
        ${ol([
          'Open the app. It starts on ' + T('settings', 'Project setup') + '.',
          'Click <b>Sign in</b> (top right). The first account made becomes the <b>Admin</b> with full access. Until then the app is open to anyone.',
          'An example project (<b>0000 - Example: gas compression station expansion</b>) is there to look around. Changes to it are kept, like any project.',
          'Choose the project to work on with the <b>Project</b> picker under the tabs.',
          'Switch between light and dark mode with the moon button (top right).',
          'Everything is saved automatically in this browser. Use <b>Export</b> buttons to keep copies.'])}`],
      ['flow', 'Order of work', `
        ${ol([
          T('settings', 'Project setup') + ': create the project and send it for approval; set up the Document Numbering Philosophy.',
          T('calendars', 'Project calendar') + ': working days, shifts, non-productive time and holidays.',
          T('org', 'Org chart') + ': who reports to whom.',
          T('appr', 'Approval workflows') + ': who approves what (L1, L2, L3).',
          T('manpower', 'Resources') + ': people, crews, equipment and indirect costs.',
          T('norms', 'Norms') + ': man-hour norms; add your own.',
          T('schedule', 'Scheduler') + ': activities, quantities, norms, crews, logic and Gantt chart.',
          T('dci', 'DCI') + ', ' + T('mci', 'MCI') + ', ' + T('po', 'PO') + ', ' + T('mid', 'Material ID') + ': documents, materials, purchase orders and tags.',
          T('progress', 'Progress') + ': record progress each period.',
          T('checks', 'Schedule check') + ' and ' + T('dash', 'Dashboard') + ': check quality and report performance.'])}`],
      ['settings', 'Project setup', `
        <h4>Create a project</h4>${ol([
          'Fill in <b>Create new project</b>. Fields marked <b class="req">*</b> are required: Project name, Project start, Critical float, Project cost currency, Project Manager (approver) and Project Manager email.',
          'The Project ID is given automatically (0001, 0002…).',
          'Click <b>Send for approval</b>. The request appears under <b>Approval requests</b> for the Project Manager.',
          'The Project Manager (or an Admin) clicks <b>Approve</b> or <b>Reject</b>. Once approved, the project is created.'])}
        <h4>Change or delete a project</h4>${ol([
          'In <b>Modify project setup</b>, choose the project from <b>Project name</b>. Use <b>Rename</b> to change its name.',
          'Change the fields and click <b>Request changes</b>, or click <b>Request deletion</b>.',
          'The Project Manager approves or rejects. Only one request per project can wait at a time; the requester can withdraw it.'])}
        <h4>Document Numbering Philosophy</h4>${ol([
          'Choose the <b>number of parts</b> (for example project code - originator - discipline - type - running number).',
          'For each part pick the field (or <b>Own field…</b>), and set its code length. Move parts with ↑ ↓. The example number updates as you go.',
          'Fill in the code cards: each code and its description. Add document statuses (IFR, IFA, IFI, IFD, IFC…) and what each counts as.',
          'Tick <b>Number new documents automatically</b> to have the DCI fill in document numbers.',
          'Click <b>Send for approval</b>. It is used once the Project Manager approves. Any later change also needs approval; <b>Discard changes</b> drops an unsent draft.'])}`],
      ['calendars', 'Project calendar', `${ol([
          'Pick a calendar on the left, or click <b>New calendar</b> and choose a template (5-day, 6-day, 7-day, 24-hour shifts) or a custom one.',
          'Set the working days and <b>Shifts, non-productive and indirect time</b>; productive hours per day come from these.',
          'Add <b>Holidays and non-working days</b>.',
          'Use <b>Make default</b> for the calendar most activities use. Activities on each calendar are listed below it.'])}`],
      ['org', 'Org chart', `${ol([
          'Click <b>Start from a typical EPC structure</b>, or <b>Add the person at the top</b>.',
          'Use <b>+ Report</b> on a card to add someone who reports to that person. Edit names, roles and departments on the card.',
          'Bring in a list with <b>List template</b> and <b>Upload list</b>; take it out with <b>Export CSV</b> or <b>Print or PDF</b>.'])}`],
      ['appr', 'Approval workflows', `${ol([
          'Click <b>Add standard workflows</b> (schedule baseline, progress update, document issue, purchase order, material issue, inspection release, change order) or <b>+ Workflow</b>.',
          'Set the L1, L2 and L3 approvers for each workflow. <b>Fill names from org chart</b> takes them from the Org chart.'])}`],
      ['manpower', 'Resources', `${ol([
          'Under <b>Labour</b>, click <b>Add person</b>: name, craft, crew and rate.',
          'People in the same crew make up that crew; the <b>Crew summary</b> shows crew sizes used by the Scheduler.',
          'Under <b>Equipment, cranes and rentals</b>, click <b>Add equipment</b> with mobilisation and demobilisation dates and costs.',
          'Export with <b>Export labour CSV</b> and <b>Export equipment CSV</b>.'])}`],
      ['norms', 'Norms', `${ol([
          'Search the library (for example <i>weld</i>, <i>cable</i>, <i>m³</i>).',
          'Open <b>Add a custom norm to this project</b> to add your own (activity, unit, MH per unit). It appears first in the Scheduler norm lists.',
          'With an activity selected in the Scheduler, click <b>Apply</b> on a norm to use it.'])}`],
      ['schedule', 'Scheduler', `
        <h4>Build the schedule</h4>${ol([
          'Click <b>+ Activity</b> (or press Insert) and fill in the dialog, or <b>+ Milestone</b>. Paste rows straight from Excel into the grid.',
          'Indent with ⇥ (Tab) to put activities under a WBS summary; outdent with ⇤ (Shift+Tab). Move rows with ↑ ↓.',
          'Edit a cell by double-clicking it, pressing Enter, or typing over it. Enter saves and moves down.',
          'Link activities: select two or more (Shift or Ctrl + click), choose the link type and lag, click <b>Link</b>. <b>Unlink</b> removes links.',
          'Use Day / Week / Month to zoom the Gantt chart, <b>Critical only</b> to see the critical path, and <b>Find activity</b> to filter.'])}
        <h4>Man-hours, crew and duration</h4>${ol([
          'Click an activity row or bar: the <b>details panel</b> opens on the right.',
          'Enter the <b>Unit of measure</b> and <b>Scope quantity</b>.',
          'Under <b>Man-hours from</b>, choose <b>Entered directly</b> (type the man-hours), <b>Library norm</b> (type to search and pick a norm from the Norms tab) or <b>Own norm</b> (type MH per unit; <b>Save to library</b> adds it to the Norms tab).',
          'Set the <b>Activity productivity factor</b> if conditions are harder (above 1) or easier (below 1).',
          'Enter the <b>Crew size</b>, or choose a crew in <b>Resource / crew name</b> to take its size from Resources.',
          'Tick <b>Calculate duration from man-hours</b>: duration = man-hours ÷ (crew × productive hours per day). Untick it to type the duration yourself.',
          'In the grid, the <b>Norm</b> and <b>Crew</b> columns are dropdowns that do the same.'])}
        <h4>Dates and logic</h4>${ol([
          'Set <b>Start no earlier than</b> if the activity cannot start before a date; other constraints are under <b>Other constraint</b>.',
          'Add predecessors with <b>+ Add predecessor</b>, then choose the activity, type (FS, SS, FF, SF) and lag in working days.',
          'Set the <b>Data date</b>, click <b>Set baseline</b> to fix the plan, and <b>Lock</b> the schedule when it is agreed.'])}
        <h4>Progress</h4>${ol([
          'Progress is entered on the ' + T('progress', 'Progress') + ' tab. The panel shows % complete, actual dates, planned % by the status date, the status (ahead, on plan, behind) and earned man-hours.',
          '<b>Update progress</b> in the panel opens the Progress tab at that activity.'])}`],
      ['progress', 'Progress', `${ol([
          'Choose <b>Daily</b>, <b>Weekly</b> or <b>Monthly</b>. The period holding the status date is highlighted; ‹ and › show earlier or later periods, <b>Status date</b> comes back.',
          'Narrow the list with the activity filter (All, Not finished, In progress, Not started, Measured by quantity) or by typing in <b>Filter activities</b>.',
          'Type the quantity done in each period (percent points where there is no scope quantity). Enter or ↓ moves down; ↑ moves up. Entering a period replaces any entries already inside it; clearing it removes them.',
          'Change the <b>Scope</b> in the sheet if the quantity changes.',
          'Set <b>Actual start</b> and <b>Actual finish</b> where needed. An actual finish completes the activity; for a milestone it is the date achieved.',
          'Everything entered updates the activities in the Scheduler: % complete, actual dates, Gantt bars and the forecast. Click an activity name to open it in the Scheduler.',
          'Choose how activities in progress are forecast with <b>Forecast</b> (here or in the Scheduler toolbar): <b>Planned rate</b> finishes the remaining work at the planned duration; <b>Actual rate</b> finishes it at the rate achieved so far (progress ÷ working days since the actual start). The side panel shows the forecast finish, days left and both rates.',
          'Summary rows and the <b>Progress in period (weighted)</b> row show each period’s weighted progress. The cards at the top show overall progress, how many activities are measured by quantity, and the status date.'])}`],
      ['checks', 'Schedule check', `${ol([
          'Open the tab to run the checks: missing logic, leads and lags, hard constraints, high float, negative float, long durations, invalid dates, activities without man-hours, missed activities, baseline execution, critical path test, logic loops, and materials or documents that arrive after the activity needing them starts.',
          'Click an activity code in a check to go to it in the Scheduler and fix it.'])}`],
      ['dash', 'Dashboard', `${ol([
          'Choose the period (week or month).',
          'Read the S-curve (planned against earned), earned value, progress by WBS and the materials summary.'])}`],
      ['dci', 'DCI (Document Control Index)', `${ol([
          'Set up and approve the Document Numbering Philosophy in Project setup first; the <b>Numbering</b> button shows the approved format.',
          'In the <b>Register</b>, type a Title in the empty bottom row to add a document. Choose the codes for each numbering part from the dropdowns; the document number fills in.',
          'Fill in Discipline, Type, Originator, Rev, Status, Revision plan, preparation and review days, planned first issue and the activity that needs it. Move with the arrow keys; Enter moves down.',
          'Changing a code renumbers the document; a flagged number can be renumbered with <b>#</b>.',
          'For many documents: <b>Download template</b>, fill it in (at least the Title and the code of each numbering part; leave Document no. blank to number it automatically), then <b>Import</b>. <b>Export to Excel</b> takes the register out.',
          'Upload each issued file with <b>Upload</b> (or <b>Files</b>) in the Register’s <b>File</b> column, or in <b>Status &amp; files</b>, choosing its revision. Uploading issues that planned revision and completes its activity; the file name links to a download.',
          'See <b>Status summary</b> and <b>Progress by discipline</b> for the overview.'])}`],
      ['mci', 'MCI (Material Control Index)', `${ol([
          'Click <b>Upload MTO</b> (use <b>MTO template</b>) or <b>Add material</b>.',
          'Add MTOs as they come with <b>Upload MTO</b>, choosing what each one is: the <b>whole-project MTO</b>, the MTO of a <b>DCI document</b> revision, or an <b>area, batch or top-up</b>. Quantity growth is shown against the base MTO.',
          'No double counting: each item keeps its quantity by source. A new source adds to the total; a later revision of the same document, or the same batch name again, replaces that source’s earlier lines; an MTO identical to one already uploaded, or a document revision already in, is refused. The preview shows every change before it is applied, and <b>Details</b> on a material shows its quantity by source.',
          'From the DCI: in a document’s revisions, <b>Add MTO</b> on an issued revision uploads its take-off (the revision’s own file is used when it is a spreadsheet). Revisions with an MTO show <b>MTO in MCI</b>.',
          'Select materials and click <b>Create PO for selected</b>.',
          'Watch <b>Late materials</b> and <b>Deliveries due in the next 45 days</b>; <b>Update schedule</b> links deliveries to activities.'])}`],
      ['po', 'PO (Purchase orders)', `${ol([
          'Click <b>New PO</b>, or <b>Upload POs</b> with the <b>PO template</b>.',
          'Enter vendor, lines, milestones and delivery dates; expedite from the PO list.',
          'Export with <b>Export CSV</b>.'])}`],
      ['mid', 'Material ID', `${ol([
          'Click <b>Upload drawing MTO</b> (use <b>Drawing MTO template</b>) or <b>Add drawing</b>.',
          'Tag received materials with <b>Tag</b> and <b>Print labels</b>.',
          'Record issues to site with <b>Issue</b>. Export with <b>Export tags CSV</b>.'])}`],
      ['rules', 'Rules', `
        <h4>Projects</h4>${ul([
          'The app opens on Project setup.',
          'Project IDs are numbered automatically (0001, 0002…) and projects are shown as <b>ID - Project name</b>.',
          'Project names must be unique.',
          'Required fields are marked with <b class="req">*</b> after the field name.',
          'Creating, modifying and deleting a project each need the Project Manager’s approval.',
          'The Project Manager’s email cannot be the signed-in user’s own email.',
          'Only one request per project can wait for approval at a time.',
          'Dates are entered and shown as dd/mm/yy.',
          'Costs use the project’s currency.'])}
        <h4>Users and access</h4>${ul([
          'Sign in from the top right. The first account is the Admin and has all access.',
          '<b>Admin</b>: all projects, all approvals, manages users.',
          '<b>Portfolio</b>: sees every project and dashboard; edits only the projects assigned to them.',
          '<b>Normal user</b>: sees and works only on the projects assigned to them.',
          'The Project Manager named on a project (or an Admin) approves its requests.'])}
        <h4>Editing</h4>${ul([
          'Every change is saved in the same project, the example included; no copies are made.',
          'Undo and redo work in the Scheduler (Ctrl+Z, Ctrl+Y).',
          'A locked schedule cannot be changed, but progress can still be recorded.',
          'The example-project banner shows only on the Scheduler.'])}
        <h4>Scheduler</h4>${ul([
          'Activities get their codes automatically.',
          'Norms come from the Norms tab: the project’s own norms first, then the library.',
          'Man-hours = quantity × norm × productivity factor (or entered directly).',
          'Duration = man-hours ÷ (crew size × productive hours per day of the activity’s calendar) when “Calculate duration from man-hours” is ticked.',
          'Crews and crew sizes come from Resources.',
          'Each activity’s weightage is its share of the project’s total man-hours.',
          'Activities with total float at or below the project’s critical float are critical.',
          'Clicking an activity opens its details panel.'])}
        <h4>Document control</h4>${ul([
          'The Document Numbering Philosophy is set up in Project setup and needs the Project Manager’s approval; every change to it needs approval too.',
          'Document statuses (IFR, IFA, IFI, IFD, IFC, AFC…) are part of the numbering philosophy.',
          'With automatic numbering on, document numbers fill in as documents are added or their codes change.',
          'The DCI register comes first, with template, import and export.',
          'Imported rows with a blank Document no. are numbered automatically; the minimum to fill in is the Title and the code of each numbering part.'])}`],
      ['keys', 'Keyboard shortcuts', `${ul([
          '<b>Insert</b>: add an activity · <b>Delete</b>: delete the selected rows',
          '<b>Tab</b> / <b>Shift+Tab</b>: indent / outdent',
          '<b>Enter</b> or <b>F2</b>: edit the cell · <b>Esc</b>: cancel',
          '<b>Arrow keys</b>: move between cells (Scheduler grid and DCI register)',
          '<b>Ctrl+Z</b> / <b>Ctrl+Y</b>: undo / redo'])}`]
    ];
    el.innerHTML = `<div class="man"><nav class="mnav" aria-label="Manual contents"><h2>User manual</h2>${S.map(([k, h]) => `<a href="#man-${k}" data-mk="${k}">${esc(h)}</a>`).join('')}<button type="button" class="btn sm" id="man-print">Print or PDF</button></nav>
      <div class="mbody">${S.map(([k, h, b], n) => `<section class="msec" id="man-${k}"><h3><span>${n + 1}</span>${esc(h)}</h3>${b}</section>`).join('')}</div></div>`;
    el.onclick = e => {
      const g = e.target.closest('[data-goto]'); if (g) { App.tab = g.dataset.goto; App.render(); return; }
      const a = e.target.closest('[data-mk]'); if (a) { e.preventDefault(); const t = $('#man-' + a.dataset.mk, el); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (e.target.id === 'man-print') { const w = window.open('', '_blank'); if (!w) return App.toast('Allow pop-ups to print the manual'); w.document.write(`<!doctype html><title>Nexus user manual</title><style>body{font:14px/1.55 Inter,system-ui,sans-serif;max-width:820px;margin:30px auto;color:#111}h3{margin:26px 0 8px}h3 span{margin-right:8px;color:#666}h4{margin:14px 0 4px}button.mtab{all:unset;font-weight:600}.req{color:#c00}</style>${$('.mbody', el).innerHTML}`); w.document.close(); w.focus(); w.print(); }
    };
  },

  /* ---------- progress entry ---------- */
  renderProgress() {
    const el = $('[data-pane=progress]', App.root), { p, S } = App;
    const per = App.pper || 'week', DAY = 86400000;
    const dn = NX.dn, ds = NX.ds, dow = d => new Date(d * DAY).getUTCDay();
    const status = dn(p.status) ?? dn(NX.today());
    const pStart = d => per === 'day' ? d : per === 'week' ? d - ((dow(d) + 6) % 7) : (() => { const x = new Date(d * DAY); return Math.floor(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) / DAY); })();
    const pNext = d => per === 'day' ? d + 1 : per === 'week' ? d + 7 : (() => { const x = new Date(d * DAY); return Math.floor(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1) / DAY); })();
    const pPrev = d => per === 'day' ? d - 1 : per === 'week' ? d - 7 : (() => { const x = new Date(d * DAY); return Math.floor(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() - 1, 1) / DAY); })();
    const N = per === 'day' ? 14 : per === 'week' ? 8 : 6;
    // the window ends one period after the status date's period, moved by the arrows
    let end = pNext(pNext(pStart(status))); for (let k = 0; k < Math.abs(App.poff || 0); k++) end = (App.poff > 0 ? pNext : pPrev)(end);
    const P = []; { let s0 = end; for (let k = 0; k < N; k++) { const s1 = pPrev(s0); P.unshift([s1, s0 - 1]); s0 = s1; } }
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const lab = ([a]) => { const x = new Date(a * DAY), dd = x.getUTCDate(), mm = MON[x.getUTCMonth()]; return per === 'day' ? `${WD[x.getUTCDay()]} <b>${dd}</b> ${mm}` : per === 'week' ? `Week of <b>${dd}</b> ${mm}` : `<b>${mm}</b> ${String(x.getUTCFullYear()).slice(2)}`; };
    const isCur = ([a, b]) => status >= a && status <= b;
    const inP = (r, [a, b]) => { const d = dn(r.d); return d != null && d >= a && d <= b; };
    const leaves = p.tasks.map((t, i) => i).filter(i => !S.r[i].sum && p.tasks[i].type !== 'milestone');
    const msN = p.tasks.filter((t, i) => !S.r[i].sum && t.type === 'milestone').length;
    const byQty = leaves.filter(i => +p.tasks[i].qty > 0).length;
    const f = App.pf || 'all', q = (App.pq || '').toLowerCase();
    const keep = i => { const t = p.tasks[i], x = S.r[i]; if (q && !(t.name + ' ' + t.code).toLowerCase().includes(q)) return false;
      return f === 'all' || (f === 'open' && !x.done) || (f === 'prog' && x.pct > 0 && !x.done) || (f === 'ns' && x.pct <= 0) || (f === 'qty' && +t.qty > 0); };
    // rows: leaves that pass the filter, with their summaries
    const show = new Set(); p.tasks.forEach((t, i) => { if (S.r[i].sum || !keep(i)) return; show.add(i); let lv = t.lvl; for (let j = i - 1; j >= 0 && lv > 0; j--) if (p.tasks[j].lvl < lv) { show.add(j); lv = p.tasks[j].lvl; } });
    const kids = i => { const o = []; for (let j = i + 1; j < p.tasks.length && p.tasks[j].lvl > p.tasks[i].lvl; j++) if (!S.r[j].sum && p.tasks[j].type !== 'milestone') o.push(j); return o; };
    const frac = (t, pr) => { const full = +t.qty > 0 ? +t.qty : 100; return (t.rec || []).filter(r => inP(r, pr)).reduce((s, r) => s + (+r.v || 0), 0) / full; };
    const wt = i => S.r[i].weight || 0;
    const pctCell = v => `<td class="r pp"><span class="ppill" style="--w:${Math.max(0, Math.min(100, v * 100))}%">${(v * 100).toFixed(1)}</span></td>`;
    const wfmt = v => v ? (v * 100).toFixed(2) + '%' : '';
    const rows = p.tasks.map((t, i) => [t, i]).filter(([, i]) => show.has(i)).map(([t, i]) => {
      const x = S.r[i];
      const go = `<button type="button" class="lnk pgo" data-act="goto" data-id="${esc(t.id)}" title="Open in the Scheduler">${esc(t.name)}</button>`;
      if (x.sum) { const k = kids(i); return `<tr class="psum l${Math.min(t.lvl, 4)}"><td class="pw">${esc(S.st.wbs[i])}</td><td class="pn">${go}</td><td class="pdiv"></td><td></td><td class="r"><b>${(k.reduce((s1, j) => s1 + wt(j), 0) * 100).toFixed(2)}</b></td><td></td>${pctCell(x.pct)}<td class="pad">${x.as ? esc(D(x.as)) : ''}</td><td class="pad">${x.af ? esc(D(x.af)) : ''}</td>${P.map(pr => `<td class="r pq${isCur(pr) ? ' cur' : ''}">${wfmt(k.reduce((s, j) => s + wt(j) * frac(p.tasks[j], pr), 0))}</td>`).join('')}</tr>`; }
      const qd = +t.qty > 0, done = NX.pctAt(t, status) * (qd ? +t.qty : 100), hl = App._pgo === t.id ? ' hl' : '';
      const dts = `<td class="pad"><input class="pin pd" data-as type="date" value="${esc(t.as || x.as || '')}" aria-label="Actual start of ${esc(t.name)}"></td><td class="pad"><input class="pin pd" data-af type="date" value="${esc(t.af || x.af || '')}" aria-label="Actual finish of ${esc(t.name)}"></td>`;
      if (t.type === 'milestone') return `<tr data-id="${esc(t.id)}" class="pms l${Math.min(t.lvl, 4)}${hl}"><td class="pw">${esc(S.st.wbs[i])}</td><td class="pn">◆ ${go}</td><td class="pdiv"></td><td></td><td></td><td class="r mute">–</td>${pctCell(x.pct)}<td class="pad"></td><td class="pad"><input class="pin pd" data-af type="date" value="${esc(t.af || x.af || '')}" aria-label="Achieved date of ${esc(t.name)}"></td>${P.map(pr => `<td class="pq${isCur(pr) ? ' cur' : ''}"></td>`).join('')}</tr>`;
      return `<tr data-id="${esc(t.id)}" class="l${Math.min(t.lvl, 4)}${hl}"><td class="pw">${esc(S.st.wbs[i])}</td><td class="pn">${go}</td><td class="pdiv">${qd ? esc(t.unit || '') : '<span class="mute">%</span>'}</td>
        <td class="r"><input class="pin ps" data-scope type="number" min="0" step="any" value="${qd ? esc(t.qty) : ''}" aria-label="Scope quantity for ${esc(t.name)}"></td>
        <td class="r mute">${(x.weight * 100).toFixed(2)}</td><td class="r mute">${qd ? num(done, 2) : '–'}</td>${pctCell(x.pct)}${dts}
        ${P.map((pr, k) => { const v = (t.rec || []).filter(r => inP(r, pr)).reduce((s, r) => s + (+r.v || 0), 0); return `<td class="pq${isCur(pr) ? ' cur' : ''}"><input class="pin" data-pk="${k}" type="number" step="any" value="${v ? Math.round(v * 1000) / 1000 : ''}" placeholder="${qd ? '' : '%'}" aria-label="${esc(t.name)}, ${lab(pr).replace(/<[^>]+>/g, '')}"></td>`; }).join('')}</tr>`;
    }).join('');
    const foot = P.map(pr => leaves.reduce((s, j) => s + wt(j) * frac(p.tasks[j], pr), 0));
    el.innerHTML = `<div class="ph prh"><div><span class="eyebrow">Progress entry</span><h2 class="grad">Quantities installed</h2></div>
      <div class="pk3"><div class="pkc k1"><span>Overall progress</span><b>${(S.overall * 100).toFixed(1)}%</b></div><div class="pkc k2"><span>Measured by quantity</span><b>${byQty} of ${leaves.length}</b></div><div class="pkc k3"><span>Status date</span><b>${esc(D(p.status || NX.today()))}</b></div></div></div>
      <div class="pc prc"><div class="seg" role="group" aria-label="Period">${[['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']].map(([k, l]) => `<button class="btn${per === k ? ' on' : ''}" data-per="${k}" aria-pressed="${per === k}">${l}</button>`).join('')}</div>
        <div class="seg"><button class="btn" data-pmv="-1" aria-label="Earlier">‹</button><button class="btn" data-pmv="0" title="Back to the status date">Status date</button><button class="btn" data-pmv="1" aria-label="Later">›</button></div>
        <select id="pr-f" aria-label="Which activities">${[['all', 'All activities'], ['open', 'Not finished'], ['prog', 'In progress'], ['ns', 'Not started'], ['qty', 'Measured by quantity']].map(([k, l]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input type="search" id="pr-q" placeholder="Filter activities" value="${esc(App.pq || '')}">
        <label class="lag" title="How the finish of activities in progress is forecast">Forecast <select class="fc-sel" aria-label="Forecast remaining work from"><option value="plan">Planned rate</option><option value="rate"${p.fcMode === 'rate' ? ' selected' : ''}>Actual rate</option></select></label></div>
      <p class="pinfo">Everything entered here updates the activities in the Scheduler: % complete, actual dates, bars and the forecast. Type the quantity done in each ${per === 'day' ? 'day' : per === 'week' ? 'week' : 'month'} (percent points where there is no scope quantity). Progress = quantity done ÷ scope quantity, and each activity counts by its <b>weight</b> (its share of total man-hours). Entering a ${per === 'day' ? 'day' : per === 'week' ? 'week' : 'month'} replaces any entries already inside it.</p>
      <div class="scroll prs"><table class="tbl prg"><thead><tr><th>WBS</th><th>Activity</th><th class="pdiv">Unit</th><th class="r">Scope</th><th class="r">Weight %</th><th class="r">Done to date</th><th class="r">%</th><th class="pad">Actual start</th><th class="pad">Actual finish</th>${P.map(pr => `<th class="pq${isCur(pr) ? ' cur' : ''}">${lab(pr)}</th>`).join('')}</tr></thead>
      <tbody>${rows || `<tr><td colspan="${9 + N}" class="empty">No activities match.</td></tr>`}</tbody>
      <tfoot><tr><td></td><td><b>Progress in period (weighted)</b></td><td class="pdiv"></td><td></td><td></td><td></td><td></td><td></td><td></td>${foot.map((v, k) => `<td class="r pq${isCur(P[k]) ? ' cur' : ''}"><b>${v ? (v * 100).toFixed(2) + '%' : '–'}</b></td>`).join('')}</tr></tfoot></table></div>`;
    el.onclick = e => {
      const b1 = e.target.closest('[data-per]'); if (b1) { App.pper = b1.dataset.per; App.poff = 0; App._psl = null; return App.renderProgress(); }
      const b2 = e.target.closest('[data-pmv]'); if (b2) { App.poff = +b2.dataset.pmv ? (App.poff || 0) + +b2.dataset.pmv : 0; App._psl = null; return App.renderProgress(); }
    };
    $('#pr-f', el).onchange = e => { App.pf = e.target.value; App.renderProgress(); };
    $('#pr-q', el).oninput = e => { App.pq = e.target.value; const pos = e.target.selectionStart; App.renderProgress(); const n = $('#pr-q', el); n.focus(); n.setSelectionRange(pos, pos); };
    const tb = $('tbody', el);
    const refocus = (id, sel) => { const n = $(`tr[data-id="${id}"] ${sel}`, el); if (n) { n.focus(); n.select && n.select(); } };
    tb.onchange = e => {
      const inp = e.target, tr = inp.closest('tr[data-id]'); if (!tr) return;
      const id = tr.dataset.id, v = inp.value.trim();
      if (inp.dataset.as != null || inp.dataset.af != null) {
        const fin = inp.dataset.af != null;
        App.commit(pp => {
          const t = pp.tasks.find(o => o.id === id), j = pp.tasks.indexOf(t);
          if (!fin) { t.as = v; if (!v && !(t.rec || []).length) t.af = ''; return; }
          if (!v) { t.af = ''; if (t.type === 'milestone') { t.rec = []; t.as = ''; } else if (NX.pctAt(t) >= 0.9999) { t.rec = (t.rec || []).slice(0, -1); } return; }
          if (t.type === 'milestone') { t.rec = [{ d: v, v: 100, ah: '' }]; t.as = v; }
          else { if (!t.as && !(t.rec || []).length) t.as = v < NX.ds(S.es(j)) ? v : NX.ds(S.es(j)); App.setPct(t, 1, v, ''); }
          t.af = v;
          if (dn(v) > (dn(pp.status) ?? -Infinity)) { pp.status = v; App.toast('Status date moved to ' + D(v)); }
        }, 'progress');
        return;
      }
      if (inp.dataset.scope != null) {
        if (v !== '' && !(+v >= 0)) return App.toast('Enter a quantity of 0 or more');
        App.commit(pp => { const t = pp.tasks.find(o => o.id === id); if (String(+v || '') === String(+t.qty || '')) return false; t.qty = +v || 0; });
        return;
      }
      const pr = P[+inp.dataset.pk]; if (!pr) return;
      if (v !== '' && !Number.isFinite(+v)) return App.toast('Enter a number');
      const t0 = p.tasks.find(o => o.id === id);
      if (!(+t0.qty > 0) && v !== '' && +v > 100) return App.toast('Enter percent points up to 100');
      // the entry is dated at the status date when it falls in this period, else at the period's end
      const d = status >= pr[0] && status <= pr[1] ? status : pr[1];
      App.commit(pp => {
        const t = pp.tasks.find(o => o.id === id);
        t.rec = (t.rec || []).filter(r => !inP(r, pr));
        if (v !== '' && +v) t.rec.push({ d: ds(d), v: +v, ah: '' });
        t.rec.sort((a1, b1) => dn(a1.d) - dn(b1.d));
        if (d > (dn(pp.status) ?? -Infinity)) { pp.status = ds(d); App.toast('Status date moved to ' + D(ds(d))); }
      }, 'progress');
      App._pfocus = [id, inp.dataset.pk];
    };
    tb.onkeydown = e => {
      if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const inp = e.target.closest('input'); if (!inp) return;
      e.preventDefault();
      const trs = $$('tr[data-id]', tb), k = trs.indexOf(inp.closest('tr')), nx = trs[k + (e.key === 'ArrowUp' ? -1 : 1)];
      const key = inp.dataset.scope != null ? '[data-scope]' : inp.dataset.as != null ? '[data-as]' : inp.dataset.af != null ? '[data-af]' : `[data-pk="${inp.dataset.pk}"]`;
      if (nx) { const id = nx.dataset.id; inp.blur(); setTimeout(() => refocus(id, key), 0); } else inp.blur();
    };
    if (App._pgo) { const id = App._pgo; App._pgo = null; const tr = $(`tr[data-id="${id}"]`, el), sc = $('.prs', el);
      if (tr && sc) { sc.scrollTop = Math.max(0, tr.offsetTop - sc.clientHeight / 3); const ci = P.findIndex(isCur); setTimeout(() => refocus(id, ci >= 0 && $('[data-pk]', tr) ? `[data-pk="${ci}"]` : '[data-af]'), 0); } }
    if (App._pfocus) { const [id, pk] = App._pfocus; App._pfocus = null; if (!el.contains(document.activeElement)) refocus(id, `[data-pk="${+pk + 1}"]`); }
    { const sc = $('.prs', el), c = $('th.pq.cur', el); if (sc) { if (App._psl) { sc.scrollLeft = App._psl[0]; sc.scrollTop = App._psl[1]; } else if (c) sc.scrollLeft = Math.max(0, c.offsetLeft - sc.clientWidth + c.offsetWidth + 40); sc.onscroll = () => { App._psl = [sc.scrollLeft, sc.scrollTop]; }; } }
  },

  /* ---------- project calendars ---------- */
  renderCalendars() {
    const el = $('[data-pane=calendars]', App.root), { p } = App;
    const cals = NX.cals(p);
    if (!cals.some(c => c.id === App.calSel)) App.calSel = p.defCal;
    const c = cals.find(x => x.id === App.calSel), ci = cals.indexOf(c);
    const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const useCount = id => p.tasks.filter((t, i) => !App.S.r[i].sum && NX.calOf(p, t).id === id).length;
    const wdText = w => { const o = [1, 2, 3, 4, 5, 6, 0].filter(d => w.includes(d)); return o.length === 7 ? 'Every day' : o.map(d => DN[d]).join(' '); };
    const h2 = v => num(v, 2);
    const H = NX.calHours(c);
    const sel = [...App.sel].filter(id => { const i = p.tasks.findIndex(t => t.id === id); return i >= 0 && !App.S.r[i].sum; });
    // month preview
    const m0 = App.calMonth || (p.start || NX.today()).slice(0, 7);
    const hol = new Map(c.holidays.map(h => [NX.dn(h.d), h.n]));
    const wd = new Set(c.workdays);
    const month = (ym) => {
      const [y, m] = ym.split('-').map(Number), first = Date.UTC(y, m - 1, 1) / NX.DAY, days = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const lead = (NX.dow(first) + 6) % 7;
      let cells = '';
      for (let k = 0; k < lead; k++) cells += '<i></i>';
      for (let d = 0; d < days; d++) { const n = first + d, isH = hol.has(n), w = wd.has(NX.dow(n)) && !isH; cells += `<i class="${w ? 'w' : isH ? 'h' : 'o'}" title="${esc(NX.fmtD(n))}${isH ? ' · ' + esc(hol.get(n) || 'Holiday') : w ? ' · working' : ' · rest day'}">${d + 1}</i>`; }
      return `<div class="mon"><b>${NX.MON[m - 1]} ${y}</b><div class="mg">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<u>${x}</u>`).join('')}${cells}</div></div>`;
    };
    const addM = (ym, k) => { let [y, m] = ym.split('-').map(Number); m += k; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return y + '-' + String(m).padStart(2, '0'); };
    el.innerHTML = `<div class="ph"><div><h2>Project calendar</h2><p class="hint">Each calendar sets working days, shifts with their non-productive and indirect time, and holidays. Productive hours per day turn crew sizes into durations. Assign a calendar to an activity in the Calendar column on the Scheduler tab or in its details.</p></div>
      <div class="pc"><select id="cal-tpl" aria-label="Calendar template">${[['Day shift', 'day'], ['24-hour working', '24h'], ['Other', 'other']].map(([g, k]) => `<optgroup label="${g}">${NX.CAL_TEMPLATES.filter(t => t.g === k).map(t => `<option value="${t.k}" ${t.k === (App.calTpl || '5d') ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</optgroup>`).join('')}</select><button class="btn pri" id="cal-new">New calendar</button></div></div>
    <div class="calw">
      <div class="call">${cals.map(x => { const h = NX.calHours(x), n = useCount(x.id); return `<button class="calc${x.id === c.id ? ' on' : ''}" data-cal="${esc(x.id)}"><b>${esc(x.name)}${x.id === p.defCal ? ' <em class="tag">Default</em>' : ''}</b>
        <span>${esc(wdText(x.workdays))}</span><span>${x.shifts.length} shift${x.shifts.length === 1 ? '' : 's'} · ${h2(h.prod)} productive h/day</span><span>${x.holidays.length} holiday${x.holidays.length === 1 ? '' : 's'} · ${n} activit${n === 1 ? 'y' : 'ies'}</span></button>`; }).join('')}</div>
      <div class="cale">
        <div class="card">
          <div class="ph" style="margin-bottom:8px"><h3>Basis</h3><div class="pc">
            ${c.id === p.defCal ? '<span class="tag">Project default</span>' : '<button class="btn sm" id="cal-def">Make default</button>'}
            <button class="btn sm" id="cal-dup">Duplicate</button>
            ${c.id === p.defCal ? '' : '<button class="btn sm danger" id="cal-del">Delete</button>'}</div></div>
          <div class="cg">
            <label>Calendar name <input data-c="name" value="${esc(c.name)}" required></label>
            <div class="kpis kpis3">
              <div class="kpi"><span>Shift time</span><b>${h2(H.len)} h</b><em>per working day</em></div>
              <div class="kpi"><span>Non-productive</span><b>${h2(H.np)} h</b><em>${H.len ? Math.round(H.np / H.len * 100) : 0}% of shift time</em></div>
              <div class="kpi"><span>Indirect</span><b>${h2(H.ind)} h</b><em>${H.len ? Math.round(H.ind / H.len * 100) : 0}% of shift time</em></div>
              <div class="kpi"><span>Productive</span><b>${h2(H.prod)} h</b><em>${h2(H.prod * c.workdays.length)} h per week</em></div>
            </div>
          </div>
          ${!c.workdays.length || !c.shifts.length ? `<p class="cwarn">${!c.workdays.length ? 'Tick at least one working day. ' : ''}${!c.shifts.length ? 'Add a shift below so this calendar has productive hours; until then 8 hours a day is assumed.' : ''}</p>` : ''}
          <fieldset style="margin-top:10px"><legend>Working days</legend>${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="chk"><input type="checkbox" data-wd="${d}" ${c.workdays.includes(d) ? 'checked' : ''}> ${DN[d]}</label>`).join('')}</fieldset>
        </div>
        <div class="card"><div class="ph" style="margin-bottom:8px"><h3>Shifts, non-productive and indirect time</h3><div class="pc"><button class="btn sm" id="sh-add">Add shift</button></div></div>
          ${c.shifts.map((sh, si) => { const h = NX.shiftHours(sh); return `<div class="shift" data-si="${si}">
            <div class="shh"><input data-sh="name" value="${esc(sh.name)}" aria-label="Shift name" class="shn">
              <label>From <input type="time" data-sh="start" value="${esc(sh.start)}"></label><label>To <input type="time" data-sh="end" value="${esc(sh.end)}"></label>
              <span class="hint" style="margin:0">${h2(h.len)} h shift · ${h2(h.np)} h non-productive · ${h2(h.ind)} h indirect · <b>${h2(h.prod)} h productive</b>${NX.hm(sh.end) <= NX.hm(sh.start) ? ' · ends next day' : ''}</span>
              <button class="btn sm danger" data-shdel="${si}">Remove shift</button></div>
            ${[['np', 'Non-productive time', 'e.g. Toolbox talk, lunch, prayer break', 'No non-productive time.'], ['ind', 'Indirect time', 'e.g. Travel to workface, material handling, housekeeping', 'No indirect time.']].map(([kd, title, ph, none]) => `<div class="pk" data-kd="${kd}"><h4>${title}</h4>
            <table class="tbl np"><thead><tr><th>From</th><th>To</th><th class="r">Hours</th><th>${kd === 'np' ? 'Reason' : 'Activity'}</th><th></th></tr></thead><tbody>
            ${(sh[kd] || []).map((x, ni) => `<tr data-ni="${ni}"><td><input type="time" data-np="from" value="${esc(x.from)}" aria-label="From"></td><td><input type="time" data-np="to" value="${esc(x.to)}" aria-label="To"></td><td class="r">${h2(NX.span(x.from, x.to) / 60)}${NX.inShift(sh, x) ? '' : ' <span class="warn" title="This period is outside the shift">outside shift</span>'}</td>
              <td><input data-np="n" value="${esc(x.n)}" placeholder="${ph}" aria-label="Description"></td><td class="r"><button class="btn sm danger" data-npdel="${ni}">Remove</button></td></tr>`).join('') || `<tr><td colspan="5" class="empty">${none}</td></tr>`}
            </tbody></table>
            <button class="btn sm" data-npadd="${si}">Add ${kd === 'np' ? 'non-productive' : 'indirect'} period</button></div>`).join('')}</div>`; }).join('') || '<p class="hint">No shifts. Add a shift so this calendar has productive hours; until then 8 hours a day is assumed.</p>'}
        </div>
        <div class="card"><h3>Holidays and non-working days</h3>
          <form class="holf" id="hol-form" autocomplete="off"><label>From <input type="date" id="hol-a" required></label><label>To (optional) <input type="date" id="hol-b"></label><label class="grow">Description <input id="hol-n" placeholder="e.g. National Day, shutdown"></label><button class="btn pri" type="submit">Add</button></form>
          <div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Day</th><th>Description</th><th></th></tr></thead><tbody>
          ${c.holidays.slice().sort((a, b) => a.d.localeCompare(b.d)).map(h => `<tr><td>${esc(NX.fmtD(NX.dn(h.d)))}</td><td>${DN[NX.dow(NX.dn(h.d))]}</td><td>${esc(h.n || '')}</td><td class="r"><button class="btn sm danger" data-hdel="${esc(h.d)}">Remove</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">No holidays on this calendar.</td></tr>'}
          </tbody></table></div>
        </div>
        <div class="card"><div class="ph" style="margin-bottom:8px"><h3>Preview</h3><div class="pc"><button class="btn sm" data-mv="-3" aria-label="Earlier months">‹</button><button class="btn sm" data-mv="3" aria-label="Later months">›</button></div></div>
          <div class="mons">${[0, 1, 2].map(k => month(addM(m0, k))).join('')}</div>
          <p class="legend"><i class="w"></i>Working <i class="o"></i>Rest day <i class="h"></i>Holiday</p></div>
        <div class="card"><h3>Activities on this calendar</h3><p class="hint">${useCount(c.id)} activit${useCount(c.id) === 1 ? 'y uses' : 'ies use'} ${esc(c.name)}.${sel.length ? '' : ' Select activities on the Scheduler tab to assign them here in one go.'}</p>
          ${sel.length ? `<button class="btn" id="cal-asg">Assign to the ${sel.length} selected activit${sel.length === 1 ? 'y' : 'ies'}</button>` : ''}
          ${(() => { const rows = p.tasks.map((t, i) => [t, App.S.r[i], i]).filter(([t, x]) => !x.sum && NX.calOf(p, t).id === c.id);
            return rows.length ? `<div class="scroll calacts"><table class="tbl"><thead><tr><th>Code</th><th>Activity</th><th>WBS</th><th>Start</th><th>Finish</th><th class="r">Duration</th><th class="r">Float</th></tr></thead><tbody>
            ${rows.map(([t, x, i]) => `<tr><td class="mono">${esc(t.code)}</td><td><button class="lnk" data-act="goto" data-id="${esc(t.id)}" title="Open on the Scheduler tab">${esc(t.name)}</button></td><td class="mute">${esc(App.S.st.wbs[i])}</td><td>${esc(D(App.S.es(i)))}</td><td>${esc(D(App.S.ef(i)))}</td><td class="r">${x.dur} d</td><td class="r${!x.done && x.tf < 0 ? ' neg' : ''}">${x.done ? 'Done' : x.tf + ' d'}</td></tr>`).join('')}
            </tbody></table></div>` : ''; })()}</div>
      </div>
    </div>`;
    const save = (fn, msg) => { App.commit(p => { const cc = NX.cals(p).find(x => x.id === c.id); fn(cc, p); NX.cals(p); }, 'settings'); if (msg) App.toast(msg); };
    $('#cal-new', el).addEventListener('click', () => {
      const t = NX.CAL_TEMPLATES.find(x => x.k === $('#cal-tpl', el).value) || NX.CAL_TEMPLATES[0];
      App.calTpl = t.k;
      const nc = NX.newCal({ name: t.k === 'custom' ? 'Custom calendar' : t.name, workdays: t.workdays.slice(), shifts: t.shifts() });
      App.calSel = nc.id; App.commit(p => { NX.cals(p).push(nc); }, 'settings');
      App.toast(t.k === 'custom' ? 'Custom calendar added. Name it, tick the working days and add shifts.' : 'Calendar added');
      if (t.k === 'custom') setTimeout(() => { const n = $('[data-pane=calendars] [data-c=name]', App.root); if (n) { n.focus(); n.select(); } }, 0);
    });
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cal) { App.calSel = b.dataset.cal; return App.renderCalendars(); }
      if (b.dataset.mv) { App.calMonth = addM(m0, +b.dataset.mv); return App.renderCalendars(); }
      if (b.id === 'cal-def') return save((cc, p) => { p.defCal = cc.id; for (const t of p.tasks) if (t.cal === cc.id) t.cal = ''; }, `${c.name} is now the default calendar`);
      if (b.id === 'cal-dup') { const nc = JSON.parse(JSON.stringify(c)); nc.id = 'cal-' + NX.uid(); nc.name = c.name + ' (copy)'; App.calSel = nc.id; App.commit(p => { NX.cals(p).splice(ci + 1, 0, nc); }, 'settings'); return App.toast('Calendar duplicated'); }
      if (b.id === 'cal-del') {
        if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = useCount(c.id) ? `Delete; move ${useCount(c.id)} activities to default` : 'Click again to delete'; return; }
        App.calSel = p.defCal; App.commit(p => { p.cals = p.cals.filter(x => x.id !== c.id); for (const t of p.tasks) if (t.cal === c.id) t.cal = ''; }, 'settings'); return App.toast('Calendar deleted');
      }
      if (b.id === 'cal-asg') { const ids = new Set(sel); return save((cc, p) => { for (const t of p.tasks) if (ids.has(t.id)) t.cal = cc.id === p.defCal ? '' : cc.id; }, `Assigned ${sel.length} activit${sel.length === 1 ? 'y' : 'ies'} to ${c.name}`); }
      if (b.id === 'sh-add') return save(cc => { const last = cc.shifts[cc.shifts.length - 1]; cc.shifts.push(last ? { name: 'Night shift', start: last.end, end: last.start, np: [{ from: last.end, to: NX.hhmm(NX.hm(last.end) + 30), n: 'Toolbox talk and permits' }], ind: [] } : { name: 'Day shift', start: '07:00', end: '17:00', np: [], ind: [] }); });
      if (b.dataset.shdel != null) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirm'; return; } return save(cc => { cc.shifts.splice(+b.dataset.shdel, 1); }); }
      if (b.dataset.npadd != null) { const kd = b.closest('[data-kd]').dataset.kd; return save(cc => { const sh = cc.shifts[+b.dataset.npadd]; const st = NX.hm(sh.start) + (kd === 'np' ? 4 : 2) * 60; sh[kd] = sh[kd] || []; sh[kd].push({ from: NX.hhmm(st), to: NX.hhmm(st + 15), n: '' }); }); }
      if (b.dataset.npdel != null) { const si = +b.closest('[data-si]').dataset.si, kd = b.closest('[data-kd]').dataset.kd; return save(cc => { cc.shifts[si][kd].splice(+b.dataset.npdel, 1); }); }
      if (b.dataset.hdel) return save(cc => { cc.holidays = cc.holidays.filter(h => h.d !== b.dataset.hdel); });
    };
    el.onchange = e => {
      const t = e.target;
      if (t.dataset.c === 'name') { const v = t.value.trim(); if (!v) { App.toast('Give the calendar a name'); return App.renderCalendars(); } return save(cc => { cc.name = v; }); }
      if (t.dataset.wd != null) { const w = $$('[data-wd]', el).filter(x => x.checked).map(x => +x.dataset.wd); if (!w.length && c.workdays.length) { App.toast('Keep at least one working day'); return App.renderCalendars(); } return save(cc => { cc.workdays = w; }); }
      const si = t.closest('[data-si]'); if (!si) return;
      const k = +si.dataset.si;
      if (t.dataset.sh) { const v = t.dataset.sh === 'name' ? t.value.trim() || 'Shift' : t.value; if (t.type === 'time' && !v) return App.renderCalendars(); return save(cc => { cc.shifts[k][t.dataset.sh] = v; }); }
      if (t.dataset.np) { const ni = +t.closest('[data-ni]').dataset.ni, kd = t.closest('[data-kd]').dataset.kd; if (t.type === 'time' && !t.value) return App.renderCalendars(); return save(cc => { cc.shifts[k][kd][ni][t.dataset.np] = t.dataset.np === 'n' ? t.value.trim() : t.value; }); }
    };
    $('#hol-form', el).addEventListener('submit', e => {
      e.preventDefault();
      const a = NX.dn($('#hol-a', el).value), b0 = NX.dn($('#hol-b', el).value), n = $('#hol-n', el).value.trim();
      if (a == null) return App.toast('Pick a date');
      const b = b0 != null && b0 >= a ? Math.min(b0, a + 366) : a;
      save(cc => { const have = new Set(cc.holidays.map(h => h.d)); for (let d = a; d <= b; d++) { const s = NX.ds(d); if (!have.has(s)) cc.holidays.push({ d: s, n }); } }, `Added ${b - a + 1} day${b > a ? 's' : ''}`);
    });
  },

  /* ---------- manpower ---------- */
  renderManpower() {
    const el = $('[data-pane=manpower]', App.root), { p } = App;
    const people = p.people || [], equip = p.equip || [], cur = p.currency ? ' ' + p.currency : '', C = p.currency ? ` (${esc(p.currency)})` : '';
    const money = v => (+v || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const big = v => (+v || 0).toLocaleString('en-GB', { maximumFractionDigits: 0 });
    const q = (App.mpq || '').toLowerCase(), cf = App.mpc || '', kf = App.mpk || '';
    const eq = (App.eqq || '').toLowerCase(), ef = App.eqc || '';
    const crewOf = x => x.crew || 'Unassigned';
    const crafts = [...new Set([...people.map(x => x.craft).filter(Boolean), ...NX.CRAFTS])];
    const used = [...new Set(people.map(x => x.craft || 'Unassigned'))].sort();
    const crews = [...new Set(people.map(crewOf))].sort((a, b) => (a === 'Unassigned') - (b === 'Unassigned') || a.localeCompare(b));
    const cats = [...new Set([...NX.EQ_CATS, ...equip.map(x => x.cat).filter(Boolean)])];
    const list = people.filter(x => (!cf || (x.craft || 'Unassigned') === cf) && (!kf || crewOf(x) === kf) && (!q || (x.id + ' ' + x.name + ' ' + x.craft + ' ' + (x.crew || '')).toLowerCase().includes(q)));
    const elist = equip.filter(x => (!ef || x.cat === ef) && (!eq || (x.id + ' ' + x.desc + ' ' + x.cat + ' ' + (x.supplier || '')).toLowerCase().includes(eq)));
    const LC = new Map(people.map(x => [x.id, NX.labourCost(p, x)])), EC = new Map(equip.map(x => [x.id, NX.equipCost(p, x)]));
    const sumRate = g => g.reduce((s, x) => s + (+x.rate || 0), 0);
    const sumOf = (g, m, k) => g.reduce((s, x) => s + (k ? +x[k] || 0 : m.get(x.id).total), 0);
    const by = used.map(c => { const g = people.filter(x => (x.craft || 'Unassigned') === c); const sum = sumRate(g); return { c, n: g.length, avg: g.length ? sum / g.length : 0, sum }; }).sort((a, b) => b.n - a.n || a.c.localeCompare(b.c));
    const sd = NX.dn(p.status) ?? NX.dn(NX.today());
    const onSite = x => { const a = NX.dn(x.mob), b = NX.dn(x.demob); return (a == null || a <= sd) && (b == null || b >= sd) && (a != null || b != null); };
    const crewRows = crews.map(k => {
      const g = people.filter(x => crewOf(x) === k);
      const mix = Object.entries(g.reduce((m, x) => { const c = x.craft || 'Unassigned'; m[c] = (m[c] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${n} ${c}`).join(', ');
      const mobs = g.map(x => NX.dn(x.mob)).filter(v => v != null), dems = g.map(x => NX.dn(x.demob)).filter(v => v != null);
      return { k, g, mix, sum: sumRate(g), md: sumOf(g, LC, 'mobCost') + sumOf(g, LC, 'demobCost'), tot: sumOf(g, LC), mob: mobs.length ? Math.min(...mobs) : null, demob: dems.length ? Math.max(...dems) : null, site: g.filter(onSite).length };
    });
    const catRows = [...new Set(equip.map(x => x.cat || 'Other'))].map(c => { const g = equip.filter(x => (x.cat || 'Other') === c); return { c, n: g.reduce((s, x) => s + (+x.qty || 0), 0), md: sumOf(g, EC, 'mobCost') + sumOf(g, EC, 'demobCost'), tot: sumOf(g, EC), site: g.filter(onSite).reduce((s, x) => s + (+x.qty || 0), 0) }; }).sort((a, b) => b.tot - a.tot);
    const hourly = sumRate(people), nCrews = crews.filter(k => k !== 'Unassigned').length;
    const labMD = sumOf(people, LC, 'mobCost') + sumOf(people, LC, 'demobCost'), eqMD = sumOf(equip, EC, 'mobCost') + sumOf(equip, EC, 'demobCost');
    const labTot = sumOf(people, LC), eqTot = sumOf(equip, EC), units = equip.reduce((s, x) => s + (+x.qty || 0), 0);
    const nextOf = (arr, seq, fn) => fn(Math.max(+seq || 0, arr.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, '')) || 0), 0)) + 1);
    const ph = NX.paidHours(p);
    const basisSel = (v, attrs) => `<select ${attrs}>${NX.EQ_BASIS.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const catSel = (v, attrs) => `<select ${attrs}>${cats.map(c => `<option ${c === v ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
    const num$ = (f, v, lbl) => `<input class="cell r" data-f="${f}" type="number" min="0" step="0.01" value="${esc(v ?? '')}" aria-label="${lbl}">`;
    el.innerHTML = `<div class="ph"><div><h2>Resources</h2><p class="hint">Labour and equipment for the project. Each entry gets a unique ID automatically; IDs are never reused after a deletion. Click any field in a table to change it. Costs are in the project currency${p.currency ? ' (' + esc(p.currency) + ')' : ''}, set in Project setup.</p></div>
      <div class="pc"><label class="inl">Paid hours per working day <input type="number" id="res-ph" min="1" max="24" step="0.25" value="${esc(+p.paidHpd > 0 ? p.paidHpd : '')}" placeholder="${esc(num(NX.paidHoursDefault(p), 2))}" title="Used for labour cost and hourly equipment. Empty uses the default calendar's shift time."></label></div></div>
    <div class="kpis" style="margin-bottom:6px">
      <div class="kpi"><span>Labour headcount</span><b>${people.length}</b><em>${nCrews} crew${nCrews === 1 ? '' : 's'} · ${people.filter(onSite).length} on site at status date</em></div>
      <div class="kpi"><span>Equipment units</span><b>${big(units)}</b><em>${equip.length} line${equip.length === 1 ? '' : 's'} · ${big(equip.filter(onSite).reduce((s, x) => s + (+x.qty || 0), 0))} on site at status date</em></div>
      <div class="kpi"><span>Mob + demob cost</span><b>${big(labMD + eqMD)}</b><em>labour ${big(labMD)} · equipment ${big(eqMD)}${esc(cur)}</em></div>
      <div class="kpi"><span>Planned resource cost</span><b>${big(labTot + eqTot)}</b><em>labour ${big(labTot)} · equipment ${big(eqTot)}${esc(cur)}</em></div>
    </div>
    <p class="hint">Planned cost = time cost between planned mob and demob + mob cost + demob cost. Labour time cost = rate × ${esc(num(ph, 2))} paid h × working days of the default calendar. Equipment by its rate basis: hours use the same paid hours on working days, days, weeks and months use calendar days.</p>

    <section class="rsec"><h3 class="rh">Labour</h3>
    <form class="mpadd card" id="mp-form" autocomplete="off">
      <h3>Add a person</h3>
      <div class="mpf">
        <label>ID<input value="${esc(nextOf(people, p.mpSeq, NX.mpId))}" disabled></label>
        <label>Name<input id="mp-name" required placeholder="Full name"></label>
        <label>Craft type<input id="mp-craft" list="mp-crafts" required placeholder="e.g. Welder"></label>
        <label>Craft rate (per hour${esc(cur)})<input id="mp-rate" type="number" min="0" step="0.01" inputmode="decimal" required placeholder="0.00"></label>
        <label>Crew<input id="mp-crew" list="mp-crews" placeholder="e.g. Piping crew 1" value="${esc(App.mpLastCrew || '')}"></label>
        <label>Planned mob<input id="mp-mob" type="date" value="${esc(App.mpLastMob || '')}"></label>
        <label>Planned demob<input id="mp-demob" type="date" value="${esc(App.mpLastDemob || '')}"></label>
        <label>Mob cost${C}<input id="mp-mc" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${esc(App.mpLastMc || '')}"></label>
        <label>Demob cost${C}<input id="mp-dc" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" value="${esc(App.mpLastDc || '')}"></label>
        <button class="btn pri" type="submit">Add person</button>
      </div>
      <datalist id="mp-crafts">${crafts.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <datalist id="mp-crews">${crews.filter(k => k !== 'Unassigned').map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    </form>
    <div class="mpgrid">
      <div style="min-width:0">
        <div class="pc" style="margin:14px 0 8px"><input type="search" id="mp-q" placeholder="Search ID, name, craft or crew" value="${esc(App.mpq || '')}" aria-label="Search labour">
          <select id="mp-kf" aria-label="Filter by crew"><option value="">All crews</option>${crews.map(c => `<option ${c === kf ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <select id="mp-cf" aria-label="Filter by craft"><option value="">All crafts</option>${used.map(c => `<option ${c === cf ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <span class="hint" style="margin:0">${list.length} of ${people.length} shown</span><button class="btn sm" id="mp-csv" type="button">Export labour CSV</button></div>
        <div class="scroll"><table class="tbl mp" data-kind="people"><thead><tr><th>ID</th><th>Name</th><th>Craft type</th><th>Crew</th><th class="r">Rate / hour</th><th>Planned mob</th><th>Planned demob</th><th class="r">Work days</th><th class="r">Mob cost</th><th class="r">Demob cost</th><th class="r">Planned cost</th><th></th></tr></thead><tbody>
        ${list.map(x => `<tr data-id="${esc(x.id)}" class="${onSite(x) ? 'site' : ''}"><td class="mono">${esc(x.id)}</td>
          <td><input class="cell" data-f="name" value="${esc(x.name)}" aria-label="Name of ${esc(x.id)}"></td>
          <td><input class="cell" data-f="craft" list="mp-crafts" value="${esc(x.craft)}" aria-label="Craft of ${esc(x.id)}"></td>
          <td><input class="cell" data-f="crew" list="mp-crews" value="${esc(x.crew || '')}" placeholder="No crew" aria-label="Crew of ${esc(x.id)}"></td>
          <td class="r">${num$('rate', x.rate, 'Rate of ' + esc(x.id))}</td>
          <td><input class="cell dt" data-f="mob" type="date" value="${esc(x.mob || '')}" aria-label="Planned mob of ${esc(x.id)}"></td>
          <td><input class="cell dt" data-f="demob" type="date" value="${esc(x.demob || '')}" aria-label="Planned demob of ${esc(x.id)}"></td>
          <td class="r">${LC.get(x.id).wd ?? ''}</td>
          <td class="r">${num$('mobCost', x.mobCost || '', 'Mob cost of ' + esc(x.id))}</td>
          <td class="r">${num$('demobCost', x.demobCost || '', 'Demob cost of ' + esc(x.id))}</td>
          <td class="r"><b>${money(LC.get(x.id).total)}</b></td>
          <td class="r"><button class="btn sm danger" data-del="${esc(x.id)}">Delete</button></td></tr>`).join('') || `<tr><td colspan="12" class="empty">${people.length ? 'Nobody matches the search.' : 'No people yet. Add the first person above.'}</td></tr>`}
        </tbody>${list.length ? `<tfoot><tr><td colspan="8"><b>Total of shown</b></td><td class="r"><b>${money(sumOf(list, LC, 'mobCost'))}</b></td><td class="r"><b>${money(sumOf(list, LC, 'demobCost'))}</b></td><td class="r"><b>${money(sumOf(list, LC))}</b></td><td></td></tr></tfoot>` : ''}</table></div>
        <p class="hint">Rows shaded green are planned to be on site at the status date.</p>
      </div>
      <div class="mpside">
        <div class="card"><h3>Crew summary</h3><table class="tbl crews" style="margin-top:6px"><thead><tr><th>Crew</th><th class="r">People</th><th class="r">Planned cost</th></tr></thead><tbody>
          ${crewRows.map(c => `<tr><td><button class="lnk" data-kf="${esc(c.k)}">${esc(c.k)}</button><small>${esc(c.mix)}</small><small>${c.mob != null || c.demob != null ? `Mob ${c.mob != null ? esc(D(c.mob)) : '–'} → demob ${c.demob != null ? esc(D(c.demob)) : '–'}` : 'No mob dates'} · ${c.site} on site</small><small>${money(c.sum)} per hour · mob + demob ${money(c.md)}</small></td><td class="r">${c.g.length}</td><td class="r">${money(c.tot)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No people yet.</td></tr>'}
          </tbody>${crewRows.length ? `<tfoot><tr><td><b>Total</b></td><td class="r"><b>${people.length}</b></td><td class="r"><b>${money(labTot)}</b></td></tr></tfoot>` : ''}</table></div>
        <div class="card"><h3>By craft</h3><table class="tbl" style="margin-top:6px"><thead><tr><th>Craft</th><th class="r">People</th><th class="r">Avg rate</th><th class="r">Cost / hour</th></tr></thead><tbody>
          ${by.map(b => `<tr><td><button class="lnk" data-cf="${esc(b.c)}">${esc(b.c)}</button></td><td class="r">${b.n}</td><td class="r">${money(b.avg)}</td><td class="r">${money(b.sum)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No people yet.</td></tr>'}
          </tbody>${by.length ? `<tfoot><tr><td><b>Total</b></td><td class="r"><b>${people.length}</b></td><td class="r"><b>${people.length ? money(hourly / people.length) : ''}</b></td><td class="r"><b>${money(hourly)}</b></td></tr></tfoot>` : ''}</table></div>
      </div>
    </div></section>

    <section class="rsec"><h3 class="rh">Equipment, cranes and rentals</h3>
    <form class="mpadd card" id="eq-form" autocomplete="off">
      <h3>Add equipment</h3>
      <div class="mpf eqf">
        <label>ID<input value="${esc(nextOf(equip, p.eqSeq, NX.eqId))}" disabled></label>
        <label class="w2">Description<input id="eq-desc" required placeholder="e.g. 100 t crawler crane"></label>
        <label>Category${catSel(App.eqLastCat || 'Crane', 'id="eq-cat"')}</label>
        <label>Supplier<input id="eq-sup" placeholder="Optional"></label>
        <label>Quantity<input id="eq-qty" type="number" min="0" step="1" value="1" required></label>
        <label>Rate${C}<input id="eq-rate" type="number" min="0" step="0.01" inputmode="decimal" required placeholder="0.00"></label>
        <label>Rate basis${basisSel(App.eqLastBasis || 'day', 'id="eq-basis"')}</label>
        <label>Planned mob<input id="eq-mob" type="date"></label>
        <label>Planned demob<input id="eq-demob" type="date"></label>
        <label>Mob cost${C}<input id="eq-mc" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"></label>
        <label>Demob cost${C}<input id="eq-dc" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"></label>
        <button class="btn pri" type="submit">Add equipment</button>
      </div>
    </form>
    <div class="mpgrid">
      <div style="min-width:0">
        <div class="pc" style="margin:14px 0 8px"><input type="search" id="eq-q" placeholder="Search ID, description or supplier" value="${esc(App.eqq || '')}" aria-label="Search equipment">
          <select id="eq-cf" aria-label="Filter by category"><option value="">All categories</option>${cats.filter(c => equip.some(x => x.cat === c)).map(c => `<option ${c === ef ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <span class="hint" style="margin:0">${elist.length} of ${equip.length} shown</span><button class="btn sm" id="eq-csv" type="button">Export equipment CSV</button></div>
        <div class="scroll"><table class="tbl mp eq" data-kind="equip"><thead><tr><th>ID</th><th>Description</th><th>Category</th><th>Supplier</th><th class="r">Qty</th><th class="r">Rate</th><th>Basis</th><th>Planned mob</th><th>Planned demob</th><th class="r">Days</th><th class="r">Mob cost</th><th class="r">Demob cost</th><th class="r">Planned cost</th><th></th></tr></thead><tbody>
        ${elist.map(x => `<tr data-id="${esc(x.id)}" class="${onSite(x) ? 'site' : ''}"><td class="mono">${esc(x.id)}</td>
          <td><input class="cell" data-f="desc" value="${esc(x.desc)}" aria-label="Description of ${esc(x.id)}"></td>
          <td>${catSel(x.cat, `class="cell" data-f="cat" aria-label="Category of ${esc(x.id)}"`)}</td>
          <td><input class="cell" data-f="supplier" value="${esc(x.supplier || '')}" aria-label="Supplier of ${esc(x.id)}"></td>
          <td class="r"><input class="cell r qty" data-f="qty" type="number" min="0" step="1" value="${esc(x.qty)}" aria-label="Quantity of ${esc(x.id)}"></td>
          <td class="r">${num$('rate', x.rate, 'Rate of ' + esc(x.id))}</td>
          <td>${basisSel(x.basis, `class="cell" data-f="basis" aria-label="Rate basis of ${esc(x.id)}"`)}</td>
          <td><input class="cell dt" data-f="mob" type="date" value="${esc(x.mob || '')}" aria-label="Planned mob of ${esc(x.id)}"></td>
          <td><input class="cell dt" data-f="demob" type="date" value="${esc(x.demob || '')}" aria-label="Planned demob of ${esc(x.id)}"></td>
          <td class="r">${EC.get(x.id).cd ?? ''}</td>
          <td class="r">${num$('mobCost', x.mobCost || '', 'Mob cost of ' + esc(x.id))}</td>
          <td class="r">${num$('demobCost', x.demobCost || '', 'Demob cost of ' + esc(x.id))}</td>
          <td class="r"><b>${money(EC.get(x.id).total)}</b></td>
          <td class="r"><button class="btn sm danger" data-edel="${esc(x.id)}">Delete</button></td></tr>`).join('') || `<tr><td colspan="14" class="empty">${equip.length ? 'Nothing matches the search.' : 'No equipment yet. Add cranes, machinery and rentals above.'}</td></tr>`}
        </tbody>${elist.length ? `<tfoot><tr><td colspan="10"><b>Total of shown</b></td><td class="r"><b>${money(sumOf(elist, EC, 'mobCost'))}</b></td><td class="r"><b>${money(sumOf(elist, EC, 'demobCost'))}</b></td><td class="r"><b>${money(sumOf(elist, EC))}</b></td><td></td></tr></tfoot>` : ''}</table></div>
        <p class="hint">Mob and demob cost are for the whole line, whatever the quantity. Days counts calendar days from mob to demob, both included.</p>
      </div>
      <div class="mpside">
        <div class="card"><h3>Equipment summary</h3><table class="tbl crews" style="margin-top:6px"><thead><tr><th>Category</th><th class="r">Units</th><th class="r">Planned cost</th></tr></thead><tbody>
          ${catRows.map(c => `<tr><td><button class="lnk" data-ecf="${esc(c.c)}">${esc(c.c)}</button><small>${big(c.site)} on site · mob + demob ${money(c.md)}</small></td><td class="r">${big(c.n)}</td><td class="r">${money(c.tot)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No equipment yet.</td></tr>'}
          </tbody>${catRows.length ? `<tfoot><tr><td><b>Total</b></td><td class="r"><b>${big(units)}</b></td><td class="r"><b>${money(eqTot)}</b></td></tr></tfoot>` : ''}</table></div>
      </div>
    </div></section>`;
    const val = id => $(id, el).value.trim();
    const dateErr = (a, b) => a && b && NX.dn(b) < NX.dn(a);
    $('#res-ph', el).addEventListener('change', e => { const v = parseFloat(e.target.value); App.commit(p => { p.paidHpd = v > 0 ? Math.min(24, v) : ''; }, 'settings'); });
    $('#mp-form', el).addEventListener('submit', e => {
      e.preventDefault();
      const name = val('#mp-name'), craft = val('#mp-craft'), rate = parseFloat(val('#mp-rate')), crew = val('#mp-crew'), mob = val('#mp-mob'), demob = val('#mp-demob'), mobCost = parseFloat(val('#mp-mc')) || 0, demobCost = parseFloat(val('#mp-dc')) || 0;
      if (!name || !craft || !(rate >= 0)) return App.toast('Enter a name, a craft type and a rate');
      if (dateErr(mob, demob)) return App.toast('Demob must be on or after mob');
      Object.assign(App, { mpLastCrew: crew, mpLastMob: mob, mpLastDemob: demob, mpLastMc: mobCost || '', mpLastDc: demobCost || '' });
      let made;
      App.commit(p => { made = NX.addPerson(p, { name, craft, rate, crew, mob, demob, mobCost, demobCost }); }, 'settings');
      App.toast(`Added ${made.id} ${made.name}${crew ? ' to ' + crew : ''}`);
      setTimeout(() => { const n = $('#mp-name', App.root); if (n) n.focus(); }, 0);
    });
    $('#eq-form', el).addEventListener('submit', e => {
      e.preventDefault();
      const o = { desc: val('#eq-desc'), cat: val('#eq-cat'), supplier: val('#eq-sup'), qty: parseFloat(val('#eq-qty')), rate: parseFloat(val('#eq-rate')), basis: val('#eq-basis'), mob: val('#eq-mob'), demob: val('#eq-demob'), mobCost: parseFloat(val('#eq-mc')) || 0, demobCost: parseFloat(val('#eq-dc')) || 0 };
      if (!o.desc || !(o.rate >= 0) || !(o.qty >= 0)) return App.toast('Enter a description, a quantity and a rate');
      if (dateErr(o.mob, o.demob)) return App.toast('Demob must be on or after mob');
      App.eqLastCat = o.cat; App.eqLastBasis = o.basis;
      let made;
      App.commit(p => { made = NX.addEquip(p, o); }, 'settings');
      App.toast(`Added ${made.id} ${made.desc}`);
      setTimeout(() => { const n = $('#eq-desc', App.root); if (n) n.focus(); }, 0);
    });
    const live = (sel, key) => $(sel, el).addEventListener('input', e => { App[key] = e.target.value; const pos = e.target.selectionStart; App.renderManpower(); const n = $(sel, el); n.focus(); n.setSelectionRange(pos, pos); });
    live('#mp-q', 'mpq'); live('#eq-q', 'eqq');
    $('#mp-cf', el).addEventListener('change', e => { App.mpc = e.target.value; App.renderManpower(); });
    $('#mp-kf', el).addEventListener('change', e => { App.mpk = e.target.value; App.renderManpower(); });
    $('#eq-cf', el).addEventListener('change', e => { App.eqc = e.target.value; App.renderManpower(); });
    el.onclick = e => {
      const c = e.target.closest('[data-cf]'); if (c) { App.mpc = App.mpc === c.dataset.cf ? '' : c.dataset.cf; App.renderManpower(); return; }
      const k = e.target.closest('[data-kf]'); if (k) { App.mpk = App.mpk === k.dataset.kf ? '' : k.dataset.kf; App.renderManpower(); return; }
      const g = e.target.closest('[data-ecf]'); if (g) { App.eqc = App.eqc === g.dataset.ecf ? '' : g.dataset.ecf; App.renderManpower(); return; }
      const b = e.target.closest('[data-del],[data-edel]'); if (!b) return;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirm'; return; }
      const id = b.dataset.del || b.dataset.edel, key = b.dataset.del ? 'people' : 'equip';
      App.commit(p => { p[key] = (p[key] || []).filter(x => x.id !== id); }, 'settings');
      App.toast(`Deleted ${id}`);
    };
    for (const tb of $$('table.mp', el)) tb.addEventListener('change', e => {
      const inp = e.target.closest('.cell'); if (!inp) return;
      const key = tb.dataset.kind, id = inp.closest('tr').dataset.id, f = inp.dataset.f;
      let v = inp.value.trim();
      const x0 = (p[key] || []).find(o => o.id === id);
      if ((f === 'name' || f === 'desc') && !v) { App.toast('This cannot be empty'); return App.renderManpower(); }
      if (['rate', 'qty', 'mobCost', 'demobCost'].includes(f)) { v = v === '' && f !== 'rate' && f !== 'qty' ? 0 : parseFloat(v); if (!(v >= 0)) { App.toast('Enter 0 or more'); return App.renderManpower(); } }
      if (f === 'mob' && dateErr(v, x0.demob)) { App.toast('Mob must be on or before demob'); return App.renderManpower(); }
      if (f === 'demob' && dateErr(x0.mob, v)) { App.toast('Demob must be on or after mob'); return App.renderManpower(); }
      App.commit(p => { const x = p[key].find(o => o.id === id); if (x) x[f] = v; }, 'settings');
    });
    $('#mp-csv', el).addEventListener('click', () => { const t = NX.toCSV(NX.manpowerRows(p)); saveFile(App.fname('csv').replace(/\.csv$/, '-labour.csv'), t, t); });
    $('#eq-csv', el).addEventListener('click', () => { const t = NX.toCSV(NX.equipRows(p)); saveFile(App.fname('csv').replace(/\.csv$/, '-equipment.csv'), t, t); });
  },

  /* ---------- DCI: document control index ---------- */
  renderDci() {
    const el = $('[data-pane=dci]', App.root), { p, S } = App;
    const docs = p.docs || []; docs.forEach(NX.dciNorm);
    const T = new Map(p.tasks.map(t => [t.id, t]));
    const q = (App.dq || '').toLowerCase(), fd = App.dd || '', fs = App.ds || '', ft = App.dt || '', fi = App.di || '';
    const L = NX.dciLatest, st = k => NX.dciStatus(k), D = v => v ? NX.fmtD(NX.dn(v)) : '';
    const discs = [...new Set([...NX.DCI_DISC, ...docs.map(d => d.disc).filter(Boolean)])];
    const types = [...new Set([...NX.DCI_TYPES, ...docs.map(d => d.type).filter(Boolean)])];
    const origs = [...new Set([...NX.DCI_ORIG, ...docs.map(d => d.orig).filter(Boolean)])];
    const tname = id => { const t = T.get(id); return t ? (t.code ? t.code + ' ' : '') + t.name : ''; };
    const lines = new Map(docs.map(d => [d.id, NX.dciLines(p, S, d)]));
    const nextOf = d => lines.get(d.id).find(x => !x.issued && !x.skip) || null;
    const ref = NX.dn(p.status) ?? NX.dn(NX.today());
    const due30 = d => { const n = nextOf(d); return n && !n.late && n.pd && NX.dn(n.pd) <= ref + 30; };
    const state = d => { const n = nextOf(d); return !n ? 'done' : n.late ? 'late' : !d.revs.length ? 'none' : 'open'; };
    const list = docs.filter(d => { const r = L(d) || {}; return (!fd || d.disc === fd) && (!ft || d.type === ft) && (!fs || r.status === fs) && (!fi || (fi === 'due' ? due30(d) : state(d) === fi)) && (!q || [d.no, d.title, d.disc, d.type, d.orig, r.rev, r.name, d.remarks, tname(d.act)].join(' ').toLowerCase().includes(q)); });
    const cnt = g => docs.filter(d => { const r = L(d); return r && st(r.status)[2] === g; }).length;
    const files = docs.reduce((a, d) => a.concat(d.revs.filter(r => r.key || r.sample)), []), bytes = files.reduce((a, r) => a + (+r.size || 0), 0);
    const late = docs.filter(d => state(d) === 'late').length, dueN = docs.filter(due30).length, planned = docs.reduce((a, d) => a + lines.get(d.id).length, 0), issuedN = docs.reduce((a, d) => a + d.revs.length, 0);
    const inSched = docs.some(d => d.plan.some(e => e.tid && T.has(e.tid)));
    const opt = (arr, v) => arr.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
    const sOpt = (v, short) => NX.statuses().map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''} title="${esc(l)}">${k}${short ? '' : ': ' + esc(l)}</option>`).join('');
    const pOpt = (v, custom) => NX.DCI_PLANS.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('') + (custom ? `<option value="custom" selected>${esc(custom)}</option>` : '') + '<option value="edit">Custom…</option>';
    const leaves = p.tasks.filter((t, i) => !(S.r[i] && S.r[i].sum) && !t.dciDoc);
    const aOpt = v => `<option value="">None</option>` + leaves.map(t => `<option value="${esc(t.id)}" ${t.id === v ? 'selected' : ''}>${esc(((t.code ? t.code + ' ' : '') + t.name).slice(0, 70))}</option>`).join('');
    const nextCell = d => {
      const n = nextOf(d);
      if (!n) return d.plan.length ? '<span class="dst s-ok">All issued</span>' : '<span class="mute">No plan</span>';
      return `<b class="mono">${esc(n.rev)}</b> ${esc(n.status)}<br><small class="mono">${n.pd ? 'Plan ' + esc(D(n.pd)) : 'No date'}${n.fd && n.fd !== n.pd ? ' · Fcst ' + esc(D(n.fd)) : ''}</small>${n.late ? ' <span class="dst s-late">Overdue</span>' : n.slip ? ' <span class="dst s-hold">Slipping</span>' : ''}`;
    };
    const iso = NX.isoOn(p);
    const C = ['no', 'title', 'disc', 'type', 'orig', 'plan', 'prep', 'rv', 'pd', 'act', 'remarks'];
    const dr = App.dciDraft || (App.dciDraft = {});
    const cf = NX.isoCfg(p), PK = iso ? cf.seg.filter(k => k !== 'project' && k !== 'num') : [];
    const newSrc = () => ({ orig: dr.orig || App.dLastOrig || 'In-house engineering', type: dr.type || App.dLastType || 'Drawing', disc: dr.disc || App.dLastDisc || 'Piping' });
    const newF = () => Object.assign(NX.isoFields(p, newSrc()), dr.parts || {});
    App.dciNewF = newF;
    const stOpt = v => (v && !NX.statuses().some(x => x[0] === v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : '') + NX.statuses().map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''} title="${esc(l)}">${esc(k)} - ${esc(l)}</option>`).join('');
    const regRow = (d, nw) => {
      const g = f => nw ? (dr[f] ?? '') : f === 'pd' ? ((d.plan[0] || {}).pd || '') : d[f] ?? '';
      const key = nw ? (dr.plan || App.dLastPlan || 'ab0') : NX.dciPlanKey(d), dt = nw ? (dr.type || App.dLastType || 'Drawing') : d.type;
      const [a, b] = NX.dciDur(dt), lb = nw ? 'new document' : d.no;
      const why = iso && !nw ? NX.isoCheck(p, d.no) : '', fp = iso ? (nw ? newF() : NX.docParts(p, d)) : {};
      const cur = nw ? null : L(d), first = nw ? null : d.plan[0];
      const rev = nw ? '' : cur ? cur.rev : first ? first.rev : '', st = nw ? (dr.st || (NX.DCI_PLANS.find(x => x[0] === key) || NX.DCI_PLANS[0])[2][0][1]) : cur ? cur.status : first ? first.status : '';
      const noCell = iso
        ? `<span class="dno${why ? ' dwb' : ''}"><input class="cell mono ro${why ? ' bad' : ''}" data-f="no" value="${esc(nw ? '' : d.no)}" readonly ${nw ? `placeholder="${esc(NX.isoNext(p, fp))}"` : ''} title="${esc(why || 'Numbered from the codes in this row')}" aria-label="Document number of ${esc(lb)}">${why ? `<button type="button" class="dnb" data-build="${esc(d.id)}" title="Renumber to the format" aria-label="Renumber ${esc(d.no)}">#</button>` : ''}</span>`
        : `<input class="cell mono" data-f="no" value="${esc(g('no'))}" ${nw ? 'placeholder="Document no."' : ''} aria-label="Document number of ${esc(lb)}">`;
      return `<tr data-id="${nw ? '' : esc(d.id)}" class="${nw ? 'new' : ''}"><td class="rn">${nw ? '+' : docs.indexOf(d) + 1}</td>
      <td class="xno">${noCell}</td>
      ${PK.map(k => `<td class="xs" title="${esc(((cf[k].find(x => x[0] === fp[k]) || [])[1]) || '')}"><span class="xv mono">${esc(fp[k] || '')}</span><select class="cell" data-p="${k}" aria-label="${esc(NX.numName(cf, k))} of ${esc(lb)}">${cf[k].map(([c, ds]) => `<option value="${esc(c)}" ${c === fp[k] ? 'selected' : ''}>${esc(c)}${ds ? ' - ' + esc(ds) : ''}</option>`).join('')}</select></td>`).join('')}
      <td><input class="cell" data-f="title" value="${esc(g('title'))}" ${nw ? 'placeholder="Type a title to add a document"' : ''} aria-label="Title of ${esc(lb)}"></td>
      <td><select class="cell" data-f="disc" aria-label="Discipline of ${esc(lb)}">${opt(discs, nw ? dr.disc || App.dLastDisc || 'Piping' : d.disc)}</select></td>
      <td><select class="cell" data-f="type" aria-label="Type of ${esc(lb)}">${opt(types, dt)}</select></td>
      <td><select class="cell" data-f="orig" aria-label="Originator of ${esc(lb)}">${opt(origs, nw ? dr.orig || App.dLastOrig || 'In-house engineering' : d.orig)}</select></td>
      <td class="c mono ${cur ? '' : 'mute'}" title="${cur ? 'Current revision' : 'First planned revision'}">${esc(rev)}</td>
      <td><select class="cell" data-f="status" ${!nw && !cur && !first ? 'disabled' : ''} aria-label="Status of ${esc(lb)}">${stOpt(st)}</select></td>
      <td class="xf">${nw ? '' : `${cur && (cur.key || cur.sample) ? `<button type="button" class="lnk dl" data-dl="${esc(d.id)}" data-ri="${d.revs.indexOf(cur)}" title="Download ${esc(cur.name)}">${esc(cur.name)}</button>` : ''}<button type="button" class="btn sm${cur && (cur.key || cur.sample) ? '' : ' pri'}" data-nrev="${esc(d.id)}" title="Upload a file into a revision of ${esc(d.no)}">${cur && (cur.key || cur.sample) ? 'Files' : 'Upload'}</button>`}</td>
      <td><select class="cell" data-f="plan" aria-label="Revision plan of ${esc(lb)}">${nw ? NX.DCI_PLANS.map(([k, l]) => `<option value="${k}" ${k === key ? 'selected' : ''}>${esc(l)}</option>`).join('') : pOpt(key, key === 'custom' || key === '' ? NX.dciPlanText(d) || 'No plan' : '')}</select></td>
      <td class="r"><input class="cell num" type="number" min="1" data-f="prep" value="${esc(nw ? dr.prep || '' : d.prep)}" placeholder="${a}" aria-label="Prep days of ${esc(lb)}"></td>
      <td class="r"><input class="cell num" type="number" min="1" data-f="rv" value="${esc(nw ? dr.rv || '' : d.rv)}" placeholder="${b}" aria-label="Review days of ${esc(lb)}"></td>
      <td>${App.dmyHTML(`data-f="pd" aria-label="Planned first issue of ${esc(lb)}"`, g('pd'))}</td>
      <td><select class="cell" data-f="act" aria-label="Activity that needs ${esc(lb)}">${aOpt(nw ? dr.act || '' : d.act)}</select></td>
      <td><input class="cell" data-f="remarks" value="${esc(g('remarks'))}" aria-label="Remarks for ${esc(lb)}"></td>
      <td class="c">${nw ? '' : `<button class="xdel" data-ddel="${esc(d.id)}" title="Delete ${esc(d.no)}" aria-label="Delete ${esc(d.no)}">×</button>`}</td></tr>`;
    };
    const HD = ['Document no.', ...PK.map(k => NX.numName(cf, k)), 'Title', 'Discipline', 'Type', 'Originator', 'Rev', 'Status', 'File', 'Revision plan', 'Prep d', 'Review d', 'Planned first issue', 'Needed by', 'Remarks', ''];
    const colL = i => { let t = ''; i++; while (i) { const m = (i - 1) % 26; t = String.fromCharCode(65 + m) + t; i = (i - m - 1) / 26; } return t; };
    const isoBad = iso ? docs.filter(d => NX.isoCheck(p, d.no)).length : 0;
    const regHTML = () => `<div class="pc dci-tb"><button class="btn" id="dci-num" title="Document Numbering Philosophy, in Project setup">Numbering ${iso ? `<em class="tag mono">${esc(NX.isoExample(NX.isoCfg(p)))}</em>` : '<em class="tag">Not set up</em>'}</button><button class="btn" id="dci-tpl">Download template</button><button class="btn" id="dci-up">Import</button><button class="btn" id="dci-xl">Export to Excel</button><span class="hint" style="margin:0">${docs.length} documents${isoBad ? ` · <b class="bad">${isoBad} not to the numbering format</b>` : ''}</span></div>
    <div class="xlw"><table class="xl dcig"><thead><tr class="xlc"><th class="rn"></th>${HD.map((h, i) => `<th>${h ? colL(i) : ''}</th>`).join('')}</tr><tr class="xlh"><th class="rn"></th>${HD.map((h, i) => `<th class="${i === 0 ? 'xno' : ''}${PK.length && i > 0 && i <= PK.length ? ' xp' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>
    ${docs.map(d => regRow(d)).join('')}${regRow(null, true)}
    </tbody></table></div>`;
    const reg = (App.dciView || 'reg') === 'reg';
    el.innerHTML = `<div class="ph"><div><h2>Document Control Index</h2></div>
      <div class="pc"><div class="seg" role="group" aria-label="View">${[['reg', 'Register'], ['st', 'Status &amp; files']].map(([k, l]) => `<button class="btn${(App.dciView || 'reg') === k ? ' on' : ''}" data-dv="${k}" aria-pressed="${(App.dciView || 'reg') === k}">${l}</button>`).join('')}</div><button class="btn pri" id="dci-plan">${inSched ? 'Update scheduler' : 'Plan in scheduler'}</button></div></div>
    ${reg ? regHTML() : `
    <div class="kpis" style="margin-bottom:10px">
      <div class="kpi"><span>Documents</span><b>${docs.length}</b><em>${issuedN} of ${planned} planned issues done</em></div>
      <div class="kpi"><span>Issued for construction</span><b>${cnt('ok')}</b><em>IFC, AFC or as-built at current revision</em></div>
      <div class="kpi"><span>Overdue issues</span><b class="${late ? 'bad' : ''}">${late}</b><em>planned date passed, not issued</em></div>
      <div class="kpi"><span>Due in 30 days</span><b>${dueN}</b><em>next planned issue within 30 days of the status date</em></div>
      <div class="kpi"><span>Files stored</span><b>${files.length}</b><em>${fmtSize(bytes) || '0 B'}</em></div>
    </div>
    ${docs.length ? (() => {
      const stc = NX.statuses().map(([k, l, g]) => [k, l, g, docs.filter(d => (L(d) || {}).status === k).length]).filter(x => x[3]);
      const none = docs.filter(d => !L(d)).length;
      const dRows = [...new Set(docs.map(d => d.disc || 'Other'))].map(dc => {
        const ds = docs.filter(d => (d.disc || 'Other') === dc), pl = ds.reduce((a, d) => a + lines.get(d.id).filter(x => !x.skip).length, 0), is = ds.reduce((a, d) => a + d.revs.length, 0);
        const ifc = ds.filter(d => { const r = L(d); return r && st(r.status)[2] === 'ok'; }).length, lt = ds.filter(d => state(d) === 'late').length, dn = ds.filter(d => state(d) === 'done').length;
        return { dc, n: ds.length, pl, is, ifc, lt, dn, pct: pl ? is / pl : 0 };
      });
      const tot = dRows.reduce((a, x) => ({ n: a.n + x.n, pl: a.pl + x.pl, is: a.is + x.is, ifc: a.ifc + x.ifc, lt: a.lt + x.lt, dn: a.dn + x.dn }), { n: 0, pl: 0, is: 0, ifc: 0, lt: 0, dn: 0 });
      const bar = v => `<div class="pbar"><i style="width:${Math.round(v * 100)}%"></i></div>`;
      const pc = v => Math.round(v * 100) + '%';
      return `<div class="dci-sum card"><div class="dci-st"><h3>Status summary <small class="mute">${docs.length} documents, current revision</small></h3>
        <div class="stbar" role="img" aria-label="Documents by status">${stc.map(([k, l, g, n]) => `<span class="s-${g}" style="flex:${n}" title="${esc(k + ': ' + l + ', ' + n)}"></span>`).join('')}${none ? `<span class="s-none" style="flex:${none}" title="Not issued yet, ${none}"></span>` : ''}</div>
        <div class="stchips">${stc.map(([k, l, g, n]) => `<button type="button" class="stchip ${fs === k ? 'on' : ''}" data-fst="${k}" title="${esc(l)}: show only these"><span class="dst s-${g}">${k}</span> <b>${n}</b> <small>${esc(l)}</small></button>`).join('')}${none ? `<button type="button" class="stchip ${fi === 'none' ? 'on' : ''}" data-fnone="1"><span class="dst s-void">None</span> <b>${none}</b> <small>Not issued yet</small></button>` : ''}</div></div>
        <div class="dci-dp"><h3>Progress by discipline <small class="mute">planned issues done</small></h3>
        <div class="scroll"><table class="tbl hist dsum"><thead><tr><th>Discipline</th><th class="r">Docs</th><th class="r">Issues done</th><th>Progress</th><th class="r">IFC / AFC</th><th class="r">All issued</th><th class="r">Overdue</th></tr></thead><tbody>
        ${dRows.map(x => `<tr class="${fd === x.dc ? 'on' : ''}"><td><button type="button" class="lnk" data-fdisc="${esc(x.dc)}" title="Show only ${esc(x.dc)}">${esc(x.dc)}</button></td><td class="r">${x.n}</td><td class="r">${x.is} / ${x.pl}</td><td class="nowrap">${bar(x.pct)} <small>${pc(x.pct)}</small></td><td class="r">${x.ifc} <small class="mute">${pc(x.n ? x.ifc / x.n : 0)}</small></td><td class="r">${x.dn}</td><td class="r">${x.lt ? `<b class="bad">${x.lt}</b>` : '0'}</td></tr>`).join('')}
        <tr class="tot"><td><b>Total</b></td><td class="r"><b>${tot.n}</b></td><td class="r"><b>${tot.is} / ${tot.pl}</b></td><td class="nowrap">${bar(tot.pl ? tot.is / tot.pl : 0)} <small><b>${pc(tot.pl ? tot.is / tot.pl : 0)}</b></small></td><td class="r"><b>${tot.ifc}</b> <small class="mute">${pc(tot.n ? tot.ifc / tot.n : 0)}</small></td><td class="r"><b>${tot.dn}</b></td><td class="r">${tot.lt ? `<b class="bad">${tot.lt}</b>` : '0'}</td></tr></tbody></table></div></div></div>`;
    })() : ''}
    <div class="cnote" id="dci-note"><b>Where files are kept.</b> Uploaded files are saved in this browser on this device, not on a server. The project backup (JSON) holds the register but not the files, so keep your originals or download them before clearing browser data.</div>
    <div class="pc" style="margin:14px 0 8px"><input type="search" id="dci-q" placeholder="Search number, title or file name" value="${esc(App.dq || '')}" aria-label="Search documents">
      <select id="dci-fd" aria-label="Filter by discipline"><option value="">All disciplines</option>${opt(discs.filter(x => docs.some(d => d.disc === x)), fd)}</select>
      <select id="dci-ft" aria-label="Filter by type"><option value="">All types</option>${opt(types.filter(x => docs.some(d => d.type === x)), ft)}</select>
      <select id="dci-fs" aria-label="Filter by status"><option value="">All statuses</option>${NX.statuses().filter(([k]) => docs.some(d => (L(d) || {}).status === k)).map(([k, l]) => `<option value="${k}" ${k === fs ? 'selected' : ''}>${k}: ${esc(l)}</option>`).join('')}</select>
      <select id="dci-fi" aria-label="Filter by issue progress">${[['', 'All issue progress'], ['late', 'Overdue'], ['due', 'Due in 30 days'], ['none', 'Not issued yet'], ['open', 'In progress'], ['done', 'All issued']].map(([k, l]) => `<option value="${k}" ${k === fi ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="hint" style="margin:0">${list.length} of ${docs.length} shown</span></div>
    <div class="scroll"><table class="tbl mp dci" data-kind="docs"><thead><tr><th>Document no.</th><th>Title</th><th>Discipline</th><th>Type</th><th>Originator</th><th>Revision plan</th><th class="r" title="Working days to prepare the first issue">Prep d</th><th class="r" title="Working days for review and reissue">Review d</th><th>Needed by</th><th>Current</th><th>Next issue</th><th>Files</th><th></th></tr></thead><tbody>
    ${list.map(d => { const r = L(d) || {}, key = NX.dciPlanKey(d), up = d.revs.filter(x => x.key || x.sample).length; return `<tr data-id="${esc(d.id)}" class="${state(d) === 'late' ? 'late' : ''}">
      <td><input class="cell mono" data-f="no" value="${esc(d.no)}" aria-label="Document number"></td>
      <td><input class="cell" data-f="title" value="${esc(d.title)}" aria-label="Title of ${esc(d.no)}"></td>
      <td><select class="cell" data-f="disc" aria-label="Discipline of ${esc(d.no)}">${opt(discs, d.disc)}</select></td>
      <td><select class="cell" data-f="type" aria-label="Type of ${esc(d.no)}">${opt(types, d.type)}</select></td>
      <td><select class="cell" data-f="orig" aria-label="Originator of ${esc(d.no)}">${opt(origs, d.orig)}</select></td>
      <td><select class="cell" data-f="plan" aria-label="Revision plan of ${esc(d.no)}">${pOpt(key, key === 'custom' || key === '' ? NX.dciPlanText(d) || 'No plan' : '')}</select></td>
      <td class="r"><input class="cell num" type="number" min="1" data-f="prep" value="${esc(d.prep)}" aria-label="Prep days of ${esc(d.no)}"></td>
      <td class="r"><input class="cell num" type="number" min="1" data-f="rv" value="${esc(d.rv)}" aria-label="Review days of ${esc(d.no)}"></td>
      <td><select class="cell" data-f="act" aria-label="Activity that needs ${esc(d.no)}">${aOpt(d.act)}</select></td>
      <td class="nowrap">${r.rev != null ? `<b class="mono">${esc(r.rev)}</b> <select class="cell st s-${st(r.status)[2]}" data-f="status" title="${esc(st(r.status)[1])}" aria-label="Status of ${esc(d.no)} revision ${esc(r.rev)}">${sOpt(r.status, 1)}</select><br><small class="mono">${esc(D(r.date))}</small>` : '<span class="mute">Not issued</span>'}</td>
      <td class="nowrap">${nextCell(d)}</td>
      <td class="nowrap fcell">${r.key || r.sample ? `<button class="lnk dl" data-dl="${esc(d.id)}" data-ri="${d.revs.indexOf(r)}" title="Download the current file, ${esc(r.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg><span>${esc(r.name)}</span></button><br>` : ''}<small>${up} of ${d.revs.length} issued with a file</small> · <button class="lnk" data-hist="${esc(d.id)}">Revisions and files</button></td>
      <td class="r nowrap"><button class="btn sm pri" data-nrev="${esc(d.id)}">Upload file</button> <button class="btn sm danger" data-ddel="${esc(d.id)}">Delete</button></td></tr>`; }).join('') || `<tr><td colspan="13" class="empty">${docs.length ? 'Nothing matches the search.' : 'No documents yet. Add the first one above, or upload the register.'}</td></tr>`}
    </tbody></table></div>`}`;
    if (!reg && (Files.persistent === false || window.NX_INCLAUDE)) $('#dci-note', el).insertAdjacentHTML('beforeend', Files.persistent === false ? ' <b>This view blocks browser storage, so files last only until the page is closed.</b>' : ' In the Claude view, the register syncs to your account; files stay in this browser.');
    else if (!reg && Files.persistent == null) Files.db().then(() => { if (Files.persistent === false && App.tab === 'dci') App.renderDci(); });
    const val = id => $(id, el).value.trim();
    const dupNo = (no, id) => docs.some(d => d.id !== id && d.no.toLowerCase() === no.toLowerCase());
    App.dciRead = async (f, docId, rev) => {
      if (!f) return {};
      if (f.size > 50 * 1048576) App.toast(`${f.name} is ${fmtSize(f.size)}; large files use a lot of browser storage`);
      const key = 'f-' + NX.uid();
      const buf = await f.arrayBuffer();
      await Files.put(key, { name: f.name, type: f.type || 'application/octet-stream', size: f.size, buf, project: p.id, doc: docId, rev });
      return { key, name: f.name, size: f.size, mime: f.type || '' };
    };
    const onCell = inp => {
      const id = inp.closest('tr').dataset.id, f = inp.dataset.f, v = inp.value.trim();
      if (f === 'pd') { const iso = App.dmyToIso(v); if (iso === null) { App.toast('Enter the date as dd/mm/yy'); return App.renderDci(); } return App.commit(pp => { const d = pp.docs.find(o => o.id === id); if (!d) return false; if (!d.plan.length) d.plan.push({ rev: 'A', status: 'IFR', pd: '' }); d.plan[0].pd = iso; }, 'dci'); }
      if ((f === 'no' || f === 'title') && !v) { App.toast('This cannot be empty'); return App.renderDci(); }
      if (f === 'no' && dupNo(v, id)) { App.toast(`${v} is already in the register`); return App.renderDci(); }
      if (f === 'no' && NX.isoOn(p) && NX.isoCheck(p, v)) App.toast(`${v}: ${NX.isoCheck(p, v)}`);
      if (f === 'plan') {
        if (v === 'edit') return App.dciRevs(id, true);
        const tpl = NX.DCI_PLANS.find(x => x[0] === v); if (!tpl) return App.renderDci();
        App.commit(pp => { NX.dciSetPlan(pp.docs.find(o => o.id === id), tpl[2].map(([rev, status]) => ({ rev, status }))); }, 'dci');
        if (inSched) App.toast('Plan changed. Use Update scheduler to bring the activities in line.');
        return;
      }
      App.commit(pp => { const d = pp.docs.find(o => o.id === id); if (!d) return false; if (f === 'status') { const r = L(d); if (!r) { if (!d.plan[0]) return false; d.plan[0].status = v; } else { r.status = v; const e2 = d.plan.find(x => String(x.rev).toUpperCase() === String(r.rev).toUpperCase()); if (e2) e2.status = v; } } else if (f === 'prep' || f === 'rv') d[f] = Math.max(1, Math.round(+v || 1)); else d[f] = v; }, 'dci');
    };
    if (!reg) {
    const live = (sel, key) => $(sel, el).addEventListener('input', e => { App[key] = e.target.value; const pos = e.target.selectionStart; App.renderDci(); const n = $(sel, el); n.focus(); n.setSelectionRange(pos, pos); });
    live('#dci-q', 'dq');
    for (const [sel, key] of [['#dci-fd', 'dd'], ['#dci-ft', 'dt'], ['#dci-fs', 'ds'], ['#dci-fi', 'di']]) $(sel, el).addEventListener('change', e => { App[key] = e.target.value; App.renderDci(); });
      $('table.dci', el).addEventListener('change', e => { const inp = e.target.closest('.cell'); if (inp) onCell(inp); });
    } else {
      const tb = $('table.dcig', el);
      App.dmyBind(tb);
      const addNew = () => {
        const title = String(dr.title || '').trim();
        const no = iso ? (title ? NX.isoNext(p, newF()) : '') : String(dr.no || '').trim();
        if (!no || !title) return;
        if (dupNo(no)) { App.toast(`${no} is already in the register`); return; }
        const pd = App.dmyToIso(dr.pd || ''); if (pd === null) { App.toast('Enter the date as dd/mm/yy'); return; }
        const type = dr.type || App.dLastType || 'Drawing', [a, b] = NX.dciDur(type);
        const tpl = NX.DCI_PLANS.find(x => x[0] === (dr.plan || App.dLastPlan || 'ab0')) || NX.DCI_PLANS[0];
        const o = { no, title, disc: dr.disc || App.dLastDisc || 'Piping', type, act: dr.act || '', remarks: String(dr.remarks || '').trim() }, orig = dr.orig || App.dLastOrig || 'In-house engineering';
        Object.assign(App, { dLastDisc: o.disc, dLastType: type, dLastOrig: orig, dLastPlan: tpl[0], dciDraft: {} });
        const st0 = dr.st;
        App.commit(pp => { const d = NX.addDoc(pp, o); Object.assign(d, { orig, prep: Math.max(1, +dr.prep || a), rv: Math.max(1, +dr.rv || b), plan: tpl[2].map(([rev, status], k) => ({ rev, status: k === 0 && st0 ? st0 : status, pd: k === 0 ? pd || '' : '' })) }); }, 'dci');
        if (iso) App.toast(`Added ${no}`);
        setTimeout(() => { const n = $(`table.dcig tr.new [data-f=${iso ? 'title' : 'no'}]`, App.root); if (n) n.focus(); }, 0);
      };
      tb.addEventListener('click', e => {
        const bb = e.target.closest('[data-build]'); if (!bb) return;
        const id = bb.dataset.build, d = id ? docs.find(o => o.id === id) : null;
        const src = d || { orig: dr.orig || App.dLastOrig || 'In-house engineering', type: dr.type || App.dLastType || 'Drawing', disc: dr.disc || App.dLastDisc || 'Piping' };
        App.isoBuild(src, no => {
          if (!d) { dr.no = no; const n = $('table.dcig tr.new [data-f=no]', App.root); if (n) n.value = no; return addNew(); }
          if (dupNo(no, d.id)) return App.toast(`${no} is already in the register`);
          const old = d.no; App.commit(pp => { pp.docs.find(o => o.id === d.id).no = no; }, 'dci'); App.toast(`${old} is now ${no}`);
        });
      });
      const newRefresh = tr => { if (!iso) return; const f = newF(); for (const sl of tr.querySelectorAll('[data-p]')) { sl.value = f[sl.dataset.p]; sl.previousElementSibling.textContent = f[sl.dataset.p]; sl.closest('td').title = (sl.selectedOptions[0] || {}).textContent || ''; } tr.querySelector('[data-f=no]').placeholder = NX.isoNext(p, f); };
      tb.addEventListener('change', e => {
        const ps = e.target.closest('[data-p]');
        if (ps) {
          const tr = ps.closest('tr'), k = ps.dataset.p;
          if (tr.classList.contains('new')) { dr.parts = Object.assign({}, dr.parts, { [k]: ps.value }); return newRefresh(tr); }
          const d = docs.find(o => o.id === tr.dataset.id); if (!d) return;
          const f = Object.assign(NX.docParts(p, d), { [k]: ps.value }), old = d.no;
          const no = NX.isoNext(Object.assign({}, p, { docs: docs.filter(o => o !== d) }), f);
          App.commit(pp => { pp.docs.find(o => o.id === d.id).no = no; }, 'dci'); App.toast(`${old} is now ${no}`); return;
        }
        let inp = e.target.closest('[data-f]');
        if (!inp && e.target.matches('.dmy-n')) inp = e.target.closest('.dmy').querySelector('.dmy-t');
        if (!inp) return;
        const tr = inp.closest('tr');
        if (!tr.classList.contains('new')) return onCell(inp);
        dr[inp.dataset.f] = inp.value;
        if (inp.dataset.f === 'type' && inp.value === 'Vendor document') { dr.orig = 'Vendor'; dr.plan = 'vnd'; tr.querySelector('[data-f=orig]').value = 'Vendor'; tr.querySelector('[data-f=plan]').value = 'vnd'; }
        if (inp.dataset.f === 'type') { const [a, b] = NX.dciDur(inp.value); tr.querySelector('[data-f=prep]').placeholder = a; tr.querySelector('[data-f=rv]').placeholder = b; }
        if (inp.dataset.f === 'status') { dr.st = inp.value; delete dr.status; }
        if (inp.dataset.f === 'plan' && !dr.st) { const t = NX.DCI_PLANS.find(x => x[0] === inp.value); if (t) tr.querySelector('[data-f=status]').value = t[2][0][1]; }
        newRefresh(tr);
        addNew();
      });
      tb.addEventListener('focusin', e => { const tr = e.target.closest('tbody tr'); for (const x of tb.querySelectorAll('tr.act')) if (x !== tr) x.classList.remove('act'); if (tr) tr.classList.add('act'); });
      tb.addEventListener('keydown', e => {
        const t = e.target;
        if (/^Arrow/.test(e.key) && t.matches('input,select') && !e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
          const txt = t.matches('input') && t.type !== 'number' && !t.readOnly, at = txt ? t.selectionStart : null, end = txt ? t.selectionEnd : null;
          const dc = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, drow = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          if (dc && txt && !(dc < 0 ? at === 0 && end === 0 : at === t.value.length)) return;
          const td = t.closest('td'), tr = td.parentElement, rows = [...tb.tBodies[0].rows];
          let ri = rows.indexOf(tr) + drow, ci = [...tr.children].indexOf(td) + dc, c = null;
          while (rows[ri] && rows[ri].children[ci] && !(c = rows[ri].children[ci].querySelector('input:not(.dmy-n):not([disabled]),select:not([disabled])'))) { if (!dc) break; ci += dc; }
          if (!c) return;
          e.preventDefault(); if (t.matches('input:not([readonly])')) t.dispatchEvent(new Event('change', { bubbles: true }));
          setTimeout(() => { const r2 = $('table.dcig', App.root); const tr2 = r2 && r2.tBodies[0].rows[ri]; const c2 = tr2 && tr2.children[ci] && tr2.children[ci].querySelector('input:not(.dmy-n):not([disabled]),select:not([disabled])'); if (c2) { c2.focus(); if (c2.select && c2.type === 'text' && !c2.readOnly) c2.select(); } }, 0);
          return;
        }
        if (e.key !== 'Enter' || !e.target.matches('input')) return;
        e.preventDefault();
        const td = e.target.closest('td'), tr = td.closest('tr'), i = [...tr.children].indexOf(td), nx = tr.nextElementSibling;
        e.target.dispatchEvent(new Event('change', { bubbles: true }));
        setTimeout(() => { const r = $('table.dcig', App.root); if (!r) return; const rows = [...r.tBodies[0].rows], k = rows.findIndex(x => x.dataset.id && x.dataset.id === tr.dataset.id); const t = (k >= 0 ? rows[k + 1] : rows[rows.length - 1]) || rows[rows.length - 1]; const c = t && t.children[i] && t.children[i].querySelector('input,select'); if (c) c.focus(); }, 0);
      });
      tb.addEventListener('paste', e => {
        const txt = (e.clipboardData && e.clipboardData.getData('text/plain')) || '';
        if (!/[\t\n]/.test(txt.trim())) return;
        e.preventDefault();
        let rows = txt.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t'));
        const H = NX.dciTemplateRows({ docs: [], tasks: [] })[0];
        if (!/^(doc|number|no\b)/i.test(String(rows[0][0] || '').trim())) {
          const f = (e.target.closest('[data-f]') || e.target.closest('.dmy') && e.target.closest('.dmy').querySelector('[data-f]') || {}).dataset;
          const si = Math.max(0, C.indexOf(f && f.f));
          if (si) { App.toast('Paste rows starting from the Document no. column'); return; }
          rows = [H, ...rows];
        }
        const res = NX.dciFromTable(App.p, rows);
        if (!res.add.length && !res.upd.length) return App.toast(res.warn[0] || (res.same ? 'Every pasted document is already up to date' : 'No documents found in the pasted rows'));
        App.dciUploadPreview(res, 'the pasted rows');
      });
      const xl = (rows, name, sheet, more) => loadXLSX().then(X => { const wb = X.utils.book_new(); for (const [rs, sh] of [[rows, sheet], ...(more || [])]) { const ws = X.utils.aoa_to_sheet(rs); ws['!cols'] = rs[0].map((h, i) => ({ wch: Math.min(48, Math.max(10, ...rs.map(r => String(r[i] ?? '').length))) })); X.utils.book_append_sheet(wb, ws, sh); } saveFile(name + '.xlsx', new Uint8Array(X.write(wb, { bookType: 'xlsx', type: 'array' }))); }).catch(() => { const t = NX.toCSV(rows); saveFile(name + '.csv', t, t); });
      $('#dci-tpl', el).addEventListener('click', () => xl(NX.dciTemplateRows(p), 'nexus-dci-register-template', 'Register', iso ? [[NX.isoCodeRows(p), 'Numbering codes']] : []));
      $('#dci-num', el).addEventListener('click', () => { App.tab = 'settings'; App.render(); const c = $('#dn-card', App.root); if (c) c.scrollIntoView({ block: 'start' }); });
      $('#dci-xl', el).addEventListener('click', () => xl(NX.dciRows(p, S), App.fname('xlsx').replace(/\.xlsx$/, '') + '-dci', 'DCI'));
      $('#dci-up', el).addEventListener('click', () => App.dciUpload());
    }
    $('#dci-plan', el).addEventListener('click', () => App.dciSched());
    el.onclick = async e => {
      const dv = e.target.closest('[data-dv]'); if (dv) { App.dciView = dv.dataset.dv; return App.renderDci(); }
      const fz = e.target.closest('[data-fst],[data-fnone],[data-fdisc]');
      if (fz) { if (fz.dataset.fdisc != null) App.dd = App.dd === fz.dataset.fdisc ? '' : fz.dataset.fdisc; else if (fz.dataset.fnone) { App.di = App.di === 'none' ? '' : 'none'; App.ds = ''; } else { App.ds = App.ds === fz.dataset.fst ? '' : fz.dataset.fst; if (App.di === 'none') App.di = ''; } return App.renderDci(); }
      const dl = e.target.closest('[data-dl]');
      if (dl) return App.dciDownload((App.p.docs || []).find(o => o.id === dl.dataset.dl), +dl.dataset.ri);
      const h = e.target.closest('[data-hist]'); if (h) return App.dciRevs(h.dataset.hist);
      const n = e.target.closest('[data-nrev]'); if (n) return App.dciRevs(n.dataset.nrev);
      const b = e.target.closest('[data-ddel]'); if (!b) return;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirm'; return; }
      const d = docs.find(o => o.id === b.dataset.ddel);
      App.commit(pp => { pp.docs = pp.docs.filter(o => o.id !== d.id); }, 'dci');
      App.toast(`Deleted ${d.no}. Undo brings it back with its files until you leave the page.${inSched ? ' Use Update scheduler to remove its activities.' : ''}`);
    };
  },
  async dciDownload(d, i) {
    const r = d && d.revs[i]; if (!r) return;
    if (r.sample) return saveFile(r.name, NX.dciSampleFile(App.p, d, r));
    const v = r.key && await Files.get(r.key);
    if (!v) return App.toast('The file is not in this browser. It was uploaded on another device or browser data was cleared.');
    return saveFile(r.name, new Uint8Array(v.buf));
  },
  /* Revisions and files of one document: the planned issues with their dates, and a file slot for each. */
  dciRevs(id, editPlan) {
    const p = App.p, d = (p.docs || []).find(o => o.id === id); if (!d) return;
    NX.dciNorm(d);
    const S = App.S, Ls = NX.dciLines(p, S, d), cur = NX.dciLatest(d), D = v => v ? NX.fmtD(NX.dn(v)) : '';
    const sOpt = v => NX.statuses().map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${k}: ${esc(l)}</option>`).join('');
    const nx = Ls.find(x => !x.issued && !x.skip);
    const rows = Ls.map(x => {
      const s = NX.dciStatus(x.status), i = x.issued ? d.revs.indexOf(x.issued) : -1;
      const stCell = x.issued ? `<span class="dst s-${x.cur ? s[2] : 'void'}" title="${esc(s[1])}">${esc(x.status)}</span>${x.cur ? ' <em class="tag">Current</em>' : ' <small class="mute">Superseded</small>'}`
        : `<select data-pst="${x.pk}" aria-label="Planned status of revision ${esc(x.rev)}">${sOpt(x.status)}</select>${x.skip ? ' <small class="mute">Skipped</small>' : x.late ? ' <span class="dst s-late">Overdue</span>' : ''}`;
      const pdCell = x.issued ? esc(D(x.pd)) : `<input type="date" data-ppd="${x.pk}" value="${esc(x.pd && !x.inSched ? x.pd : (d.plan[x.pk] || {}).pd || '')}" aria-label="Planned date of revision ${esc(x.rev)}">${x.inSched && !(d.plan[x.pk] || {}).pd ? `<br><small class="mute">Scheduler: ${esc(D(x.pd))}</small>` : ''}`;
      const mr = x.issued ? NX.mci(p).revs.find(r => r.sk === 'doc:' + d.id && String(r.srev).toUpperCase() === String(x.rev).toUpperCase()) : null;
      const mtoCell = x.issued ? (mr ? ` <span class="dst s-ok" title="MTO revision ${esc(mr.rev)}, ${mr.n} lines">MTO in MCI</span>` : ` <button type="button" class="btn sm" data-hmto="${esc(x.rev)}" title="Upload the material take-off of this revision to the MCI">Add MTO</button>`) : '';
      const fileCell = x.issued ? (x.issued.key || x.issued.sample ? `<button type="button" class="lnk" data-hdl="${i}">${esc(x.issued.name)}</button> <small class="mute">${fmtSize(x.issued.size)}</small>` : `<label class="lnk att">Attach file<input type="file" data-hatt="${i}" hidden></label>`) + mtoCell
        : x.skip ? '<span class="mute">Before the current revision</span>' : `<label class="btn sm ${x === nx ? 'pri' : ''} att">Upload file<input type="file" data-hup="${esc(x.rev)}" hidden></label> <button type="button" class="lnk" data-hiss="${esc(x.rev)}" title="Mark as issued without a file">Issued, no file</button>`;
      const rm = x.issued ? (d.revs.length > 1 || true ? `<button type="button" class="btn sm danger" data-hrm="${i}">Remove issue</button>` : '') : `<button type="button" class="btn sm" data-prm="${x.pk}" title="Take this revision out of the plan">Remove</button>`;
      return `<tr class="${x.sup ? 'sup' : ''}"><td class="mono"><b>${esc(x.rev)}</b></td><td>${stCell}</td><td class="mono">${pdCell}</td><td class="mono">${esc(D(x.fd))}${x.slip ? ' <span class="dst s-hold">Slipping</span>' : ''}</td><td class="mono">${x.issued ? esc(D(x.issued.date)) : ''}</td><td>${x.issued ? esc(x.issued.note || '') : ''}</td><td>${fileCell}</td><td class="r">${rm}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="empty">No revisions planned. Add one below.</td></tr>';
    const t = p.tasks.find(x => x.id === d.act);
    const dlg = App.dialog(`Revisions and files: ${d.no}`, `<p>${esc(d.title)} · ${esc(d.disc)} · ${esc(d.type)} · ${esc(d.orig)}${t ? ' · needed by ' + esc((t.code ? t.code + ' ' : '') + t.name) : ''}</p>
      <p class="hint">Upload each file into its revision when it is ready. Uploading issues that revision: it becomes current, earlier ones are superseded${d.plan.some(e => e.tid) ? ', and its Scheduler activity is marked complete' : ''}. A revision before the current one cannot be issued.</p>
      <div class="mpf dcir"><label>Issue date for uploads<input type="date" id="rv-date" value="${esc(NX.today())}"></label><label class="w2">What changed (optional)<input id="rv-note" placeholder="e.g. updated after client comments"></label></div>
      <div class="scroll"><table class="tbl hist"><thead><tr><th>Rev</th><th>Status</th><th>Planned</th><th>Forecast</th><th>Issued</th><th>What changed</th><th>File</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="mpf dcir" style="margin-top:10px"><label>Add revision<input id="rv-new" value="${esc(NX.nextRev((Ls[Ls.length - 1] || {}).rev || (cur || {}).rev))}"></label><label>Status<select id="rv-nst">${sOpt(cur ? cur.status : 'IFR')}</select></label><label>Planned date<input type="date" id="rv-npd"></label><button type="button" class="btn" id="rv-add">Add to plan</button></div>`, []);
    const reopen = () => { dlg.close(); App.dciRevs(id); };
    const g = s => dlg.querySelector(s);
    const issue = async (rev, f) => {
      const x = Ls.find(l => l.rev === rev); let fm = {};
      if (f) { try { fm = await App.dciRead(f, d.id, rev); } catch (err) { return App.toast('The file could not be saved: browser storage is full'); } }
      let msg = '';
      App.commit(pp => { const dd = pp.docs.find(o => o.id === id); msg = NX.dciIssue(pp, dd, { rev, status: x ? x.status : 'IFR', date: g('#rv-date').value || NX.today(), note: g('#rv-note').value.trim(), file: fm }); if (msg) return false; }, 'dci');
      if (msg) return App.toast(msg);
      App.toast(`${d.no} is now at revision ${rev}${f ? ' with ' + f.name : ' (no file attached)'}`); reopen();
    };
    const tb = g('table.hist');
    tb.addEventListener('click', async e => {
      const a = e.target.closest('[data-hdl]'); if (a) return App.dciDownload(d, +a.dataset.hdl);
      const hm = e.target.closest('[data-hmto]'); if (hm) return App.mciUpload({ doc: d.id, srev: hm.dataset.hmto });
      const s = e.target.closest('[data-hiss]'); if (s) return issue(s.dataset.hiss, null);
      const pr = e.target.closest('[data-prm]');
      if (pr) { App.commit(pp => { pp.docs.find(o => o.id === id).plan.splice(+pr.dataset.prm, 1); }, 'dci'); return reopen(); }
      const x = e.target.closest('[data-hrm]'); if (!x) return;
      if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = 'Confirm'; return; }
      const i = +x.dataset.hrm, rv = d.revs[i].rev;
      App.commit(pp => { NX.dciUnissue(pp, pp.docs.find(o => o.id === id), i); }, 'dci');
      App.toast(`Revision ${rv} of ${d.no} is no longer issued; it stays in the plan`); reopen();
    });
    tb.addEventListener('change', async e => {
      const up = e.target.closest('[data-hup]'); if (up && up.files[0]) return issue(up.dataset.hup, up.files[0]);
      const at = e.target.closest('[data-hatt]');
      if (at && at.files[0]) { const i = +at.dataset.hatt, f = at.files[0]; let fm; try { fm = await App.dciRead(f, d.id, d.revs[i].rev); } catch (err) { return App.toast('The file could not be saved: browser storage is full'); } App.commit(pp => { Object.assign(pp.docs.find(o => o.id === id).revs[i], fm); }, 'dci'); App.toast(`Attached ${f.name}`); return reopen(); }
      const ps = e.target.closest('[data-pst]'); if (ps) { App.commit(pp => { pp.docs.find(o => o.id === id).plan[+ps.dataset.pst].status = ps.value; }, 'dci'); return reopen(); }
      const pd = e.target.closest('[data-ppd]'); if (pd) { App.commit(pp => { pp.docs.find(o => o.id === id).plan[+pd.dataset.ppd].pd = pd.value; }, 'dci'); return reopen(); }
    });
    g('#rv-add').addEventListener('click', () => {
      const rev = g('#rv-new').value.trim().toUpperCase(); if (!rev) return App.toast('Enter the revision');
      if (Ls.some(l => l.rev.toUpperCase() === rev)) return App.toast(`Revision ${rev} is already listed`);
      if (cur && NX.revCmp(rev, cur.rev) < 0) return App.toast(`Revision ${rev} comes before the current revision ${cur.rev}`);
      App.commit(pp => { const dd = pp.docs.find(o => o.id === id); dd.plan.push({ rev, status: g('#rv-nst').value, pd: g('#rv-npd').value }); dd.plan.sort((a, b) => NX.revCmp(a.rev, b.rev)); }, 'dci');
      reopen();
    });
    if (editPlan) setTimeout(() => { const n = g('#rv-new'); if (n) n.focus(); App.toast('Add or remove revisions to make a custom plan'); }, 30);
  },
  dciSched() {
    const p = App.p, docs = (p.docs || []).filter(d => NX.dciNorm(d).plan.length);
    if (!docs.length) return App.toast('Add documents with a revision plan first');
    if (p.locked) return App.toast('The schedule is locked. Unlock it in the toolbar to plan deliverables.');
    const st = NX.dciPlanSchedule(JSON.parse(JSON.stringify(p)), { dry: true });
    const had = p.tasks.some(t => t.dciRoot);
    const linked = docs.filter(d => d.act && p.tasks.some(t => t.id === d.act)).length;
    App.dialog(had ? 'Update the scheduler from the DCI' : 'Plan deliverables in the scheduler', `<p>${had ? 'The <b>Document deliverables (DCI)</b> section of the Scheduler is rebuilt from the list.' : 'A <b>Document deliverables (DCI)</b> section is added to the Scheduler' + (p.tasks.some(t => (t.lvl | 0) === 0 && /^engineering/i.test(t.name)) ? ', inside Engineering' : '') + '.'} Each document gets one activity per planned revision, grouped by discipline:</p>
      <ul><li>The first issue takes the document's <b>prep days</b>; each later issue takes its <b>review days</b>, linked finish-to-start.</li>
      <li>A planned first-issue date becomes a finish-no-earlier-than constraint, so it is not planned earlier.</li>
      <li>The IFC or AFC issue is linked to the activity that needs it (${linked} of ${docs.length} documents have one).</li>
      <li>Revisions already issued are marked complete. Uploading a file later completes its activity.</li></ul>
      <div class="kpis dk"><div class="kpi"><span>Documents</span><b>${st.docs}</b></div><div class="kpi"><span>New activities</span><b>${st.added}</b></div><div class="kpi"><span>Kept and updated</span><b>${st.kept}</b></div><div class="kpi"><span>Removed</span><b>${st.removed}</b></div></div>
      <p class="hint">Activities you have progressed or linked keep their progress and your links. Dates in the DCI then come from the Scheduler: Planned is the baseline (or the date you set), Forecast is the current schedule.</p>`,
    [[had ? 'Update scheduler' : 'Add to scheduler', () => {
      let r; App.commit(pp => { r = NX.dciPlanSchedule(pp); }, 'dci');
      if (r) App.toast(`Scheduler: ${r.added} activities added, ${r.kept} updated${r.removed ? ', ' + r.removed + ' removed' : ''}. Open the Scheduler tab to see them.`);
    }], ['Open the Scheduler', () => { App.tab = 'schedule'; App.render(); }]]);
  },
  dciUpload() {
    App.dialog('Import the document register', `
      <div class="mpf dcir"><label class="w3">Register file<input id="du-f" type="file" accept=".csv,.txt,.xlsx,.xls"></label></div>`,
    [['Check the file', async dlg => {
      const f = dlg.querySelector('#du-f').files[0]; if (!f) { App.toast('Choose the register file'); return false; }
      let res;
      try {
        const ext = (f.name.split('.').pop() || '').toLowerCase(); let rows;
        if (ext === 'xlsx' || ext === 'xls') { const X = await loadXLSX(); const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames.find(n => /dci|doc|register|mdr/i.test(n)) || wb.SheetNames[0]], { header: 1, raw: false, defval: '', dateNF: 'yyyy-mm-dd' }); }
        else rows = NX.csvParse(await f.text());
        res = NX.dciFromTable(App.p, rows);
      } catch (err) { App.toast(err.message || 'The file could not be read'); return false; }
      if (!res.add.length && !res.upd.length) { App.toast(res.warn[0] || (res.same ? 'Every document in the file is already up to date' : 'No documents were found in the file')); return false; }
      setTimeout(() => App.dciUploadPreview(res, f.name), 0);
    }]]);
  },
  /* Document numbering philosophy editor: how many parts, each part's field and code length, then the codes of each part. */
  numEditor(box, w, ro) {
    const dflt = NX.isoCfg({});
    const nm = k => NX.numName(w, k);
    const MAPS = { orig: ['omap', NX.DCI_ORIG, 'originator'], type: ['tmap', NX.DCI_TYPES, 'document type'], role: ['rmap', NX.DCI_DISC, 'discipline'] };
    const q = x => box.querySelector(x);
    const sync = () => {
      if (q('#nm-proj')) w.project = q('#nm-proj').value.trim().toUpperCase();
      w.on = q('#nm-on').checked;
      for (const i of box.querySelectorAll('[data-len]')) { const v = Math.round(+i.value); if (i.value === '' || !(v > 0)) delete w.len[i.dataset.len]; else w.len[i.dataset.len] = Math.min(10, v); }
      for (const i of box.querySelectorAll('[data-cname]')) w.custom[i.dataset.cname].name = i.value.trim();
      for (const cd of box.querySelectorAll('[data-ck]')) w[cd.dataset.ck] = [...cd.querySelectorAll('tbody tr')].map(tr => [tr.querySelector('[data-code]').value.trim().toUpperCase(), tr.querySelector('[data-desc]').value.trim()]);
      for (const sl of box.querySelectorAll('[data-map]')) w[sl.dataset.map][sl.dataset.key] = sl.value;
      const sk = box.querySelector('[data-sk]'); if (sk) w.status = [...sk.querySelectorAll('tbody tr')].map(tr => [tr.querySelector('[data-scode]').value.trim().toUpperCase(), tr.querySelector('[data-sdesc]').value.trim(), tr.querySelector('[data-sgrp]').value]);
      w.digits = w.len.num = w.len.num || 6;
    };
    const card = (k, i) => {
      const m = MAPS[k], L = w.len[k];
      return `<div class="ncard" data-ck="${k}"><h5><span class="mute">Part ${i + 1}</span> ${esc(nm(k) || 'Unnamed field')} <small class="mute">${w[k].length} codes${L ? ' · ' + L + ' characters' : ''}</small></h5>
        <table class="ntbl"><thead><tr><th>Code</th><th>Description</th><th></th></tr></thead><tbody>${w[k].map(([c, d], j) => `<tr><td><input class="mono${L && c && c.length !== L ? ' bad' : ''}" data-code value="${esc(c)}" ${L ? `maxlength="${L}"` : 'maxlength="10"'} aria-label="${esc(nm(k))} code ${j + 1}"></td><td><input data-desc value="${esc(d)}" aria-label="${esc(nm(k))} description ${j + 1}"></td><td><button type="button" class="nx" data-del="${k}" data-j="${j}" title="Remove this code" aria-label="Remove code ${esc(c)}">×</button></td></tr>`).join('')}</tbody></table>
        <button type="button" class="lnk" data-addc="${k}">+ Add code</button>
        ${m ? `<details class="nmap"><summary>Default code for each ${m[2]}</summary><div>${m[1].map(x => `<label><span>${esc(x)}</span><select data-map="${m[0]}" data-key="${esc(x)}">${w[k].map(([c, d]) => `<option value="${esc(c)}" ${c === w[m[0]][x] ? 'selected' : ''}>${esc(c)}${d ? ' · ' + esc(d) : ''}</option>`).join('')}</select></label>`).join('')}</div></details>` : ''}</div>`;
    };
    const stCard = () => `<div class="ncard nst" data-sk="1"><h5>Document status <small class="mute">${w.status.length} codes</small></h5>
        <table class="ntbl"><thead><tr><th>Code</th><th>Description</th><th>Counts as</th><th></th></tr></thead><tbody>${w.status.map(([c, d, g], j) => `<tr><td><input class="mono" data-scode value="${esc(c)}" maxlength="6" aria-label="Status code ${j + 1}"></td><td><input data-sdesc value="${esc(d)}" aria-label="Status description ${j + 1}"></td><td><select data-sgrp aria-label="Status ${esc(c)} counts as">${NX.STATUS_GROUPS.map(([k, n]) => `<option value="${k}" ${k === g ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></td><td><button type="button" class="nx" data-sdel="${j}" title="Remove this status" aria-label="Remove status ${esc(c)}">×</button></td></tr>`).join('')}</tbody></table>
        <button type="button" class="lnk" data-sadd="1">+ Add status</button></div>`;
    const fieldSel = (k, i) => k === 'num' ? '<b>Running number</b>' : `<select data-pk="${i}" aria-label="Field of part ${i + 1}">${NX.NUM_FIELDS.map(([f, n]) => `<option value="${f}" ${f === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="custom" ${w.custom[k] ? 'selected' : ''}>Own field…</option></select>`;
    const draw = () => {
      const n = w.seg.length;
      box.innerHTML = `<div class="numf"><div class="nhead"><label>Number of parts<input id="nm-n" type="number" min="1" max="10" value="${n}"></label><p class="isofmt mono" id="nm-ex">${esc(NX.isoExample(w))}</p></div>
        <table class="nparts"><thead><tr><th>Part</th><th>Field</th><th>Name / code</th><th>Code length</th><th></th></tr></thead><tbody>${w.seg.map((k, i) => `<tr>
          <td class="mute">${i + 1}</td><td>${fieldSel(k, i)}</td>
          <td>${k === 'project' ? `<input id="nm-proj" class="mono" value="${esc(w.project)}" maxlength="10" aria-label="Project code">` : w.custom[k] ? `<input data-cname="${k}" value="${esc(w.custom[k].name)}" placeholder="Field name, e.g. Area" aria-label="Name of part ${i + 1}">` : k === 'num' ? '<span class="mute">counts up per combination</span>' : `<span class="mute">${w[k].length} codes below</span>`}</td>
          <td>${k === 'project' ? `<span class="mute" id="nm-plen">${esc(w.project.length)}</span>` : `<input type="number" min="1" max="10" data-len="${k}" value="${esc(w.len[k] || '')}" placeholder="${k === 'num' ? '6' : 'any'}" aria-label="Code length of part ${i + 1}">`}</td>
          <td class="nca"><button type="button" data-mv="-1" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Move part ${i + 1} up">↑</button><button type="button" data-mv="1" data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Move part ${i + 1} down">↓</button></td></tr>`).join('')}</tbody></table>
        <label class="isoon"><input type="checkbox" id="nm-on" ${w.on ? 'checked' : ''}> Number new documents automatically</label></div>
        <div class="numc">${w.seg.map((k, i) => k === 'project' || k === 'num' ? '' : card(k, i)).join('')}${stCard()}</div>`;
    };
    const ex = () => { sync(); q('#nm-ex').textContent = NX.isoExample(w); if (q('#nm-plen')) q('#nm-plen').textContent = w.project.length; };
    const lists = k => { if (!Array.isArray(w[k]) || !w[k].length) w[k] = dflt[k] ? dflt[k].map(x => x.slice()) : [['XX', 'None']]; };
    const custom = () => { const k = 'c' + NX.uid(); w.custom[k] = { name: '' }; w[k] = []; return k; };
    box.addEventListener('input', e => { if (e.target.id !== 'nm-n') ex(); });
    box.addEventListener('change', e => {
      const t = e.target;
      if (t.id === 'nm-n') {
        sync(); const n = Math.max(1, Math.min(10, Math.round(+t.value) || 1));
        while (w.seg.length < n) { const ni = w.seg.indexOf('num'); w.seg.splice(ni, 0, custom()); }
        while (w.seg.length > n) { const i = w.seg.map((k, j) => k === 'num' ? -1 : j).filter(j => j >= 0).pop(); w.seg.splice(i, 1); }
        draw(); const r = box.querySelectorAll('[data-cname]'); if (r.length && !r[r.length - 1].value) r[r.length - 1].focus(); return;
      }
      if (t.dataset.pk != null) {
        sync(); const i = +t.dataset.pk, v = t.value;
        if (v === 'custom') { w.seg[i] = custom(); draw(); const c = box.querySelector(`[data-cname="${w.seg[i]}"]`); if (c) c.focus(); return; }
        const j = w.seg.indexOf(v);
        if (j >= 0) [w.seg[i], w.seg[j]] = [w.seg[j], w.seg[i]]; else { w.seg[i] = v; lists(v); }
        return draw();
      }
      if (t.matches('[data-len],[data-cname]')) { sync(); return draw(); }
      if (t.id === 'nm-on') ex();
    });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); } });
    box.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      sync();
      if (t.dataset.mv) { const i = +t.dataset.i, j = i + +t.dataset.mv; [w.seg[i], w.seg[j]] = [w.seg[j], w.seg[i]]; return draw(); }
      if (t.dataset.del) { w[t.dataset.del].splice(+t.dataset.j, 1); return draw(); }
      if (t.dataset.sdel != null) { w.status.splice(+t.dataset.sdel, 1); return draw(); }
      if (t.dataset.sadd) { w.status.push(['', '', 'rev']); draw(); const r = box.querySelectorAll('[data-scode]'); r[r.length - 1].focus(); return; }
      if (t.dataset.addc) { const k = t.dataset.addc; w[k].push(['', '']); draw(); const r = box.querySelectorAll(`[data-ck="${k}"] [data-code]`); r[r.length - 1].focus(); }
    });
    const check = () => {
      sync();
      for (const [i, k] of w.seg.entries()) {
        const n = nm(k), L = w.len[k];
        if (k === 'num') continue;
        if (k === 'project') { if (!/^[A-Z0-9]{1,10}$/.test(w.project)) { App.toast('Project code: letters and digits, no hyphens'); return false; } continue; }
        if (!n) { App.toast(`Name part ${i + 1}`); return false; }
        w[k] = w[k].filter(x => x[0] || x[1]);
        if (!w[k].length) { App.toast(`${n}: add at least one code`); return false; }
        const bad = w[k].find(x => !/^[A-Z0-9]+$/.test(x[0])); if (bad) { App.toast(`${n} code "${bad[0] || '(blank)'}": letters and digits only, no hyphens`); return false; }
        if (L) { const wl = w[k].find(x => x[0].length !== L); if (wl) { App.toast(`${n} code ${wl[0]} should be ${L} characters`); return false; } }
        const dup = w[k].find((x, j) => w[k].findIndex(y => y[0] === x[0]) !== j); if (dup) { App.toast(`${n} code ${dup[0]} is listed twice`); return false; }
      }
      w.status = w.status.filter(x => x[0] || x[1]);
      if (!w.status.length) { App.toast('Add at least one document status'); return false; }
      { const bad = w.status.find(x => !/^[A-Z0-9]{2,6}$/.test(x[0])); if (bad) { App.toast(`Status code "${bad[0] || '(blank)'}": 2 to 6 letters or digits`); return false; } }
      { const dup = w.status.find((x, j) => w.status.findIndex(y => y[0] === x[0]) !== j); if (dup) { App.toast(`Status ${dup[0]} is listed twice`); return false; } }
      const out = JSON.parse(JSON.stringify(w));
      for (const k of Object.keys(out.custom)) if (!out.seg.includes(k)) { delete out.custom[k]; delete out[k]; delete out.len[k]; }
      return out;
    };
    draw();
    if (ro) box.querySelectorAll('input,select,button').forEach(x => { x.disabled = true; });
    return { check };
  },
  /* Pick the fields of one number; cb gets the next free number for them. */
  isoBuild(d, cb) {
    const p = App.p, c = NX.isoCfg(p), f = NX.isoFields(p, d);
    const sel = k => k === 'project' ? `<label>Project code<input value="${esc(c.project)}" disabled></label>` : `<label>${esc(NX.numName(c, k))}<select data-iso="${k}">${c[k].map(([code, desc]) => `<option value="${esc(code)}" ${code === f[k] ? 'selected' : ''}>${esc(code)}${desc ? ' · ' + esc(desc) : ''}</option>`).join('')}</select></label>`;
    const dlg = App.dialog('Document number', `<div class="mpf isob">${c.seg.filter(k => k !== 'num').map(sel).join('')}</div>
      <p class="isofmt mono" id="iso-pv"></p>`,
    [['Use this number', dl => cb(dl.querySelector('#iso-pv').textContent)]]);
    const pv = () => { for (const s2 of dlg.querySelectorAll('[data-iso]')) f[s2.dataset.iso] = s2.value; dlg.querySelector('#iso-pv').textContent = NX.isoNext(p, f); };
    for (const s2 of dlg.querySelectorAll('[data-iso]')) s2.addEventListener('change', pv); pv();
  },
  dciUploadPreview(res, name) {
    const F = { title: 'title', disc: 'discipline', type: 'type', orig: 'originator', plan: 'revision plan', prep: 'prep days', rv: 'review days', pd: 'planned date', act: 'needed by', remarks: 'remarks' };
    App.dialog('Document register: check before applying', `<p>Read from ${esc(name)}.</p>
      <div class="kpis dk"><div class="kpi"><span>New documents</span><b>${res.add.length}</b></div><div class="kpi"><span>Updated</span><b>${res.upd.length}</b></div><div class="kpi"><span>Unchanged</span><b>${res.same}</b></div><div class="kpi"><span>Warnings</span><b>${res.warn.length}</b></div></div>
      ${res.warn.length ? `<ul class="cwarn">${res.warn.slice(0, 12).map(w => `<li>${esc(w)}</li>`).join('')}${res.warn.length > 12 ? `<li>and ${res.warn.length - 12} more</li>` : ''}</ul>` : ''}
      <div class="scroll" style="max-height:340px"><table class="tbl hist"><thead><tr><th>Document no.</th><th></th><th>Title</th><th>Revision plan</th><th>Changes</th></tr></thead><tbody>
      ${res.add.map(o => `<tr><td class="mono">${esc(o.no)}</td><td><em class="tag">${o.auto ? 'New, numbered' : 'New'}</em></td><td>${esc(o.title)}</td><td>${esc(o.plan ? NX.dciPlanText({ plan: o.plan }) : NX.DCI_PLANS[0][1])}</td><td></td></tr>`).join('')}
      ${res.upd.map(u => `<tr><td class="mono">${esc(u.o.no)}</td><td><small class="mute">Update</small></td><td>${esc(u.o.title || u.d.title)}</td><td>${esc(u.o.plan ? NX.dciPlanText({ plan: u.o.plan }) : NX.dciPlanText(u.d))}</td><td>${esc(u.ch.map(c => F[c] || c).join(', '))}</td></tr>`).join('')}
      </tbody></table></div>`,
    [['Apply', () => { App.commit(pp => { NX.dciApplyTable(pp, res); }, 'dci'); App.toast(`Register updated: ${res.add.length} added, ${res.upd.length} updated`); }]]);
  },

  /* ---------- Org chart: the project team, top down ---------- */
  orgCardHTML(x, T, opts) {
    const d = NX.orgDept(x.dept), kids = T.kids.get(x.id) || [], col = App.orgCol.has(x.id);
    const ini = (x.name || x.role || '?').split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
    const q = (App.oq || '').toLowerCase(), hit = q && [x.name, x.role, x.company, x.dept].join(' ').toLowerCase().includes(q);
    const team = n => { let c = 0; const w = i => (T.kids.get(i) || []).forEach(k => { c++; w(k.id); }); w(n); return c; };
    return `<div class="oc${kids.length ? ' hk' : ''}${hit ? ' hit' : ''}${!x.name ? ' vac' : ''}${App.odept && App.odept !== x.dept ? ' dim' : ''}" style="--dc:${d[1]}" data-oid="${esc(x.id)}" ${opts && opts.print ? '' : 'draggable="true" tabindex="0"'} title="${esc([x.name || 'Vacant', x.role, x.dept, x.company, x.email, x.phone].filter(Boolean).join('\n'))}">
      <span class="av" aria-hidden="true">${x.name ? esc(ini) : '?'}</span>
      <span class="ot1"><b class="onm">${esc(x.name || 'Vacant')}</b><span class="orl">${esc(x.role || 'No role')}</span>${x.company ? `<small class="oco">${esc(x.company)}</small>` : ''}</span>
      ${opts && opts.print ? '' : `<span class="oa"><button type="button" data-oadd="${esc(x.id)}" title="Add someone who reports to ${esc(x.name || x.role)}" aria-label="Add a report">+</button><button type="button" data-oedit="${esc(x.id)}" title="Edit" aria-label="Edit ${esc(x.name || x.role)}">✎</button></span>`}
      ${kids.length ? `<button type="button" class="ox" ${opts && opts.print ? 'disabled' : `data-ocol="${esc(x.id)}"`} title="${col ? 'Show' : 'Hide'} the ${team(x.id)} people below" aria-expanded="${!col}">${col ? '▸ ' + team(x.id) : '▾ ' + kids.length}</button>` : ''}
    </div>`;
  },
  orgTreeHTML(p, opts) {
    const T = NX.orgTree(p);
    const node = x => {
      const kids = T.kids.get(x.id) || [], col = App.orgCol.has(x.id) && !(opts && opts.print);
      const stack = kids.length > 2 && kids.every(k => !(T.kids.get(k.id) || []).length);
      return `<li>${App.orgCardHTML(x, T, opts)}${kids.length && !col ? `<ul class="${stack ? 'vl' : ''}">${kids.map(node).join('')}</ul>` : ''}</li>`;
    };
    return `<div class="ot"><ul>${T.roots.map(node).join('')}</ul></div>`;
  },
  renderOrg() {
    const el = $('[data-pane=org]', App.root), { p } = App;
    const L = NX.org(p), T = NX.orgTree(p);
    const prev = $('#org-wrap', el), keep = prev ? [prev.scrollLeft, prev.scrollTop] : null;
    App.orgCol = App.orgCol || new Set(); App.oview = App.oview || 'chart';
    const depts = NX.ORG_DEPTS.filter(([d]) => L.some(x => x.dept === d));
    const cos = [...new Set(L.map(x => x.company).filter(Boolean))];
    const vac = L.filter(x => !x.name).length;
    const nameOf = id => { const o = L.find(x => x.id === id); return o ? (o.name || 'Vacant') + ' · ' + o.role : ''; };
    el.innerHTML = `<div class="ph"><div><h2>Org chart</h2><p class="hint">The project team from the top down. Add the person at the top first, then use <b>+</b> on any card to add someone who reports to them. Click a card to edit it; drag it onto another card to change who they report to.</p></div>
      <div class="pc"><button class="btn pri" id="org-add">+ Add person</button>${!L.length ? '<button class="btn" id="org-start">Start from a typical EPC structure</button>' : ''}<button class="btn" id="org-up">Upload list</button><button class="btn" id="org-tpl">List template</button>${L.length ? '<button class="btn" id="org-csv">Export CSV</button><button class="btn" id="org-print">Print or PDF</button>' : ''}</div></div>
    ${L.length ? `<div class="kpis" style="margin-bottom:10px">
      <div class="kpi"><span>People</span><b>${L.length - vac}</b><em>${vac ? `${vac} vacant position${vac === 1 ? '' : 's'}` : 'every position filled'}</em></div>
      <div class="kpi"><span>Departments</span><b>${depts.length}</b><em>${esc(depts.map(d => d[0]).slice(0, 4).join(', '))}${depts.length > 4 ? '…' : ''}</em></div>
      <div class="kpi"><span>Companies</span><b>${cos.length}</b><em>${esc(cos.slice(0, 2).join(', ') || 'none entered')}${cos.length > 2 ? '…' : ''}</em></div>
      <div class="kpi"><span>Levels</span><b>${T.levels}</b><em>from the top to the furthest report</em></div></div>
    <div class="pc org-tools">
      <div class="seg" role="group" aria-label="View">${[['chart', 'Chart'], ['list', 'List']].map(([k, l]) => `<button class="btn${App.oview === k ? ' on' : ''}" data-oview="${k}" aria-pressed="${App.oview === k}">${l}</button>`).join('')}</div>
      <input type="search" id="org-q" placeholder="Find a person, role or company" value="${esc(App.oq || '')}" aria-label="Find a person">
      <div class="odl">${depts.map(([d, c]) => `<button type="button" class="odc${App.odept === d ? ' on' : ''}" style="--dc:${c}" data-odept="${esc(d)}" title="Highlight ${esc(d)}"><i></i>${esc(d)} <b>${L.filter(x => x.dept === d).length}</b></button>`).join('')}</div>
      ${App.oview === 'chart' ? `<div class="seg ozm" role="group" aria-label="Zoom"><button class="btn" data-oz="-" title="Zoom out" aria-label="Zoom out">−</button><button class="btn" data-oz="1" title="Actual size">${Math.round((App.oz || 1) * 100)}%</button><button class="btn" data-oz="+" title="Zoom in" aria-label="Zoom in">+</button><button class="btn" data-oz="fit" title="Fit the whole chart on screen">Fit</button></div><button class="btn" id="org-exp">${App.orgCol.size ? 'Expand all' : 'Collapse all'}</button>` : ''}
    </div>` : ''}
    ${!L.length ? `<div class="card oempty"><div class="oe-art" aria-hidden="true"><span></span><i></i><span></span><span></span><span></span></div><h3>No one in the org chart yet</h3><p class="hint">Start with the person at the top, such as the Project Director, then add the people who report to them. Or start from a typical EPC structure and fill in the names.</p>
      <div class="pc" style="justify-content:center"><button class="btn pri" data-oempty="add">Add the person at the top</button><button class="btn" data-oempty="start">Start from a typical EPC structure</button></div></div>`
    : App.oview === 'chart' ? `<div class="owrap${App.oq ? ' searching' : ''}" id="org-wrap"><div class="ozoom" style="zoom:${App.oz || 1}">${App.orgTreeHTML(p)}</div><div class="otop" data-odrop="" title="Drop a card here to put that person at the top">Drop here to place at the top level</div></div>`
    : `<div class="scroll"><table class="tbl mp org"><thead><tr><th>ID</th><th>Name</th><th>Role</th><th>Department</th><th>Reports to</th><th>Company</th><th>Email</th><th>Phone</th><th class="r">Reports</th><th></th></tr></thead><tbody>
      ${(() => { const out = []; const walk = (x, lv) => { out.push([x, lv]); if (!App.orgCol.has(x.id)) (T.kids.get(x.id) || []).forEach(k => walk(k, lv + 1)); }; T.roots.forEach(r => walk(r, 0)); return out; })().filter(([x]) => !App.oq || [x.name, x.role, x.company, x.dept].join(' ').toLowerCase().includes(App.oq.toLowerCase())).map(([x, lv]) => `<tr data-id="${esc(x.id)}">
        <td class="mono">${esc(x.id)}</td>
        <td><span class="olv" style="padding-left:${lv * 16}px"><i style="background:${NX.orgDept(x.dept)[1]}"></i><input class="cell" data-f="name" value="${esc(x.name)}" placeholder="Vacant" aria-label="Name"></span></td>
        <td><input class="cell" data-f="role" value="${esc(x.role)}" list="org-roles" aria-label="Role of ${esc(x.name || x.id)}"></td>
        <td><select class="cell" data-f="dept" aria-label="Department of ${esc(x.name || x.id)}">${NX.ORG_DEPTS.map(([d]) => `<option ${d === x.dept ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></td>
        <td><select class="cell" data-f="parent" aria-label="${esc(x.name || x.id)} reports to"><option value="">Top of the chart</option>${L.filter(o => o.id !== x.id && NX.orgCanMove(p, x.id, o.id)).map(o => `<option value="${esc(o.id)}" ${o.id === x.parent ? 'selected' : ''}>${esc(nameOf(o.id))}</option>`).join('')}</select></td>
        <td><input class="cell" data-f="company" value="${esc(x.company)}" list="org-cos" aria-label="Company of ${esc(x.name || x.id)}"></td>
        <td><input class="cell" data-f="email" type="email" value="${esc(x.email)}" aria-label="Email of ${esc(x.name || x.id)}"></td>
        <td><input class="cell" data-f="phone" value="${esc(x.phone)}" aria-label="Phone of ${esc(x.name || x.id)}"></td>
        <td class="r">${(T.kids.get(x.id) || []).length || ''}</td>
        <td class="r nowrap"><button class="btn sm" data-oadd="${esc(x.id)}">+ Report</button> <button class="btn sm danger" data-odel="${esc(x.id)}">Delete</button></td></tr>`).join('')}
      </tbody></table></div>`}
    <datalist id="org-roles">${NX.ORG_ROLES.map(r => `<option value="${esc(r)}">`).join('')}</datalist><datalist id="org-cos">${[...new Set([...cos, 'EPC contractor', 'Owner (client)'])].map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
    const wrap = $('#org-wrap', el);
    if (wrap) {
      if (App.oz == null) { const sw = $('.ot', wrap).scrollWidth, fit = Math.max(0.5, Math.min(1, Math.floor((wrap.clientWidth - 40) / sw * 20) / 20)); App.oz = fit; $('.ozoom', wrap).style.zoom = fit; const zb = $('[data-oz="1"]', el); if (zb) zb.textContent = Math.round(fit * 100) + '%'; App.ocenter = true; }
      if (App.ocenter !== false || !keep) { wrap.scrollLeft = (wrap.scrollWidth - wrap.clientWidth) / 2; App.ocenter = false; } else { wrap.scrollLeft = keep[0]; wrap.scrollTop = keep[1]; }
    }
    const on = (sel, ev, fn) => { const n = $(sel, el); if (n) n.addEventListener(ev, fn); };
    on('#org-add', 'click', () => App.orgEdit(null, ''));
    on('#org-start', 'click', () => App.orgStart());
    on('#org-up', 'click', () => App.orgUpload());
    on('#org-tpl', 'click', () => { const t = NX.toCSV(NX.orgTemplateRows()); saveFile('nexus-org-chart-template.csv', t, t); });
    on('#org-csv', 'click', () => { const t = NX.toCSV(NX.orgRows(p)); saveFile(App.fname('csv').replace(/\.csv$/, '-org-chart.csv'), t, t); });
    on('#org-print', 'click', () => App.orgPrint());
    on('#org-exp', 'click', () => { if (App.orgCol.size) App.orgCol.clear(); else T.kids.forEach((v, k) => { if (!T.roots.some(r => r.id === k)) App.orgCol.add(k); }); App.renderOrg(); });
    on('#org-q', 'input', e => { App.oq = e.target.value; const pos = e.target.selectionStart; App.renderOrg(); const n = $('#org-q', el); n.focus(); n.setSelectionRange(pos, pos); const h = $('.oc.hit', el); if (h) h.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    el.onclick = e => {
      const b = e.target.closest('[data-oadd],[data-oedit],[data-ocol],[data-oview],[data-odept],[data-oz],[data-odel],[data-oempty]'); if (!b) { const c = e.target.closest('.oc[data-oid]'); if (c && !e.target.closest('button') && e.detail === 1) App.orgEdit(c.dataset.oid); return; }
      const ds = b.dataset;
      if (ds.oadd != null) return App.orgEdit(null, ds.oadd);
      if (ds.oedit) return App.orgEdit(ds.oedit);
      if (ds.ocol) { App.orgCol.has(ds.ocol) ? App.orgCol.delete(ds.ocol) : App.orgCol.add(ds.ocol); return App.renderOrg(); }
      if (ds.oview) { App.oview = ds.oview; return App.renderOrg(); }
      if (ds.odept) { App.odept = App.odept === ds.odept ? '' : ds.odept; return App.renderOrg(); }
      if (ds.oz) { App.oz = ds.oz === 'fit' ? null : ds.oz === '1' ? 1 : Math.max(0.4, Math.min(1.6, Math.round(((App.oz || 1) + (ds.oz === '+' ? 0.1 : -0.1)) * 10) / 10)); App.ocenter = true; return App.renderOrg(); }
      if (ds.oempty) return ds.oempty === 'add' ? App.orgEdit(null, '') : App.orgStart();
      if (ds.odel) { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirm'; return; } const x = L.find(o => o.id === ds.odel); App.commit(pp => NX.orgRemove(pp, ds.odel), 'settings'); App.toast(`Removed ${x.name || x.role}; their reports now report to the next person up`); }
    };
    el.onkeydown = e => { const c = e.target.closest && e.target.closest('.oc[data-oid]'); if (c && e.key === 'Enter') { e.preventDefault(); App.orgEdit(c.dataset.oid); } };
    // drag a card onto another to change who they report to
    let drag = null;
    el.ondragstart = e => { const c = e.target.closest('.oc[data-oid]'); if (!c) return; drag = c.dataset.oid; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (err) {} el.classList.add('odragging'); };
    el.ondragend = () => { drag = null; el.classList.remove('odragging'); $$('.drop', el).forEach(n => n.classList.remove('drop')); };
    el.ondragover = e => { const t = e.target.closest('.oc[data-oid],[data-odrop]'); if (!t || !drag) return; const to = t.dataset.oid || ''; if (to === drag || !NX.orgCanMove(p, drag, to)) return; e.preventDefault(); $$('.drop', el).forEach(n => n !== t && n.classList.remove('drop')); t.classList.add('drop'); };
    el.ondragleave = e => { const t = e.target.closest('.drop'); if (t && !t.contains(e.relatedTarget)) t.classList.remove('drop'); };
    el.ondrop = e => {
      const t = e.target.closest('.oc[data-oid],[data-odrop]'); if (!t || !drag) return; e.preventDefault();
      const id = drag, to = t.dataset.oid || ''; drag = null;
      if (to === id || !NX.orgCanMove(p, id, to)) return;
      const x = L.find(o => o.id === id), m = L.find(o => o.id === to);
      App.commit(pp => { pp.org.find(o => o.id === id).parent = to; }, 'settings');
      App.toast(m ? `${x.name || x.role} now reports to ${m.name || m.role}` : `${x.name || x.role} is now at the top`);
    };
    const tb = $('table.org', el);
    if (tb) tb.addEventListener('change', e => {
      const inp = e.target.closest('.cell'); if (!inp) return;
      const id = inp.closest('tr').dataset.id, f = inp.dataset.f, v = inp.value.trim();
      if (f === 'parent' && !NX.orgCanMove(p, id, v)) { App.toast('That would make a loop'); return App.renderOrg(); }
      App.commit(pp => { const x = pp.org.find(o => o.id === id); if (!x) return false; x[f] = v; }, 'settings');
    });
  },
  orgEdit(id, parent) {
    const p = App.p, L = NX.org(p), x = id ? L.find(o => o.id === id) : null;
    const up = x ? x.parent : parent || '', boss = L.find(o => o.id === up);
    const dept = x ? x.dept : boss ? boss.dept : 'Management';
    const can = L.filter(o => !x || (o.id !== x.id && NX.orgCanMove(p, x.id, o.id)));
    const cos = [...new Set([...L.map(o => o.company).filter(Boolean), 'EPC contractor', 'Owner (client)'])];
    const people = [...new Set((p.people || []).map(o => o.name).filter(Boolean))];
    const html = `<div class="mpf oform">
      <label>Name<input id="of-name" value="${esc(x ? x.name : '')}" list="of-people" placeholder="Leave empty for a vacant position"></label>
      <label>Role<input id="of-role" value="${esc(x ? x.role : '')}" list="org-roles2" placeholder="e.g. Construction Manager" required></label>
      <label>Department<select id="of-dept">${NX.ORG_DEPTS.map(([d]) => `<option ${d === dept ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label>
      <label>Reports to<select id="of-up"><option value="">Nobody (top of the chart)</option>${can.map(o => `<option value="${esc(o.id)}" ${o.id === up ? 'selected' : ''}>${esc((o.name || 'Vacant') + ' · ' + o.role)}</option>`).join('')}</select></label>
      <label>Company<input id="of-co" value="${esc(x ? x.company : (boss && boss.company) || '')}" list="of-cos"></label>
      <label>Email<input id="of-em" type="email" value="${esc(x ? x.email : '')}"></label>
      <label>Phone<input id="of-ph" value="${esc(x ? x.phone : '')}"></label>
      <label class="w2">Notes<input id="of-note" value="${esc(x ? x.note : '')}" placeholder="Optional, e.g. based on site, joins in March"></label></div>
      <datalist id="org-roles2">${NX.ORG_ROLES.map(r => `<option value="${esc(r)}">`).join('')}</datalist><datalist id="of-cos">${cos.map(c => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="of-people">${people.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
    const save = (d, again) => {
      const g = s => d.querySelector(s).value.trim();
      if (!g('#of-role') && !g('#of-name')) { App.toast('Enter a name or a role'); return false; }
      const o = { name: g('#of-name'), role: g('#of-role'), dept: g('#of-dept'), parent: g('#of-up'), company: g('#of-co'), email: g('#of-em'), phone: g('#of-ph'), note: g('#of-note') };
      let nid = id;
      App.commit(pp => { if (x) Object.assign(pp.org.find(q => q.id === id), o); else nid = NX.orgAdd(pp, o).id; }, 'settings');
      if (o.parent) App.orgCol.delete(o.parent);
      App.toast(x ? `Saved ${o.name || o.role}` : `Added ${o.name || o.role}`);
      if (again) { setTimeout(() => App.orgEdit(null, o.parent), 0); return; }
      setTimeout(() => { const c = $(`.oc[data-oid="${nid}"]`, App.root); if (c) { c.scrollIntoView({ block: 'nearest', inline: 'center' }); c.classList.add('flash'); } }, 50);
    };
    const acts = [[x ? 'Save' : 'Add person', d => save(d)]];
    if (!x) acts.push(['Add and add another', d => save(d, true)]);
    if (x) acts.push(['Add a report', () => { setTimeout(() => App.orgEdit(null, x.id), 0); }], ['Remove from the chart', () => { App.commit(pp => NX.orgRemove(pp, x.id), 'settings'); App.toast(`Removed ${x.name || x.role}; their reports now report to the next person up`); }]);
    App.dialog(x ? `Edit: ${x.name || x.role}` : boss ? `Add someone who reports to ${boss.name || boss.role}` : 'Add a person', html, acts);
    setTimeout(() => { const n = $('#of-name', App.root); if (n) n.focus(); }, 30);
  },
  orgStart() {
    App.dialog('Start from a typical EPC structure', `<p>Adds ${NX.ORG_STARTER.length} positions with their reporting lines: ${esc(NX.ORG_STARTER.map(r => r[0]).join(', '))}. They start as vacant; click a card to put a name in, and add or remove positions as you need.</p>
      <div class="mpf dcir"><label class="w3">Company<input id="os-co" value="EPC contractor"></label></div>`,
    [['Add the structure', d => { const co = d.querySelector('#os-co').value.trim(); App.commit(pp => NX.orgStarter(pp, co), 'settings'); App.toast('Structure added. Click a card to fill in the name.'); }]]);
  },
  renderAppr() {
    const el = $('[data-pane=appr]', App.root), p = App.p, W = NX.wf(p);
    const st = W.map(NX.wfStatus), ok = st.filter(x => x.ok).length;
    const people = new Set(W.flatMap(w => w.levels.map(l => (l.email || l.name).toLowerCase())).filter(Boolean)).size;
    const roles = [...new Set([...(p.org || []).map(o => o.role), ...NX.ORG_ROLES].filter(Boolean))];
    const named = (p.org || []).filter(o => o.name);
    const LV = ['First check', 'Review', 'Final approval'];
    const inp = (w, i, f, ph, extra = '') => { const v = w.levels[i][f], bad = f === 'email' && v && !NX.EMAIL_RE.test(v); return `<input data-wf="${w.id}" data-l="${i}" data-f="${f}" value="${esc(v)}" placeholder="${ph}"${extra} class="${!v ? 'miss' : ''}${bad ? ' bad' : ''}" aria-label="${NX.WF_LEVELS[i]} ${ph}">`; };
    el.innerHTML = `<div class="ph"><div><h2>Approval workflows</h2><p class="hint">For each thing that needs sign-off, name the approver at each level: L1 checks first, L2 reviews, L3 gives final approval. Pick a designation or a name from the org chart and the rest fills in.</p></div>
      <div class="pc"><button class="btn pri" id="wf-add">+ Workflow</button><button class="btn" id="wf-std" title="Adds any of the usual EPC workflows that are missing">Add standard workflows</button><button class="btn" id="wf-fill" ${named.length ? '' : 'disabled title="Add people to the Org chart first"'}>Fill names from org chart</button><button class="btn" id="wf-csv" ${W.length ? '' : 'disabled'}>Download CSV</button></div></div>
      <div class="kpis"><div class="kpi"><span>Workflows</span><b>${W.length}</b></div><div class="kpi"><span>Complete</span><b>${ok}</b></div><div class="kpi"><span>Need details</span><b class="${W.length - ok ? 'bad' : ''}">${W.length - ok}</b></div><div class="kpi"><span>Approvers named</span><b>${people}</b></div></div>
      <datalist id="nx-dl-role">${roles.map(r => `<option value="${esc(r)}">`).join('')}</datalist>
      <datalist id="nx-dl-person">${named.map(o => `<option value="${esc(o.name)}">${esc(o.role)}</option>`).join('')}</datalist>
      ${W.length ? `<div class="wfs">${W.map((w, j) => { const s = st[j]; return `<article class="wf ${s.ok ? 'ok' : ''}">
        <div class="wfh"><span class="wfid">${esc(w.id)}</span>
          <input class="wfn${w.name ? '' : ' miss'}" data-wf="${w.id}" data-f="name" value="${esc(w.name)}" placeholder="Workflow name, e.g. Purchase order" aria-label="Workflow name">
          <input class="wfsc" data-wf="${w.id}" data-f="scope" value="${esc(w.scope)}" placeholder="What it covers (optional)" aria-label="What it covers">
          <span class="wfst ${s.ok ? 'ok' : ''}" title="${esc(s.issues.join('\n'))}">${s.ok ? '✓ Complete' : `${s.done} of 3 levels set`}</span>
          <button class="btn sm danger" data-wfdel="${w.id}" title="Delete this workflow">Delete</button></div>
        <div class="wfl">${w.levels.map((l, i) => `<div class="wfb${NX.wfLevelIssues(l).length ? '' : ' ok'}"><div class="wfk"><b>${NX.WF_LEVELS[i]}</b><span>${LV[i]}</span></div>
          <label>Designation ${inp(w, i, 'desig', 'Designation', ' list="nx-dl-role"')}</label>
          <label>Name ${inp(w, i, 'name', 'Name', ' list="nx-dl-person"')}</label>
          <label>Email ID ${inp(w, i, 'email', 'name@company.com', ' type="email"')}</label></div>`).join('<span class="wfa" aria-hidden="true">→</span>')}</div>
        ${s.ok ? '' : `<p class="wfi">${esc(s.issues.join(' · '))}</p>`}</article>`; }).join('')}</div>`
      : `<div class="card oempty"><h3>No approval workflows yet</h3><p class="hint">Start with the usual EPC workflows (schedule baseline, progress update, document issue, purchase order, material issue, inspection release and change order) or add your own.</p><div class="pc" style="justify-content:center"><button class="btn pri" data-wfempty="std">Add standard workflows</button><button class="btn" data-wfempty="add">+ Workflow</button></div></div>`}`;
    const std = () => { let n = 0; App.commit(pp => { n = NX.wfStarter(pp).length; if (!n) return false; }, 'settings'); App.toast(n ? `${n} workflow${n === 1 ? '' : 's'} added${named.length ? ', names filled from the org chart' : ''}` : 'All the standard workflows are already here'); };
    const add = () => { let id; App.commit(pp => { id = NX.wfAdd(pp, {}).id; }, 'settings'); const x = el.querySelector(`[data-wf="${id}"][data-f=name]`); if (x) { x.focus(); x.scrollIntoView({ block: 'center' }); } };
    on('#wf-add', 'click', add); on('#wf-std', 'click', std);
    el.querySelectorAll('[data-wfempty]').forEach(b => b.addEventListener('click', () => b.dataset.wfempty === 'std' ? std() : add()));
    on('#wf-fill', 'click', () => { let n = 0; App.commit(pp => { for (const w of NX.wf(pp)) n += NX.wfFill(pp, w); if (!n) return false; }, 'settings'); App.toast(n ? `${n} approver${n === 1 ? '' : 's'} filled from the org chart` : 'Nothing to fill: every level with a designation already has a name, or no one in the org chart has that designation'); });
    on('#wf-csv', 'click', () => { const t = NX.toCSV(NX.wfRows(p)); saveFile(App.fname('csv').replace(/\.csv$/, '-approval-workflows.csv'), t, t); });
    el.querySelectorAll('[data-wfdel]').forEach(b => b.addEventListener('click', () => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to delete'; return; }
      App.commit(pp => { pp.wf = NX.wf(pp).filter(w => w.id !== b.dataset.wfdel); }, 'settings'); App.toast('Workflow deleted');
    }));
    if (!el.dataset.bound) el.dataset.bound = 1, el.addEventListener('change', e => {
      const t = e.target.closest('input[data-wf]'); if (!t) return;
      setTimeout(() => {
        const a = document.activeElement, key = a && a.dataset && a.dataset.wf ? [a.dataset.wf, a.dataset.l, a.dataset.f] : null;
        const { wf: id, l, f } = t.dataset, v = t.value.trim();
        App.commit(pp => {
          const w = NX.wf(pp).find(x => x.id === id); if (!w) return false;
          if (l == null) { if (w[f] === v) return false; w[f] = v; return; }
          const lv = w.levels[+l]; if (lv[f] === v) return false; lv[f] = v;
          if (f === 'name' && v) { const o = (pp.org || []).find(x => x.name.toLowerCase() === v.toLowerCase()); if (o) { if (!lv.desig) lv.desig = o.role; if (!lv.email || (pp.org || []).some(x => x.email && x.email === lv.email)) lv.email = o.email || lv.email; } }
          if (f === 'desig' && v && !lv.name) NX.wfFill(pp, w);
        }, 'settings');
        if (key) { const n = App.root.querySelector(`[data-pane=appr] [data-wf="${key[0]}"]${key[1] != null ? `[data-l="${key[1]}"]` : ':not([data-l])'}[data-f="${key[2]}"]`); if (n) n.focus(); }
      }, 0);
    });
    function on(q, ev, fn) { const x = $(q, el); if (x) x.addEventListener(ev, fn); }
  },
  orgUpload() {
    App.dialog('Upload the team list', `<p>CSV or Excel, one row per person. Columns are matched by their headings: Name, Role, Department, Reports to, Company, Email, Phone, Notes. <b>Reports to</b> can be the manager's name or role. Download the list template to start.</p>
      <p class="hint">A name already in the chart is updated. Department is one of: ${esc(NX.ORG_DEPTS.map(d => d[0]).join(', '))}.</p>
      <div class="mpf dcir"><label class="w3">Team list<input id="ou-f" type="file" accept=".csv,.txt,.xlsx,.xls"></label></div>`,
    [['Check the file', async dlg => {
      const f = dlg.querySelector('#ou-f').files[0]; if (!f) { App.toast('Choose the file'); return false; }
      let res;
      try {
        const ext = (f.name.split('.').pop() || '').toLowerCase(); let rows;
        if (ext === 'xlsx' || ext === 'xls') { const X = await loadXLSX(); const wb = X.read(await f.arrayBuffer(), { type: 'array' }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }); }
        else rows = NX.csvParse(await f.text());
        res = NX.orgFromTable(App.p, rows);
      } catch (err) { App.toast(err.message || 'The file could not be read'); return false; }
      if (!res.add.length && !res.upd.length) { App.toast(res.warn[0] || 'No people were found in the file'); return false; }
      setTimeout(() => App.dialog('Team list: check before applying', `<p>Read from ${esc(f.name)}.</p>
        <div class="kpis dk"><div class="kpi"><span>New people</span><b>${res.add.length}</b></div><div class="kpi"><span>Updated</span><b>${res.upd.length}</b></div><div class="kpi"><span>Warnings</span><b>${res.warn.length}</b></div></div>
        ${res.warn.length ? `<ul class="cwarn">${res.warn.slice(0, 10).map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
        <div class="scroll" style="max-height:320px"><table class="tbl hist"><thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Reports to</th><th></th></tr></thead><tbody>
        ${[...res.add.map(o => [o, 'New']), ...res.upd.map(u => [u.o, 'Update'])].map(([o, k]) => `<tr><td>${esc(o.name || 'Vacant')}</td><td>${esc(o.role)}</td><td>${esc(o.dept || '')}</td><td>${esc(o.up)}</td><td>${k === 'New' ? '<em class="tag">New</em>' : '<small class="mute">Update</small>'}</td></tr>`).join('')}</tbody></table></div>`,
        [['Apply', () => { App.commit(pp => NX.orgApplyTable(pp, res), 'settings'); App.toast(`Org chart updated: ${res.add.length} added, ${res.upd.length} updated`); }]]), 0);
    }]]);
  },
  orgPrint() {
    const p = App.p, html = `<div class="oprint"><h2>${esc(p.name)}: project org chart</h2><p>${esc(NX.fmtD(NX.dn(NX.today())))} · ${NX.org(p).length} positions</p>${App.orgTreeHTML(p, { print: true })}</div>`;
    const css = [...document.querySelectorAll('style')].map(s => s.textContent).join('\n');
    App.dialog('Print or save the org chart', '<p>Print uses landscape pages; choose "Save as PDF" in the print dialog for a PDF. The downloaded file opens in any browser and prints the same way.</p>', [
      ['Print', () => {
        let host = document.getElementById('nx-print'); if (!host) { host = document.createElement('div'); host.id = 'nx-print'; document.body.appendChild(host); }
        host.innerHTML = `<style>@page{size:landscape;margin:10mm}</style>${html}`; document.body.classList.add('printing');
        const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
        window.addEventListener('afterprint', done); setTimeout(() => { try { window.print(); } catch (e) { App.toast('Printing is blocked in this view. Use Download instead.'); } setTimeout(done, 1500); }, 50);
      }],
      ['Download', () => { const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(p.name)} org chart</title><style>${css}\n@page{size:landscape;margin:10mm}body{margin:16px;overflow:auto}</style></head><body>${html}</body></html>`; saveFile(App.fname('html').replace(/\.html$/, '-org-chart.html'), doc, doc); }]]);
  },

  /* ---------- MCI: material control index ---------- */
  mciDashCard() {
    const { p, S } = App; if (!p.mci || !(p.mci.items || []).length) return '';
    const C = NX.mciCalc(p, S), live = C.items.filter(x => !x.it.gone && x.req > 0);
    const o = live.filter(x => x.ord >= x.req - 1e-9).length, d = live.filter(x => x.rcv >= x.req - 1e-9).length, late = C.items.filter(x => x.late);
    const bar = (a, b, c) => `<div class="mbar"><span style="width:${b ? Math.round(a / b * 100) : 0}%;background:${c}"></span></div>`;
    return `<div class="card"><h3>Materials</h3><p class="hint">${live.length} material lines in the MTO · ${C.pos.length} purchase orders.</p>
      <div class="mrow"><span>Fully ordered</span><b>${live.length ? Math.round(o / live.length * 100) : 0}%</b></div>${bar(o, live.length, 'var(--c-settings)')}
      <div class="mrow"><span>Fully delivered</span><b>${live.length ? Math.round(d / live.length * 100) : 0}%</b></div>${bar(d, live.length, 'var(--c-progress)')}
      <div class="mrow"><span>Late against required-on-site</span><b style="color:${late.length ? 'var(--red)' : 'inherit'}">${late.length}</b></div>
      ${late.slice(0, 5).map(x => `<small class="mute" style="display:block">${esc(x.it.code)} ${esc(x.it.desc)}</small>`).join('')}
      <button class="btn sm" data-tab="mci" style="margin-top:10px">Open material control</button></div>`;
  },
  renderMci() {
    const el = $('[data-pane=mci]', App.root), { p, S } = App;
    const C = NX.mciCalc(p, S), m = C.m, T = p.tasks, v = App.mv || 'items';
    const cur = p.currency ? ' ' + p.currency : '';
    const qn = x => (+x || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 });
    const money = x => (+x || 0).toLocaleString('en-GB', { maximumFractionDigits: 0 });
    const D = x => x == null || x === '' ? '' : NX.fmtD(x);
    const tname = i => i == null || !T[i] ? '' : (T[i].code ? T[i].code + ' ' : '') + T[i].name;
    const live = C.items.filter(x => !x.it.gone), need = live.filter(x => x.req > 0);
    const nOrder = C.items.filter(x => x.flag === 'order').length, nSur = C.items.filter(x => x.flag === 'surplus').length, nLate = C.items.filter(x => x.late).length;
    const fo = need.filter(x => x.ord >= x.req - 1e-9).length, fd = need.filter(x => x.rcv >= x.req - 1e-9).length;
    const value = C.pos.reduce((a, P) => a + P.value, 0), lastRev = m.revs[m.revs.length - 1];
    const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–';
    const SC = { 'Delivered': 'ok', 'Part delivered': 'inf', 'Ordered': 'inf', 'Part ordered': 'rev', 'Not ordered': 'hold', 'Surplus': 'hold', 'Removed': 'void' };
    const badge = x => `<span class="dst s-${SC[x.status]}">${esc(x.status)}</span>${x.late ? ' <span class="dst s-late">Late</span>' : ''}`;
    const toO = x => x.flag === 'order' ? `<b class="to-o" title="Required − ordered: still to order">+${qn(x.toOrder)}</b>` : x.flag === 'surplus' ? `<b class="to-s" title="Ordered more than required: amend the PO, return or transfer">${qn(x.toOrder)}</b>` : '<span class="mute">0</span>';
    const flt = d => d == null ? '' : `<b class="${d < 0 ? 'to-o' : ''}">${d}</b>`;
    const pill = (k, l, n) => `<button class="pill ${v === k ? 'on' : ''}" data-mv="${k}">${l}${n != null ? ` <em>${n}</em>` : ''}</button>`;
    let body = '';
    if (v === 'items') {
      const q = (App.mq || '').toLowerCase(), fdisc = App.mdisc || '', fst = App.mst || '', fa = App.mact || '';
      const discs = [...new Set(C.items.map(x => x.it.disc))].sort();
      const list = C.items.filter(x => (!fdisc || x.it.disc === fdisc) && (!fst || x.status === fst) && (!fa || (fa === 'need' ? (x.flag || x.late) : fa === 'late' ? x.late : fa === 'order' ? x.flag === 'order' : x.flag === 'surplus')) && (!q || [x.it.id, x.it.code, x.it.desc, x.it.size, x.it.spec, x.it.area, tname(x.ti), x.pos.join(' ')].join(' ').toLowerCase().includes(q)));
      const sel = App.msel || (App.msel = new Set());
      for (const k of [...sel]) if (!C.byId.has(k)) sel.delete(k);
      body = `<div class="pc" style="margin:4px 0 8px"><input type="search" id="mci-q" placeholder="Search code, description, activity or PO" value="${esc(App.mq || '')}" aria-label="Search materials">
        <select id="mci-fd" aria-label="Filter by discipline"><option value="">All disciplines</option>${discs.map(d => `<option ${d === fdisc ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
        <select id="mci-fs" aria-label="Filter by status"><option value="">All statuses</option>${Object.keys(SC).filter(k => C.items.some(x => x.status === k)).map(k => `<option ${k === fst ? 'selected' : ''}>${k}</option>`).join('')}</select>
        <select id="mci-fa" aria-label="Show"><option value="">All lines</option>${[['need', 'Action needed'], ['late', 'Late'], ['order', 'To order'], ['surplus', 'Surplus']].map(([k, l]) => `<option value="${k}" ${k === fa ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="hint" style="margin:0">${list.length} of ${C.items.length} shown</span>
        <button class="btn sm pri" id="mci-mkpo" ${sel.size ? '' : 'disabled'}>Create PO for selected${sel.size ? ' (' + sel.size + ')' : ''}</button>
        <button class="btn sm" id="mci-add">Add material</button></div>
      <div class="scroll"><table class="tbl mp mci"><thead><tr><th><input type="checkbox" id="mci-all" aria-label="Select all shown"></th><th>Item</th><th>Description</th><th>Unit</th><th>Linked activity</th><th class="r">MTO qty</th><th class="r">Allow %</th><th class="r">Required</th><th class="r">Ordered</th><th class="r">To order</th><th class="r">Received</th><th class="r">Issued</th><th class="r">On site</th><th>Required on site</th><th>Forecast delivery</th><th class="r">Float</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map(x => `<tr data-id="${esc(x.it.id)}" class="${x.it.gone ? 'gone' : ''}"><td><input type="checkbox" data-sel="${esc(x.it.id)}" ${sel.has(x.it.id) ? 'checked' : ''} aria-label="Select ${esc(x.it.code)}"></td>
        <td class="mono">${esc(x.it.code || x.it.id)}<small>${esc(x.it.disc)}${x.it.area ? ' · ' + esc(x.it.area) : ''}</small></td>
        <td class="ds">${esc(x.it.desc)}<small>${esc([x.it.size, x.it.spec].filter(Boolean).join(' · '))}${x.pos.length ? ' · ' + esc(x.pos.join(', ')) : ''}</small></td>
        <td>${esc(x.it.unit)}</td>
        <td><select class="cell" data-f="act" aria-label="Linked activity of ${esc(x.it.code)}">${App.actOpts(x.it.act)}</select></td>
        <td class="r"><input class="cell r" data-f="qty" type="number" min="0" step="any" value="${esc(x.it.gone ? 0 : x.it.qty)}" aria-label="MTO quantity of ${esc(x.it.code)}"></td>
        <td class="r"><input class="cell r al" data-f="allow" type="number" min="0" step="0.5" value="${esc(x.it.allow ?? '')}" placeholder="${esc(m.allow[x.it.disc] ?? 0)}" aria-label="Allowance % of ${esc(x.it.code)}" title="Empty uses the ${esc(x.it.disc)} allowance"></td>
        <td class="r"><b>${qn(x.req)}</b></td><td class="r">${qn(x.ord)}</td><td class="r">${toO(x)}</td><td class="r">${qn(x.rcv)}</td><td class="r">${qn(x.issued)}</td><td class="r">${qn(x.stock)}</td>
        <td class="mono">${D(x.ros)}</td><td class="mono">${D(x.fc)}</td><td class="r">${flt(x.fl)}</td><td class="nowrap">${badge(x)}</td>
        <td class="r nowrap"><button class="btn sm" data-mh="${esc(x.it.id)}">Details</button> <button class="btn sm" data-mi="${esc(x.it.id)}" ${x.stock > 0 ? '' : 'disabled title="Nothing on site to issue"'}>Issue</button></td></tr>`).join('') || `<tr><td colspan="18" class="empty">${C.items.length ? 'Nothing matches the filters.' : 'No materials yet. Upload your MTO, or add materials one at a time.'}</td></tr>`}
      </tbody></table></div>
      <p class="hint">Required = MTO × (1 + allowance). To order = required − ordered; a negative figure is surplus to amend on the PO, return or transfer. Required on site = start of the linked activity − ${esc(m.buffer)} days. Float = days between forecast delivery and required on site; negative is late.</p>`;
    } else if (v === 'mto') {
      const b = m.base, bq = b ? b.q : {};
      const grp = new Map();
      for (const x of C.items) { const it = x.it, k = it.disc + '|' + (it.unit || ''); const g = grp.get(k) || { disc: it.disc, unit: it.unit, b: 0, c: 0, add: 0, rm: 0, up: 0, dn: 0 }; const bv = bq[it.id], cv = it.gone ? 0 : +it.qty || 0; g.b += +bv || 0; g.c += cv; if (b) { if (bv == null && !it.gone) g.add++; else if (bv != null && it.gone) g.rm++; else if (bv != null && cv > bv) g.up++; else if (bv != null && cv < bv) g.dn++; } grp.set(k, g); }
      const rows = [...grp.values()].sort((a, c) => a.disc.localeCompare(c.disc) || String(a.unit).localeCompare(String(c.unit)));
      body = `<div class="mgrid2"><div class="card"><div class="ch"><h3>MTO revisions</h3><div class="pc"><button class="btn sm pri" data-mact="upload">Upload MTO</button><button class="btn sm" data-mact="base">${b ? 'Reset base to current MTO' : 'Set current MTO as base'}</button></div></div>
        <div class="scroll"><table class="tbl"><thead><tr><th>Rev</th><th>Date</th><th>Reason</th><th>Source</th><th class="r">Lines</th><th class="r">New</th><th class="r">Up</th><th class="r">Down</th><th class="r">Removed</th><th>File</th></tr></thead><tbody>
        ${m.revs.slice().reverse().map((r, k) => `<tr><td class="mono"><b>${esc(r.rev)}</b>${k === 0 ? ' <em class="tag">Current</em>' : ''}${b && b.rev === r.rev ? ' <em class="tag">Base</em>' : ''}</td><td class="mono">${D(r.d)}</td><td>${esc(r.reason)}${r.note ? `<small class="mute" style="display:block">${esc(r.note)}</small>` : ''}</td><td>${r.sk ? `${(r.sk || '').startsWith('doc:') ? '<span class="mute">DCI</span> ' : ''}<b>${esc(r.sname)}</b>${r.srev ? ' Rev ' + esc(r.srev) : ''}${r.sup ? ' <small class="mute">replaces project qty</small>' : ''}` : r.full ? 'Whole project, complete' : 'Whole project, partial'}</td><td class="r">${r.n}</td><td class="r">${r.add || ''}</td><td class="r">${r.up || ''}</td><td class="r">${r.down || ''}</td><td class="r">${r.gone || ''}</td>
          <td>${r.file ? `<button class="lnk" data-mfile="${esc(r.id)}">${esc(r.file.name)}</button>` : '<span class="mute">None</span>'}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">No MTO uploaded yet. Download the template, fill it in from your take-off and upload it.</td></tr>'}
        </tbody></table></div><p class="hint">Each upload is compared with the current MTO before it is applied. Lines are matched by item code. Each item keeps its quantity by source: the whole-project MTO, each DCI document, and each area, batch or top-up. A new source adds; a later revision of the same document, or the same batch name again, replaces that source’s earlier lines, and an upload identical to an earlier one is refused, so nothing is counted twice.</p></div>
        <div class="card"><h3>Quantity growth since the base MTO</h3><p class="hint">${b ? `Base: revision ${esc(b.rev)}, frozen ${D(b.d)}.` : 'Set a base MTO to measure growth.'}</p>
        <div class="scroll"><table class="tbl"><thead><tr><th>Discipline</th><th>Unit</th><th class="r">Base</th><th class="r">Current</th><th class="r">Change</th><th class="r">New</th><th class="r">Up</th><th class="r">Down</th><th class="r">Removed</th></tr></thead><tbody>
        ${b ? rows.map(g => { const d = g.c - g.b; return `<tr><td>${esc(g.disc)}</td><td>${esc(g.unit)}</td><td class="r">${qn(g.b)}</td><td class="r">${qn(g.c)}</td><td class="r"><b class="${d > 0 ? 'to-o' : d < 0 ? 'to-s' : ''}">${d > 0 ? '+' : ''}${qn(d)}${g.b ? ` (${d > 0 ? '+' : ''}${(d / g.b * 100).toFixed(1)}%)` : ''}</b></td><td class="r">${g.add || ''}</td><td class="r">${g.up || ''}</td><td class="r">${g.dn || ''}</td><td class="r">${g.rm || ''}</td></tr>`; }).join('') : '<tr><td colspan="9" class="empty">No base MTO yet.</td></tr>'}
        </tbody></table></div></div></div>`;
    } else if (v === 'po') {
      body = `<div class="pc" style="margin:4px 0 8px"><button class="btn sm pri" data-mact="newpo">New purchase order</button><button class="btn sm" data-tab="po">Open the PO tab</button><span class="hint" style="margin:0">Vendor and expediting contacts, spares and PO uploads are on the PO tab. Open a PO to update its dates, lines and deliveries.</span></div>
      <div class="scroll"><table class="tbl mp pol"><thead><tr><th>PO no.</th><th>Supplier</th><th>PO date</th><th class="r">Lines</th><th class="r">Value${esc(cur)}</th><th>Next milestone</th><th>Planned delivery</th><th>Forecast delivery</th><th>Actual delivery</th><th>Required on site</th><th class="r">Float</th><th class="r">Received</th><th></th></tr></thead><tbody>
      ${C.pos.map(P => { const dl = (P.po.ms || {}).dlv || {}; return `<tr><td class="mono"><button class="lnk" data-po="${esc(P.po.id)}"><b>${esc(P.po.no)}</b></button></td><td>${esc(P.po.supplier)}</td><td class="mono">${D(P.po.date)}</td><td class="r">${P.lines.length}</td><td class="r">${money(P.value)}</td>
        <td>${P.done ? '<span class="dst s-ok">Delivered</span>' : esc(P.next)}</td><td class="mono">${D(dl.p)}</td><td class="mono">${D(dl.f)}</td><td class="mono">${D(dl.a)}</td><td class="mono">${D(P.ros)}</td><td class="r">${P.done ? '' : flt(P.fl)}${P.late ? ' <span class="dst s-late">Late</span>' : ''}</td>
        <td class="r"><div class="mbar sm"><span style="width:${Math.round(P.rpct * 100)}%"></span></div>${Math.round(P.rpct * 100)}%</td>
        <td class="r nowrap"><button class="btn sm" data-po="${esc(P.po.id)}">Open</button> <button class="btn sm danger" data-podel="${esc(P.po.id)}">Delete</button></td></tr>`; }).join('') || '<tr><td colspan="13" class="empty">No purchase orders yet. Select materials on the Materials view and use Create PO, or start a new one here.</td></tr>'}
      </tbody>${C.pos.length ? `<tfoot><tr><td colspan="4"><b>Total committed</b></td><td class="r"><b>${money(value)}</b></td><td colspan="8"></td></tr></tfoot>` : ''}</table></div>`;
    } else if (v === 'log') {
      const ev = [];
      for (const po of m.pos) for (const r of po.rcv || []) { const ln = po.lines.find(l => l.id === r.line), x = ln && C.byId.get(ln.item); ev.push({ k: 'rcv', d: r.d, po, r, x, q: r.qty }); }
      for (const r of m.issues) ev.push({ k: 'iss', d: r.d, r, x: C.byId.get(r.item), q: r.qty });
      ev.sort((a, b) => String(b.d).localeCompare(String(a.d)));
      body = `<div class="scroll"><table class="tbl mp lg"><thead><tr><th>Date</th><th>Movement</th><th>PO</th><th>Item</th><th>Description</th><th class="r">Qty</th><th>Unit</th><th>Note</th><th></th></tr></thead><tbody>
      ${ev.map(e => `<tr><td class="mono">${D(e.d)}</td><td>${e.k === 'rcv' ? '<span class="dst s-ok">Received</span>' : '<span class="dst s-inf">Issued</span>'}</td><td class="mono">${e.po ? esc(e.po.no) : ''}</td><td class="mono">${esc(e.x ? e.x.it.code : '')}</td><td>${esc(e.x ? e.x.it.desc : '(deleted)')}</td><td class="r">${qn(e.q)}</td><td>${esc(e.x ? e.x.it.unit : '')}</td><td>${esc([e.r.tag, e.r.dwg && (m.dwgs || []).find(d => d.id === e.r.dwg) ? (m.dwgs.find(d => d.id === e.r.dwg).no) : '', e.r.to, e.r.note].filter(Boolean).join(' · '))}</td>
        <td class="r"><button class="btn sm danger" data-logdel="${esc(e.r.id)}" data-k="${e.k}">Delete</button></td></tr>`).join('') || '<tr><td colspan="9" class="empty">No receipts or issues yet. Record deliveries from a purchase order and issues from the Materials view.</td></tr>'}
      </tbody></table></div>`;
    } else {
      const discs = [...new Set(C.items.map(x => x.it.disc))].sort();
      const by = discs.map(d => { const g = C.items.filter(x => x.it.disc === d && !x.it.gone && x.req > 0); return { d, n: g.length, o: g.filter(x => x.ord >= x.req - 1e-9).length, r: g.filter(x => x.rcv >= x.req - 1e-9).length, late: g.filter(x => x.late).length, to: g.filter(x => x.flag === 'order').length, val: C.pos.reduce((a, P) => a + P.lines.filter(l => l.x && l.x.it.disc === d).reduce((s2, l) => s2 + (+l.ln.qty || 0) * (+l.ln.rate || 0), 0), 0) }; });
      const st = NX.dn(p.status), soon = C.pos.filter(P => !P.done && P.dlv != null && P.dlv <= st + 45).sort((a, b) => a.dlv - b.dlv);
      const late = C.items.filter(x => x.late).sort((a, b) => (a.fl ?? -999) - (b.fl ?? -999));
      body = `<div class="mgrid2"><div class="card"><h3>By discipline</h3><div class="scroll"><table class="tbl"><thead><tr><th>Discipline</th><th class="r">Lines</th><th class="r">To order</th><th>Ordered</th><th>Delivered</th><th class="r">Late</th><th class="r">PO value${esc(cur)}</th></tr></thead><tbody>
        ${by.map(g => `<tr><td>${esc(g.d)}</td><td class="r">${g.n}</td><td class="r">${g.to || ''}</td><td><div class="mbar sm"><span style="width:${g.n ? Math.round(g.o / g.n * 100) : 0}%;background:var(--c-settings)"></span></div>${pct(g.o, g.n)}</td><td><div class="mbar sm"><span style="width:${g.n ? Math.round(g.r / g.n * 100) : 0}%"></span></div>${pct(g.r, g.n)}</td><td class="r">${g.late ? `<b class="to-o">${g.late}</b>` : ''}</td><td class="r">${money(g.val)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">No materials yet.</td></tr>'}
        </tbody></table></div></div>
        <div class="card"><h3>Deliveries: planned against forecast and actual</h3><p class="hint">Purchase orders delivered to site, cumulative. The forecast line uses actual dates where a delivery has happened.</p><div id="mci-curve" class="mcurve">${App.mciCurve(C, st)}</div></div>
        <div class="card"><h3>Late materials</h3><div class="scroll"><table class="tbl"><thead><tr><th>Item</th><th>Activity</th><th>Required on site</th><th>Forecast</th><th class="r">Float</th></tr></thead><tbody>
        ${late.map(x => `<tr><td><b class="mono">${esc(x.it.code)}</b><small class="mute" style="display:block">${esc(x.it.desc)} ${esc(x.it.size)}</small></td><td>${x.ti != null ? `<button class="lnk" data-act="goto" data-id="${esc(T[x.ti].id)}">${esc(tname(x.ti))}</button>` : ''}</td><td class="mono">${D(x.ros)}</td><td class="mono">${x.fc != null ? D(x.fc) : 'Not ordered'}</td><td class="r">${flt(x.fl)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nothing is late against its required-on-site date.</td></tr>'}
        </tbody></table></div></div>
        <div class="card"><h3>Deliveries due in the next 45 days</h3><div class="scroll"><table class="tbl"><thead><tr><th>PO</th><th>Supplier</th><th>Delivery</th><th>Next milestone</th></tr></thead><tbody>
        ${soon.map(P => `<tr><td><button class="lnk" data-po="${esc(P.po.id)}"><b>${esc(P.po.no)}</b></button></td><td>${esc(P.po.supplier)}</td><td class="mono">${D(P.dlv)}${P.dlv < st ? ' <span class="dst s-late">Overdue</span>' : ''}</td><td>${esc(P.next)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No deliveries due.</td></tr>'}
        </tbody></table></div></div></div>`;
    }
    el.innerHTML = `<div class="ph"><div><h2>Material control index</h2><p class="hint">The project's material take-off (MTO), with purchase orders, delivery dates and site receipts against each line. Upload each new MTO revision: changes are shown before they are applied and every line keeps its quantity history.${lastRev ? ` Current MTO: revision <b>${esc(lastRev.rev)}</b> of ${D(lastRev.d)}.` : ''}</p></div>
      <div class="pc"><button class="btn pri" data-mact="upload">Upload MTO</button><button class="btn" data-mact="tpl">MTO template</button><button class="btn" data-mact="sched">Update schedule</button><button class="btn" data-mact="set">Settings</button><button class="btn" data-mact="csv">Export CSV</button></div></div>
    <div class="kpis" style="margin-bottom:12px">
      <div class="kpi"><span>Material lines</span><b>${live.length}</b><em>${lastRev ? 'MTO revision ' + esc(lastRev.rev) : 'No MTO uploaded'}${C.items.length - live.length ? ` · ${C.items.length - live.length} removed` : ''}</em></div>
      <div class="kpi"><span>Fully ordered</span><b>${pct(fo, need.length)}</b><em>${nOrder} line${nOrder === 1 ? '' : 's'} to order · ${nSur} surplus</em></div>
      <div class="kpi"><span>Fully delivered</span><b>${pct(fd, need.length)}</b><em>${fd} of ${need.length} lines on site</em></div>
      <div class="kpi ${nLate ? 'bad' : ''}"><span>Late materials</span><b>${nLate}</b><em>forecast after the required-on-site date</em></div>
      <div class="kpi"><span>Committed PO value</span><b>${money(value)}</b><em>${C.pos.length} purchase order${C.pos.length === 1 ? '' : 's'}${esc(cur)}</em></div>
    </div>
    <div class="pills mpills">${pill('items', 'Materials', live.length)}${pill('mto', 'MTO revisions', m.revs.length)}${pill('po', 'Purchase orders', C.pos.length)}${pill('log', 'Receipts and issues')}${pill('sum', 'Summary')}</div>
    ${body}`;
    const re = () => App.renderMci();
    el.onclick = e => {
      const pv = e.target.closest('[data-mv]'); if (pv) { App.mv = pv.dataset.mv; return re(); }
      const a = e.target.closest('[data-mact]');
      if (a) { const k = a.dataset.mact;
        if (k === 'upload') return App.mciUpload();
        if (k === 'tpl') { const t = NX.toCSV(NX.mtoTemplateRows()); return saveFile('nexus-mto-template.csv', t, t); }
        if (k === 'csv') { const t = NX.toCSV(v === 'po' ? NX.poRows(p, S) : NX.mciRows(p, S)); return saveFile(App.fname('csv').replace(/\.csv$/, v === 'po' ? '-purchase-orders.csv' : '-mci.csv'), t, t); }
        if (k === 'sched') return App.mciSched();
        if (k === 'set') return App.mciSettings();
        if (k === 'newpo') return App.mciPO(null, []);
        if (k === 'base') { App.commit(pp => { NX.mciBase(pp); }, 'settings'); return App.toast('Base MTO set from the current quantities'); }
      }
      const po = e.target.closest('[data-po]'); if (po) return App.mciPO(po.dataset.po);
      const mh = e.target.closest('[data-mh]'); if (mh) return App.mciDetails(mh.dataset.mh);
      const mi = e.target.closest('[data-mi]'); if (mi) return App.mciIssue(mi.dataset.mi);
      const mf = e.target.closest('[data-mfile]');
      if (mf) { const r = m.revs.find(x => x.id === mf.dataset.mfile); if (r.file.sample) { const t = NX.mtoAtRev(p, r.rev); return saveFile(r.file.name, t, t); } Files.get(r.file.key).then(f => f ? saveFile(r.file.name, new Uint8Array(f.buf)) : App.toast('The file is not in this browser.')); return; }
      const del = e.target.closest('[data-podel],[data-logdel]');
      if (del) {
        if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Confirm'; return; }
        if (del.dataset.podel) { const P = m.pos.find(x => x.id === del.dataset.podel); App.commit(pp => { const mm = NX.mci(pp); mm.pos = mm.pos.filter(x => x.id !== P.id); }, 'settings'); return App.toast(`Deleted ${P.no}`); }
        const id = del.dataset.logdel;
        App.commit(pp => { const mm = NX.mci(pp); if (del.dataset.k === 'iss') mm.issues = mm.issues.filter(x => x.id !== id); else for (const P of mm.pos) P.rcv = (P.rcv || []).filter(x => x.id !== id); }, 'settings');
        return App.toast('Deleted');
      }
      if (e.target.id === 'mci-mkpo') { const its = [...App.msel].map(id => C.byId.get(id)).filter(Boolean); App.mciPO(null, its.map(x => ({ item: x.it.id, qty: Math.max(0, x.toOrder) }))); return; }
      if (e.target.id === 'mci-add') return App.mciDetails(null);
    };
    if (v === 'items') {
      const live2 = (sel, key) => $(sel, el).addEventListener('input', e => { App[key] = e.target.value; const pos = e.target.selectionStart; re(); const n = $(sel, App.root); n.focus(); n.setSelectionRange(pos, pos); });
      live2('#mci-q', 'mq');
      for (const [sel, key] of [['#mci-fd', 'mdisc'], ['#mci-fs', 'mst'], ['#mci-fa', 'mact']]) $(sel, el).addEventListener('change', e => { App[key] = e.target.value; re(); });
      $('#mci-all', el).addEventListener('change', e => { for (const c of $$('[data-sel]', el)) { c.checked = e.target.checked; if (e.target.checked) App.msel.add(c.dataset.sel); else App.msel.delete(c.dataset.sel); } re(); });
      $('table.mci', el).addEventListener('change', e => {
        const cb = e.target.closest('[data-sel]'); if (cb) { if (cb.checked) App.msel.add(cb.dataset.sel); else App.msel.delete(cb.dataset.sel); const b = $('#mci-mkpo', el); b.disabled = !App.msel.size; b.textContent = 'Create PO for selected' + (App.msel.size ? ' (' + App.msel.size + ')' : ''); return; }
        const inp = e.target.closest('.cell'); if (!inp) return;
        const id = inp.closest('tr').dataset.id, f = inp.dataset.f, val = inp.value.trim();
        if (f === 'qty') { const q = parseFloat(val); if (!(q >= 0)) { App.toast('Enter 0 or more'); return re(); } }
        App.commit(pp => { const it = NX.mci(pp).items.find(o => o.id === id); if (!it) return false;
          if (f === 'act') it.act = val;
          if (f === 'allow') it.allow = val === '' ? null : Math.max(0, parseFloat(val) || 0);
          if (f === 'qty') { const q = Math.round(parseFloat(val) * 100) / 100; if (q === (it.gone ? 0 : it.qty)) return false; NX.mtoManual(it, q); it.qty = q; it.gone = q === 0 ? it.gone : false; it.hist.push({ rev: 'Manual edit', d: NX.today(), qty: q }); }
        }, 'settings');
      });
    }
  },
  actOpts(v) {
    const { p, S } = App;
    return '<option value="">None</option>' + p.tasks.map((t, i) => S.r[i] && S.r[i].sum ? '' : `<option value="${esc(t.id)}" ${t.id === v ? 'selected' : ''}>${esc(((t.code ? t.code + ' ' : '') + t.name).slice(0, 60))}</option>`).join('');
  },
  mciCurve(C, st) {
    const ps = C.pos.map(P => { const d = (P.po.ms || {}).dlv || {}; return { p: NX.dn(d.p), f: NX.dn(d.a || d.f || d.p) }; }).filter(x => x.p != null || x.f != null);
    if (!ps.length) return '<p class="empty">Add delivery dates to purchase orders to see the curve.</p>';
    const all = ps.flatMap(x => [x.p, x.f]).filter(v => v != null), a = Math.min(...all, st) - 7, b = Math.max(...all, st) + 7, n = ps.length;
    const W = 640, H = 220, m = { l: 34, r: 12, t: 12, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    const X = d => m.l + (d - a) / (b - a) * iw, Y = k => m.t + ih - k / n * ih;
    const line = key => { const ds = ps.map(x => x[key] ?? x.p ?? x.f).sort((u, w) => u - w); let s = `M${X(a).toFixed(1)} ${Y(0)}`; ds.forEach((d, k) => { s += `H${X(d).toFixed(1)}V${Y(k + 1).toFixed(1)}`; }); return s + `H${X(b).toFixed(1)}`; };
    let g = '';
    for (let k = 0; k <= n; k += Math.max(1, Math.ceil(n / 4))) g += `<line class="gd" x1="${m.l}" x2="${W - m.r}" y1="${Y(k)}" y2="${Y(k)}"/><text class="ax" x="${m.l - 6}" y="${Y(k) + 4}" text-anchor="end">${k}</text>`;
    const steps = 5; for (let k = 0; k <= steps; k++) { const d = Math.round(a + (b - a) * k / steps); g += `<text class="ax" x="${X(d)}" y="${H - 6}" text-anchor="middle">${esc(NX.fmtD(d))}</text>`; }
    return `<svg viewBox="0 0 ${W} ${H}" class="mfig" role="img" aria-label="Cumulative purchase order deliveries"><g>${g}</g><path class="pl" d="${line('p')}"/><path class="er" d="${line('f')}"/><line class="stl" x1="${X(st)}" x2="${X(st)}" y1="${m.t}" y2="${m.t + ih}"/></svg>
      <div class="lg"><span class="k1"></span>Planned <span class="k2"></span>Forecast and actual <span class="k4"></span>Status date</div>`;
  },
  mciSettings() {
    const m = NX.mci(App.p);
    const html = `<p>The allowance is added to the MTO quantity to give the quantity to buy. Set a line's own allowance in the Materials table to override its discipline.</p>
      <div class="mpf dcir"><label class="w3">Required-on-site buffer (days before the activity starts)<input id="ms-buf" type="number" min="0" step="1" value="${esc(m.buffer)}"></label>
      ${NX.MCI_DISC.map(d => `<label>${esc(d)} allowance %<input type="number" min="0" step="0.5" data-al="${esc(d)}" value="${esc(m.allow[d] ?? 0)}"></label>`).join('')}</div>`;
    App.dialog('Material settings', html, [['Save', dlg => {
      const buf = Math.max(0, parseInt(dlg.querySelector('#ms-buf').value) || 0), al = {};
      for (const i of dlg.querySelectorAll('[data-al]')) al[i.dataset.al] = Math.max(0, parseFloat(i.value) || 0);
      App.commit(pp => { const mm = NX.mci(pp); mm.buffer = buf; mm.allow = Object.assign(mm.allow, al); }, 'settings'); App.toast('Material settings saved');
    }]]);
  },
  mciDetails(id) {
    const { p } = App, m = NX.mci(p), C = NX.mciCalc(p, App.S), x = id ? C.byId.get(id) : null, it = x ? x.it : { code: '', desc: '', size: '', spec: '', unit: '', disc: 'Piping', area: '', qty: '', act: '' };
    const D = v => v ? NX.fmtD(v) : '';
    const f = `<div class="mpf dcir"><label>Item code<input id="md-code" value="${esc(it.code)}"></label><label class="w2">Description<input id="md-desc" value="${esc(it.desc)}" required></label>
      <label>Size<input id="md-size" value="${esc(it.size)}"></label><label>Spec<input id="md-spec" value="${esc(it.spec)}"></label><label>Unit<input id="md-unit" value="${esc(it.unit)}" placeholder="m, each, MT"></label>
      <label>Discipline<select id="md-disc">${[...new Set([...NX.MCI_DISC, it.disc])].map(d => `<option ${d === it.disc ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></label><label>Area<input id="md-area" value="${esc(it.area)}"></label>
      ${x ? '' : `<label>MTO quantity<input id="md-qty" type="number" min="0" step="any"></label><label class="w3">Linked activity<select id="md-act">${App.actOpts('')}</select></label>`}</div>`;
    let more = '';
    if (x) {
      const h = it.hist.map((r, k) => `<tr><td class="mono">${esc(r.rev)}</td><td class="mono">${D(r.d)}</td><td class="r"><b>${esc(r.qty)}</b></td><td class="r">${k ? (() => { const d = Math.round((r.qty - it.hist[k - 1].qty) * 100) / 100; return d ? `<span class="${d > 0 ? 'to-o' : 'to-s'}">${d > 0 ? '+' : ''}${d}</span>` : ''; })() : ''}</td></tr>`).reverse().join('');
      const pl = m.pos.flatMap(P => P.lines.filter(l => l.item === it.id).map(l => `<tr><td class="mono">${esc(P.no)}</td><td>${esc(P.supplier)}</td><td class="r">${esc(l.qty)}</td><td class="r">${(P.rcv || []).filter(r => r.line === l.id).reduce((a, r) => a + (+r.qty || 0), 0)}</td><td class="mono">${D(NX.poDelivery(P))}</td></tr>`)).join('');
      const SR = Object.values(NX.mtoSrc(it));
      more = `${SR.length ? `<h4>Quantity by source</h4><table class="tbl hist"><thead><tr><th>Source</th><th>Revision</th><th>MTO revision</th><th>Date</th><th class="r">Qty (${esc(it.unit)})</th></tr></thead><tbody>${SR.map(x => `<tr><td>${esc(x.name)}</td><td class="mono">${esc(x.srev || '')}</td><td class="mono">${esc(x.rev || '')}</td><td class="mono">${D(x.d)}</td><td class="r"><b>${esc(x.q)}</b></td></tr>`).join('')}<tr class="tot"><td colspan="4"><b>Total</b></td><td class="r"><b>${esc(it.gone ? 0 : it.qty)}</b></td></tr></tbody></table>` : ''}
        <h4>Quantity history</h4><table class="tbl hist"><thead><tr><th>MTO revision</th><th>Date</th><th class="r">Qty (${esc(it.unit)})</th><th class="r">Change</th></tr></thead><tbody>${h}</tbody></table>
        <h4>Purchase orders</h4><table class="tbl hist"><thead><tr><th>PO</th><th>Supplier</th><th class="r">Ordered</th><th class="r">Received</th><th>Delivery</th></tr></thead><tbody>${pl || '<tr><td colspan="5" class="empty">Not on a purchase order yet.</td></tr>'}</tbody></table>`;
    }
    const used = x && (x.ord > 0 || x.issued > 0);
    App.dialog(x ? `${it.code || it.id}: ${it.desc}` : 'Add material', f + more, [[x ? 'Save details' : 'Add material', dlg => {
      const g = s2 => dlg.querySelector(s2) ? dlg.querySelector(s2).value.trim() : '';
      const o = { code: g('#md-code'), desc: g('#md-desc'), size: g('#md-size'), spec: g('#md-spec'), unit: g('#md-unit'), disc: g('#md-disc'), area: g('#md-area') };
      if (!o.desc) { App.toast('Enter a description'); return false; }
      const key = NX.mciKey(o); if (m.items.some(o2 => o2.id !== (it.id || '') && NX.mciKey(o2) === key)) { App.toast('A material with this item code is already in the MTO'); return false; }
      if (x) App.commit(pp => Object.assign(NX.mci(pp).items.find(o2 => o2.id === it.id), o), 'settings');
      else { const q = parseFloat(g('#md-qty')); if (!(q >= 0)) { App.toast('Enter the MTO quantity'); return false; } App.commit(pp => { NX.addMaterial(pp, { ...o, qty: q, act: g('#md-act') }, 'Manual'); }, 'settings'); App.toast('Material added'); }
    }], ...(x && !used ? [['Delete material', () => { App.commit(pp => { const mm = NX.mci(pp); mm.items = mm.items.filter(o2 => o2.id !== it.id); }, 'settings'); App.toast('Material deleted'); }]] : [])]);
  },
  mciIssue(id) {
    const M = NX.midCalc(App.p, App.S), x = M.C.byId.get(id); if (!x) return;
    const tags = M.tags.filter(z => z.t.item === id && z.bal > 0), tagBal = tags.reduce((a2, z) => a2 + z.bal, 0), free = Math.max(0, Math.round((x.stock - tagBal) * 100) / 100);
    App.dialog(`Issue ${x.it.code} to construction`, `<p>${esc(x.it.desc)} ${esc(x.it.size)}. On site: <b>${x.stock} ${esc(x.it.unit)}</b>${tags.length ? `, of which ${Math.round(tagBal * 100) / 100} tagged` : ''}.</p>
      <div class="mpf dcir"><label class="w3">From<select id="mi-t"><option value="">Untagged stock (${free} ${esc(x.it.unit)})</option>${tags.map(z => `<option value="${esc(z.t.id)}">${esc(z.t.id)} · ${z.bal} ${esc(x.it.unit)}${z.t.loc ? ' · ' + esc(z.t.loc) : ''}${z.t.heat ? ' · heat ' + esc(z.t.heat) : ''}</option>`).join('')}</select></label>
      <label>Quantity<input id="mi-q" type="number" min="0" step="any" value="${tags.length ? tags[0].bal : free}"></label><label>Date<input id="mi-d" type="date" value="${esc(NX.today())}"></label><label>Issued to<input id="mi-to" list="mid-to" placeholder="Crew or work pack"></label><label class="w3">Note<input id="mi-n" placeholder="Optional"></label></div><datalist id="mid-to">${App.midTo()}</datalist>`,
    [['Record issue', dlg => { const g = s2 => dlg.querySelector(s2).value, tag = g('#mi-t'), q = parseFloat(g('#mi-q')), d = g('#mi-d');
      const lim = tag ? tags.find(z => z.t.id === tag).bal : free;
      if (!(q > 0)) { App.toast('Enter a quantity'); return false; } if (q > lim + 1e-9) { App.toast(`Only ${lim} ${x.it.unit} ${tag ? 'left on ' + tag : 'untagged on site'}`); return false; } if (!d) { App.toast('Enter the date'); return false; }
      App.commit(pp => { NX.mci(pp).issues.push({ id: 'is-' + NX.uid(), d, item: id, qty: q, tag, to: g('#mi-to').trim(), note: g('#mi-n').trim() }); }, 'settings'); App.toast(`Issued ${q} ${x.it.unit}${tag ? ' from ' + tag : ''}`); }]]);
    setTimeout(() => { const t = $('#mi-t', App.root); if (t) t.addEventListener('change', () => { const z = tags.find(o => o.t.id === t.value); $('#mi-q', App.root).value = z ? z.bal : free; }); }, 0);
  },
  mciPO(id, pre) {
    const { p } = App, m = NX.mci(p), C = NX.mciCalc(p, App.S);
    const old = id ? m.pos.find(o => o.id === id) : null;
    let n0 = 1001 + m.pos.length; while (m.pos.some(o => o.no === 'PO-' + n0)) n0++;
    const blank = () => ({ id: 'pl-' + NX.uid(), kind: 'Material', item: '', code: '', desc: '', size: '', unit: '', qty: '', rate: '' });
    const po = old ? JSON.parse(JSON.stringify(old)) : { id: 'po-' + NX.uid(), no: 'PO-' + n0, supplier: '', date: NX.today(), vc: {}, xc: {}, lines: (pre || []).map(l => ({ ...blank(), item: l.item, qty: l.qty })), ms: { placed: { p: NX.today(), f: '', a: '' } }, rcv: [], notes: '' };
    po.vc = po.vc || {}; po.xc = po.xc || {}; po.ms = po.ms || {}; po.ms.dlv = Object.assign({ p: '', f: '', a: '' }, po.ms.dlv);
    for (const l of po.lines) l.kind = l.kind || 'Material';
    const got = ln => (po.rcv || []).filter(r => r.line === ln.id).reduce((a, r) => a + (+r.qty || 0), 0);
    const itemOpt = v => '<option value="">Not in the MTO</option>' + m.items.filter(it => !it.gone || it.id === v).map(it => `<option value="${esc(it.id)}" ${it.id === v ? 'selected' : ''}>${esc(((it.code ? it.code + ' ' : '') + it.desc + ' ' + it.size).slice(0, 60))}</option>`).join('');
    const inp = (id2, v, ph, type) => `<input id="${id2}" ${type ? `type="${type}"` : ''} value="${esc(v || '')}" ${ph ? `placeholder="${esc(ph)}"` : ''}>`;
    const money = v => (+v || 0).toLocaleString('en-GB', { maximumFractionDigits: 0 });
    const draw = () => `<div class="mpf dcir"><label>PO number${inp('po-no', po.no)}</label><label>Vendor${inp('po-sup', po.supplier, 'Supplier name')}</label><label>PO date${inp('po-date', po.date, '', 'date')}</label></div>
      <div class="pocon"><fieldset><legend>Vendor contact</legend>${inp('po-vn', po.vc.name, 'Name')}${inp('po-ve', po.vc.email, 'Email', 'email')}${inp('po-vp', po.vc.phone, 'Phone', 'tel')}</fieldset>
      <fieldset><legend>Expediting contact</legend>${inp('po-xn', po.xc.name, 'Name')}${inp('po-xe', po.xc.email, 'Email', 'email')}${inp('po-xp', po.xc.phone, 'Phone', 'tel')}</fieldset></div>
      <div class="mpf dcir"><label>PO delivery date<input type="date" data-ms="dlv" data-w="p" value="${esc(po.ms.dlv.p)}"></label><label>Forecast delivery<input type="date" data-ms="dlv" data-w="f" value="${esc(po.ms.dlv.f)}"></label><label>Actual delivery<input type="date" data-ms="dlv" data-w="a" value="${esc(po.ms.dlv.a)}"></label></div>
      <details class="pomd"><summary>Expediting milestones</summary><div class="scroll"><table class="tbl pom"><thead><tr><th>Milestone</th><th>Planned</th><th>Forecast</th><th>Actual</th></tr></thead><tbody>
      ${NX.MCI_MS.filter(([k]) => k !== 'dlv').map(([k, l]) => { const x = po.ms[k] || {}; return `<tr><td>${esc(l)}</td>${['p', 'f', 'a'].map(w => `<td><input type="date" data-ms="${k}" data-w="${w}" value="${esc(x[w] || '')}" aria-label="${esc(l)} ${w === 'p' ? 'planned' : w === 'f' ? 'forecast' : 'actual'}"></td>`).join('')}</tr>`; }).join('')}
      </tbody></table></div></details>
      <h4>Materials ordered</h4><div class="scroll"><table class="tbl pol2"><thead><tr><th>Type</th><th>MTO line</th><th>Item code</th><th>Description</th><th>Size / spec</th><th>Unit</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Value</th><th class="r">Received</th><th class="r">Receive now</th><th></th></tr></thead><tbody>
      ${po.lines.map((ln, k) => { const I = NX.poLineInfo(p, ln), x = ln.kind === 'Material' && ln.item ? C.byId.get(ln.item) : null, g = got(ln), lk = !!I.it, dis = lk ? 'disabled' : '';
        return `<tr data-k="${k}" class="${ln.kind !== 'Material' ? 'spare' : ''}"><td><select data-lf="kind">${NX.PO_KINDS.map(t => `<option ${t === ln.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
        <td><select data-lf="item" class="mto">${itemOpt(ln.item)}</select>${x ? `<small class="mute">to order ${x.toOrder} ${esc(x.it.unit)}</small>` : ''}</td>
        <td><input data-lf="code" value="${esc(I.code)}" ${dis} class="w-code"></td><td><input data-lf="desc" value="${esc(I.desc)}" ${dis} class="w-desc"></td><td><input data-lf="size" value="${esc(I.size)}" ${dis} class="w-size"></td><td><input data-lf="unit" value="${esc(I.unit)}" ${dis} class="w-unit"></td>
        <td class="r"><input data-lf="qty" type="number" min="0" step="any" value="${esc(ln.qty)}" class="w-n"></td><td class="r"><input data-lf="rate" type="number" min="0" step="any" value="${esc(ln.rate)}" class="w-n"></td>
        <td class="r">${money((+ln.qty || 0) * (+ln.rate || 0))}</td><td class="r">${g}</td>
        <td class="r"><input data-lf="now" type="number" min="0" step="any" value="${esc(ln.now || '')}" placeholder="0" class="w-n"></td>
        <td>${g ? '' : `<button type="button" class="btn sm danger" data-rml="${k}">Remove</button>`}</td></tr>`; }).join('') || '<tr><td colspan="12" class="empty">No lines yet. Add materials and spares below.</td></tr>'}
      </tbody>${po.lines.length ? `<tfoot><tr><td colspan="8"><b>Total</b> · ${po.lines.filter(l => l.kind === 'Material').length} material, ${po.lines.filter(l => l.kind !== 'Material').length} spares and tools</td><td class="r"><b>${money(po.lines.reduce((a, l) => a + (+l.qty || 0) * (+l.rate || 0), 0))}</b></td><td colspan="3"></td></tr></tfoot>` : ''}</table></div>
      <div class="pc" style="margin-top:8px"><button type="button" class="btn sm" data-addl="Material">Add material</button><button type="button" class="btn sm" data-addl="Commissioning spare">Add spare</button><label class="inl">Receipt date <input type="date" id="po-rd" value="${esc(po.rd || NX.today())}" style="width:auto"></label></div>
      <p class="hint">Choose an MTO line to link a material to the material control index; its code and description then come from the MTO. Spares and lines not in the MTO keep their own code and description, and do not count towards MTO quantities. “Receive now” quantities are recorded as delivered on the receipt date when you save.</p>
      <label class="f" style="display:block;margin-top:8px">Notes<textarea id="po-notes" rows="2" style="width:100%">${esc(po.notes || '')}</textarea></label>`;
    const dlg = App.dialog(old ? `Purchase order ${old.no}` : 'New purchase order', '<div id="po-b"></div>', [['Save purchase order', () => {
      gather();
      if (!po.no) { App.toast('Enter the PO number'); return false; }
      if (m.pos.some(o => o.id !== po.id && o.no.toLowerCase() === po.no.toLowerCase())) { App.toast(`${po.no} already exists`); return false; }
      po.lines = po.lines.filter(l => l.item || l.code || l.desc || +l.qty);
      if (po.lines.some(l => !(l.item || l.code || l.desc) || !(+l.qty > 0))) { App.toast('Every line needs an item code or description, and a quantity'); return false; }
      for (const l of po.lines) { const n = +l.now || 0; if (n > 0) { if (got(l) + n > +l.qty + 1e-9) { App.toast('A receipt is more than the quantity still to come on its line'); return false; } po.rcv.push({ id: 'rc-' + NX.uid(), d: po.rd || NX.today(), line: l.id, qty: n, note: '' }); } delete l.now; l.qty = +l.qty; l.rate = +l.rate || 0;
        if (l.item) { const I = NX.poLineInfo(p, l); Object.assign(l, { code: I.code, desc: I.desc, size: I.size, unit: I.unit }); } }
      const full = po.lines.length && po.lines.every(l => got(l) >= l.qty - 1e-9);
      if (full && !po.ms.dlv.a) po.ms.dlv.a = po.rd || NX.today();
      delete po.rd;
      App.commit(pp => { const mm = NX.mci(pp), i = mm.pos.findIndex(o => o.id === po.id); if (i >= 0) mm.pos[i] = po; else mm.pos.push(po); }, 'settings');
      if (!old && App.msel) App.msel.clear();
      App.toast(`Saved ${po.no}`);
    }]]);
    const b = dlg.querySelector('#po-b');
    function gather() {
      const v = s2 => b.querySelector(s2).value.trim();
      po.no = v('#po-no'); po.supplier = v('#po-sup'); po.date = v('#po-date'); po.rd = v('#po-rd'); po.notes = v('#po-notes');
      po.vc = { name: v('#po-vn'), email: v('#po-ve'), phone: v('#po-vp') }; po.xc = { name: v('#po-xn'), email: v('#po-xe'), phone: v('#po-xp') };
      for (const i of b.querySelectorAll('[data-ms]')) { po.ms[i.dataset.ms] = po.ms[i.dataset.ms] || {}; po.ms[i.dataset.ms][i.dataset.w] = i.value; }
      for (const tr of b.querySelectorAll('tr[data-k]')) { const l = po.lines[+tr.dataset.k]; for (const i of tr.querySelectorAll('[data-lf]')) if (!i.disabled) l[i.dataset.lf] = i.value; }
    }
    const redraw = () => { const open = b.querySelector('.pomd') && b.querySelector('.pomd').open; b.innerHTML = draw(); if (open) b.querySelector('.pomd').open = true; };
    b.innerHTML = draw();
    b.addEventListener('click', e => {
      const ad = e.target.closest('[data-addl]'); if (ad) { gather(); po.lines.push({ ...blank(), kind: ad.dataset.addl }); redraw(); const r = b.querySelectorAll('tr[data-k]'); const last = r[r.length - 1]; if (last) last.querySelector(ad.dataset.addl === 'Material' ? '[data-lf=item]' : '[data-lf=code]').focus(); return; }
      const r = e.target.closest('[data-rml]'); if (r) { gather(); po.lines.splice(+r.dataset.rml, 1); redraw(); }
    });
    b.addEventListener('change', e => {
      const t = e.target;
      if (t.matches('[data-lf=item]')) { gather(); const l = po.lines[+t.closest('tr').dataset.k]; if (!l.item) { l.code = ''; l.desc = ''; l.size = ''; l.unit = ''; } else if (!(+l.qty > 0)) { const x = C.byId.get(l.item); if (x && x.toOrder > 0) l.qty = x.toOrder; } redraw(); }
      else if (t.matches('[data-lf=kind]')) { gather(); const l = po.lines[+t.closest('tr').dataset.k]; if (l.kind !== 'Material' && l.item) { const I = NX.poLineInfo(p, l); Object.assign(l, { item: '', code: I.code, desc: I.desc, size: I.size, unit: I.unit }); } redraw(); }
      else if (t.matches('[data-lf=qty],[data-lf=rate]')) { gather(); redraw(); }
    });
  },
  /* Upload an MTO: for the whole project, for one DCI document revision, or for an area, batch or top-up.
     pre: { doc, srev, key } when opened from a DCI revision (key is that revision's stored file). */
  mciUpload(pre) {
    pre = pre || {};
    const p = App.p, m = NX.mci(p), last = m.revs[m.revs.length - 1], docs = (p.docs || []).slice().sort((a, b) => a.no.localeCompare(b.no));
    const batches = [...new Set(m.revs.filter(r => (r.sk || '').startsWith('src:')).map(r => r.sname))];
    const kind0 = pre.doc ? 'doc' : 'whole', why0 = { whole: last ? 'Design development' : 'Base MTO', doc: 'Document revision', batch: 'Top-up' };
    const revOpts = (docId, cur) => { const d = docs.find(o => o.id === docId); if (!d) return ''; NX.dciNorm(d);
      const done = new Set(m.revs.filter(r => r.sk === 'doc:' + d.id).map(r => String(r.srev).toUpperCase()));
      const L = [...d.revs.map(r => [r.rev, `Rev ${r.rev} ${r.status}, issued ${NX.fmtD(NX.dn(r.date))}`]), ...d.plan.filter(e => !d.revs.some(r => String(r.rev).toUpperCase() === String(e.rev).toUpperCase())).map(e => [e.rev, `Rev ${e.rev} ${e.status}, not issued yet`])];
      const def = cur || (NX.dciLatest(d) || {}).rev || (L[0] || [''])[0];
      return L.map(([r, l]) => `<option value="${esc(r)}" ${String(r) === String(def) ? 'selected' : ''}>${esc(l)}${done.has(String(r).toUpperCase()) ? ' · MTO already in' : ''}</option>`).join(''); };
    const preDoc = pre.doc && docs.find(o => o.id === pre.doc), preRev = preDoc && preDoc.revs.find(r => String(r.rev) === String(pre.srev));
    const preFile = preRev && preRev.key && /\.(csv|txt|xlsx|xls)$/i.test(preRev.name || '') ? preRev : null;
    const dlg = App.dialog('Upload MTO', `<p>CSV or Excel with a header row: at least a Quantity column and an Item code (or Description) column. Unit, Size, Spec, Discipline, Area and Activity code are read when present.</p>
      <div class="mpf dcir">
      <label class="w3">What is this MTO?<select id="mu-k">${[['whole', 'Whole-project MTO'], ['doc', 'MTO of a DCI document (isometric, GA, cable schedule…)'], ['batch', 'Area, batch or top-up']].map(([k, l]) => `<option value="${k}" ${k === kind0 ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="w2" data-show="doc">Document<select id="mu-doc">${docs.map(d => `<option value="${esc(d.id)}" ${preDoc === d ? 'selected' : ''}>${esc(d.no)} · ${esc(d.title)}</option>`).join('')}</select></label>
      <label data-show="doc">Document revision<select id="mu-drev">${revOpts(preDoc ? preDoc.id : (docs[0] || {}).id, pre.srev)}</select></label>
      <label class="w2" data-show="batch">Area or batch name<input id="mu-src" list="mu-srcl" placeholder="e.g. Area 200, Site top-up 3"><datalist id="mu-srcl">${batches.map(b => `<option value="${esc(b)}">`).join('')}</datalist></label>
      <label class="w3">MTO file<input id="mu-f" type="file" accept=".csv,.txt,.xlsx,.xls">${preFile ? `<small class="mute">Leave empty to use the DCI file ${esc(preFile.name)}</small>` : ''}</label>
      <label>MTO revision<input id="mu-rev" value="${esc(last ? NX.nextRev(last.rev) : '0')}"></label><label>Date<input id="mu-d" type="date" value="${esc(NX.today())}"></label>
      <label>Reason<select id="mu-why">${NX.MCI_REASONS.map(r => `<option ${r === why0[kind0] ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="w3">Note<input id="mu-n" placeholder="Optional"></label>
      <label class="inl w3" data-show="whole"><input type="checkbox" id="mu-full" ${m.revs.some(r => r.sk) ? '' : 'checked'} style="width:auto"> This is the complete MTO: lines missing from it are removed</label>
      <label class="inl w3" data-show="doc batch"><input type="checkbox" id="mu-sup" style="width:auto"> These lines replace the whole-project MTO quantities for the same items</label>
      <p class="hint w3" id="mu-h" style="margin:0"></p></div>`,
    [['Compare with current MTO', async dlg => {
      const v = s2 => dlg.querySelector(s2).value.trim(), kind = v('#mu-k'), rev = v('#mu-rev');
      let f = dlg.querySelector('#mu-f').files[0];
      if (!f && kind === 'doc' && preFile && v('#mu-doc') === preDoc.id && v('#mu-drev') === String(preRev.rev)) { const st = await Files.get(preFile.key); if (st) f = new File([st.buf], st.name, { type: st.type || '' }); }
      if (!f) { App.toast('Choose the MTO file'); return false; }
      if (!rev) { App.toast('Enter the MTO revision'); return false; }
      if (m.revs.some(r => String(r.rev).toLowerCase() === rev.toLowerCase())) { App.toast(`MTO revision ${rev} already exists`); return false; }
      if (last && NX.revCmp(rev, last.rev) < 0) { App.toast(`Revision ${rev} comes before the current revision ${last.rev}`); return false; }
      const meta = { rev, d: v('#mu-d') || NX.today(), reason: v('#mu-why'), note: v('#mu-n') };
      if (kind === 'doc') { const d = docs.find(o => o.id === v('#mu-doc')); if (!d) { App.toast('Choose the document'); return false; } Object.assign(meta, { doc: d.id, sname: d.no, srev: v('#mu-drev'), sup: dlg.querySelector('#mu-sup').checked }); }
      if (kind === 'batch') { const n = v('#mu-src'); if (!n) { App.toast('Name the area or batch, e.g. Site top-up 3'); return false; } Object.assign(meta, { src: n, sname: batches.find(b => b.toLowerCase() === n.toLowerCase()) || n, sup: dlg.querySelector('#mu-sup').checked }); }
      const full = kind === 'whole' && dlg.querySelector('#mu-full').checked;
      let parsed;
      try {
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        let rows;
        if (ext === 'xlsx' || ext === 'xls') { const X = await loadXLSX(); const wb = X.read(await f.arrayBuffer(), { type: 'array' }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames.find(n => /mto|take|material/i.test(n)) || wb.SheetNames[0]], { header: 1, raw: false, defval: '' }); }
        else rows = NX.csvParse(await f.text());
        parsed = NX.mtoFromTable(rows, App.p);
      } catch (err) { App.toast(err.message || 'The file could not be read'); return false; }
      if (!parsed.lines.length) { App.toast('No material lines with a quantity were found'); return false; }
      const dup = NX.mtoDupCheck(App.p, parsed.lines, meta); if (dup) { App.toast(dup); return false; }
      setTimeout(() => App.mciPreview(parsed, meta, full, f), 0);
    }]]);
    const show = () => { const k = dlg.querySelector('#mu-k').value; dlg.querySelectorAll('[data-show]').forEach(n => { n.hidden = !n.dataset.show.split(' ').includes(k); });
      const nb = dlg.querySelector('#mu-src').value.trim(), old = nb && batches.some(b => b.toLowerCase() === nb.toLowerCase());
      dlg.querySelector('#mu-h').textContent = k === 'whole' ? 'Sets the whole-project quantities. Quantities from documents and batches stay on top of them, unless this is the complete MTO, which replaces everything.'
        : k === 'doc' ? 'Adds this document’s quantities. A later revision of the same document replaces its earlier lines, so nothing is counted twice.'
        : old ? `“${nb}” is already in: its earlier lines are replaced, not added again.` : 'A new name adds its quantities to the MTO (a top-up). Using an existing name replaces that batch’s earlier lines.'; };
    dlg.querySelector('#mu-k').addEventListener('change', () => { dlg.querySelector('#mu-why').value = why0[dlg.querySelector('#mu-k').value]; show(); });
    dlg.querySelector('#mu-doc').addEventListener('change', () => { dlg.querySelector('#mu-drev').innerHTML = revOpts(dlg.querySelector('#mu-doc').value); });
    dlg.querySelector('#mu-src').addEventListener('input', show);
    show();
  },
  mciPreview(parsed, meta, full, file) {
    const p = App.p, m = NX.mci(p), d = NX.mtoDiff(p, parsed.lines, full, meta);
    const qd = (a, b) => { const x = Math.round((b - a) * 100) / 100; return x ? (x > 0 ? '+' : '') + x : ''; };
    const row = (k, code, desc, from, to, unit, next) => `<tr><td><span class="dst s-${k === 'New' ? 'inf' : k === 'Removed' ? 'void' : k === 'Up' ? 'rev' : 'ok'}">${k}</span></td><td class="mono">${esc(code)}</td><td>${esc(desc)}${next && Object.keys(next).length > 1 ? `<small class="mute" style="display:block">${esc(NX.mtoSrcText(next))}</small>` : ''}</td><td class="r">${from ?? ''}</td><td class="r"><b>${to ?? ''}</b></td><td class="r">${from != null ? qd(from, to) : ''}</td><td>${esc(unit || '')}</td></tr>`;
    const rows = [...d.add.map(x => row('New', x.o.code, x.o.desc + ' ' + (x.o.size || ''), null, x.to, x.o.unit, x.next)), ...d.back.map(x => row('New', x.it.code, x.it.desc + ' (back in the MTO)', 0, x.to, x.it.unit, x.next)),
      ...d.up.map(x => row('Up', x.it.code, x.it.desc + ' ' + x.it.size, x.from, x.to, x.it.unit, x.next)), ...d.down.map(x => row('Down', x.it.code, x.it.desc + ' ' + x.it.size, x.from, x.to, x.it.unit, x.next)), ...d.gone.map(x => row('Removed', x.it.code, x.it.desc + ' ' + x.it.size, x.from, 0, x.it.unit))];
    const miss = parsed.lines.filter(o => o.actMiss).map(o => o.actMiss), ordered = new Set(m.pos.flatMap(P => P.lines.map(l => l.item)));
    const hit = [...d.down, ...d.gone].filter(x => ordered.has(x.it.id)).length;
    const others = full && !d.key ? m.revs.filter(r => r.sk).length : 0;
    const srcLine = d.key ? `<p>Source: <b>${esc(meta.sname)}${meta.srev ? ' Rev ' + esc(meta.srev) : ''}</b>. ${d.replaced ? `It replaces this source’s earlier quantities on ${d.replaced} item${d.replaced === 1 ? '' : 's'}; nothing is counted twice.` : 'A new source: its quantities are added.'}${meta.sup ? ' Whole-project quantities for these items are replaced.' : ''}</p>` : '';
    const noBase = !m.base;
    App.dialog(`MTO revision ${meta.rev}: changes`, `<p><b>${parsed.lines.length}</b> lines read from ${esc(file.name)}${parsed.skipped ? `, ${parsed.skipped} rows skipped (no quantity)` : ''}. ${d.key ? '' : full ? 'Complete MTO.' : 'Partial update: lines not in the file stay as they are.'}</p>${srcLine}
      <div class="kpis dk"><div class="kpi"><span>New</span><b>${d.add.length + d.back.length}</b></div><div class="kpi"><span>Increased</span><b>${d.up.length}</b></div><div class="kpi"><span>Decreased</span><b>${d.down.length}</b></div><div class="kpi"><span>Removed</span><b>${d.gone.length}</b></div><div class="kpi"><span>Unchanged</span><b>${d.same.length}</b></div></div>
      ${others ? `<p class="cwarn">A complete whole-project MTO replaces all quantities, including those from ${others} document or batch upload${others === 1 ? '' : 's'}.</p>` : ''}
      ${hit ? `<p class="cwarn">${hit} decreased or removed line${hit === 1 ? ' is' : 's are'} already on a purchase order. They will show as surplus: amend the PO, return or transfer.</p>` : ''}
      ${miss.length ? `<p class="cwarn">Activity codes not found in the schedule: ${esc([...new Set(miss)].slice(0, 8).join(', '))}. Those lines are added without a link.</p>` : ''}
      <div class="scroll" style="max-height:340px"><table class="tbl hist"><thead><tr><th>Change</th><th>Item</th><th>Description</th><th class="r">Was</th><th class="r">Now</th><th class="r">Change</th><th>Unit</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="7" class="empty">No quantity changes.</td></tr>'}</tbody></table></div>
      <label class="inl" style="margin-top:10px"><input type="checkbox" id="mp-base" ${noBase ? 'checked' : ''} style="width:auto"> Freeze this revision as the base MTO, to measure growth against it</label>`,
    [[`Apply revision ${meta.rev}`, async dlg => {
      const setBase = dlg.querySelector('#mp-base').checked;
      let fm = null;
      try { const key = 'f-' + NX.uid(); await Files.put(key, { name: file.name, type: file.type || '', size: file.size, buf: await file.arrayBuffer(), project: p.id, mto: meta.rev }); fm = { key, name: file.name, size: file.size }; } catch (e) {}
      App.commit(pp => { NX.mtoApply(pp, parsed.lines, full, { ...meta, file: fm }); if (setBase) NX.mciBase(pp); }, 'settings');
      App.mv = 'items'; App.toast(`MTO revision ${meta.rev} applied`);
    }]]);
  },
  mciSched() {
    const { p, S } = App, qs = NX.mtoQtyByAct(p), ls = NX.mtoLateActs(p, S).filter(b => !S.r[b.i].done && !S.r[b.i].started);
    const D = v => NX.fmtD(v);
    const html = `<h4>Quantities from the MTO</h4><p class="hint">Activities whose quantity differs from the sum of their linked materials in the same unit. Man-hours and durations follow the new quantity where a norm is set.</p>
      <div class="scroll"><table class="tbl hist"><thead><tr><th></th><th>Activity</th><th>Unit</th><th class="r">Activity qty</th><th class="r">MTO qty</th></tr></thead><tbody>
      ${qs.map((x, k) => `<tr><td><input type="checkbox" data-uq="${k}" checked aria-label="Update ${esc(x.t.code)}"></td><td>${esc(x.t.code)} ${esc(x.t.name)}${x.other ? `<small class="mute" style="display:block">${x.other} linked line${x.other === 1 ? '' : 's'} in another unit not counted</small>` : ''}</td><td>${esc(x.unit)}</td><td class="r">${x.cur}</td><td class="r"><b>${x.mto}</b></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Activity quantities match the MTO.</td></tr>'}</tbody></table></div>
      <h4>Delivery dates</h4><p class="hint">Activities not yet started that are planned to start on or before their materials are forecast to arrive. Applying sets “start no earlier than” the day after delivery, so the effect on the finish shows.</p>
      <div class="scroll"><table class="tbl hist"><thead><tr><th></th><th>Activity</th><th>Starts</th><th>Materials arrive</th><th>Current constraint</th></tr></thead><tbody>
      ${ls.map((b, k) => { const ok = !b.t.cstr || b.t.cstr === 'SNET'; return `<tr><td><input type="checkbox" data-ud="${k}" ${ok ? 'checked' : 'disabled'} aria-label="Constrain ${esc(b.t.code)}"></td><td>${esc(b.t.code)} ${esc(b.t.name)}<small class="mute" style="display:block">${esc(b.items.map(x => x.it.code).join(', '))}</small></td><td class="mono">${D(b.es)}</td><td class="mono"><b>${D(b.fc)}</b></td><td>${b.t.cstr ? esc(b.t.cstr + ' ' + D(b.t.cdate)) + (ok ? '' : ' (kept)') : 'None'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">All materials are forecast to arrive before their activities start.</td></tr>'}</tbody></table></div>`;
    App.dialog('Update the schedule from materials', html, (qs.length || ls.length) ? [['Apply selected', dlg => {
      const uq = [...dlg.querySelectorAll('[data-uq]:checked')].map(i => qs[+i.dataset.uq]), ud = [...dlg.querySelectorAll('[data-ud]:checked')].map(i => ls[+i.dataset.ud]);
      if (!uq.length && !ud.length) { App.toast('Nothing selected'); return false; }
      const ok = App.commit(pp => { for (const x of uq) pp.tasks.find(t => t.id === x.t.id).qty = x.mto; for (const b of ud) { const t = pp.tasks.find(o => o.id === b.t.id); t.cstr = 'SNET'; t.cdate = NX.ds(b.fc + 1); } });
      if (ok) App.toast(`Updated ${uq.length} quantit${uq.length === 1 ? 'y' : 'ies'} and ${ud.length} start constraint${ud.length === 1 ? '' : 's'}`);
    }]] : []);
  },

  /* ---------- PO: purchase orders ---------- */
  renderPo() {
    const el = $('[data-pane=po]', App.root), { p, S } = App;
    const C = NX.mciCalc(p, S), m = C.m, cur = p.currency ? ' ' + p.currency : '';
    const money = v => (+v || 0).toLocaleString('en-GB', { maximumFractionDigits: 0 }), qn = v => (+v || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 });
    const D = v => v ? NX.fmtD(v) : '';
    const q = (App.poq || '').toLowerCase(), fs = App.pof || '', fv = App.pov || '';
    const status = P => !P.lines.length ? 'Draft' : P.done ? 'Delivered' : P.slip != null && P.slip > 0 ? 'Late' : P.rpct > 0 ? 'Part delivered' : 'Open';
    const SC = { Draft: 'void', Delivered: 'ok', Late: 'late', 'Part delivered': 'inf', Open: 'rev' };
    const vendors = [...new Set(C.pos.map(P => P.po.supplier).filter(Boolean))].sort();
    const text = P => [P.po.no, P.po.supplier, ...Object.values(P.po.vc || {}), ...Object.values(P.po.xc || {}), P.po.notes, ...P.lines.map(l => { const I = NX.poLineInfo(p, l.ln); return I.code + ' ' + I.desc + ' ' + l.ln.kind; })].join(' ').toLowerCase();
    const list = C.pos.filter(P => (!fs || (fs === 'open' ? !P.done : status(P) === fs)) && (!fv || P.po.supplier === fv) && (!q || text(P).includes(q)));
    const open = App.poOpen || (App.poOpen = new Set());
    const late = C.pos.filter(P => status(P) === 'Late'), done = C.pos.filter(P => P.done), spares = C.pos.flatMap(P => P.lines.filter(l => l.spare));
    const value = C.pos.reduce((a, P) => a + P.value, 0), spv = spares.reduce((a, l) => a + (+l.ln.qty || 0) * (+l.ln.rate || 0), 0);
    const con = c => c && (c.name || c.email || c.phone) ? `${esc(c.name || '')}${c.email ? ` <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}${c.phone ? ` <a href="tel:${esc(c.phone.replace(/\s/g, ''))}">${esc(c.phone)}</a>` : ''}` : '<span class="mute">Not set</span>';
    const slip = d => d == null ? '' : d > 0 ? `<b class="to-o">+${d} d</b>` : d < 0 ? `<b class="to-s">${d} d</b>` : '0';
    el.innerHTML = `<div class="ph"><div><h2>Purchase orders</h2><p class="hint">Every PO for the project: vendor and expediting contacts, the PO delivery date against forecast and actual, and the materials, spares and special tools ordered. Material lines linked to the MTO update the Material control (MCI) tab.</p></div>
      <div class="pc"><button class="btn pri" data-pact="new">New PO</button><button class="btn" data-pact="up">Upload POs</button><button class="btn" data-pact="tpl">PO template</button><button class="btn" data-pact="csv">Export CSV</button></div></div>
    <div class="kpis" style="margin-bottom:12px">
      <div class="kpi"><span>Purchase orders</span><b>${C.pos.length}</b><em>${C.pos.length - done.length} open · ${done.length} delivered</em></div>
      <div class="kpi"><span>Committed value</span><b>${money(value)}</b><em>${vendors.length} vendor${vendors.length === 1 ? '' : 's'}${esc(cur)}</em></div>
      <div class="kpi ${late.length ? 'bad' : ''}"><span>Late against PO date</span><b>${late.length}</b><em>forecast after the PO delivery date</em></div>
      <div class="kpi"><span>Spares and tools</span><b>${spares.length}</b><em>lines · ${money(spv)}${esc(cur)}</em></div>
    </div>
    <div class="pc" style="margin:4px 0 8px"><input type="search" id="po-q" placeholder="Search PO, vendor, contact, item code or description" value="${esc(App.poq || '')}" aria-label="Search purchase orders">
      <select id="po-fv" aria-label="Filter by vendor"><option value="">All vendors</option>${vendors.map(v => `<option ${v === fv ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      <select id="po-fs" aria-label="Filter by status"><option value="">All statuses</option>${[['open', 'Not yet delivered'], ['Late', 'Late'], ['Part delivered', 'Part delivered'], ['Delivered', 'Delivered']].map(([k, l]) => `<option value="${k}" ${k === fs ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <span class="hint" style="margin:0">${list.length} of ${C.pos.length} shown</span><button class="btn sm" data-pact="all">${list.length && list.every(P => open.has(P.po.id)) ? 'Collapse all' : 'Show all lines'}</button></div>
    <div class="scroll"><table class="tbl mp pot"><thead><tr><th></th><th>PO no.</th><th>Vendor and contact</th><th>Expediting contact</th><th>PO date</th><th>PO delivery</th><th>Forecast</th><th>Actual</th><th class="r">Slip</th><th class="r">Lines</th><th class="r">Value${esc(cur)}</th><th class="r">Received</th><th>Status</th><th></th></tr></thead><tbody>
    ${list.map(P => { const po = P.po, d = (po.ms || {}).dlv || {}, o = open.has(po.id), st = status(P), nm = P.lines.length - P.spares;
      return `<tr class="por"><td><button class="btn ic sm" data-ptog="${esc(po.id)}" aria-expanded="${o}" aria-label="${o ? 'Hide' : 'Show'} lines of ${esc(po.no)}">${o ? '▾' : '▸'}</button></td>
      <td class="mono"><button class="lnk" data-pedit="${esc(po.id)}"><b>${esc(po.no)}</b></button></td>
      <td class="cn"><b>${esc(po.supplier || '')}</b><small>${con(po.vc)}</small></td><td class="cn"><small>${con(po.xc)}</small></td>
      <td class="mono">${D(po.date)}</td><td class="mono"><b>${D(d.p)}</b></td><td class="mono">${D(d.f)}</td><td class="mono">${D(d.a)}</td><td class="r">${slip(P.slip)}</td>
      <td class="r">${nm}${P.spares ? `<small>+ ${P.spares} spare${P.spares === 1 ? '' : 's'}</small>` : ''}</td><td class="r">${money(P.value)}</td>
      <td class="r"><div class="mbar sm"><span style="width:${Math.round(P.rpct * 100)}%"></span></div>${Math.round(P.rpct * 100)}%</td><td><span class="dst s-${SC[st]}">${st}</span></td>
      <td class="r nowrap"><button class="btn sm" data-pedit="${esc(po.id)}">Edit</button> <button class="btn sm danger" data-pdel="${esc(po.id)}">Delete</button></td></tr>
      ${o ? `<tr class="pod"><td></td><td colspan="13"><table class="tbl pli"><thead><tr><th>Type</th><th>Item code</th><th>Description</th><th>Size / spec</th><th>Unit</th><th class="r">Qty</th><th class="r">Received</th><th class="r">Rate</th><th class="r">Value</th><th>MTO</th></tr></thead><tbody>
        ${P.lines.map(l => { const I = NX.poLineInfo(p, l.ln); return `<tr class="${l.spare ? 'spare' : ''}"><td>${l.spare ? `<span class="dst s-hold">${esc(l.ln.kind)}</span>` : 'Material'}</td><td class="mono">${esc(I.code)}</td><td>${esc(I.desc)}</td><td>${esc(I.size)}</td><td>${esc(I.unit)}</td><td class="r">${qn(l.ln.qty)}</td><td class="r">${qn(l.got)}</td><td class="r">${qn(l.ln.rate)}</td><td class="r">${money((+l.ln.qty || 0) * (+l.ln.rate || 0))}</td><td>${I.it ? '<span class="dst s-ok">Linked</span>' : l.spare ? '' : '<span class="mute">Not in MTO</span>'}</td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">No lines on this PO.</td></tr>'}
        </tbody></table>${po.notes ? `<p class="hint">${esc(po.notes)}</p>` : ''}</td></tr>` : ''}`; }).join('') || `<tr><td colspan="14" class="empty">${C.pos.length ? 'Nothing matches the filters.' : 'No purchase orders yet. Add one, or upload them from a spreadsheet using the PO template.'}</td></tr>`}
    </tbody>${list.length ? `<tfoot><tr><td colspan="10"><b>Total of shown</b></td><td class="r"><b>${money(list.reduce((a, P) => a + P.value, 0))}</b></td><td colspan="3"></td></tr></tfoot>` : ''}</table></div>
    <p class="hint">Slip = forecast (or actual) delivery − PO delivery date. Material arriving after its required-on-site date is tracked on the MCI tab.</p>`;
    const re = () => App.renderPo();
    const pq = $('#po-q', el); pq.addEventListener('input', () => { App.poq = pq.value; const pos = pq.selectionStart; re(); const n = $('#po-q', App.root); n.focus(); n.setSelectionRange(pos, pos); });
    $('#po-fv', el).addEventListener('change', e => { App.pov = e.target.value; re(); });
    $('#po-fs', el).addEventListener('change', e => { App.pof = e.target.value; re(); });
    el.onclick = e => {
      const a = e.target.closest('[data-pact]');
      if (a) { const k = a.dataset.pact;
        if (k === 'new') return App.mciPO(null, []);
        if (k === 'up') return App.poUploadDlg();
        if (k === 'tpl') { const t = NX.toCSV(NX.poTemplateRows()); return saveFile('nexus-po-template.csv', t, t); }
        if (k === 'csv') { const t = NX.toCSV(NX.poRows(p, S)); return saveFile(App.fname('csv').replace(/\.csv$/, '-purchase-orders.csv'), t, t); }
        if (k === 'all') { const all = list.length && list.every(P => open.has(P.po.id)); for (const P of list) all ? open.delete(P.po.id) : open.add(P.po.id); return re(); }
      }
      const t = e.target.closest('[data-ptog]'); if (t) { const id = t.dataset.ptog; open.has(id) ? open.delete(id) : open.add(id); return re(); }
      const ed = e.target.closest('[data-pedit]'); if (ed) return App.mciPO(ed.dataset.pedit);
      const del = e.target.closest('[data-pdel]');
      if (del) { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = 'Confirm'; return; }
        const P = m.pos.find(x => x.id === del.dataset.pdel); App.commit(pp => { const mm = NX.mci(pp); mm.pos = mm.pos.filter(x => x.id !== P.id); }, 'settings'); App.toast(`Deleted ${P.no}`); }
    };
  },
  poUploadDlg() {
    App.dialog('Upload purchase orders', `<p>CSV or Excel, one row per PO line. Columns are matched by their headings: PO no., Vendor, Vendor contact, Vendor email, Vendor phone, Expediting contact, Expediting email, Expediting phone, PO date, PO delivery date, Forecast delivery, Actual delivery, Line type, Item code, Description, Size / spec, Unit, Qty, Rate. Only PO no. is required. Download the PO template to start.</p>
      <p class="hint">A PO number that already exists is updated: its contacts and dates are replaced where the file has them, matching lines (same type and item code) get the new quantity and rate, and new lines are added. Nothing is deleted. Material lines whose item code is in the MTO are linked to it. Line type: Material, Commissioning spare, Operating spare, Capital spare or Special tool. Dates like 15/01/2027 are read day first.</p>
      <div class="mpf dcir"><label class="w3">PO file<input id="pu-f" type="file" accept=".csv,.txt,.xlsx,.xls"></label></div>`,
    [['Check the file', async dlg => {
      const f = dlg.querySelector('#pu-f').files[0]; if (!f) { App.toast('Choose the PO file'); return false; }
      let parsed;
      try {
        const ext = (f.name.split('.').pop() || '').toLowerCase(); let rows;
        if (ext === 'xlsx' || ext === 'xls') { const X = await loadXLSX(); const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames.find(n => /po|purchase|order/i.test(n)) || wb.SheetNames[0]], { header: 1, raw: false, defval: '', dateNF: 'yyyy-mm-dd' }); }
        else rows = NX.csvParse(await f.text());
        parsed = NX.poFromTable(rows);
      } catch (err) { App.toast(err.message || 'The file could not be read'); return false; }
      if (!parsed.pos.length) { App.toast('No purchase orders were found in the file'); return false; }
      setTimeout(() => App.poUploadPreview(parsed, f.name), 0);
    }]]);
  },
  poUploadPreview(parsed, name) {
    const st = NX.poUpload(App.p, parsed, false), D = v => v ? NX.fmtD(v) : '';
    App.dialog('Purchase orders: check before applying', `<p><b>${parsed.pos.length}</b> purchase order${parsed.pos.length === 1 ? '' : 's'} read from ${esc(name)}${parsed.skipped ? `, ${parsed.skipped} rows skipped (no PO number or no quantity)` : ''}.</p>
      <div class="kpis dk"><div class="kpi"><span>New POs</span><b>${st.newPO}</b></div><div class="kpi"><span>Updated POs</span><b>${st.updPO}</b></div><div class="kpi"><span>New lines</span><b>${st.newL}</b></div><div class="kpi"><span>Updated lines</span><b>${st.updL}</b></div><div class="kpi"><span>Spares and tools</span><b>${st.spares}</b></div></div>
      ${st.noMTO ? `<p class="cwarn">${st.noMTO} material line${st.noMTO === 1 ? ' has an item code' : 's have item codes'} not found in the MTO. They are added as lines not in the MTO and do not count towards MTO quantities.</p>` : ''}
      <div class="scroll" style="max-height:340px"><table class="tbl hist"><thead><tr><th>PO</th><th>Vendor</th><th></th><th class="r">Lines in file</th><th class="r">New</th><th class="r">Updated</th><th>PO delivery</th><th>Forecast</th><th>Actual</th></tr></thead><tbody>
      ${st.list.map(x => `<tr><td class="mono"><b>${esc(x.no)}</b></td><td>${esc(x.supplier)}</td><td><span class="dst s-${x.isNew ? 'inf' : 'rev'}">${x.isNew ? 'New' : 'Update'}</span></td><td class="r">${x.n}</td><td class="r">${x.nl || ''}</td><td class="r">${x.ul || ''}</td><td class="mono">${D(x.dd)}</td><td class="mono">${D(x.fc)}</td><td class="mono">${D(x.ac)}</td></tr>`).join('')}
      </tbody></table></div>`,
    [['Apply', () => { let r; App.commit(pp => { r = NX.poUpload(pp, parsed, true); }, 'settings'); App.toast(`${r.newPO} new and ${r.updPO} updated purchase order${r.newPO + r.updPO === 1 ? '' : 's'}`); }]]);
  },

  /* ---------- Material ID: tags, drawings, issues to site ---------- */
  midTo() { return [...new Set([...(App.p.people || []).map(x => x.crew).filter(Boolean), ...(NX.mci(App.p).issues || []).map(x => x.to).filter(Boolean)])].map(v => `<option value="${esc(v)}">`).join(''); },
  barcode(t, h) {
    const pat = NX.code39(t); if (!pat) return '';
    let r = '', i = 0; while (i < pat.length) { if (pat[i] === '1') { let j = i; while (pat[j] === '1') j++; r += `<rect x="${i + 10}" y="0" width="${j - i}" height="${h || 40}"/>`; i = j; } else i++; }
    return `<svg class="bc" viewBox="0 0 ${pat.length + 20} ${h || 40}" preserveAspectRatio="none" role="img" aria-label="Barcode ${esc(t)}">${r}</svg>`;
  },
  renderMid() {
    const el = $('[data-pane=mid]', App.root), { p, S } = App;
    const M = NX.midCalc(p, S), m = M.m, v = App.idv || 'tags';
    const qn = x => (+x || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 }), D = x => x ? NX.fmtD(x) : '';
    const pend = M.pend.filter(z => z.to > 1e-9), store = M.tags.filter(x => x.bal > 1e-9), ready = M.dwgs.filter(d => d.ready);
    const sel = App.tsel || (App.tsel = new Set()); for (const k of [...sel]) if (!M.byTag.has(k)) sel.delete(k);
    const TS = { 'In store': 'inf', 'Part issued': 'rev', 'Issued': 'ok' };
    const DS = { 'Ready to issue': 'ok', 'Part issued, rest ready': 'ok', 'Issued': 'void', 'Partly available': 'rev', 'Part issued': 'rev', 'Waiting for material': 'hold', 'No materials': 'void' };
    const pill = (k, l, n) => `<button class="pill ${v === k ? 'on' : ''}" data-idv="${k}">${l}${n != null ? ` <em>${n}</em>` : ''}</button>`;
    const dwNo = id => (m.dwgs.find(d => d.id === id) || {}).no || '';
    let body = '';
    if (v === 'totag') {
      body = `<p class="hint">Material received against purchase orders that has not been tagged yet. Tag it as it goes into the store or laydown: one tag per bundle, drum, crate or heat.</p>
      <div class="scroll"><table class="tbl mp"><thead><tr><th>PO</th><th>Type</th><th>Item code</th><th>Description</th><th>Unit</th><th class="r">Received</th><th class="r">Tagged</th><th class="r">To tag</th><th>Last receipt</th><th></th></tr></thead><tbody>
      ${pend.map(z => `<tr><td class="mono">${esc(z.po.no)}</td><td>${esc(z.ln.kind || 'Material')}</td><td class="mono">${esc(z.I.code)}</td><td>${esc(z.I.desc)}<small class="mute" style="display:block">${esc(z.I.size)}</small></td><td>${esc(z.I.unit)}</td><td class="r">${qn(z.got)}</td><td class="r">${qn(z.tagged)}</td><td class="r"><b class="to-o">${qn(z.to)}</b></td><td class="mono">${D(z.last)}</td>
        <td class="r"><button class="btn sm pri" data-tagl="${esc(z.po.id)}|${esc(z.ln.id)}">Tag</button></td></tr>`).join('') || '<tr><td colspan="10" class="empty">Everything received has been tagged. Record deliveries on a purchase order (PO tab) to tag them here.</td></tr>'}
      </tbody></table></div>`;
    } else if (v === 'tags') {
      const q = (App.tq || '').toLowerCase(), fs = App.tst || '', fl = App.tloc || '';
      const locs = [...new Set(M.tags.map(x => x.t.loc).filter(Boolean))].sort();
      const list = M.tags.filter(x => (!fs || x.status === fs) && (!fl || x.t.loc === fl) && (!q || [x.t.id, x.I.code, x.I.desc, x.I.size, x.t.heat, x.t.cert, x.t.loc, x.po && x.po.no, x.dw.map(dwNo).join(' ')].join(' ').toLowerCase().includes(q)));
      body = `<div class="pc" style="margin:4px 0 8px"><input type="search" id="mid-q" placeholder="Search tag, item, heat, certificate, location or drawing" value="${esc(App.tq || '')}" aria-label="Search tags">
        <select id="mid-fs" aria-label="Filter by status"><option value="">All statuses</option>${Object.keys(TS).map(k => `<option ${k === fs ? 'selected' : ''}>${k}</option>`).join('')}</select>
        <select id="mid-fl" aria-label="Filter by location"><option value="">All locations</option>${locs.map(k => `<option ${k === fl ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
        <span class="hint" style="margin:0">${list.length} of ${M.tags.length} shown</span><button class="btn sm pri" id="mid-print" ${sel.size ? '' : 'disabled'}>Print labels${sel.size ? ' (' + sel.size + ')' : ''}</button></div>
      <div class="scroll"><table class="tbl mp tgs"><thead><tr><th><input type="checkbox" id="mid-all" aria-label="Select all shown"></th><th>Tag</th><th>Item</th><th>Description</th><th>PO</th><th>Heat / batch</th><th>Mill certificate</th><th>Location</th><th class="r">Tagged</th><th class="r">Issued</th><th class="r">Balance</th><th>Status</th><th>Drawings</th><th></th></tr></thead><tbody>
      ${list.map(x => `<tr data-id="${esc(x.t.id)}"><td><input type="checkbox" data-tsel="${esc(x.t.id)}" ${sel.has(x.t.id) ? 'checked' : ''} aria-label="Select ${esc(x.t.id)}"></td><td class="mono"><button class="lnk" data-tag="${esc(x.t.id)}"><b>${esc(x.t.id)}</b></button></td><td class="mono">${esc(x.I.code)}</td><td>${esc(x.I.desc)}<small class="mute" style="display:block">${esc(x.I.size)}</small></td><td class="mono">${esc(x.po ? x.po.no : '')}</td>
        <td><input class="cell" data-f="heat" value="${esc(x.t.heat)}" aria-label="Heat of ${esc(x.t.id)}"></td><td><input class="cell" data-f="cert" value="${esc(x.t.cert)}" aria-label="Certificate of ${esc(x.t.id)}"></td><td><input class="cell" data-f="loc" list="mid-locs" value="${esc(x.t.loc)}" aria-label="Location of ${esc(x.t.id)}"></td>
        <td class="r">${qn(x.t.qty)} ${esc(x.I.unit)}</td><td class="r">${qn(x.iss)}</td><td class="r"><b>${qn(x.bal)}</b></td><td><span class="dst s-${TS[x.status]}">${x.status}</span></td><td class="mono">${esc(x.dw.map(dwNo).join(', '))}</td>
        <td class="r nowrap"><button class="btn sm" data-tiss="${esc(x.t.id)}" ${x.bal > 0 ? '' : 'disabled'}>Issue</button> <button class="btn sm" data-tlab="${esc(x.t.id)}">Label</button></td></tr>`).join('') || `<tr><td colspan="14" class="empty">${M.tags.length ? 'Nothing matches the filters.' : 'No tags yet. Tag received material from the To tag view.'}</td></tr>`}
      </tbody></table></div><datalist id="mid-locs">${locs.map(l => `<option value="${esc(l)}">`).join('')}</datalist>`;
    } else {
      const open = App.dwOpen || (App.dwOpen = new Set());
      body = `<div class="pc" style="margin:4px 0 8px"><button class="btn sm pri" data-idact="adddw">Add drawing</button><button class="btn sm" data-idact="updw">Upload drawing MTO</button><button class="btn sm" data-idact="dwtpl">Drawing MTO template</button>
        <span class="hint" style="margin:0">The materials each drawing needs, taken off the drawing. A drawing is ready to issue when tagged stock covers what is still to issue. Stock is shared, so issuing to one drawing can change another's readiness.</span></div>
      <div class="scroll"><table class="tbl mp dwt"><thead><tr><th></th><th>Drawing</th><th>Title</th><th>Rev</th><th>In DCI</th><th class="r">Materials</th><th>Issued</th><th>Status</th><th></th></tr></thead><tbody>
      ${M.dwgs.map(w => { const o = open.has(w.d.id); return `<tr><td><button class="btn ic sm" data-dtog="${esc(w.d.id)}" aria-expanded="${o}" aria-label="${o ? 'Hide' : 'Show'} materials">${o ? '▾' : '▸'}</button></td><td class="mono"><b>${esc(w.d.no)}</b></td><td>${esc(w.d.title || '')}</td><td class="mono">${esc(w.d.rev || '')}</td>
        <td>${w.doc ? `${w.drev ? `<span class="dst s-${NX.dciStatus(w.dst)[2]}" title="Current DCI revision">Rev ${esc(w.drev)} ${esc(w.dst)}</span>` : '<span class="mute">In DCI, not issued yet</span>'}${w.d.rev && w.drev && String(w.d.rev).toUpperCase() !== String(w.drev).toUpperCase() ? ' <span class="dst s-late" title="The MTO was taken from a different revision than the current one in the DCI">MTO rev differs</span>' : ''}` : '<span class="mute">Not in DCI</span>'}</td>
        <td class="r">${w.lines.length}</td><td><div class="mbar sm"><span style="width:${Math.round(w.pct * 100)}%"></span></div>${Math.round(w.pct * 100)}%</td><td><span class="dst s-${DS[w.status]}">${esc(w.status)}</span></td>
        <td class="r nowrap"><button class="btn sm ${w.ready ? 'pri' : ''}" data-dwiss="${esc(w.d.id)}" ${w.lines.some(z => z.rem > 0 && z.av > 0) ? '' : 'disabled'}>Issue to site</button> <button class="btn sm" data-dwed="${esc(w.d.id)}">Edit</button> <button class="btn sm danger" data-dwdel="${esc(w.d.id)}">Delete</button></td></tr>
        ${o ? `<tr class="pod"><td></td><td colspan="8"><table class="tbl pli"><thead><tr><th>Item code</th><th>Description</th><th>Unit</th><th class="r">Required</th><th class="r">Issued</th><th class="r">To issue</th><th class="r">Tagged in store</th><th></th></tr></thead><tbody>
          ${w.lines.map(z => `<tr><td class="mono">${esc(z.x ? z.x.it.code : '?')}</td><td>${esc(z.x ? z.x.it.desc + ' ' + z.x.it.size : '(material deleted)')}</td><td>${esc(z.x ? z.x.it.unit : '')}</td><td class="r">${qn(z.l.qty)}</td><td class="r">${qn(z.iss)}</td><td class="r"><b>${qn(z.rem)}</b></td><td class="r">${qn(z.av)}</td><td>${z.rem <= 1e-9 ? '<span class="dst s-void">Issued</span>' : z.ok ? '<span class="dst s-ok">Available</span>' : `<span class="dst s-hold">Short ${qn(z.rem - z.av)}</span>`}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">No materials on this drawing.</td></tr>'}
          </tbody></table></td></tr>` : ''}`; }).join('') || '<tr><td colspan="9" class="empty">No drawings yet. Add a drawing and its materials, or upload the drawing MTO.</td></tr>'}
      </tbody></table></div>`;
    }
    el.innerHTML = `<div class="ph"><div><h2>Material identification</h2><p class="hint">Tag every bundle, drum or crate received against a PO, record its heat number, certificate and store location, and issue it to site against the drawing that needs it. Scan a tag label (or type the tag number) to find it.</p></div>
      <div class="pc"><input id="mid-scan" class="scan" placeholder="Scan or type a tag, then Enter" aria-label="Scan or type a tag number" autocomplete="off"><button class="btn" data-idact="csv">Export tags CSV</button></div></div>
    <div class="kpis" style="margin-bottom:12px">
      <div class="kpi ${pend.length ? 'bad' : ''}"><span>Received, not tagged</span><b>${pend.length}</b><em>PO line${pend.length === 1 ? '' : 's'} waiting for tags</em></div>
      <div class="kpi"><span>Tags in store</span><b>${store.length}</b><em>${M.tags.length} tags in total · ${M.tags.length - store.length} fully issued</em></div>
      <div class="kpi"><span>Drawings ready to issue</span><b>${ready.length}</b><em>of ${M.dwgs.filter(d => d.status !== 'Issued').length} drawings still to issue</em></div>
      <div class="kpi"><span>Issues to site</span><b>${m.issues.filter(x => x.tag).length}</b><em>by tag · ${m.issues.filter(x => x.dwg).length} against drawings</em></div>
    </div>
    <div class="pills mpills">${pill('totag', 'To tag', pend.length)}${pill('tags', 'Tags', M.tags.length)}${pill('dwg', 'Drawings', M.dwgs.length)}</div>
    ${body}`;
    const re = () => App.renderMid();
    const sc = $('#mid-scan', el);
    sc.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const t = sc.value.trim().toUpperCase().replace(/^\*|\*$/g, ''); if (!t) return; const hit = M.byTag.get(t) || M.tags.find(x => x.t.id.endsWith(t.padStart(5, '0'))); if (!hit) return App.toast(`No tag ${t} in this project`); sc.value = ''; App.midTag(hit.t.id); });
    el.onclick = e => {
      const pv = e.target.closest('[data-idv]'); if (pv) { App.idv = pv.dataset.idv; return re(); }
      const a = e.target.closest('[data-idact]');
      if (a) { const k = a.dataset.idact;
        if (k === 'csv') { const t = NX.toCSV(NX.tagRows(p, S)); return saveFile(App.fname('csv').replace(/\.csv$/, '-material-tags.csv'), t, t); }
        if (k === 'dwtpl') { const t = NX.toCSV(NX.dwgTemplateRows()); return saveFile('nexus-drawing-mto-template.csv', t, t); }
        if (k === 'adddw') return App.midDwg(null);
        if (k === 'updw') return App.midDwgUpload();
      }
      const tl = e.target.closest('[data-tagl]'); if (tl) { const [po, ln] = tl.dataset.tagl.split('|'); return App.midTagDlg(po, ln); }
      const tg = e.target.closest('[data-tag]'); if (tg) return App.midTag(tg.dataset.tag);
      const ti = e.target.closest('[data-tiss]'); if (ti) return App.midTag(ti.dataset.tiss, true);
      const lb = e.target.closest('[data-tlab]'); if (lb) return App.midLabels([lb.dataset.tlab]);
      if (e.target.id === 'mid-print') return App.midLabels([...sel]);
      const dt = e.target.closest('[data-dtog]'); if (dt) { const o = App.dwOpen; o.has(dt.dataset.dtog) ? o.delete(dt.dataset.dtog) : o.add(dt.dataset.dtog); return re(); }
      const di = e.target.closest('[data-dwiss]'); if (di) return App.midIssue(di.dataset.dwiss);
      const de = e.target.closest('[data-dwed]'); if (de) return App.midDwg(de.dataset.dwed);
      const dd = e.target.closest('[data-dwdel]');
      if (dd) { if (!dd.dataset.sure) { dd.dataset.sure = 1; dd.textContent = 'Confirm'; return; } const w = m.dwgs.find(d => d.id === dd.dataset.dwdel);
        App.commit(pp => { const mm = NX.midData(pp); mm.dwgs = mm.dwgs.filter(d => d.id !== w.id); }, 'settings'); App.toast(`Removed ${w.no}. Issues already made against it are kept.`); }
    };
    if (v === 'tags') {
      const tq = $('#mid-q', el); tq.addEventListener('input', () => { App.tq = tq.value; const pos = tq.selectionStart; re(); const n = $('#mid-q', App.root); n.focus(); n.setSelectionRange(pos, pos); });
      $('#mid-fs', el).addEventListener('change', e => { App.tst = e.target.value; re(); });
      $('#mid-fl', el).addEventListener('change', e => { App.tloc = e.target.value; re(); });
      $('#mid-all', el).addEventListener('change', e => { for (const c of $$('[data-tsel]', el)) e.target.checked ? sel.add(c.dataset.tsel) : sel.delete(c.dataset.tsel); re(); });
      $('table.tgs', el).addEventListener('change', e => {
        const cb = e.target.closest('[data-tsel]'); if (cb) { cb.checked ? sel.add(cb.dataset.tsel) : sel.delete(cb.dataset.tsel); const b = $('#mid-print', el); b.disabled = !sel.size; b.textContent = 'Print labels' + (sel.size ? ' (' + sel.size + ')' : ''); return; }
        const inp = e.target.closest('.cell'); if (!inp) return; const id = inp.closest('tr').dataset.id, f = inp.dataset.f, val = inp.value.trim();
        App.commit(pp => { const t = NX.midData(pp).tags.find(o => o.id === id); if (!t) return false; t[f] = val; }, 'settings');
      });
    }
  },
  midTagDlg(poId, lineId) {
    const M = NX.midCalc(App.p, App.S), z = M.pend.find(o => o.po.id === poId && o.ln.id === lineId); if (!z) return;
    const locs = [...new Set(M.tags.map(x => x.t.loc).filter(Boolean))];
    App.dialog(`Tag ${z.I.code || z.I.desc} from ${z.po.no}`, `<p>${esc(z.I.desc)} ${esc(z.I.size)}. Received ${z.got} ${esc(z.I.unit)}, tagged ${z.tagged}, <b>${z.to} to tag</b>.</p>
      <div class="mpf dcir"><label>Quantity to tag<input id="tg-q" type="number" min="0" step="any" value="${z.to}"></label><label>Number of tags<input id="tg-n" type="number" min="1" max="200" step="1" value="1"></label><label>Tag date<input id="tg-d" type="date" value="${esc(NX.today())}"></label>
      <label>Heat / batch / drum no.<input id="tg-h"></label><label>Mill certificate (MTC) no.<input id="tg-c"></label><label>Store location<input id="tg-l" list="tg-locs" placeholder="e.g. Laydown A, row 2"></label>
      <label class="w3">Note<input id="tg-nt" placeholder="Optional"></label><label class="inl w3"><input type="checkbox" id="tg-p" checked style="width:auto"> Print the labels after tagging</label></div><datalist id="tg-locs">${locs.map(l => `<option value="${esc(l)}">`).join('')}</datalist>
      <p class="hint" id="tg-say"></p>`,
    [['Create tags', dlg => {
      const g = s2 => dlg.querySelector(s2).value.trim(), q = parseFloat(g('#tg-q')), n = Math.max(1, Math.min(200, parseInt(g('#tg-n')) || 1));
      if (!(q > 0)) { App.toast('Enter the quantity to tag'); return false; } if (q > z.to + 1e-9) { App.toast(`Only ${z.to} ${z.I.unit} is waiting to be tagged`); return false; }
      const each = Math.round(q / n * 1000) / 1000; let made = [];
      App.commit(pp => { made = NX.addTags(pp, { po: z.po.id, line: z.ln.id, item: z.ln.kind && z.ln.kind !== 'Material' ? '' : z.ln.item, qty: each, heat: g('#tg-h'), cert: g('#tg-c'), loc: g('#tg-l'), note: g('#tg-nt') }, n, g('#tg-d') || NX.today()); const last = made[made.length - 1]; last.qty = Math.round((q - each * (n - 1)) * 1000) / 1000; }, 'settings');
      App.toast(`Created ${made.length} tag${made.length === 1 ? '' : 's'}: ${made[0].id}${made.length > 1 ? ' to ' + made[made.length - 1].id : ''}`);
      if (dlg.querySelector('#tg-p').checked) setTimeout(() => App.midLabels(made.map(t => t.id)), 0);
    }]]);
    const say = () => { const d = $('#nx-dlg', App.root), q = parseFloat(d.querySelector('#tg-q').value) || 0, n = Math.max(1, parseInt(d.querySelector('#tg-n').value) || 1); d.querySelector('#tg-say').textContent = `${n} tag${n === 1 ? '' : 's'} of ${Math.round(q / n * 1000) / 1000} ${z.I.unit}${n > 1 ? ' each' : ''}.`; };
    setTimeout(() => { const d = $('#nx-dlg', App.root); d.querySelector('#tg-q').addEventListener('input', say); d.querySelector('#tg-n').addEventListener('input', say); say(); }, 0);
  },
  midTag(id, issue) {
    const { p, S } = App, M = NX.midCalc(p, S), x = M.byTag.get(id); if (!x) return;
    const D = v => v ? NX.fmtD(v) : '', m = M.m;
    const hist = m.issues.filter(o => o.tag === id).sort((a, b) => String(a.d).localeCompare(String(b.d)));
    const dws = M.dwgs.filter(w => w.lines.some(z => z.l.item === x.t.item && z.rem > 0));
    App.dialog(`Tag ${id}`, `<div class="tagcard">${App.barcode(id, 46)}<div class="tagno">${esc(id)}</div></div>
      <table class="tbl kv"><tbody><tr><th>Item</th><td><b class="mono">${esc(x.I.code)}</b> ${esc(x.I.desc)} ${esc(x.I.size)}</td></tr><tr><th>Purchase order</th><td>${esc(x.po ? x.po.no + ' · ' + x.po.supplier : '')}</td></tr>
      <tr><th>Heat / batch</th><td>${esc(x.t.heat || '–')}</td></tr><tr><th>Mill certificate</th><td>${esc(x.t.cert || '–')}</td></tr><tr><th>Location</th><td>${esc(x.t.loc || '–')}</td></tr>
      <tr><th>Quantity</th><td>Tagged ${x.t.qty} · issued ${x.iss} · <b>balance ${x.bal} ${esc(x.I.unit)}</b> <span class="dst s-${x.bal > 0 ? (x.iss ? 'rev' : 'inf') : 'ok'}">${x.status}</span></td></tr><tr><th>Tagged on</th><td>${D(x.t.d)}</td></tr></tbody></table>
      ${hist.length ? `<h4>Issued</h4><table class="tbl hist"><thead><tr><th>Date</th><th class="r">Qty</th><th>Drawing</th><th>Issued to</th><th>Note</th></tr></thead><tbody>${hist.map(o => `<tr><td class="mono">${D(o.d)}</td><td class="r">${o.qty}</td><td class="mono">${esc((m.dwgs.find(d => d.id === o.dwg) || {}).no || '')}</td><td>${esc(o.to || '')}</td><td>${esc(o.note || '')}</td></tr>`).join('')}</tbody></table>` : ''}
      ${x.bal > 0 ? `<h4>Issue from this tag</h4><div class="mpf dcir"><label>Quantity<input id="ti-q" type="number" min="0" step="any" value="${x.bal}"></label><label>Date<input id="ti-d" type="date" value="${esc(NX.today())}"></label><label>Issued to<input id="ti-to" list="mid-to2" placeholder="Crew or work pack"></label>
        <label class="w3">For drawing<select id="ti-dw"><option value="">No drawing</option>${M.dwgs.map(w => `<option value="${esc(w.d.id)}" ${w === dws[0] ? 'selected' : ''}>${esc(w.d.no)}${w.lines.some(z => z.l.item === x.t.item && z.rem > 0) ? ` · needs ${w.lines.find(z => z.l.item === x.t.item).rem}` : ''}</option>`).join('')}</select></label></div><datalist id="mid-to2">${App.midTo()}</datalist>` : ''}`,
    [...(x.bal > 0 ? [['Issue to site', dlg => { const g = s2 => dlg.querySelector(s2).value, q = parseFloat(g('#ti-q'));
      if (!(q > 0) || q > x.bal + 1e-9) { App.toast(`Enter a quantity up to ${x.bal}`); return false; }
      if (!x.t.item) { App.toast('This tag is for a spare or a line not in the MTO; it is issued as a record only.'); }
      App.commit(pp => { NX.mci(pp).issues.push({ id: 'is-' + NX.uid(), d: g('#ti-d') || NX.today(), item: x.t.item, qty: q, tag: id, dwg: g('#ti-dw'), to: g('#ti-to').trim(), note: '' }); }, 'settings'); App.toast(`Issued ${q} ${x.I.unit} from ${id}`); }]] : []),
     ['Print label', () => { setTimeout(() => App.midLabels([id]), 0); }],
     ...(!x.iss ? [['Delete tag', () => { App.commit(pp => { const mm = NX.midData(pp); mm.tags = mm.tags.filter(t => t.id !== id); }, 'settings'); App.toast(`Deleted ${id}; its quantity is back in To tag`); }]] : [])]);
    if (issue) setTimeout(() => { const q = $('#ti-q', App.root); if (q) q.focus(); }, 30);
  },
  midLabelsHTML(ids) {
    const M = NX.midCalc(App.p, App.S);
    return ids.map(id => M.byTag.get(id)).filter(Boolean).map(x => `<div class="lab"><div class="lh"><b>${esc(x.t.id)}</b><span>${esc(App.p.name)}</span></div>${App.barcode(x.t.id, 40)}
      <div class="lc">${esc(x.I.code)}</div><div class="ld">${esc(x.I.desc)} ${esc(x.I.size)}</div>
      <div class="lg3"><span>Qty <b>${x.t.qty} ${esc(x.I.unit)}</b></span><span>PO <b>${esc(x.po ? x.po.no : '')}</b></span><span>Heat <b>${esc(x.t.heat || '–')}</b></span><span>MTC <b>${esc(x.t.cert || '–')}</b></span><span>Loc <b>${esc(x.t.loc || '–')}</b></span><span>Date <b>${esc(x.t.d)}</b></span></div></div>`).join('');
  },
  midLabels(ids) {
    if (!ids.length) return;
    const html = App.midLabelsHTML(ids);
    const css = '.lab{width:96mm;height:58mm;box-sizing:border-box;border:1px solid #000;border-radius:2mm;padding:3mm 4mm;display:inline-flex;flex-direction:column;gap:1mm;margin:2mm;page-break-inside:avoid;font:9pt Inter,Arial,sans-serif;color:#000;background:#fff;vertical-align:top}.lab .lh{display:flex;justify-content:space-between;align-items:baseline;gap:4mm}.lab .lh b{font-size:15pt;letter-spacing:.5px;white-space:nowrap}.lab .lh span{font-size:7pt;color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;text-align:right}.lab .bc{width:100%;height:13mm;fill:#000}.lab .lc{font:700 10pt ui-monospace,Menlo,monospace}.lab .ld{font-size:8.5pt;line-height:1.25;max-height:2.6em;overflow:hidden}.lab .lg3{display:grid;grid-template-columns:1fr 1fr;gap:.5mm 3mm;font-size:7.5pt;margin-top:auto}';
    App.dialog(`Labels: ${ids.length} tag${ids.length === 1 ? '' : 's'}`, `<p>Labels are 96 × 58 mm with a Code 39 barcode that a handheld scanner reads into the scan box on this tab. Print on label stock or plain paper.</p><div class="labs">${html}</div>`,
      [['Print', () => {
        let host = document.getElementById('nx-print'); if (!host) { host = document.createElement('div'); host.id = 'nx-print'; document.body.appendChild(host); }
        host.innerHTML = `<style>${css}</style>${html}`; document.body.classList.add('printing');
        const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
        window.addEventListener('afterprint', done); setTimeout(() => { try { window.print(); } catch (e) { App.toast('Printing is blocked in this view. Use Download labels and print that file.'); } setTimeout(done, 1500); }, 50);
      }],
      ['Download labels', () => { const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Material tags</title><style>body{margin:8mm}${css}</style></head><body>${html}</body></html>`; saveFile(App.fname('html').replace(/\.html$/, '-tags.html'), doc, doc); return false; }]]);
  },
  midIssue(dwId) {
    const { p, S } = App, M = NX.midCalc(p, S), w = M.dwgs.find(d => d.d.id === dwId); if (!w) return;
    const rows = [];
    for (const z of w.lines.filter(z2 => z2.rem > 0 && z2.av > 0)) { const pk = NX.pickTags(M, z.l.item, z.rem); for (const t of pk.out) rows.push({ z, tag: M.byTag.get(t.tag), qty: t.qty }); }
    const short = w.lines.filter(z => z.rem > z.av + 1e-9);
    App.dialog(`Issue to site: ${w.d.no}`, `<p>${esc(w.d.title || '')}${w.d.rev ? ' · rev ' + esc(w.d.rev) : ''}. Pick list from tagged stock, oldest tags first. Change a quantity to 0 to leave that tag.</p>
      ${short.length ? `<p class="cwarn">Not enough tagged stock for: ${short.map(z => esc(z.x ? z.x.it.code : '?') + ' (short ' + Math.round((z.rem - z.av) * 100) / 100 + ')').join(', ')}. The rest can be issued now.</p>` : ''}
      <div class="scroll" style="max-height:340px"><table class="tbl hist"><thead><tr><th>Tag</th><th>Item</th><th>Location</th><th>Heat</th><th class="r">Tag balance</th><th class="r">Issue</th><th>Unit</th></tr></thead><tbody>
      ${rows.map((r, k) => `<tr><td class="mono"><b>${esc(r.tag.t.id)}</b></td><td class="mono">${esc(r.z.x.it.code)}</td><td>${esc(r.tag.t.loc || '')}</td><td>${esc(r.tag.t.heat || '')}</td><td class="r">${r.tag.bal}</td><td class="r"><input type="number" min="0" step="any" data-pk="${k}" value="${r.qty}" style="width:90px"></td><td>${esc(r.z.x.it.unit)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Nothing to issue.</td></tr>'}
      </tbody></table></div>
      <div class="mpf dcir" style="margin-top:10px"><label>Issued to<input id="is-to" list="mid-to3" placeholder="Crew, subcontractor or work pack"></label><label>Date<input id="is-d" type="date" value="${esc(NX.today())}"></label><label>Note<input id="is-n" placeholder="Optional"></label></div><datalist id="mid-to3">${App.midTo()}</datalist>`,
    rows.length ? [['Issue materials', dlg => {
      const take = [...dlg.querySelectorAll('[data-pk]')].map(i => ({ r: rows[+i.dataset.pk], q: Math.round((parseFloat(i.value) || 0) * 1000) / 1000 })).filter(o => o.q > 0);
      if (!take.length) { App.toast('Nothing to issue'); return false; }
      const bad = take.find(o => o.q > o.r.tag.bal + 1e-9); if (bad) { App.toast(`${bad.r.tag.t.id} only has ${bad.r.tag.bal} left`); return false; }
      const to = dlg.querySelector('#is-to').value.trim(), d = dlg.querySelector('#is-d').value || NX.today(), note = dlg.querySelector('#is-n').value.trim();
      App.commit(pp => { const mm = NX.mci(pp); for (const o of take) mm.issues.push({ id: 'is-' + NX.uid(), d, item: o.r.z.l.item, qty: o.q, tag: o.r.tag.t.id, dwg: w.d.id, to, note }); }, 'settings');
      App.toast(`Issued ${take.length} tag line${take.length === 1 ? '' : 's'} to ${w.d.no}${to ? ' for ' + to : ''}`);
    }]] : []);
  },
  midDwg(id) {
    const { p } = App, m = NX.midData(p), old = id ? m.dwgs.find(d => d.id === id) : null;
    const w = old ? JSON.parse(JSON.stringify(old)) : { id: 'dw-' + NX.uid(), no: '', rev: '', title: '', lines: [] };
    const docs = (p.docs || []).filter(d => d.type === 'Drawing' || /dwg|draw|iso|ga/i.test(d.no));
    const items = NX.mci(p).items.filter(it => !it.gone);
    const draw = () => `<div class="mpf dcir"><label>Drawing number<input id="dw-no" list="dw-docs" value="${esc(w.no)}" placeholder="Type, or pick from the DCI"></label><label>Revision<input id="dw-rev" value="${esc(w.rev)}"></label><label>Title<input id="dw-t" value="${esc(w.title)}"></label></div><datalist id="dw-docs">${docs.map(d => `<option value="${esc(d.no)}">${esc(d.title)}</option>`).join('')}</datalist>
      <h4>Materials on this drawing</h4><table class="tbl pol2"><thead><tr><th>MTO material</th><th class="r">Qty</th><th>Unit</th><th></th></tr></thead><tbody>
      ${w.lines.map((l, k) => { const it = items.find(o => o.id === l.item); return `<tr data-k="${k}"><td><select data-lf="item"><option value="">Choose material</option>${items.map(o => `<option value="${esc(o.id)}" ${o.id === l.item ? 'selected' : ''}>${esc(((o.code ? o.code + ' ' : '') + o.desc + ' ' + o.size).slice(0, 70))}</option>`).join('')}</select></td><td class="r"><input data-lf="qty" type="number" min="0" step="any" value="${esc(l.qty)}" class="w-n"></td><td>${esc(it ? it.unit : '')}</td><td><button type="button" class="btn sm danger" data-rml="${k}">Remove</button></td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">No materials yet.</td></tr>'}
      </tbody></table><div class="pc" style="margin-top:8px"><button type="button" class="btn sm" data-addl="1">Add material</button></div>`;
    const dlg = App.dialog(old ? `Drawing ${old.no}` : 'Add drawing', '<div id="dw-b"></div>', [['Save drawing', () => {
      gather(); if (!w.no) { App.toast('Enter the drawing number'); return false; }
      if (m.dwgs.some(d => d.id !== w.id && d.no.toLowerCase() === w.no.toLowerCase())) { App.toast(`${w.no} is already listed`); return false; }
      w.lines = w.lines.filter(l => l.item && +l.qty > 0).map(l => ({ item: l.item, qty: +l.qty }));
      if (!w.title) { const doc = (p.docs || []).find(d => d.no.toLowerCase() === w.no.toLowerCase()); if (doc) { w.title = doc.title; if (!w.rev) w.rev = (NX.dciLatest(doc) || {}).rev || ''; } }
      App.commit(pp => { const mm = NX.midData(pp), i = mm.dwgs.findIndex(d => d.id === w.id); if (i >= 0) mm.dwgs[i] = w; else mm.dwgs.push(w); }, 'settings'); App.toast(`Saved ${w.no}`);
    }]]);
    const b = dlg.querySelector('#dw-b');
    function gather() { w.no = b.querySelector('#dw-no').value.trim(); w.rev = b.querySelector('#dw-rev').value.trim(); w.title = b.querySelector('#dw-t').value.trim(); for (const tr of b.querySelectorAll('tr[data-k]')) { const l = w.lines[+tr.dataset.k]; for (const i of tr.querySelectorAll('[data-lf]')) l[i.dataset.lf] = i.value; } }
    b.innerHTML = draw();
    b.addEventListener('click', e => { if (e.target.closest('[data-addl]')) { gather(); w.lines.push({ item: '', qty: '' }); b.innerHTML = draw(); return; } const r = e.target.closest('[data-rml]'); if (r) { gather(); w.lines.splice(+r.dataset.rml, 1); b.innerHTML = draw(); } });
    b.addEventListener('change', e => { if (e.target.matches('[data-lf=item]')) { gather(); b.innerHTML = draw(); } });
  },
  midDwgUpload() {
    App.dialog('Upload drawing MTO', `<p>CSV or Excel with one row per material per drawing: Drawing no., Rev, Title (optional), Item code, Qty. Item codes must be in the MTO on the MCI tab. A drawing already listed gets its materials replaced by the file's.</p><div class="mpf dcir"><label class="w3">File<input id="du-f" type="file" accept=".csv,.txt,.xlsx,.xls"></label></div>`,
    [['Check the file', async dlg => {
      const f = dlg.querySelector('#du-f').files[0]; if (!f) { App.toast('Choose the file'); return false; }
      let r;
      try { const ext = (f.name.split('.').pop() || '').toLowerCase(); let rows;
        if (ext === 'xlsx' || ext === 'xls') { const X = await loadXLSX(); const wb = X.read(await f.arrayBuffer(), { type: 'array' }); rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }); } else rows = NX.csvParse(await f.text());
        r = NX.dwgFromTable(rows, App.p); } catch (err) { App.toast(err.message || 'The file could not be read'); return false; }
      if (!r.dwgs.length) { App.toast('No drawings found'); return false; }
      const m = NX.midData(App.p), upd = r.dwgs.filter(d => m.dwgs.some(o => o.no.toLowerCase() === d.no.toLowerCase())).length;
      setTimeout(() => App.dialog('Drawing MTO: check before applying', `<p><b>${r.dwgs.length}</b> drawing${r.dwgs.length === 1 ? '' : 's'} read: ${r.dwgs.length - upd} new, ${upd} updated, ${r.dwgs.reduce((a, d) => a + d.lines.length, 0)} material lines.</p>
        ${r.miss.length ? `<p class="cwarn">Item codes not in the MTO, left out: ${esc(r.miss.slice(0, 12).join(', '))}${r.miss.length > 12 ? '…' : ''}. Add them to the MTO first.</p>` : ''}
        <table class="tbl hist"><thead><tr><th>Drawing</th><th>Rev</th><th>Title</th><th class="r">Materials</th></tr></thead><tbody>${r.dwgs.map(d => `<tr><td class="mono">${esc(d.no)}</td><td>${esc(d.rev)}</td><td>${esc(d.title)}</td><td class="r">${d.lines.length}</td></tr>`).join('')}</tbody></table>`,
        [['Apply', () => { App.commit(pp => { const mm = NX.midData(pp); for (const d of r.dwgs) { const o = mm.dwgs.find(x => x.no.toLowerCase() === d.no.toLowerCase()); if (o) { o.lines = d.lines; if (d.rev) o.rev = d.rev; if (d.title) o.title = d.title; } else mm.dwgs.push({ id: 'dw-' + NX.uid(), no: d.no, rev: d.rev, title: d.title, lines: d.lines }); } }, 'settings'); App.idv = 'dwg'; App.toast('Drawing MTO applied'); }]]), 0);
    }]]);
  },

  /* ---------- dashboard ---------- */
  renderDash() {
    const el = $('[data-pane=dash]', App.root), { p, S } = App;
    const ev = NX.evm(S), per = App.per || 'week', cv = NX.curves(S, per);
    const leaves = S.r.filter(x => !x.sum);
    const dl = NX.dn(p.deadline), varD = dl != null ? S.cal.idx(S.finishDate + 1) - S.cal.idx(dl + 1) : null;
    const planPct = ev.bac ? ev.pv / ev.bac : 0;
    const crit = leaves.filter(x => x.crit).length, neg = leaves.filter(x => !x.done && x.tf < 0).length;
    const tile = (lbl, v, sub, cls) => `<div class="kpi ${cls || ''}"><span>${lbl}</span><b>${v}</b><em>${sub}</em></div>`;
    // planned % by top-level WBS at status
    const st = NX.dn(p.status);
    const B = p.baseline;
    const plannedFrac = i => { const t = p.tasks[i], x = S.r[i]; let a = x.es, b = x.ef; if (B && B[t.id]) { a = S.cal.idx(NX.dn(B[t.id].s)); b = S.cal.idx(NX.dn(B[t.id].f)) + (B[t.id].d ? 1 : 0); } const si = S.cal.idx(st + 1); if (b <= a) return si > a ? 1 : 0; return Math.max(0, Math.min(1, (si - a) / (b - a))); };
    const tops = p.tasks.map((t, i) => [t, i]).filter(([t]) => t.lvl === 0);
    const wbsRows = tops.map(([t, i]) => {
      let w = 0, e = 0, pl = 0; const end = App.rowsBlock(p, i);
      for (let j = i; j < end; j++) { const x = S.r[j]; if (x.sum) continue; const wt = S.useDur ? x.dur : x.mh; w += wt; e += wt * x.pct; pl += wt * plannedFrac(j); }
      return { name: t.name, w, a: w ? e / w : 0, pl: w ? pl / w : 0 };
    }).filter(x => x.w > 0);
    el.innerHTML = `<div class="dash">
      <div class="pc dhead">${App.ddHTML()}<span class="hint" style="margin:0">Progress, SPI and the planned curve are measured to this date.</span></div>
      <div class="kpis">
        ${tile('Forecast finish', esc(D(S.finishDate)), dl != null ? (varD > 0 ? `<span class="bad">${varD} working days late</span> vs deadline ${esc(D(dl))}` : `${-varD} working days ahead of deadline`) : 'Set a deadline in Project setup', varD > 0 ? 'warn' : '')}
        ${tile('Progress at status date', pct(S.overall), `planned ${pct(planPct)} · ${S.overall - planPct >= 0 ? '+' : ''}${((S.overall - planPct) * 100).toFixed(1)} points`, S.overall < planPct ? 'warn' : '')}
        ${tile('SPI', ev.spi == null ? 'n/a' : ev.spi.toFixed(2), `earned ${num(ev.ev)} of planned ${num(ev.pv)} ${ev.unit}`, ev.spi != null && ev.spi < 0.95 ? 'warn' : '')}
        ${tile('CPI', ev.cpi == null ? 'n/a' : ev.cpi.toFixed(2), ev.ac == null ? 'Record actual man-hours to measure' : `actual ${num(ev.ac)} MH · EAC ${num(ev.eac)}`, ev.cpi != null && ev.cpi < 0.95 ? 'warn' : '')}
        ${tile('Budget ' + ev.unit, num(ev.bac), `${num(ev.ev)} earned · ${leaves.length} activities`)}
        ${tile('Critical activities', crit, neg ? `<span class="bad">${neg} with negative float</span>` : 'none with negative float', neg ? 'warn' : '')}
      </div>
      <div class="charts">
        <div class="card wide"><div class="ch"><h3>${S.overall < planPct ? 'Earned progress is behind the plan' : 'Earned progress is on or ahead of the plan'}</h3><div class="seg">${['week', 'month'].map(x => `<button class="btn sm" data-per="${x}" aria-pressed="${per === x}">${x === 'week' ? 'Weekly' : 'Monthly'}</button>`).join('')}</div></div>
          <p class="hint">Cumulative planned vs earned ${ev.unit === 'MH' ? 'man-hours' : 'duration-weighted progress'} as % of budget${p.baseline ? ', planned from the baseline' : ''}. The bars show ${ev.unit === 'MH' ? 'man-hours' : 'working days'} planned per ${per}.</p>
          <div class="fig" id="nx-sc"><svg></svg></div><div class="lg"><span class="k1"></span>Planned cumulative <span class="k2"></span>Earned cumulative <span class="k3"></span>Planned per ${per} <span class="k4"></span>Status date</div></div>
        <div class="card"><h3>Progress by WBS</h3><p class="hint">Planned vs earned at the status date.</p>
          <div class="wbsr">${wbsRows.map(r => `<div class="wr"><div class="wn">${esc(r.name)}</div><div class="wb"><i class="pl" style="width:${(r.pl * 100).toFixed(1)}%"></i><i class="ac" style="width:${(r.a * 100).toFixed(1)}%"></i></div><div class="wv">${(r.a * 100).toFixed(0)}% <em>of ${(r.pl * 100).toFixed(0)}%</em></div></div>`).join('') || '<p class="hint">Add top-level WBS rows to see this.</p>'}</div>
          <div class="lg"><span class="k1"></span>Planned <span class="k2"></span>Earned</div></div>
        <div class="card"><h3>Earned value</h3><table class="tbl ev"><tbody>
          ${[['Budget at completion (BAC)', num(ev.bac)], ['Planned value (PV)', num(ev.pv)], ['Earned value (EV)', num(ev.ev)], ['Actual (AC)', ev.ac == null ? 'n/a' : num(ev.ac)], ['Schedule variance (EV − PV)', num(ev.sv)], ['Cost variance (EV − AC)', ev.cv == null ? 'n/a' : num(ev.cv)], ['SPI', ev.spi == null ? 'n/a' : ev.spi.toFixed(2)], ['CPI', ev.cpi == null ? 'n/a' : ev.cpi.toFixed(2)], ['Estimate at completion (EAC)', ev.eac == null ? 'n/a' : num(ev.eac)], ['Estimate to complete (ETC)', ev.etc == null ? 'n/a' : num(ev.etc)], ['TCPI', ev.tcpi == null ? 'n/a' : ev.tcpi.toFixed(2)]].map(([a, b]) => `<tr><td>${a}</td><td class="r">${b}</td></tr>`).join('')}
        </tbody></table><p class="hint">In ${ev.unit === 'MH' ? 'man-hours' : 'working days'}. Status date ${esc(D(p.status))}.</p></div>
        ${App.mciDashCard()}
      </div></div>`;
    el.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('[data-per]'); if (b) { App.per = b.dataset.per; App.renderDash(); } });
    const box = $('#nx-sc', el), svg = box.querySelector('svg');
    const draw = () => {
      const W = box.clientWidth, H = box.clientHeight; if (!W) return;
      const pts = cv.pts, tot = cv.total || 1;
      if (!pts.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="ax">Add man-hours or durations to see the S-curve</text>`; return; }
      const m = { l: 44, r: 16, t: 14, b: 30 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
      const maxP = Math.max(...pts.map(x => x.pplan), 1);
      const xs = k => m.l + (pts.length === 1 ? iw / 2 : k / (pts.length - 1) * iw), ys = v => m.t + ih - v / tot * ih, yb = v => m.t + ih - v / maxP * ih * 0.45;
      const bw = Math.max(1, iw / pts.length * 0.6);
      let s = '';
      for (const v of [0, 25, 50, 75, 100]) s += `<line class="gd" x1="${m.l}" x2="${W - m.r}" y1="${ys(v / 100 * tot)}" y2="${ys(v / 100 * tot)}"/><text class="ax" x="${m.l - 6}" y="${ys(v / 100 * tot) + 4}" text-anchor="end">${v}%</text>`;
      pts.forEach((x, k) => { s += `<rect class="hb" x="${xs(k) - bw / 2}" y="${yb(x.pplan)}" width="${bw}" height="${m.t + ih - yb(x.pplan)}"/>`; });
      s += `<path class="pl" d="${pts.map((x, k) => (k ? 'L' : 'M') + xs(k).toFixed(1) + ' ' + ys(x.plan).toFixed(1)).join('')}"/>`;
      const er = pts.map((x, k) => [x, k]).filter(([x]) => x.earned != null);
      if (er.length) { s += `<path class="er" d="${er.map(([x, k], j) => (j ? 'L' : 'M') + xs(k).toFixed(1) + ' ' + ys(x.earned).toFixed(1)).join('')}"/>`; const [lx, lk] = er[er.length - 1]; s += `<circle class="erd" cx="${xs(lk)}" cy="${ys(lx.earned)}" r="4"/><text class="vl2" x="${xs(lk) - 8}" y="${ys(lx.earned) - 10}" text-anchor="end">${(lx.earned / tot * 100).toFixed(1)}%</text>`; }
      const si = pts.findIndex(x => x.end >= st);
      if (si >= 0) s += `<line class="stl" x1="${xs(si)}" x2="${xs(si)}" y1="${m.t}" y2="${m.t + ih}"/>`;
      const every = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(iw / (W < 520 ? 70 : 90)))));
      pts.forEach((x, k) => { if (k % every === 0) s += `<text class="ax" x="${xs(k)}" y="${H - 8}" text-anchor="middle">${esc(D(x.end))}</text>`; });
      svg.innerHTML = s;
    };
    if (App._ro) App._ro.disconnect();
    App._ro = new ResizeObserver(draw); App._ro.observe(box); draw();
  },

  /* ---------- checks ---------- */
  ddHTML() { return `<label class="ddate" title="The date progress is measured to. It is the same date on every tab.">Data date <input type="date" class="dd-in" value="${esc(App.p.status || '')}"></label>`; },
  renderChecks() {
    const el = $('[data-pane=checks]', App.root), { p, S } = App;
    const ck = NX.checks(S);
    const passN = ck.filter(c => c.pass === true).length, failN = ck.filter(c => c.pass === false).length;
    const fv = c => c.val == null ? 'n/a' : c.fmt === 'n' ? String(c.val) : c.fmt === 'bool' ? (c.val ? 'Pass' : 'Fail') : (c.val * 100).toFixed(1) + '%';
    const fl = c => c.fmt === 'n' ? '= ' + c.limit : c.fmt === 'bool' ? 'must pass' : (c.fmt === 'min' ? '≥ ' : '≤ ') + Math.round(c.limit * 100) + '%';
    el.innerHTML = `<div class="ph"><div><h2>${failN ? `${failN} of ${ck.length} schedule checks need attention` : 'The schedule passes every check that applies'}</h2><p class="hint">Tests in the style of the DCMA 14-point assessment, plus a materials check, run on unfinished activities. ${passN} pass, ${failN} fail, ${ck.length - passN - failN} not measurable yet.</p></div><div class="pc">${App.ddHTML()}</div></div>
    <div class="scroll"><table class="tbl ck"><thead><tr><th>Check</th><th class="r">Result</th><th class="r">Target</th><th>Status</th><th>What it means</th><th>Activities</th></tr></thead><tbody>
    ${ck.map(c => `<tr><td><b>${esc(c.name)}</b></td><td class="r">${fv(c)}</td><td class="r">${fl(c)}</td><td><span class="badge ${c.pass == null ? 'na' : c.pass ? 'ok' : 'no'}">${c.pass == null ? 'n/a' : c.pass ? 'Pass' : 'Fail'}</span></td><td>${esc(c.note)}</td>
      <td>${c.list.length ? `<details><summary>${c.list.length} activit${c.list.length > 1 ? 'ies' : 'y'}</summary>${c.list.slice(0, 60).map(i => `<button class="lnk" data-act="goto" data-id="${esc(p.tasks[i].id)}">${esc(p.tasks[i].code)} ${esc(p.tasks[i].name)}</button>`).join('')}</details>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
  },

  /* ---------- norms ---------- */
  renderNorms() {
    const el = $('[data-pane=norms]', App.root), { p } = App;
    const cur = p.tasks.find(t => t.id === App.cur);
    const custom = (p.norms || []).map((r, k) => ({ s: 'Custom', t: 'This project', r: [r.a, r.u, r.v], id: 'c' + k }));
    const lib = [];
    (window.NX_NORMS || []).forEach((g, gi) => g.r.forEach((r, ri) => lib.push({ s: g.s, t: g.t, r, id: gi + '-' + ri })));
    const all = [...custom, ...lib];
    const q = (App.nq || '').toLowerCase();
    const hits = all.filter(n => !q || (n.r[0] + ' ' + n.r[1] + ' ' + n.t + ' ' + n.s).toLowerCase().includes(q));
    el.innerHTML = `<div class="ph"><div><h2>Man-hour norms library</h2><p class="hint">${all.length} norms. ${cur && !App.S.r[p.tasks.indexOf(cur)].sum ? `Apply a norm to <b>${esc(cur.code)} ${esc(cur.name)}</b>: it sets the norm and unit, and man-hours become quantity × norm × factor.` : 'Select an activity on the Scheduler tab, then come back to apply a norm to it.'} Values are indicative; calibrate them against your own records.</p></div>
      <div class="pc"><input type="search" id="nx-nq" placeholder="Search norms, e.g. weld, cable, m³" value="${esc(App.nq || '')}"></div></div>
      <details class="addn"><summary>Add a custom norm to this project</summary><div class="pc"><input id="nx-na" placeholder="Activity"><input id="nx-nu" placeholder="Unit" size="8"><input id="nx-nv" placeholder="MH / unit" inputmode="decimal" size="8"><button class="btn" id="nx-nadd">Add</button></div></details>
      <div class="scroll"><table class="tbl nm"><thead><tr><th>Activity</th><th>Trade</th><th>Unit</th><th class="r">MH / unit</th><th></th></tr></thead><tbody>
      ${hits.slice(0, 400).map(n => `<tr><td>${esc(n.r[0])}</td><td class="mute">${esc(n.t)} · ${esc(n.s)}</td><td>${esc(n.r[1])}</td><td class="r"><b>${esc(n.r[2])}</b></td><td><button class="btn sm" data-act="apply-norm" data-n="${esc(n.id)}">Apply</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">No norms match.</td></tr>'}
      </tbody></table></div>`;
    const qi = $('#nx-nq', el);
    qi.addEventListener('input', () => { App.nq = qi.value; const pos = qi.selectionStart; App.renderNorms(); const n = $('#nx-nq', el); n.focus(); n.setSelectionRange(pos, pos); });
    $('#nx-nadd', el).addEventListener('click', () => {
      const a = $('#nx-na', el).value.trim(), u = $('#nx-nu', el).value.trim(), v = parseFloat($('#nx-nv', el).value);
      if (!a || !u || !(v > 0)) return App.toast('Enter an activity, a unit and a positive MH per unit');
      App.commit(p => { p.norms = p.norms || []; p.norms.push({ a, u, v }); }, 'settings');
    });
    App._normAll = all;
  },
  applyNormTab(id) {
    const n = (App._normAll || []).find(x => x.id === id); if (!n) return;
    const t = App.p.tasks.find(o => o.id === App.cur);
    if (!t || App.S.r[App.p.tasks.indexOf(t)].sum) return App.toast('Select an activity on the Scheduler tab first');
    App.commit(p => { const tt = p.tasks.find(o => o.id === t.id); tt.norm = n.r[2]; tt.unit = n.r[1]; if (!tt.pf) tt.pf = 1; if (/^New activity$/.test(tt.name)) tt.name = n.r[0]; if (!tt.qty) App.toast('Norm applied. Enter a quantity to get man-hours.'); else App.toast('Norm applied'); });
  },

  /* ---------- settings ---------- */
  /* ---------- users and access ----------
     Accounts live in this browser. Until the first account is made, the app is open to anyone (and the
     Sign in button sets up the admin). After that, a sign-in is needed and access follows the role. */
  ROLES: { admin: ['Admin', 'All projects, all approvals and managing users'], portfolio: ['Portfolio', 'Sees every project and dashboard; edits only the projects assigned to them'], user: ['Normal user', 'Sees and works only on the projects assigned to them'] },
  users() { return LS.get('nx.users', []); },
  usersSave(a) { LS.set('nx.users', a); },
  openMode() { return !App.users().length; },
  me() { const id = LS.get('nx.session', null); return id ? App.users().find(u => u.id === id) || null : null; },
  locked() { return !App.openMode() && !App.me(); },
  isAdmin() { const u = App.me(); return App.openMode() || !!(u && u.role === 'admin'); },
  // the Project Manager named on a project (matched by email) always has it
  isPM(x, u) { const e = x.pmEmail != null ? x.pmEmail : ((x.pm && x.pm.email) || ((Store.load(x.id) || {}).pm || {}).email || ''); return !!e && e.toLowerCase() === String(u.email).toLowerCase(); },
  canSee(x) { if (!x) return false; if (App.openMode()) return true; const u = App.me(); if (!u) return false; return u.role !== 'user' || !!x.example || (u.projects || []).includes(x.id) || App.isPM(x, u); },
  canEdit(p) { if (App.openMode() || App._sys) return true; const u = App.me(); if (!u || !p) return false; return u.role === 'admin' || !!p.example || (u.projects || []).includes(p.id) || App.isPM(p, u); },
  canApprove(r) { if (App.openMode()) return true; const u = App.me(); if (!u) return false; return u.role === 'admin' || !!(r.pm && r.pm.email && r.pm.email.toLowerCase() === String(u.email).toLowerCase()); },
  vis() { return Store.index().filter(x => App.canSee(x)); },
  // nobody can name themselves as the approving Project Manager
  selfPM(email) { const u = App.me(); return !!u && String(email || '').trim().toLowerCase() === String(u.email).toLowerCase(); },
  grant(match, pid) { if (!pid) return; const a = App.users(); let ch = false; for (const u of a) if (match(u) && !(u.projects || []).includes(pid)) { u.projects = [...(u.projects || []), pid]; ch = true; } if (ch) App.usersSave(a); },
  async hashPw(pw, salt) {
    const d = new TextEncoder().encode(salt + '|' + pw);
    if (window.crypto && crypto.subtle) { const h = await crypto.subtle.digest('SHA-256', d); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }
    let h = 5381; for (const c of d) h = ((h << 5) + h + c) >>> 0; return 'x' + h.toString(16);
  },
  async userMake(o) { const salt = NX.uid() + NX.uid(); return { id: 'u-' + NX.uid(), name: o.name.trim(), email: o.email.trim().toLowerCase(), role: o.role, projects: o.projects || [], salt, hash: await App.hashPw(o.password, salt), created: new Date().toISOString() }; },
  initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?'; },
  // after sign-in or sign-out: show the sign-in screen or the app, and keep the open project one this person may see
  gate() {
    const L = $('#nx-login', App.root), shell = $('.nx', App.root), lock = App.locked();
    L.hidden = !lock; shell.hidden = lock;
    if (lock) {
      L.innerHTML = `<form class="login-c" id="lg-form" autocomplete="on" novalidate><div class="login-b">${window.NX_LOGO || ''}<span>Nexus</span></div>
        <h2>Sign in</h2><p class="mute">Use the email and password your admin gave you.</p>
        <label>Email <input id="lg-email" type="email" autocomplete="username" required></label>
        <label>Password <input id="lg-pw" type="password" autocomplete="current-password" required></label>
        <p class="login-e" id="lg-err" hidden></p>
        <button class="btn pri" type="submit">Sign in</button>
        <p class="mute login-f">Forgot your password? Ask your admin to reset it.</p></form>`;
      $('#lg-form', L).addEventListener('submit', async e => {
        e.preventDefault();
        const em = $('#lg-email', L).value.trim().toLowerCase(), pw = $('#lg-pw', L).value, u = App.users().find(x => x.email === em), err = $('#lg-err', L);
        if (!u || await App.hashPw(pw, u.salt) !== u.hash) { err.textContent = 'That email and password do not match an account.'; err.hidden = false; $('#lg-pw', L).select(); return; }
        LS.set('nx.session', u.id); App.signedIn();
      });
      setTimeout(() => { const i = $('#lg-email', L); if (i) i.focus(); }, 50);
      return;
    }
    App.paintAcct();
  },
  signedIn() {
    if (!App.canSee(App.p)) { const v = App.vis()[0]; App.open(v ? Store.load(v.id) : App.makeExample()); }
    App.gate(); App.render(); const u = App.me(); if (u) App.toast(`Signed in as ${u.name} · ${App.ROLES[u.role][0]}`);
  },
  signOut() { LS.del('nx.session'); App.gate(); },
  paintAcct() {
    const A = $('#nx-acct', App.root); if (!A) return; const u = App.me();
    A.innerHTML = u ? `<button class="btn acct-b" id="acct-b" aria-haspopup="true" title="${esc(u.name)} · ${esc(App.ROLES[u.role][0])}"><span class="av">${esc(App.initials(u.name))}</span><span class="acct-n">${esc(u.name)}</span><span class="acct-r r-${u.role}">${esc(App.ROLES[u.role][0])}</span></button>
      <div class="acct-m" id="acct-m" hidden><div class="acct-h"><b>${esc(u.name)}</b><small>${esc(u.email)}</small><span class="acct-r r-${u.role}">${esc(App.ROLES[u.role][0])}</span><small class="mute">${esc(App.ROLES[u.role][1])}</small></div>
        ${u.role === 'admin' ? '<button data-am="users">Manage users</button>' : ''}<button data-am="pw">Change password</button><button data-am="out">Sign out</button></div>`
      : `<button class="btn acct-b" id="acct-b" title="Set up the admin account"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg><span class="acct-n">Sign in</span></button>`;
    const b = $('#acct-b', A), m = $('#acct-m', A);
    b.addEventListener('click', e => { e.stopPropagation(); if (!u) return App.adminSetup(); m.hidden = !m.hidden; });
    if (m) m.addEventListener('click', e => { const x = e.target.closest('[data-am]'); if (!x) return; m.hidden = true; ({ users: App.usersDlg, pw: App.pwDlg, out: App.signOut })[x.dataset.am](); });
    if (!App._acctDoc) { App._acctDoc = 1; document.addEventListener('click', e => { const mm = $('#acct-m', App.root); if (mm && !mm.hidden && !e.target.closest('#nx-acct')) mm.hidden = true; }); }
  },
  adminSetup() {
    App.dialog('Set up the admin account', `<p>Nexus has no accounts yet. The account you make now is the <b>admin</b>: it sees every project, approves every request and adds other people as Portfolio or Normal users. Once it exists, everyone signs in.</p>
      <div class="mpf uform"><label class="w2">Your name <input id="as-n" autocomplete="name"></label><label class="w2">Email <input id="as-e" type="email" autocomplete="username"></label>
      <label>Password <input id="as-p" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label><label>Repeat password <input id="as-p2" type="password" autocomplete="new-password"></label></div>`,
    [['Create admin account', async d => {
      const v = id => d.querySelector(id).value, bad = (id, m) => { d.querySelector(id).classList.add('bad'); App.toast(m); return false; };
      d.querySelectorAll('.bad').forEach(x => x.classList.remove('bad'));
      if (!v('#as-n').trim()) return bad('#as-n', 'Enter your name');
      if (!NX.EMAIL_RE.test(v('#as-e').trim())) return bad('#as-e', 'Enter a valid email');
      if (v('#as-p').length < 8) return bad('#as-p', 'Use at least 8 characters for the password');
      if (v('#as-p') !== v('#as-p2')) return bad('#as-p2', 'The passwords do not match');
      const u = await App.userMake({ name: v('#as-n'), email: v('#as-e'), role: 'admin', password: v('#as-p') });
      App.usersSave([u]); LS.set('nx.session', u.id); setTimeout(() => { App.signedIn(); App.toast(`Admin account ready. Add people from your name at the top right → Manage users.`); }, 0);
    }]]);
  },
  pwDlg() {
    const u = App.me(); if (!u) return;
    App.dialog('Change password', `<div class="mpf uform"><label class="w2">Current password <input id="pw-o" type="password" autocomplete="current-password"></label><label>New password <input id="pw-n" type="password" autocomplete="new-password" placeholder="At least 8 characters"></label><label>Repeat new password <input id="pw-n2" type="password" autocomplete="new-password"></label></div>`,
    [['Change password', async d => {
      const v = id => d.querySelector(id).value;
      if (await App.hashPw(v('#pw-o'), u.salt) !== u.hash) { App.toast('The current password is not right'); return false; }
      if (v('#pw-n').length < 8) { App.toast('Use at least 8 characters'); return false; }
      if (v('#pw-n') !== v('#pw-n2')) { App.toast('The new passwords do not match'); return false; }
      const a = App.users(), x = a.find(y => y.id === u.id); x.salt = NX.uid() + NX.uid(); x.hash = await App.hashPw(v('#pw-n'), x.salt); App.usersSave(a); App.toast('Password changed');
    }]]);
  },
  usersDlg() {
    if (!App.isAdmin()) return;
    const me = App.me(), U = App.users(), P = Store.index().filter(x => !x.example), admins = U.filter(u => u.role === 'admin').length;
    const roleSel = u => `<select data-u-role="${u.id}" ${u.id === me.id ? 'disabled title="You cannot change your own access"' : ''}>${Object.entries(App.ROLES).map(([k, [l]]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const projCell = u => u.role === 'admin' ? '<span class="mute">All projects</span>' : `<button class="btn sm" data-u-proj="${u.id}">${(u.projects || []).filter(id => P.some(x => x.id === id)).length} of ${P.length} assigned</button>${u.role === 'portfolio' ? '<small class="mute">Sees all; edits assigned</small>' : ''}`;
    const d = App.dialog('Manage users', `<div class="umg"><p class="mute" style="margin-top:0">${Object.values(App.ROLES).map(([l, t]) => `<b>${l}</b>: ${t}.`).join(' ')}</p>
      <div class="scroll"><table class="tbl utbl"><thead><tr><th>Name</th><th>Email</th><th>Access</th><th>Projects</th><th></th></tr></thead><tbody>
      ${U.map(u => `<tr><td><span class="av sm">${esc(App.initials(u.name))}</span> ${esc(u.name)}${u.id === me.id ? ' <small class="mute">(you)</small>' : ''}</td><td>${esc(u.email)}</td><td>${roleSel(u)}</td><td>${projCell(u)}</td>
        <td class="nowrap"><button class="btn sm" data-u-pw="${u.id}">Reset password</button>${u.id !== me.id ? `<button class="btn sm danger" data-u-del="${u.id}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <h4>Add a person</h4>
      <div class="mpf uform ua"><label>Name <input id="ua-n"></label><label>Email <input id="ua-e" type="email"></label><label>Access <select id="ua-r">${Object.entries(App.ROLES).map(([k, [l]]) => `<option value="${k}" ${k === 'user' ? 'selected' : ''}>${l}</option>`).join('')}</select></label><label>Temporary password <input id="ua-p" type="text" placeholder="At least 8 characters"></label><button class="btn pri" id="ua-add">Add</button></div>
      <p class="hint">Give them their email and temporary password; they can change it from their name at the top right.</p></div>`, []);
    const save = a => { App.usersSave(a); setTimeout(() => { const dd = $('#nx-dlg', App.root); if (dd.open) dd.close(); App.usersDlg(); }, 0); };
    d.querySelector('.umg').addEventListener('change', e => {
      const s = e.target.closest('[data-u-role]'); if (!s) return; const a = App.users(), u = a.find(x => x.id === s.dataset.uRole);
      if (u.role === 'admin' && s.value !== 'admin' && admins < 2) { App.toast('Keep at least one admin'); s.value = 'admin'; return; }
      u.role = s.value; save(a); App.toast(`${u.name} now has ${App.ROLES[u.role][0]} access`);
    });
    d.querySelector('.umg').addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'ua-add') {
        const v = id => d.querySelector(id).value.trim(), a = App.users();
        if (!v('#ua-n')) return App.toast('Enter the name');
        if (!NX.EMAIL_RE.test(v('#ua-e'))) return App.toast('Enter a valid email');
        if (a.some(x => x.email === v('#ua-e').toLowerCase())) return App.toast('Someone already has that email');
        if (v('#ua-p').length < 8) return App.toast('Use a temporary password of at least 8 characters');
        a.push(await App.userMake({ name: v('#ua-n'), email: v('#ua-e'), role: v('#ua-r'), password: v('#ua-p') })); save(a); App.toast(`${v('#ua-n')} added`); return;
      }
      if (t.dataset.uDel) { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Click again'; return; } const a = App.users().filter(x => x.id !== t.dataset.uDel); save(a); App.toast('Removed'); return; }
      if (t.dataset.uPw) {
        const id = t.dataset.uPw; App.dialog('Reset password', `<div class="mpf uform"><label class="w2">New temporary password <input id="rp-p" type="text" placeholder="At least 8 characters"></label></div>`,
          [['Reset', async dd => { const pw = dd.querySelector('#rp-p').value; if (pw.length < 8) { App.toast('Use at least 8 characters'); return false; } const a = App.users(), u = a.find(x => x.id === id); u.salt = NX.uid() + NX.uid(); u.hash = await App.hashPw(pw, u.salt); save(a); App.toast(`Password reset for ${u.name}`); }]]);
        return;
      }
      if (t.dataset.uProj) {
        const id = t.dataset.uProj, u = App.users().find(x => x.id === id);
        App.dialog(`Projects for ${u.name}`, `<p class="mute" style="margin-top:0">${u.role === 'portfolio' ? 'Portfolio users see every project; tick the ones they may also change.' : 'Tick the projects this person may open and work on.'}</p>
          <div class="uproj">${P.length ? P.map(x => `<label><input type="checkbox" value="${esc(x.id)}" ${(u.projects || []).includes(x.id) ? 'checked' : ''}> ${esc(x.no || '')} - ${esc(x.name)}</label>`).join('') : '<p class="mute">No projects yet.</p>'}</div>`,
          [['Save', dd => { const a = App.users(), x = a.find(y => y.id === id); x.projects = [...dd.querySelectorAll('.uproj input:checked')].map(i => i.value); save(a); App.toast('Projects updated'); }]]);
      }
    });
  },
  /* ---------- project change requests: create, modify and delete need the Project Manager's approval ---------- */
  reqs() { return LS.get('nx.reqs', []); },
  reqSave(a) { LS.set('nx.reqs', a); },
  reqNo() { const n = (+LS.get('nx.rseq', 0) || 0) + 1; LS.set('nx.rseq', n); return 'REQ-' + String(n).padStart(4, '0'); },
  reqPending(pid, dn) { return App.reqs().find(r => r.status === 'pending' && r.pid === pid && (dn ? r.type === 'dnum' : r.type !== 'dnum')); },
  pmOf(p) {
    if (p && p.pm && p.pm.name) return { name: p.pm.name, email: p.pm.email || '' };
    const o = ((p && p.org) || []).find(x => /^project manager$/i.test(x.role || '') && x.name);
    return o ? { name: o.name, email: o.email || '' } : { name: '', email: '' };
  },
  REQ_F: { name: 'Project name', start: 'Project start', deadline: 'Deadline', critTF: 'Critical float (days)', currency: 'Currency', pm: 'Project Manager' },
  reqVal(k, v) {
    if (k === 'start' || k === 'deadline') return v ? App.isoToDmy(v) : '—';
    if (k === 'pm') return v && v.name ? v.name + (v.email ? ' <' + v.email + '>' : '') : '—';
    return v === '' || v == null ? '—' : String(v);
  },
  reqLines(r) {
    if (r.type === 'create' && r.data.project) { const q = r.data.project; return [`Imported from ${r.data.file || 'a file'}: ${q.tasks.length} activities, ${(q.links || []).length} links`, `Project start: ${App.reqVal('start', q.start)}`, `Project Manager: ${App.reqVal('pm', r.pm)}`]; }
    if (r.type === 'create') return Object.keys(App.REQ_F).map(k => `${App.REQ_F[k]}: ${App.reqVal(k, r.data[k])}`);
    if (r.type === 'modify') return Object.keys(r.data.after).map(k => `${App.REQ_F[k]}: ${App.reqVal(k, r.data.before[k])} → ${App.reqVal(k, r.data.after[k])}`);
    if (r.type === 'dnum') {
      const c = NX.isoCfg({ dnum: r.data.after }), b = r.data.before ? NX.isoCfg({ dnum: r.data.before }) : null;
      return [`Format: ${NX.isoExample(c)}${b ? ` (was ${NX.isoExample(b)})` : ''}`, `Parts: ${c.seg.map(k => NX.numName(c, k)).join(' - ')}`, `Codes: ${c.seg.filter(k => k !== 'project' && k !== 'num').map(k => `${NX.numName(c, k)} ${c[k].length}`).join(', ') || 'none'}`, `Document status: ${c.status.map(x => x[0]).join(', ')}`, `Automatic numbering: ${c.on ? 'on' : 'off'}`];
    }
    return ['Delete the project and everything in it'];
  },
  reqAdd(r) { const a = App.reqs(), u = App.me(); Object.assign(r, { id: App.reqNo(), status: 'pending', at: new Date().toISOString(), reqBy: u ? { id: u.id, name: u.name, email: u.email } : null }); a.unshift(r); App.reqSave(a); return r; },
  reqMail(r) {
    if (!r.pm || !r.pm.email) return '';
    const what = { create: 'Create project', modify: 'Modify project', delete: 'Delete project', dnum: 'Document Numbering Philosophy for' }[r.type];
    const body = `Hello ${r.pm.name},\n\nPlease approve or reject ${r.id}: ${what} ${r.no ? r.no + ' - ' : ''}${r.name}.\n\n${App.reqLines(r).join('\n')}\n\nOpen Nexus, Project setup, Approval requests: ${location.href.split('#')[0]}\n`;
    return `mailto:${encodeURIComponent(r.pm.email)}?subject=${encodeURIComponent(`Approval needed: ${r.id} ${what} ${r.no ? r.no + ' - ' : ''}${r.name}`)}&body=${encodeURIComponent(body)}`;
  },
  // can this request still be carried out?
  reqCheck(r) {
    if (r.type === 'create') return App.nameTaken(r.data.name) ? `A project called ${r.data.name} already exists` : '';
    if (!Store.load(r.pid) && !(App.p && App.p.id === r.pid)) return 'The project no longer exists';
    if (r.type === 'modify' && r.data.after.name && App.nameTaken(r.data.after.name, r.pid)) return `Another project is already called ${r.data.after.name}`;
    return '';
  },
  reqApply(r) {
    const who = u => (r.reqBy && u.id === r.reqBy.id) || !!(r.pm && r.pm.email && u.email === r.pm.email.toLowerCase());
    if (r.type === 'create' && r.data.project) { const q = JSON.parse(JSON.stringify(r.data.project)); q.no = r.no = Store.nextNo(); q.name = r.name; q.pm = r.pm; Store.put(q); App.grant(who, q.id); return q; }
    if (r.type === 'create') {
      const d = r.data, q = NX.newProject(d.name);
      r.no = Store.nextNo(); Object.assign(q, { no: r.no, start: d.start, status: d.start > NX.today() ? d.start : NX.today(), deadline: d.deadline || '', critTF: +d.critTF || 0, currency: d.currency, pm: d.pm });
      q.tasks.push(NX.newTask({ name: 'Project start', type: 'milestone', dur: 0 }));
      NX.fixCodes(q); NX.cals(q); Store.put(q); App.grant(who, q.id); return q;
    }
    if (r.type === 'dnum') {
      const set = x => { x.dnum = JSON.parse(JSON.stringify(r.data.after)); };
      if (App.p.id === r.pid) { App._sys = true; try { App.commit(set, 'settings'); } finally { App._sys = false; } } else { const q = Store.load(r.pid); set(q); Store.put(q); }
      return;
    }
    if (r.type === 'modify') {
      const set = x => { Object.assign(x, JSON.parse(JSON.stringify(r.data.after))); NX.cals(x); };
      if (App.p.id === r.pid) { App._sys = true; try { App.commit(set, 'settings'); } finally { App._sys = false; } } else { const q = Store.load(r.pid); set(q); Store.put(q); }
      return;
    }
    Store.remove(r.pid); Files.gc();
    if (App.p.id === r.pid) { const nx = Store.index()[0]; App.open(nx ? Store.load(nx.id) : App.makeExample()); }
  },
  reqDecide(id, ok, note) {
    const a = App.reqs(), r = a.find(x => x.id === id); if (!r || r.status !== 'pending') return false;
    if (!App.canApprove(r)) { App.toast(`Only ${r.pm && r.pm.name ? r.pm.name : 'the Project Manager'} or an admin can decide this request`); return false; }
    if (ok) { const err = App.reqCheck(r); if (err) { App.toast(err + '. The request cannot be approved; reject it instead.'); return false; } }
    Object.assign(r, { status: ok ? 'approved' : 'rejected', decided: new Date().toISOString(), by: App.me() ? App.me().name : (r.pm && r.pm.name ? r.pm.name : 'Project Manager'), note: String(note || '').trim() });
    App.reqSave(a);
    if (ok) { const q = App.reqApply(r); App.reqSave(a); if (q) App.open(q); }
    App.tab = 'settings'; App.render();
    App.toast(`${r.id} ${ok ? 'approved' : 'rejected'}: ${{ create: 'create', modify: 'modify', delete: 'delete', dnum: 'numbering philosophy of' }[r.type]} ${r.no ? r.no + ' - ' : ''}${r.name}${ok && r.type === 'create' ? '. It is now the open project.' : ''}`);
    return true;
  },
  reqWithdraw(id) { const a = App.reqs(), r = a.find(x => x.id === id); if (!r || r.status !== 'pending') return; Object.assign(r, { status: 'withdrawn', decided: new Date().toISOString() }); App.reqSave(a); App.render(); App.toast(r.id + ' withdrawn'); },
  reqWhen(iso) { const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; },
  reqsHTML() {
    const me = App.me(), all = App.reqs().filter(r => !me || me.role !== 'user' || (r.reqBy && r.reqBy.id === me.id) || App.canApprove(r)); if (!all.length) return '';
    const mayWd = r => !me || me.role === 'admin' || (r.reqBy && r.reqBy.id === me.id);
    const pend = all.filter(r => r.status === 'pending'), done = all.filter(r => r.status !== 'pending');
    const TY = { create: ['Create', 'c'], modify: ['Modify', 'm'], delete: ['Delete', 'd'], dnum: ['Numbering', 'n'] }, ST = { approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn', pending: 'Waiting for approval' };
    const row = r => `<tr class="rq-${r.status}"><td class="rq-id">${esc(r.id)}</td><td><span class="rqt rqt-${TY[r.type][1]}">${TY[r.type][0]}</span></td><td><b>${esc(r.no || 'New')}</b> - ${esc(r.name)}</td>
      <td class="rq-d">${App.reqLines(r).map(l => `<div>${esc(l)}</div>`).join('')}</td><td class="nowrap">${App.reqWhen(r.at)}${r.reqBy ? `<small class="mute">by ${esc(r.reqBy.name)}</small>` : ''}</td>
      <td>${r.pm && r.pm.name ? `${esc(r.pm.name)}<small class="mute">Project Manager</small>` : '<span class="mute">Project Manager not named</span>'}</td>
      <td>${r.status === 'pending' ? `<div class="rq-a">${App.canApprove(r) ? `<button class="btn sm pri" data-rq-ok="${r.id}">Approve</button><button class="btn sm danger" data-rq-no="${r.id}">Reject</button>` : `<span class="rqs rqs-wait">Waiting for ${esc(r.pm && r.pm.name ? r.pm.name : 'the Project Manager')}</span>`}${App.reqMail(r) ? `<a class="btn sm" href="${esc(App.reqMail(r))}" title="Open an email to ${esc(r.pm.email)}">Email</a>` : ''}${mayWd(r) ? `<button class="btn sm ghost" data-rq-wd="${r.id}" title="Cancel this request">Withdraw</button>` : ''}</div>`
        : `<span class="rqs rqs-${r.status}">${ST[r.status]}</span><small class="mute">${App.reqWhen(r.decided)}${r.status !== 'withdrawn' ? ' · ' + esc(r.by) : ''}</small>${r.note ? `<small class="rq-n">“${esc(r.note)}”</small>` : ''}`}</td></tr>`;
    return `<section class="card setc rqc" id="rq-card"><h3 class="seth">Approval requests <span class="reqn ${pend.length ? 'on' : ''}">${pend.length} waiting for the Project Manager</span></h3>
      ${pend.length ? `<div class="scroll"><table class="tbl rqt-tbl"><thead><tr><th>Request</th><th>Type</th><th>Project</th><th>Details</th><th>Requested</th><th>Approver</th><th>Decision</th></tr></thead><tbody>${pend.map(row).join('')}</tbody></table></div>` : '<p class="hint" style="margin:0">Nothing is waiting for approval.</p>'}
      ${done.length ? `<details class="rqh" ${App.rqOpen ? 'open' : ''}><summary>History (${done.length})</summary><div class="scroll"><table class="tbl rqt-tbl"><thead><tr><th>Request</th><th>Type</th><th>Project</th><th>Details</th><th>Requested</th><th>Approver</th><th>Decision</th></tr></thead><tbody>${done.map(row).join('')}</tbody></table></div></details>` : ''}
    </section>`;
  },
  renderSettings() {
    const el = $('[data-pane=settings]', App.root), { p } = App;
    const curOpt = v => `<option value="">Choose a currency</option>${NX.currencies().map(([c, n]) => `<option value="${c}" ${c === v ? 'selected' : ''}>${c} · ${esc(n)}</option>`).join('')}`;
    const pm = App.pmOf(p), pend = App.reqPending(p.id), dnPend = App.reqPending(p.id, true);
    const pms = new Map(); for (const x of Store.index()) { const q = x.id === p.id ? p : Store.load(x.id); const m = App.pmOf(q); if (m.name) pms.set(m.name, m.email); }
    const req = '<b class="req" title="Required">*</b>';
    el.innerHTML = `<div class="set"><div class="setg">
      ${App.reqsHTML()}
      <form class="card setc" id="np-form" autocomplete="off" novalidate><h3 class="seth">Create new project <span class="reqn"><b class="req">*</b> Required fields</span></h3>
        <datalist id="nx-dl-pm">${[...pms.keys()].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="sg sg4">
          <label>Project ID <input id="np-no" value="${esc(Store.fmtNo(Store.peekNo()))}" readonly tabindex="-1" class="ro" title="Numbered automatically"></label>
          <label class="s2"><span>Project name ${req}</span><input id="np-name" required></label>
          <label><span>Project start ${req}</span>${App.dmyHTML('id="np-start" required', '')}</label>
          <label class="r2">Deadline ${App.dmyHTML('id="np-dl"', '')}</label>
          <label><span><span title="Activities with total float at or below this are critical">Critical float ≤ (days)</span> ${req}</span><input type="number" step="1" id="np-tf" value="0" required></label>
          <label><span>Project cost currency ${req}</span><select id="np-cur" required>${curOpt(p.currency || '')}</select></label>
          <label class="r2 s2"><span>Project Manager (approver) ${req}</span><input id="np-pm" list="nx-dl-pm" required></label>
          <label class="s2"><span>Project Manager email ${req}</span><input id="np-pme" type="email" required></label>
        </div>
        <div class="pc"><button class="btn pri" type="submit" id="np-create">Send for approval</button></div>
      </form>
      <section class="card setc"><h3>Modify project setup</h3>
        ${pend ? `<div class="rqb"><b>${esc(pend.id)}</b> (${pend.type === 'delete' ? 'delete' : 'modify'}) is waiting for ${esc(pend.pm.name || 'the Project Manager')}'s approval. New requests for this project can be sent once it is decided.</div>` : ''}
        <div class="sg sg4">
          <label class="s2"><span class="lrow">Project name <button type="button" class="btn sm" id="mp-ren" title="Rename this project">Rename</button></span><select id="mp-sel" aria-label="Project name: choose the project to modify">${(App.vis().some(x => x.id === p.id) ? App.vis() : [{ id: p.id, no: p.no, name: p.name }, ...App.vis()]).map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${x.no ? esc(x.no) + ' - ' : ''}${esc(x.name)}</option>`).join('')}</select></label>
          <label id="mp-renl" hidden>New name for this project <input data-s="name" value="${esc(p.name)}"></label>
          <label>Project ID <input value="${esc(p.no || '')}" readonly tabindex="-1" class="ro" title="Numbered automatically"></label>
          <label class="r2">Project start ${App.dmyHTML('data-s="start"', p.start)}</label>
          <label>Deadline ${App.dmyHTML('data-s="deadline"', p.deadline || '')}</label>
          <label><span title="Activities with total float at or below this are critical">Critical float ≤ (days)</span> <input type="number" step="1" data-s="critTF" value="${esc(p.critTF || 0)}"></label>
          <label>Project cost currency <select data-s="currency">${curOpt(p.currency)}</select></label>
          <label class="r2 s2">Project Manager (approver) <input data-s="pm" list="nx-dl-pm" value="${esc(pm.name)}"></label>
          <label class="s2">Project Manager email <input data-s="pme" type="email" value="${esc(pm.email)}"></label>
        </div>
        <div class="pc"><button class="btn pri" id="nx-sset" ${pend || !App.canEdit(p) ? 'disabled' : ''}>Request changes</button><button class="btn danger" id="nx-sdel" ${pend || !App.canEdit(p) ? 'disabled' : ''}>Request deletion</button>${App.canEdit(p) ? '' : '<span class="mute">View only: this project is not assigned to you</span>'}</div>
      </section>
      <section class="card setc" id="dn-card"><h3 class="seth">Document Numbering Philosophy <span class="reqn ${p.dnum ? 'ok' : ''}">${dnPend ? 'Waiting for approval' : p.dnum ? 'Approved: <b class="mono">' + esc(NX.isoExample(NX.isoCfg(p))) + '</b>' : 'Not set up'}</span></h3>
        <p class="dn-for">${p.no ? esc(p.no) + ' - ' : ''}${esc(p.name)}</p>
        ${dnPend ? `<div class="rqb"><b>${esc(dnPend.id)}</b> is waiting for ${esc(dnPend.pm.name || 'the Project Manager')}'s approval. It can be changed once it is decided.</div>` : ''}
        <div class="numd" id="dn-ed"></div>
        <div class="pc"><button class="btn pri" id="dn-send" ${dnPend || !App.canEdit(p) ? 'disabled' : ''}>Send for approval</button>${!dnPend && App.dnDraft && App.dnDraft.pid === p.id ? '<button class="btn" id="dn-undo">Discard changes</button>' : ''}</div>
      </section></div></div>`;
    {
      const ro = !!dnPend || !App.canEdit(p);
      if (!App.dnDraft || App.dnDraft.pid !== p.id) App.dnDraft = null;
      const w = dnPend ? NX.isoCfg({ no: p.no, dnum: dnPend.data.after }) : App.dnDraft ? App.dnDraft.w : Object.assign(NX.isoCfg(p), { on: p.dnum ? !!p.dnum.on : true });
      const box = $('#dn-ed', el), ed = App.numEditor(box, w, ro);
      const mark = e => { if (e.type === 'click' && !e.target.closest('button')) return; if (!App.dnDraft) { App.dnDraft = { pid: p.id, w }; const u = $('#dn-send', el); if (u && !$('#dn-undo', el)) u.insertAdjacentHTML('afterend', '<button class="btn" id="dn-undo">Discard changes</button>'); } };
      if (!ro) for (const t of ['input', 'change', 'click']) box.addEventListener(t, mark, true);
      $('#dn-card', el).addEventListener('click', e => {
        if (e.target.id === 'dn-undo') { App.dnDraft = null; return App.render(); }
        if (e.target.id !== 'dn-send') return;
        const out = ed.check(); if (!out) return;
        const norm = x => JSON.stringify(NX.isoCfg({ no: p.no, dnum: x }));
        if (p.dnum && norm(out) === norm(p.dnum)) return App.toast('Nothing has changed');
        if (!pm.name || !NX.EMAIL_RE.test(pm.email || '') || App.selfPM(pm.email)) return App.toast(App.selfPM(pm.email) ? 'You are the Project Manager here: name someone else in Modify project setup to approve' : 'Name the Project Manager and their email in Modify project setup first; they approve the numbering philosophy');
        App.dnDraft = null;
        sent(App.reqAdd({ type: 'dnum', pid: p.id, no: p.no, name: p.name, pm, data: { before: p.dnum ? JSON.parse(JSON.stringify(p.dnum)) : null, after: out } }));
      });
    }
    const pmFill = (nameSel, mailSel) => { const n = $(nameSel, el), m = $(mailSel, el); n.addEventListener('input', () => { const e = pms.get(n.value.trim()); if (e && !m.value.trim()) m.value = e; }); };
    pmFill('#np-pm', '#np-pme'); pmFill('[data-s=pm]', '[data-s=pme]');
    const EM = NX.EMAIL_RE;
    const sent = r => { App.render(); const c = $('#rq-card', el); if (c) c.scrollIntoView({ block: 'nearest' }); App.toast(`${r.id} sent to ${r.pm.name || 'the Project Manager'} for approval`); };
    $('#np-form', el).addEventListener('submit', e => {
      e.preventDefault();
      const g = id => $(id, el).value.trim(), name = g('#np-name').replace(/\s+/g, ' ');
      const dup = App.nameTaken(name) || App.reqs().some(r => r.status === 'pending' && r.type === 'create' && r.name.toLowerCase() === name.toLowerCase());
      const st = App.dmyToIso(g('#np-start')), dl = App.dmyToIso(g('#np-dl'));
      const need = [[!name, '#np-name', 'the project name'], [dup, '#np-name', 'a project name that is not already used'], [!st, '#np-start', 'the project start as dd/mm/yy'], [dl === null || (dl && dl < st), '#np-dl', 'a deadline after the start, as dd/mm/yy'], [g('#np-tf') === '' || isNaN(+g('#np-tf')), '#np-tf', 'the critical float'], [!g('#np-cur'), '#np-cur', 'the project cost currency'], [!g('#np-pm'), '#np-pm', 'the Project Manager'], [!EM.test(g('#np-pme')), '#np-pme', "the Project Manager's email"], [App.selfPM(g('#np-pme')), '#np-pme', 'a Project Manager email that is not your own']].filter(x => x[0]);
      el.querySelectorAll('#np-form .bad').forEach(x => x.classList.remove('bad'));
      if (need.length) { need.forEach(x => $(x[1], el).classList.add('bad')); $(need[0][1], el).focus(); return App.toast(need.length === 1 && need[0][1] === '#np-pme' && App.selfPM(g('#np-pme')) ? 'The Project Manager email cannot be your own: someone else has to approve the request' : dup && need.length === 1 ? `A project called ${name} already exists or is waiting for approval. Choose a different name.` : 'Enter ' + need.map(x => x[2]).join(', ')); }
      const r = App.reqAdd({ type: 'create', no: '', name, pm: { name: g('#np-pm'), email: g('#np-pme') }, data: { name, start: st, deadline: dl || '', critTF: +g('#np-tf') || 0, currency: g('#np-cur'), pm: { name: g('#np-pm'), email: g('#np-pme') } } });
      sent(r);
    });
    App.dmyBind(el);
    $('#mp-ren', el).addEventListener('click', e => { e.preventDefault(); const l = $('#mp-renl', el); l.hidden = !l.hidden; if (!l.hidden) { const i = l.querySelector('input'); i.focus(); i.select(); } });
    $('#mp-sel', el).addEventListener('change', e => { const q = Store.load(e.target.value); if (q && q.id !== p.id) { App.open(q); App.tab = 'settings'; App.render(); App.toast('Opened ' + q.name); } });
    $('#nx-sset', el).addEventListener('click', () => {
      const v = k => el.querySelector(`[data-s=${k}]`).value.trim(), bad = k => { el.querySelector(`[data-s=${k}]`).classList.add('bad'); };
      el.querySelectorAll('.setc [data-s].bad').forEach(x => x.classList.remove('bad'));
      const st = App.dmyToIso(v('start')), dl = App.dmyToIso(v('deadline')), nm = v('name').replace(/\s+/g, ' ');
      if (!nm) { bad('name'); return App.toast('Enter the project name'); }
      if (App.nameTaken(nm, p.id) || App.reqs().some(r => r.status === 'pending' && r.type === 'create' && r.name.toLowerCase() === nm.toLowerCase())) { bad('name'); return App.toast(`Another project is already called ${nm}. Choose a different name.`); }
      if (!st) { bad('start'); return App.toast('Enter the project start as dd/mm/yy'); }
      if (dl === null || (dl && dl < st)) { bad('deadline'); return App.toast('Enter a deadline after the start, as dd/mm/yy, or leave it empty'); }
      if (!v('pm')) { bad('pm'); return App.toast('Enter the Project Manager who approves changes'); }
      if (!EM.test(v('pme'))) { bad('pme'); return App.toast("Enter the Project Manager's email"); }
      if (App.selfPM(v('pme'))) { bad('pme'); return App.toast('The Project Manager email cannot be your own: name someone else to approve'); }
      const cur = { name: p.name, start: p.start, deadline: p.deadline || '', critTF: +p.critTF || 0, currency: p.currency || '', pm: pm };
      const nw = { name: nm, start: st, deadline: dl || '', critTF: +v('critTF') || 0, currency: v('currency'), pm: { name: v('pm'), email: v('pme') } };
      const before = {}, after = {};
      for (const k in nw) if (JSON.stringify(cur[k]) !== JSON.stringify(nw[k])) { before[k] = cur[k]; after[k] = nw[k]; }
      if (!Object.keys(after).length) return App.toast('Nothing has changed');
      // a change of Project Manager is approved by the current one (or the new one if none was named)
      sent(App.reqAdd({ type: 'modify', pid: p.id, no: p.no, name: p.name, pm: pm.name && !App.selfPM(pm.email) ? pm : nw.pm, data: { before, after } }));
    });
    $('#nx-sdel', el).addEventListener('click', e => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to request deletion'; return; }
      const usePm = pm.name && pm.email && !App.selfPM(pm.email);
      if (!usePm) { const n = el.querySelector('[data-s=pm]'), m = el.querySelector('[data-s=pme]'); if (!n.value.trim() || !EM.test(m.value.trim()) || App.selfPM(m.value)) { m.classList.add('bad'); b.dataset.sure = ''; b.textContent = 'Request deletion'; return App.toast(App.selfPM(m.value) ? 'You are the Project Manager here: enter someone else as Project Manager to approve the deletion' : 'Name the Project Manager and their email first, so the request has an approver'); } }
      sent(App.reqAdd({ type: 'delete', pid: p.id, no: p.no, name: p.name, pm: usePm ? pm : { name: el.querySelector('[data-s=pm]').value.trim(), email: el.querySelector('[data-s=pme]').value.trim() }, data: {} }));
    });
    const rc = $('#rq-card', el);
    if (rc) {
      const h = rc.querySelector('details'); if (h) h.addEventListener('toggle', () => { App.rqOpen = h.open; });
      rc.addEventListener('click', e => {
        const ok = e.target.closest('[data-rq-ok]'), no = e.target.closest('[data-rq-no]'), wd = e.target.closest('[data-rq-wd]');
        const r = App.reqs().find(x => x.id === (ok || no || wd || {}).dataset?.[ok ? 'rqOk' : no ? 'rqNo' : 'rqWd']);
        if (!r) return;
        if (wd) return App.reqWithdraw(r.id);
        const who = r.pm && r.pm.name ? r.pm.name : 'the Project Manager';
        App.dialog(`${ok ? 'Approve' : 'Reject'} ${r.id}`, `<p>${ok ? 'Approve' : 'Reject'} as <b>${esc(who)}</b> (Project Manager): ${esc({ create: 'create', modify: 'modify', delete: 'delete', dnum: 'numbering philosophy of' }[r.type])} <b>${r.no ? esc(r.no) + ' - ' : ''}${esc(r.name)}</b>.</p>
          <ul class="rq-dl">${App.reqLines(r).map(l => `<li>${esc(l)}</li>`).join('')}</ul>
          <label class="rq-cm">${ok ? 'Comment (optional)' : 'Reason for rejecting'} <textarea id="rq-note" rows="3"></textarea></label>`,
          [[ok ? 'Approve' : 'Reject', d => { const note = d.querySelector('#rq-note').value; if (!ok && !note.trim()) { d.querySelector('#rq-note').classList.add('bad'); App.toast('Give a reason for rejecting'); return false; } setTimeout(() => App.reqDecide(r.id, !!ok, note), 0); }]]);
      });
    }
  }
};
})();
