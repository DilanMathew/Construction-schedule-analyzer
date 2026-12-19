// 2Bmatch web server — Node 22, no dependencies.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import { q, now } from './src/db.mjs';
import { activate, createLicense, verifyWebhook, recordWebhook } from './src/license.mjs';
import { home, appPage, salesPage, pricing, pillar, guidesIndex, guidePage, gstinTool, itcLimitTool, simplePage, notFound, sitemap } from './src/pages.mjs';
import { toolsHub, hsnTool, feeTool, integrationsPage } from './src/suite-pages.mjs';
import { payablesTool, returnsTool, seriesTool, scorecardTool, ewbTool } from './src/modules-pages.mjs';
import { invoiceTool, gstCalcTool, bankRecTool, ledgerRecTool, receivablesTool, tallyTool, setoffTool, rule42Tool, payrollTool, stockTool, dpTool, practiceTool } from './src/apps-pages.mjs';
import { gstr9Tool, tdsTool, faTool, finstatTool, cashflowTool, emiTool, auditTool, payslipTool, gratuityTool, abcTool, msmeIntTool } from './src/wave4-pages.mjs';
import { isdTool, itcCheckTool, gstr9cTool, einvTool, icTool, consolTool, leaseTool, eclTool, fxTool, budgetTool, expenseTool, enterprisePage } from './src/wave5-pages.mjs';
import { tdsPayTool, salaryTdsTool, advTaxTool, defTaxTool, calendarTool, threeWayTool, jetTool, vendorTool, payVarTool, deferralTool, stockCountTool } from './src/wave6-pages.mjs';
import { GUIDES } from './src/content.mjs';
import { SITE } from './src/layout.mjs';
import { adminPage, metrics, opsSummary } from './src/admin.mjs';
import { INDEXNOW_KEY, submitIfChanged } from './src/indexnow.mjs';
import { TOKEN_SECRET } from './src/secrets.mjs';

const PORT = +process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';
const PUBLIC = join(process.cwd(), 'public');
const STARTED = now();
const MIME = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.csv': 'text/csv; charset=utf-8', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const DOWNLOAD = new Set(['.csv', '.xlsx']);
const SEC_HEADERS = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};
if (SITE.url.startsWith('https')) SEC_HEADERS['strict-transport-security'] = 'max-age=31536000';

// ---------------------------------------------------------------- helpers
const send = (res, status, body, type = 'text/html; charset=utf-8', extra = {}) => {
  res.writeHead(status, { 'content-type': type, ...SEC_HEADERS, ...extra });
  res.end(body);
};
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json', { 'cache-control': 'no-store' });
const html = (res, body, status = 200) => send(res, status, body, 'text/html; charset=utf-8', { 'cache-control': 'public, max-age=300' });
async function readBody(req, limit = 64 * 1024) {
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('too large'), { status: 413 }); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}
const ipOf = (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
const daySalt = () => createHash('sha256').update(`${new Date().toISOString().slice(0, 10)}|${TOKEN_SECRET}`).digest('hex');
const visitorId = (req) => createHash('sha256').update(`${daySalt()}|${ipOf(req)}|${req.headers['user-agent'] || ''}`).digest('hex').slice(0, 16);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python|axios|node-fetch|go-http|undici|^node$|playwright/i;
const isEmail = (s) => typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
function authed(req, url) {
  if (!ADMIN_TOKEN) return false;
  const h = req.headers.authorization || '';
  let tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok && h.startsWith('Basic ')) tok = Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':');
  const a = Buffer.from(tok), b = Buffer.from(ADMIN_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Simple fixed-window rate limiter
const buckets = new Map();
function limited(key, max, windowMs) {
  const t = now(); const b = buckets.get(key);
  if (!b || t - b.start > windowMs) { buckets.set(key, { start: t, n: 1 }); return false; }
  b.n++; return b.n > max;
}
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (t - b.start > 3600000) buckets.delete(k); }, 600000).unref();

