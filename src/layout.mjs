export const SITE = {
  name: 'XERcheck',
  url: (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, ''),
  tagline: 'Free DCMA 14-point check for Primavera P6 schedules',
  operator: process.env.OPERATOR_NAME || 'XERcheck',
  prices: {
    proMonthly: +(process.env.PRICE_PRO_MONTHLY || 29),
    proAnnual: +(process.env.PRICE_PRO_ANNUAL || 249),
    teamMonthly: +(process.env.PRICE_TEAM_MONTHLY || 99),
  },
  checkout: {
    proMonthly: process.env.CHECKOUT_PRO_MONTHLY || '',
    proAnnual: process.env.CHECKOUT_PRO_ANNUAL || '',
    teamMonthly: process.env.CHECKOUT_TEAM_MONTHLY || '',
  },
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const NAV = [
  ['/app', 'Check a schedule'],
  ['/app#compare', 'Compare updates'],
  ['/dcma-14-point-assessment', 'DCMA guide'],
  ['/guides', 'Guides'],
  ['/pricing', 'Pricing'],
];

export function layout({ title, description, path = '/', body, jsonld = null, noindex = false, wide = false, scripts = [] }) {
  const canonical = SITE.url + path;
  const fullTitle = path === '/' ? title : `${title} | ${SITE.name}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${SITE.url}/og.png">
<meta name="twitter:card" content="summary_large_image">
${process.env.GOOGLE_SITE_VERIFICATION ? `<meta name="google-site-verification" content="${esc(process.env.GOOGLE_SITE_VERIFICATION)}">` : ''}${process.env.BING_SITE_VERIFICATION ? `<meta name="msvalidate.01" content="${esc(process.env.BING_SITE_VERIFICATION)}">` : ''}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/styles.css?v=6">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/"><svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#0f766e"/><path d="M8 16.5l5 5L24 10" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span>XER<b>check</b></span></a>
    <nav class="nav">${NAV.map(([h, l]) => `<a href="${h}"${path === h ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
    <a class="btn btn-sm" href="/app">Free check</a>
  </div>
</header>
<main class="${wide ? 'wrap-wide' : 'wrap'}">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div><div class="brand-footer">XERcheck</div><p class="muted">Schedule quality checks, update comparisons and narrative drafts for Primavera P6 XER files. Your files are processed in your browser and are never uploaded.</p></div>
    <div><h4>Product</h4><a href="/app">Health check</a><a href="/app#compare">Compare updates</a><a href="/app#activities">XER viewer</a><a href="/pricing">Pricing</a><a href="/security">Security &amp; privacy</a></div>
    <div><h4>Learn</h4><a href="/dcma-14-point-assessment">DCMA 14-point guide</a><a href="/guides">All guides</a><a href="/tools/cpli-calculator">CPLI calculator</a><a href="/tools/bei-calculator">BEI calculator</a></div>
    <div><h4>Company</h4><a href="/contact">Contact</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></div>
  </div>
  <div class="wrap fine">© ${new Date().getUTCFullYear()} ${esc(SITE.operator)}. Primavera and P6 are trademarks of Oracle. XERcheck is independent and not affiliated with Oracle or the DCMA.</div>
</footer>
<script type="module" src="/track.js?v=2"></script>
${scripts.map((s) => `<script type="module" src="${s}"></script>`).join('\n')}
</body>
</html>`;
}
