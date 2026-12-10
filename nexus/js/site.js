/* Nexus site: router, home, norms reference with estimator, guides, about. */
{
const NX = window.NX;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: d }) : '0';
const G = window.NX_GUIDES || [];
const NORMS = window.NX_NORMS || [];
window.NX_INCLAUDE = !!(window.claude && window.claude.use);
const CL = window.NX_INCLAUDE;
const NCOUNT = NORMS.reduce((s, t) => s + t.r.length, 0);

/* logo: three linked nodes on a yellow tile */
window.NX_LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0b7470"/><path d="M8 9h9M17 9v7h7M12 16v7h9" stroke="#ffffff" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="8" cy="9" r="3" fill="#ffffff"/><circle cx="24" cy="16" r="3" fill="#ff8a4c"/><circle cx="21" cy="23" r="3" fill="#ffffff"/><circle cx="12" cy="16" r="2.4" fill="#dcf0ee"/></svg>`;
$('#logo1').innerHTML = window.NX_LOGO; $('#logo2').innerHTML = window.NX_LOGO;

const ICON = {
  wbs: '<svg viewBox="0 0 44 44"><rect x="16" y="4" width="12" height="8" rx="2" fill="#14202a"/><rect x="4" y="30" width="10" height="8" rx="2" fill="#0b7470"/><rect x="17" y="30" width="10" height="8" rx="2" fill="#0b7470"/><rect x="30" y="30" width="10" height="8" rx="2" fill="#0b7470"/><path d="M22 12v9M9 30v-9h26v9M22 21v9" stroke="#14202a" stroke-width="2" fill="none"/></svg>',
  cpm: '<svg viewBox="0 0 44 44"><rect x="3" y="8" width="16" height="7" rx="2" fill="#e8590c"/><rect x="21" y="18" width="20" height="7" rx="2" fill="#e8590c"/><rect x="11" y="29" width="12" height="7" rx="2" fill="#0b7470"/><path d="M19 11.5h4v6.5" stroke="#e8590c" stroke-width="2" fill="none"/><path d="M8 15v17.5h3" stroke="#8a9096" stroke-width="2" fill="none"/></svg>',
  mh: '<svg viewBox="0 0 44 44"><rect x="4" y="6" width="36" height="32" rx="4" fill="#0b7470"/><text x="22" y="29" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="17" fill="#ffffff">MH</text></svg>',
  prog: '<svg viewBox="0 0 44 44"><rect x="4" y="9" width="36" height="8" rx="4" fill="#dcf0ee"/><rect x="4" y="9" width="24" height="8" rx="4" fill="#0b7470"/><rect x="4" y="25" width="36" height="8" rx="4" fill="#dcf0ee"/><rect x="4" y="25" width="13" height="8" rx="4" fill="#0b7470"/></svg>',
  dash: '<svg viewBox="0 0 44 44"><path d="M4 38C14 37 16 30 22 22S32 7 40 6" stroke="#0b7470" stroke-width="3" fill="none"/><path d="M4 38C13 37 17 32 22 26" stroke="#e8590c" stroke-width="3.4" fill="none"/><path d="M4 40h36M4 4v36" stroke="#14202a" stroke-width="2"/></svg>',
  file: '<svg viewBox="0 0 44 44"><path d="M10 4h16l8 8v28H10z" fill="#fff" stroke="#14202a" stroke-width="2"/><path d="M26 4v8h8" fill="none" stroke="#14202a" stroke-width="2"/><rect x="14" y="20" width="16" height="4" fill="#0b7470"/><rect x="14" y="27" width="16" height="4" fill="#0b7470"/></svg>'
};