function logEvent(req, type, { path = null, ref = null, sid = null, meta = null, utm = {} } = {}) {
  q(`INSERT INTO events (ts, type, vid, sid, path, ref, utm_source, utm_medium, utm_campaign, meta) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(now(), type, visitorId(req), sid, path, ref, utm.source || null, utm.medium || null, utm.campaign || null, meta ? JSON.stringify(meta).slice(0, 2000) : null);
}

async function serveStatic(res, pathname, url) {
  const p = normalize(join(PUBLIC, decodeURIComponent(pathname)));
  if (!p.startsWith(PUBLIC)) return false;
  try {
    const s = await stat(p); if (!s.isFile()) return false;
    const body = await readFile(p);
    const ext = extname(p);
    const dl = DOWNLOAD.has(ext) || (ext === '.json' && p.includes('/samples/'));
    send(res, 200, body, MIME[ext] || 'application/octet-stream', {
      'cache-control': 'public, max-age=3600',
      ...(dl && url.searchParams.has('download') ? { 'content-disposition': `attachment; filename="${p.split('/').pop()}"` } : {}),
    });
    return true;
  } catch { return false; }
}

// ---------------------------------------------------------------- routes
const PAGES = new Map([
  ['/', home], ['/app', () => appPage()], ['/sales', salesPage], ['/tools', toolsHub], ['/integrations', integrationsPage], ['/pricing', pricing], ['/gstr-2b-reconciliation', pillar], ['/guides', guidesIndex],
  ['/tools/gstin-validator', gstinTool], ['/tools/itc-time-limit-calculator', itcLimitTool],
  ['/tools/hsn-summary', hsnTool], ['/tools/gst-late-fee-interest-calculator', feeTool],
  ['/tools/payables-ageing', payablesTool], ['/tools/gstr-1-3b-2b-comparison', returnsTool], ['/tools/invoice-series-check', seriesTool],
  ['/tools/supplier-scorecard', scorecardTool], ['/tools/e-way-bill-validity-calculator', ewbTool],
  ['/tools/gst-invoice-generator', invoiceTool], ['/tools/gst-calculator', gstCalcTool], ['/tools/bank-reconciliation', bankRecTool], ['/tools/ledger-reconciliation', ledgerRecTool],
  ['/tools/receivables-ageing', receivablesTool], ['/tools/excel-to-tally', tallyTool], ['/tools/gst-set-off-calculator', setoffTool], ['/tools/rule-42-itc-reversal', rule42Tool],
  ['/tools/payroll-pf-esi-calculator', payrollTool], ['/tools/stock-valuation', stockTool], ['/tools/drawing-power-calculator', dpTool], ['/tools/compliance-tracker', practiceTool],
  ['/tools/gstr-9-annual-return-worksheet', gstr9Tool], ['/tools/tds-26as-reconciliation', tdsTool], ['/tools/fixed-asset-register-depreciation', faTool], ['/tools/financial-statements-from-trial-balance', finstatTool],
  ['/tools/cash-flow-forecast', cashflowTool], ['/tools/loan-emi-calculator', emiTool], ['/tools/cash-book-audit-checks', auditTool], ['/tools/payslip-generator', payslipTool],
  ['/tools/gratuity-bonus-calculator', gratuityTool], ['/tools/abc-analysis-reorder-level', abcTool], ['/tools/msme-interest-calculator', msmeIntTool],
  ['/tools/isd-credit-distribution', isdTool], ['/tools/blocked-itc-reverse-charge-check', itcCheckTool], ['/tools/gstr-9c-reconciliation', gstr9cTool],
  ['/tools/e-invoice-reconciliation', einvTool], ['/tools/intercompany-reconciliation', icTool], ['/tools/consolidated-financial-statements', consolTool],
  ['/tools/ind-as-116-lease-calculator', leaseTool], ['/tools/expected-credit-loss-provision-matrix', eclTool], ['/tools/forex-revaluation', fxTool],
  ['/tools/budget-vs-actual', budgetTool], ['/tools/expense-claim-audit', expenseTool], ['/enterprise', enterprisePage],
  ['/tools/tds-on-payments-checker', tdsPayTool], ['/tools/salary-tds-calculator', salaryTdsTool], ['/tools/advance-tax-calculator', advTaxTool], ['/tools/deferred-tax-calculator', defTaxTool],
  ['/tools/compliance-calendar', calendarTool], ['/tools/three-way-match', threeWayTool], ['/tools/journal-entry-testing', jetTool], ['/tools/vendor-master-audit', vendorTool],
  ['/tools/payroll-variance', payVarTool], ['/tools/deferred-revenue-prepaid-schedule', deferralTool], ['/tools/stock-count-reconciliation', stockCountTool],
]);
for (const g of GUIDES) PAGES.set(`/guides/${g.slug}`, () => guidePage(g));
for (const s of ['security', 'privacy', 'terms', 'contact']) PAGES.set(`/${s}`, () => simplePage(s));
const pageCache = new Map();

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  let path = url.pathname;
  if (path.length > 1 && path.endsWith('/')) { res.writeHead(301, { location: path.slice(0, -1) + url.search }); return res.end(); }
  const method = req.method;

  // ---- API
  if (path === '/api/health') return json(res, 200, { ok: true, uptime_s: Math.round((now() - STARTED) / 1000) });

  if (path === '/api/e' && method === 'POST') {
    if (limited(`e:${ipOf(req)}`, 120, 60000)) return json(res, 429, { ok: false });
    if (BOT.test(req.headers['user-agent'] || '')) return json(res, 200, { ok: true });
    const b = JSON.parse(await readBody(req, 8192) || '{}');
    const type = String(b.type || '').slice(0, 40);
    if (!/^[a-z0-9_]+$/.test(type)) return json(res, 400, { ok: false });
    logEvent(req, type, { path: String(b.path || '').slice(0, 200), ref: String(b.ref || '').slice(0, 300) || null, sid: String(b.sid || '').slice(0, 40) || null, meta: b.meta && typeof b.meta === 'object' ? b.meta : null, utm: b.utm || {} });
    return json(res, 200, { ok: true });
  }

  if (path === '/api/config') {
    return json(res, 200, { currency: SITE.currency, prices: SITE.prices, checkout: Object.fromEntries(Object.entries(SITE.checkout).map(([k, v]) => [k, !!v])) });
  }

  if (path === '/api/checkout' && method === 'GET') {
    const plan = url.searchParams.get('plan');
    const target = SITE.checkout[plan];
    if (!target) return json(res, 404, { ok: false });
    logEvent(req, 'checkout_redirect', { meta: { plan } });
    res.writeHead(302, { location: target, ...SEC_HEADERS }); return res.end();
  }

  if (path === '/api/trial' && method === 'POST') {
    if (limited(`t:${ipOf(req)}`, 4, 86400000)) return json(res, 429, { ok: false, error: 'Too many trials from this network today. Please contact us.' });
    const b = JSON.parse(await readBody(req) || '{}');
    const email = String(b.email || '').trim().toLowerCase();
    if (!isEmail(email)) return json(res, 400, { ok: false, error: 'Please enter a valid email address.' });
    const existing = q(`SELECT key, expires_at FROM licenses WHERE email = ? AND source = 'trial'`).get(email);
    if (existing) {
      if (existing.expires_at > now()) { const a = await activate(existing.key); return json(res, 200, { ...a, key: existing.key, resumed: true }); }
      return json(res, 400, { ok: false, error: 'This email has already used its free trial. Upgrade to keep Pro, or contact us if you need more time.' });
    }
    q(`INSERT INTO leads (ts, email, source, consent) VALUES (?,?,?,?) ON CONFLICT(email) DO UPDATE SET consent = MAX(consent, excluded.consent)`).run(now(), email, 'trial', b.consent ? 1 : 0);
    const key = createLicense({ plan: 'pro', email, days: 7, source: 'trial' });
    logEvent(req, 'trial_started', { sid: b.sid || null });
    const a = await activate(key);
    return json(res, 200, { ...a, key });
  }

  if (path === '/api/buy-intent' && method === 'POST') {
    if (limited(`b:${ipOf(req)}`, 10, 3600000)) return json(res, 429, { ok: false });
    const b = JSON.parse(await readBody(req) || '{}');
    const email = String(b.email || '').trim().toLowerCase();
    if (!isEmail(email)) return json(res, 400, { ok: false, error: 'Please enter a valid email address.' });
    const plan = ['proMonthly', 'proAnnual', 'teamMonthly'].includes(b.plan) ? b.plan : 'proMonthly';
    q(`INSERT INTO leads (ts, email, source, consent, meta) VALUES (?,?,?,1,?) ON CONFLICT(email) DO UPDATE SET source = excluded.source, meta = excluded.meta`).run(now(), email, `buy_intent:${plan}`, JSON.stringify({ plan }));
    logEvent(req, 'buy_intent', { meta: { plan } });
    // Give buyers immediate access while checkout is being set up: 14-day Pro key.
    const existing = q(`SELECT key FROM licenses WHERE email = ? AND source = 'manual' AND note = 'buy-intent'`).get(email);
    const key = existing ? existing.key : createLicense({ plan: plan.startsWith('team') ? 'team' : 'pro', email, days: 14, source: 'manual', note: 'buy-intent' });
    const a = await activate(key);
    return json(res, 200, { ...a, key });
  }

  if (path === '/api/license/activate' && method === 'POST') {
    if (limited(`l:${ipOf(req)}`, 20, 3600000)) return json(res, 429, { ok: false, error: 'Too many attempts. Try again later.' });
    const b = JSON.parse(await readBody(req) || '{}');
    const r = await activate(b.key);
    if (r.ok) logEvent(req, r.trial ? 'trial_reactivated' : 'license_activated', { meta: { plan: r.plan } });
    return json(res, r.ok ? 200 : 400, r);
  }

  if (path === '/api/contact' && method === 'POST') {
    if (limited(`c:${ipOf(req)}`, 5, 3600000)) return json(res, 429, { ok: false, error: 'Too many messages. Please try later.' });
    const b = JSON.parse(await readBody(req) || '{}');
    const email = String(b.email || '').trim().toLowerCase();
    if (!isEmail(email) || !b.message || String(b.message).length < 5) return json(res, 400, { ok: false, error: 'Please add your email and a message.' });
    if (b.website) return json(res, 200, { ok: true }); // honeypot
    q('INSERT INTO contacts (ts, email, name, company, message) VALUES (?,?,?,?,?)').run(now(), email, String(b.name || '').slice(0, 200), String(b.company || '').slice(0, 200), String(b.message).slice(0, 4000));
    logEvent(req, 'contact_sent');
    return json(res, 200, { ok: true });
  }

  const wh = path.match(/^\/api\/webhooks\/(dodo|lemonsqueezy|gumroad)$/);
  if (wh && method === 'POST') {
    const raw = await readBody(req, 512 * 1024);
    if (!verifyWebhook(wh[1], req.headers, raw, url)) return json(res, 401, { ok: false });
    const r = recordWebhook(wh[1], raw);
    return json(res, 200, { ok: true, ...r });
  }

  // ---- Admin
  if (path === '/admin' || path.startsWith('/api/admin/')) {
    if (!authed(req, url)) { res.writeHead(401, { 'www-authenticate': 'Basic realm="2Bmatch admin"', ...SEC_HEADERS }); return res.end('Unauthorized'); }
    if (path === '/admin') return send(res, 200, adminPage(), 'text/html; charset=utf-8', { 'cache-control': 'no-store' });
    if (path === '/api/admin/metrics') return json(res, 200, metrics(+(url.searchParams.get('days') || 30)));
    if (path === '/api/admin/license' && method === 'POST') {
      const b = JSON.parse(await readBody(req) || '{}');
      const key = createLicense({ plan: b.plan || 'pro', email: b.email || null, days: b.days || null, source: 'manual', note: b.note || null });
      return json(res, 200, { ok: true, key });
    }
    if (path === '/api/admin/contact-handled' && method === 'POST') {
      const b = JSON.parse(await readBody(req) || '{}');
      q('UPDATE contacts SET handled = 1 WHERE id = ?').run(+b.id);
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { ok: false });
  }

  if (method !== 'GET' && method !== 'HEAD') return json(res, 405, { ok: false });

  // ---- SEO files
  if (path === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${SITE.url}/sitemap.xml\n`, 'text/plain; charset=utf-8');
  if (path === '/sitemap.xml') return send(res, 200, sitemap(), 'application/xml; charset=utf-8');
  if (INDEXNOW_KEY && path === `/${INDEXNOW_KEY}.txt`) return send(res, 200, INDEXNOW_KEY, 'text/plain; charset=utf-8');

  // ---- Pages
  const render = PAGES.get(path);
  if (render) {
    if (!BOT.test(req.headers['user-agent'] || '')) {
      logEvent(req, 'pageview', { path, ref: req.headers.referer && !req.headers.referer.includes(req.headers.host || '###') ? req.headers.referer.slice(0, 300) : null,
        utm: { source: url.searchParams.get('utm_source'), medium: url.searchParams.get('utm_medium'), campaign: url.searchParams.get('utm_campaign') } });
    }
    let page = pageCache.get(path);
    if (!page) { page = render(); pageCache.set(path, page); }
    return html(res, page);
  }

  if (await serveStatic(res, path, url)) return;
  return html(res, notFound(), 404);
}

createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error(new Date().toISOString(), req.method, req.url, e.stack || e);
    if (!res.headersSent) json(res, e.status || 500, { ok: false, error: e.status === 413 ? 'Request too large' : 'Server error' });
  });
}).listen(PORT, () => {
  console.log(`2Bmatch listening on :${PORT}`);
  if (!ADMIN_TOKEN) console.log('admin dashboard disabled: set ADMIN_TOKEN in the service variables to enable /admin');
  // Aggregate counts for the daily ops run, written to the (private) service log. No emails, no file data.
  const logOps = () => { try { console.log('ops_metrics', JSON.stringify(opsSummary())); } catch (e) { console.error('ops_metrics failed', e.message); } };
  setTimeout(logOps, 60000);
  setInterval(logOps, 6 * 3600000).unref();
  // Ping IndexNow once the new deployment is serving, only if pages changed.
  setTimeout(async () => {
    try {
      const src = await Promise.all(['src/content.mjs', 'src/pages.mjs'].map((f) => readFile(join(process.cwd(), f))));
      const version = createHash('sha256').update(Buffer.concat(src)).digest('hex');
      console.log('indexnow', JSON.stringify(await submitIfChanged(sitemap(), version)));
    } catch (e) { console.error('indexnow failed', e.message); }
  }, 45000);
});