/* ---------- home ---------- */
function home() {
  const v = $('#v-home');
  const groups = [...new Set(G.map(g => g.group))];
  v.innerHTML = `
<section class="band hero"><div class="wrap">
  <div><h1>Plan, schedule and measure EPC projects in your browser</h1>
  <p class="lede">Build the WBS, link activities, find the critical path, estimate man-hours from norms and measure weighted progress with S-curves. Made for planners and project controls in oil and gas, energy and construction.</p>
  <div class="cta"><a class="btn pri big" href="#app">Open the scheduler</a><a class="btn big" href="#example">See the example project</a></div>
  <p class="hint">Free. Nothing to install. Projects stay in your browser${CL ? ' and, when you are signed in to Claude, in your own account' : ''}.</p></div>
  <div class="facts"><div><b>Free</b><span>no account or licence to buy</span></div><div><b>Private</b><span>nobody else can open your projects</span></div><div><b>P6 and MS Project</b><span>.xer and XML import</span></div><div><b>Excel report</b><span>dashboard, schedule and Gantt sheets</span></div></div>
</div></section>
<div class="heropic" aria-label="Gantt chart of the example project">
  <div class="frame"><div class="bar"><b>Example: gas compression station expansion</b><span id="hp-sum"></span></div>
  <div class="fig"><svg id="hp-svg" role="img" aria-label="Gantt chart with the critical path in red"></svg></div>
  <div class="key"><span><i style="background:#e8590c"></i>Critical path</span><span><i style="background:#0b7470"></i>Activity with float</span><span><i style="background:#0b7470;opacity:.45"></i>Progress to date</span><span><i style="background:#14202a;height:4px"></i>Summary</span><span><i style="border-top:2px dashed #e8590c;height:0;border-radius:0"></i>Status date</span></div></div>
</div>
<section class="band"><div class="wrap">
  <h2>Everything a planner needs, nothing to install</h2>
  <p class="hint" style="font-size:16px;max-width:70ch">Nexus sits between expensive planning licences and generic task boards that do not understand quantities, man-hours or weighted progress.</p>
  <div class="feat">
    <div>${ICON.wbs}<h3>WBS and activities</h3><p>Unlimited levels with summary roll-ups, outline numbers and activity codes. Type, paste from Excel or import.</p></div>
    <div>${ICON.cpm}<h3>Logic and critical path</h3><p>FS, SS, FF and SF links with lag or lead, working calendar, holidays, constraints, total and free float.</p></div>
    <div>${ICON.mh}<h3>Man-hour estimating</h3><p>Quantity × norm × productivity factor from ${NCOUNT} editable norms or your own, and duration from crew size.</p></div>
    <div>${ICON.prog}<h3>Weighted progress</h3><p>Record quantities and actual hours by date. Weightage comes from man-hours, so overall percent complete is real.</p></div>
    <div>${ICON.dash}<h3>Dashboard and S-curves</h3><p>Forecast finish, SPI and CPI, planned vs earned S-curve, progress by WBS and fourteen schedule checks.</p></div>
    <div>${ICON.file}<h3>Import and export</h3><p>P6 .xer, MS Project XML, Excel and CSV in. Excel report, CSV, MS Project XML and a full backup out.</p></div>
  </div>
</div></section>
<section class="band dark-band"><div class="wrap two">
  <div><h2>Made for oil and gas, energy and construction</h2>
  <p>Progress on EPC work is measured in inch-dia welded, tonnes erected and metres of cable pulled, not ticked boxes. Nexus works the way project controls teams do: quantities drive earned man-hours, man-hours drive weightage, and weightage gives a true overall percent complete.</p>
  <p><a href="#norms">Browse the man-hour norms</a> · <a href="#g-progress-s-curves">How weighted progress works</a></p></div>
  <ul style="margin:0;padding-left:20px;line-height:1.8">
    <li>${NCOUNT} indicative norms across ${NORMS.length} trades, ${NORMS.filter(t => /EPCM/.test(t.s)).reduce((s, t) => s + t.r.length, 0)} of them for oil and gas EPCM</li>
    <li>Rules of credit by quantity, recorded on any date</li>
    <li>Baseline, schedule lock and planned vs earned S-curves for the monthly report</li>
    <li>Earned value in man-hours: PV, EV, AC, SPI, CPI, EAC and TCPI</li>
    <li>DCMA-style checks before you issue a schedule</li></ul>
</div></section>
<section class="band"><div class="wrap">
  <h2>Up and running in three steps</h2>
  <div class="steps">
    <div><h3>Start or import</h3><p>Begin with a blank project, paste rows from Excel, or import a P6 .xer or MS Project XML file.</p></div>
    <div><h3>Plan</h3><p>Add durations, links, quantities and norms. Dates, critical path and man-hours update as you type.</p></div>
    <div><h3>Track and report</h3><p>Record progress, watch the S-curve and export an Excel report for the weekly meeting.</p></div>
  </div>
  <div class="cta"><a class="btn pri big" href="#app">Open the scheduler</a></div>
</div></section>
<section class="band" style="background:var(--panel)"><div class="wrap">
  <h2>Guides for planners</h2>
  <p class="hint" style="font-size:16px">Practical explanations with worked examples, each with a way to try it in the scheduler.</p>
  <div class="glist">${G.slice(0, 6).map(g => `<a href="#g-${g.slug}"><h3>${esc(g.title)}</h3><p>${esc(g.desc)}</p></a>`).join('')}</div>
  <p style="margin-top:20px"><a href="#guides">See all ${G.length + 1} guides</a></p>
</div></section>
<section class="band"><div class="wrap two">
  <h2>Frequently asked questions</h2>
  <dl class="faq">
    <dt>Is Nexus really free?</dt><dd>Yes. There is no trial, licence or paid tier.</dd>
    <dt>Where are my schedules saved?</dt><dd>In your browser on this device${CL ? '. When you open Nexus signed in to Claude, each project is also saved privately to your account so it opens on your other devices; nobody else can read it' : ', and nowhere else: nothing is uploaded'}. Use Export › Project backup to keep your own copy.</dd>
    <dt>Can I open Primavera P6 and MS Project files?</dt><dd>Yes. Import a P6 .xer file or an MS Project XML file. Native .mpp files must first be saved as XML from MS Project or the free ProjectLibre.</dd>
    <dt>Does it work on a phone?</dt><dd>It works in any modern browser. A laptop or tablet is more comfortable for building a schedule; a phone is fine for checking progress and the dashboard.</dd>
    <dt>Who is it for?</dt><dd>Planners, project controls engineers, construction managers and estimators on EPC, EPCM and construction projects, and anyone who needs to read a P6 or MS Project file without a licence.</dd>
  </dl>
</div></section>`;
  heroGantt();
}

function heroGantt() {
  const svg = $('#hp-svg'); if (!svg) return;
  const p = NX.example(), S = NX.schedule(p);
  $('#hp-sum').textContent = `${S.r.filter(x => !x.sum).length} activities · ${fmt(S.totMH)} MH · ${(S.overall * 100).toFixed(1)}% complete · finish ${NX.fmtD(S.finishDate)}`;
  const rows = p.tasks.map((t, i) => i);
  const draw = () => {
    const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    const narrow = W < 620, lw = narrow ? 0 : Math.min(250, W * 0.27);
    const d0 = S.startDate - 7, d1 = S.finishDate + 14;
    const top = 26, rh = (H - top - 6) / rows.length;
    const X = d => lw + 8 + (d - d0) / (d1 - d0) * (W - lw - 24);
    let s = '';
    // month grid
    for (let d = d0; d < d1; d++) { const dt = new Date(d * NX.DAY); if (dt.getUTCDate() === 1) { s += `<line x1="${X(d)}" x2="${X(d)}" y1="${top - 6}" y2="${H}" stroke="var(--line)"/><text x="${X(d) + 4}" y="16" font-size="12" fill="var(--mute)">${NX.MON[dt.getUTCMonth()]}${dt.getUTCMonth() === 0 ? ' ' + dt.getUTCFullYear() : ''}</text>`; } }
    rows.forEach((i, k) => {
      const t = p.tasks[i], x = S.r[i], y = top + k * rh, bh = Math.max(3, rh * 0.62), yb = y + (rh - bh) / 2;
      if (!narrow) s += `<text x="${8 + t.lvl * 12}" y="${y + rh / 2 + 4}" font-size="${Math.min(12.5, rh * 0.8)}" fill="var(--ink)" font-weight="${x.sum ? 700 : 400}">${esc(t.name.length > 34 ? t.name.slice(0, 33) + '…' : t.name)}</text>`;
      const a = X(S.es(i)), b = X(S.ef(i) + (x.dur || x.sum ? 1 : 0));
      if (x.sum) s += `<rect class="gb" style="transform-origin:${a}px 0" x="${a}" y="${yb + bh * 0.3}" width="${Math.max(2, b - a)}" height="${Math.max(2, bh * 0.35)}" fill="var(--ink)"/>`;
      else if (!x.dur) s += `<path d="M${a} ${yb - 1}l${bh * 0.6} ${bh * 0.6 + 1}-${bh * 0.6} ${bh * 0.6 + 1}-${bh * 0.6}-${bh * 0.6 + 1}z" fill="${x.crit ? '#e8590c' : 'var(--ink)'}"/>`;
      else { const c = x.crit ? '#e8590c' : '#0b7470'; s += `<rect class="gb" style="transform-origin:${a}px 0" x="${a}" y="${yb}" width="${Math.max(2, b - a)}" height="${bh}" rx="2" fill="${c}" opacity="${x.done ? 0.45 : 1}"/>`; if (x.pct > 0 && !x.done) s += `<rect x="${a}" y="${yb}" width="${(b - a) * x.pct}" height="${bh}" rx="2" fill="#000" opacity=".3"/>`; }
    });
    for (const l of S.links) { if (!S.r[l.a].crit || !S.r[l.b].crit) continue; const ya = top + l.a * rh + rh / 2, yb = top + l.b * rh + rh / 2, xa = X(l.type === 'SS' ? S.es(l.a) : S.ef(l.a) + 1), xb = X(l.type === 'FF' ? S.ef(l.b) + 1 : S.es(l.b)); s += `<path d="M${xa} ${ya}H${Math.max(xa + 3, xb - 3)}V${yb}" stroke="#e8590c" fill="none" stroke-width="1.2" opacity=".75"/>`; }
    const st = NX.dn(p.status); s += `<line x1="${X(st + 1)}" x2="${X(st + 1)}" y1="${top - 6}" y2="${H}" stroke="#e8590c" stroke-dasharray="4 3" stroke-width="1.5"/><text x="${X(st + 1) + 5}" y="${top - 8}" font-size="12" font-weight="700" fill="#e8590c">Status date</text>`;
    svg.innerHTML = s;
  };
  const ro = new ResizeObserver(draw); ro.observe(svg); draw();
}

/* ---------- norms reference ---------- */
function norms() {
  const v = $('#v-norms');
  if (v.dataset.done) return; v.dataset.done = 1;
  const sectors = [...new Set(NORMS.map(t => t.s))];
  const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const all = []; NORMS.forEach((t, i) => { t.id = 'n-' + slug(t.s + '-' + t.t); t.r.forEach((r, j) => all.push({ id: 'n' + i + '-' + j, t: t.t, s: t.s, a: r[0], u: r[1], v: r[2] })); });
  const byId = Object.fromEntries(all.map(n => [n.id, n]));
  v.innerHTML = `
<section class="band" style="padding-bottom:20px"><div class="wrap">
  <div class="crumb"><a href="#home">Nexus</a> › <a href="#guides">Guides</a> › Man-hour norms</div>
  <h1>Man-hour norms for construction and EPCM estimating</h1>
  <p style="max-width:70ch;font-size:17px;margin:12px 0 0">${NCOUNT} indicative norms across ${NORMS.length} trades, from butt welds and pipe erection to cable pulling, loop checks and engineering deliverables. Pick a norm, enter a quantity and turn it into man-hours and a crew duration, or use them in the <a href="#app">scheduler</a>.</p>
  <p class="hint" style="max-width:82ch"><b>Indicative values only.</b> Typical planning figures for direct craft labour (engineering and procurement items are office man-hours), rounded from commonly published estimating ranges. Real productivity depends on country, site, crew, method, access and specification: calibrate against your own records and apply a productivity factor.</p>
</div></section>
<section class="band calc" aria-label="Estimator"><div class="wrap">
  <form class="cf" id="nf" autocomplete="off">
    <div class="full"><label for="n-norm">Activity norm</label><select id="n-norm">${NORMS.map((t, i) => `<optgroup label="${esc(t.t + ' · ' + t.s)}">${t.r.map((r, j) => `<option value="n${i}-${j}">${esc(r[0])} (${esc(r[2])} MH/${esc(r[1])})</option>`).join('')}</optgroup>`).join('')}</select><div class="hint" id="n-nl" style="color:#dcf0ee"></div></div>
    <div><label for="n-qty">Quantity</label><input id="n-qty" type="number" min="0" step="any" inputmode="decimal" value="1200"></div>
    <div><label for="n-pf">Productivity factor</label><input id="n-pf" type="number" min="0" step="0.05" inputmode="decimal" value="1.25"></div>
    <div><label for="n-crew">Crew size</label><input id="n-crew" type="number" min="1" step="1" value="6"></div>
    <div><label for="n-hpd">Hours per day</label><input id="n-hpd" type="number" min="1" max="24" step="0.5" value="10"></div>
    <div class="full"><label for="n-cn">Custom norm (MH / unit, optional)</label><input id="n-cn" type="number" min="0" step="any" inputmode="decimal" placeholder="Leave blank to use the selected norm"></div>
  </form>
  <div class="res" aria-live="polite">
    <div class="bigr" id="n-mh">0<small>man-hours</small></div>
    <p class="sm" id="n-sum" style="margin:0;font-size:15px;color:#b4c0c7"></p>
    <div class="kp"><div><b id="n-dd">0</b><span>working days</span></div><div><b id="n-wk">0</b><span>weeks at 5 days</span></div><div><b id="n-cd">0</b><span>crew-days</span></div></div>
    <div><div class="days" id="n-days" aria-hidden="true"></div><div class="sm" id="n-dl"></div></div>
    <div class="cta" style="margin:0"><button class="btn pri" type="button" id="n-add">Add to estimate</button><button class="btn" type="button" id="n-rst">Reset</button></div>
    <div class="est"><table><thead><tr><th>Line</th><th class="n">Qty</th><th class="n">MH</th><th></th></tr></thead><tbody id="n-eb"></tbody><tfoot><tr><td><b>Total</b></td><td></td><td class="n"><b id="n-et">0</b></td><td></td></tr></tfoot></table>
      <div class="cta" style="margin-top:10px"><button class="btn" type="button" id="n-cp">Copy estimate</button><button class="btn" type="button" id="n-clr">Clear lines</button><span class="sm" id="n-msg" style="align-self:center"></span></div>
      <div class="sm" id="n-smp"></div></div>
  </div>
</div></section>
<div class="nbar"><div class="wrap"><input id="n-q" type="search" placeholder="Search activities, units or trades, e.g. valve, m², loop" aria-label="Search norms"><div class="chips" id="n-chips"></div><span class="hint" id="n-cnt" style="margin:0"></span></div></div>
<section class="band" style="padding-top:16px"><div class="wrap">
  <nav class="toc" id="n-toc" aria-label="Trades"></nav>
  <p class="hint" style="margin-top:0">Click any row to load it into the estimator.</p>
  <div id="n-tables">${sectors.map(s => `<section class="nsec" data-sec="${esc(s)}"><h2>${esc(s)}</h2>${NORMS.map((t, i) => t.s !== s ? '' : `<div class="ntr" data-t="${i}"><h3 id="${t.id}">${esc(t.t)}</h3><div class="scroll"><table class="nt"><thead><tr><th>Activity</th><th>Unit</th><th class="v">MH / unit</th></tr></thead><tbody>${t.r.map((r, j) => `<tr class="rw" data-id="n${i}-${j}" tabindex="0"><td>${esc(r[0])}</td><td class="u">${esc(r[1])}</td><td class="v">${esc(r[2])}</td></tr>`).join('')}</tbody></table></div></div>`).join('')}</section>`).join('')}</div>
  <p class="hint" id="n-none" hidden>No norms match that search. Try a broader word such as "weld", "cable" or "concrete".</p>
</div></section>
<section class="band" style="border-top:1px solid var(--line)"><div class="wrap two">
  <div><h2>How a norm turns into a duration</h2>
  <p>A norm is the man-hours needed to install one unit of work under reference conditions.</p>
  <div class="formula">Man-hours = Quantity × Norm × Productivity factor</div>
  <p>Example: 1,200 inch-dia of field butt welds in carbon steel, standard wall, at 1.2 MH per inch-dia with a site factor of 1.25 gives 1,200 × 1.2 × 1.25 = <b>1,800 man-hours</b>. A crew of 6 working 10-hour days needs 1,800 ÷ (6 × 10) = <b>30 working days</b>.</p>
  <p>A factor above 1 means slower than reference: congested plant, hot or cold climate, shutdown work, poor access or a new crew. Below 1 means better than reference, such as repetitive shop work.</p></div>
  <div><h2>Common questions</h2><dl class="faq">
    <dt>What is an inch-dia?</dt><dd>Nominal pipe size in inches times the number of welds. Ten 6-inch welds are 60 inch-dia.</dd>
    <dt>Are these accurate for my project?</dt><dd>They are planning values. Site productivity can differ by a factor of two or more between regions and projects; calibrate with your own historical data.</dd>
    <dt>Can I use my own norms?</dt><dd>Yes. Type a custom norm in the estimator, or add custom norms to a project on the scheduler's Man-hour norms tab.</dd>
    <dt>Where do the values come from?</dt><dd>They are rounded from commonly published estimating ranges and cross-checked against a public norms table at <a href="https://planline.app/man-hour-norms/">planline.app</a>.</dd></dl></div>
</div></section>`;
  // filtering
  let sec = 'All';
  $('#n-chips').innerHTML = ['All', ...sectors].map(s => `<button type="button" class="chip" aria-pressed="${s === 'All'}" data-s="${esc(s)}">${esc(s)}</button>`).join('');
  const rows = $$('tr.rw', v).map(el => { const n = byId[el.dataset.id]; return { el, n, k: (n.a + ' ' + n.u + ' ' + n.t + ' ' + n.s).toLowerCase() }; });
  const filter = () => {
    const q = $('#n-q').value.trim().toLowerCase().split(/\s+/).filter(Boolean); let c = 0; const vis = {};
    rows.forEach(r => { const ok = (sec === 'All' || r.n.s === sec) && q.every(w => r.k.includes(w)); r.el.hidden = !ok; if (ok) { c++; vis[r.n.t + '|' + r.n.s] = 1; } });
    $$('.ntr', v).forEach(el => { const t = NORMS[el.dataset.t]; el.hidden = !vis[t.t + '|' + t.s]; });
    $$('.nsec', v).forEach(el => { el.hidden = !el.querySelector('.ntr:not([hidden])'); });
    $('#n-none').hidden = !!c; $('#n-cnt').textContent = `${c} of ${all.length} norms`;
    $('#n-toc').innerHTML = NORMS.filter(t => vis[t.t + '|' + t.s]).map(t => `<a href="#norms" data-jump="${t.id}">${esc(t.t)}${NORMS.filter(x => x.t === t.t).length > 1 ? ' (' + esc(t.s.split(' ')[0]) + ')' : ''}</a>`).join('');
  };
  $('#n-toc').addEventListener('click', e => { const a = e.target.closest('[data-jump]'); if (a) { e.preventDefault(); document.getElementById(a.dataset.jump).scrollIntoView({ behavior: 'smooth' }); } });
  $('#n-chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; sec = b.dataset.s; $$('.chip', v).forEach(x => x.setAttribute('aria-pressed', x === b)); filter(); });
  $('#n-q').addEventListener('input', filter);
  // estimator
  let store = {}; try { store = JSON.parse(localStorage.getItem('nx.norms') || '{}') || {}; } catch (e) {}
  const save = () => { try { localStorage.setItem('nx.norms', JSON.stringify(store)); } catch (e) {} };
  const DEF = all.find(n => /Butt weld, CS, STD \(field\)/.test(n.a)).id;
  const num = id => { const x = parseFloat($(id).value); return Number.isFinite(x) ? x : 0; };
  const calc = () => { const n = byId[$('#n-norm').value] || byId[DEF]; const cn = $('#n-cn').value.trim() === '' ? null : num('#n-cn'); const norm = cn ?? n.v, q = num('#n-qty'), pf = num('#n-pf'), crew = Math.max(1, num('#n-crew')), h = Math.max(0.5, num('#n-hpd')); const mh = q * norm * pf; return { n, cn, norm, q, pf, crew, h, mh, days: mh / (crew * h) }; };
  const render = () => {
    const c = calc();
    $('#n-nl').textContent = `${c.n.t} · ${c.n.s} · reference norm ${c.n.v} MH per ${c.n.u}${c.cn != null ? ' · custom norm in use' : ''}`;
    $('#n-mh').innerHTML = `${fmt(c.mh)}<small>man-hours</small>`;
    $('#n-sum').textContent = `${fmt(c.q, 2)} ${c.n.u} × ${fmt(c.norm, 3)} MH/${c.n.u} × ${fmt(c.pf, 2)} factor, with ${fmt(c.crew)} people on ${fmt(c.h, 1)}-hour days`;
    $('#n-dd').textContent = fmt(c.days, 1); $('#n-wk').textContent = fmt(c.days / 5, 1); $('#n-cd').textContent = fmt(c.days * c.crew, 1);
    const cap = 100, full = Math.floor(c.days), part = c.days - full, shown = Math.min(Math.ceil(c.days), cap);
    let h = ''; for (let i = 0; i < shown; i++) { const pp = i === full && part > 0; h += `<i class="${pp ? 'p' : ''}${(i + 1) % 5 === 0 ? ' wk' : ''}"${pp ? ` style="--w:${(part * 100).toFixed(0)}%"` : ''}></i>`; }
    $('#n-days').innerHTML = h;
    $('#n-dl').textContent = c.days > cap ? `First ${cap} of ${fmt(Math.ceil(c.days))} working days shown, grouped in weeks of 5` : 'Each block is one working day, grouped in weeks of 5';
    $$('tr.on', v).forEach(e => e.classList.remove('on')); const r = $(`tr.rw[data-id="${c.n.id}"]`, v); if (r) r.classList.add('on');
    store.f = { norm: c.n.id, qty: $('#n-qty').value, pf: $('#n-pf').value, crew: $('#n-crew').value, hpd: $('#n-hpd').value, cn: $('#n-cn').value }; save();
  };
  const SAMPLE = () => [['Butt weld, CS, STD (field)', 1200, 1.25], ['Pipe erection, 8" to 16" (average)', 850, 1.25], ['Loop check', 240, 1.1]].map(([a, q, pf]) => { const n = all.find(x => x.a === a); return { id: n.id, a, u: n.u, q, norm: n.v, pf }; });
  let lines = Array.isArray(store.lines) ? store.lines : SAMPLE(), sample = !Array.isArray(store.lines);
  const drawEst = () => {
    $('#n-eb').innerHTML = lines.length ? lines.map((l, i) => `<tr><td>${esc(l.a)}</td><td class="n">${esc(fmt(l.q, 2))} ${esc(l.u)}</td><td class="n">${esc(fmt(l.q * l.norm * l.pf))}</td><td><button type="button" class="x" data-i="${i}" aria-label="Remove line">×</button></td></tr>`).join('') : '<tr><td colspan="4">No lines yet. Set up an activity above and add it.</td></tr>';
    $('#n-et').textContent = fmt(lines.reduce((s, l) => s + l.q * l.norm * l.pf, 0));
    $('#n-smp').textContent = sample && lines.length ? 'Example lines shown; clear them to start your own.' : '';
  };
  const keep = () => { sample = false; store.lines = lines; save(); drawEst(); };
  const f0 = store.f || {};
  $('#n-norm').value = byId[f0.norm] ? f0.norm : DEF;
  [['qty', '#n-qty'], ['pf', '#n-pf'], ['crew', '#n-crew'], ['hpd', '#n-hpd'], ['cn', '#n-cn']].forEach(([k, id]) => { if (f0[k] != null) $(id).value = f0[k]; });
  $('#nf').addEventListener('input', render); $('#nf').addEventListener('submit', e => e.preventDefault());
  $('#n-add').addEventListener('click', () => { const c = calc(); if (sample) lines = []; lines.push({ id: c.n.id, a: c.n.a + (c.cn != null ? ' (custom norm)' : ''), u: c.n.u, q: c.q, norm: c.norm, pf: c.pf }); keep(); });
  $('#n-rst').addEventListener('click', () => { $('#n-norm').value = DEF; $('#n-qty').value = 1200; $('#n-pf').value = 1.25; $('#n-crew').value = 6; $('#n-hpd').value = 10; $('#n-cn').value = ''; render(); });
  $('#n-eb').addEventListener('click', e => { const b = e.target.closest('.x'); if (b) { lines.splice(+b.dataset.i, 1); keep(); } });
  $('#n-clr').addEventListener('click', () => { lines = []; keep(); });
  $('#n-cp').addEventListener('click', async () => {
    const t = ['Activity\tQty\tUnit\tNorm (MH/unit)\tFactor\tMan-hours', ...lines.map(l => [l.a, l.q, l.u, l.norm, l.pf, Math.round(l.q * l.norm * l.pf)].join('\t')), `Total\t\t\t\t\t${Math.round(lines.reduce((s, l) => s + l.q * l.norm * l.pf, 0))}`].join('\n');
    try { await navigator.clipboard.writeText(t); $('#n-msg').textContent = 'Copied as tab-separated rows'; } catch (e) { $('#n-msg').textContent = 'Copy was blocked by the browser'; }
  });
  const pick = id => { $('#n-norm').value = id; $('#n-cn').value = ''; render(); $('#n-norm').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#n-qty').focus({ preventScroll: true }); };
  $('#n-tables').addEventListener('click', e => { const r = e.target.closest('tr.rw'); if (r) pick(r.dataset.id); });
  $('#n-tables').addEventListener('keydown', e => { const r = e.target.closest('tr.rw'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(r.dataset.id); } });
  filter(); render(); drawEst();
}

/* ---------- guides ---------- */
function guides() {
  const v = $('#v-guides');
  const groups = [...new Set(G.map(g => g.group))];
  const normsEntry = { slug: null, title: 'Man-hour norms for construction and EPCM estimating', desc: `${NCOUNT} indicative norms (MH per unit) for oil and gas EPCM, engineering, power, buildings and general construction, with an estimator.`, group: 'Estimating man-hours' };
  v.innerHTML = `<section class="band"><div class="wrap">
    <div class="crumb"><a href="#home">Nexus</a> › Guides</div>
    <h1>Guides for planners and project controls</h1>
    <p style="max-width:70ch;font-size:17px">Practical guides on scheduling, progress measurement, earned value and estimating for EPC, EPCM and construction projects, with worked examples and a way to try each one in the scheduler.</p>
    ${groups.map(gr => `<div class="ggroup"><h2>${esc(gr)}</h2><div class="glist">${[...(gr === 'Estimating man-hours' ? [normsEntry] : []), ...G.filter(g => g.group === gr)].map(g => `<a href="${g.slug ? '#g-' + g.slug : '#norms'}"><h3>${esc(g.title)}</h3><p>${esc(g.desc)}</p></a>`).join('')}</div></div>`).join('')}
    <div class="trybox"><p><b>Try it on your own schedule.</b> Nexus is free and needs no sign-up. Start a blank project, import a file, or look around the example project first.</p><a class="btn big" href="#app">Open the scheduler</a></div>
  </div></section>`;
}
function guide(slug) {
  const g = G.find(x => x.slug === slug); const v = $('#v-guide');
  if (!g) { v.innerHTML = `<section class="band"><div class="wrap"><h1>Guide not found</h1><p><a href="#guides">See all guides</a></p></div></section>`; return; }
  const rel = G.filter(x => x !== g && x.group === g.group).concat(G.filter(x => x !== g && x.group !== g.group)).slice(0, 5);
  v.innerHTML = `<section class="band"><div class="wrap">
    <div class="crumb"><a href="#home">Nexus</a> › <a href="#guides">Guides</a> › ${esc(g.group)}</div>
    <article class="guide"><div class="prose"><h1>${esc(g.title)}</h1><p style="font-size:18px;color:var(--mute)">${esc(g.desc)}</p>${g.body}
      <div class="trybox"><p><b>Try it.</b> ${esc(g.tool)}</p><a class="btn big" href="#app">Open the scheduler</a></div></div>
    <aside class="aside"><h3>More guides</h3>${rel.map(x => `<a class="g" href="#g-${x.slug}">${esc(x.title)}</a>`).join('')}<a class="g" href="#norms">Man-hour norms library</a><a class="g" href="#guides"><b>All guides</b></a></aside></article>
  </div></section>`;
}
function about() {
  $('#v-about').innerHTML = `<section class="band"><div class="wrap two">
    <div><div class="crumb"><a href="#home">Nexus</a> › About</div><h1>About Nexus</h1>
    <p style="font-size:17px">Nexus is a free project scheduler for the way EPC and construction work is really planned and measured: by quantities, man-hours and logic. It runs entirely in your browser.</p>
    <h2 style="margin-top:28px">Privacy</h2>
    <p>Your projects are saved in this browser's local storage.${CL ? ' When you open Nexus signed in to Claude, each project is also stored privately under your own account so it follows you to other devices. Private storage is not readable by other viewers or by the person who published this page.' : ' Nothing is sent to a server, so clearing your browser data deletes them: export a backup regularly.'}</p>
    <p>Files you import (.xer, .xml, .xlsx, .csv) are read in your browser and are not uploaded anywhere. Exports are generated in your browser too.</p>
    <h2 style="margin-top:28px">Terms</h2>
    <p>Nexus is provided as is, without warranty. Schedules, norms and guidance are planning aids: check results against your own records and professional judgement before relying on them for contractual or safety decisions.</p></div>
    <div style="background:var(--panel);border-radius:10px;padding:22px">
    <h2>What is inside</h2>
    <ul style="line-height:1.8;padding-left:20px"><li>Critical path scheduling with four link types, lags, constraints and a working calendar</li><li>${NCOUNT} man-hour norms across ${NORMS.length} trades</li><li>Quantity-based progress, weightage and S-curves</li><li>Earned value in man-hours</li><li>Fourteen schedule quality checks</li><li>Primavera P6 .xer, MS Project XML, Excel and CSV import</li><li>Excel report, CSV, MS Project XML and JSON export</li><li>${G.length + 1} guides with worked examples</li></ul>
    <a class="btn pri big" href="#app">Open the scheduler</a></div>
  </div></section>`;
}

/* ---------- router ---------- */
let appMounted = false;
function route() {
  let h = (location.hash || '').slice(1) || 'home';
  if (h === 'example') {
    show('app');
    if (!appMounted) { window.NXApp.mount($('#v-app')); appMounted = true; }
    window.NXApp.act('example');
    try { history.replaceState(null, '', '#app'); } catch (e) {}
    return;
  }
  if (h.startsWith('g-')) { show('guide'); guide(h.slice(2)); window.scrollTo(0, 0); return; }
  if (!['home', 'norms', 'guides', 'about', 'app'].includes(h)) h = 'home';
  show(h);
  if (h === 'home') home();
  if (h === 'norms') norms();
  if (h === 'guides') guides();
  if (h === 'about') about();
  if (h === 'app') { if (!appMounted) { window.NXApp.mount($('#v-app')); appMounted = true; } else window.NXApp.render(); }
  if (h !== 'app') window.scrollTo(0, 0);
}
function show(name) {
  $$('.view').forEach(v => v.hidden = v.id !== 'v-' + name);
  document.body.classList.toggle('appmode', name === 'app');
  $$('[data-nav]').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === name || (name === 'guide' && a.dataset.nav === 'guides')));
  $$('[data-nav]').forEach(a => { if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'page'); });
  const titles = { home: 'Nexus project scheduler', app: 'Nexus scheduler', norms: 'Man-hour norms', guides: 'Nexus guides', about: 'About Nexus', guide: 'Nexus guide' };
  document.title = titles[name] || 'Nexus';
}
window.addEventListener('hashchange', route);
route();
}
