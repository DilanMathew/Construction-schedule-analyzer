export const SITE = {
  name: '2Bmatch',
  url: (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, ''),
  tagline: 'GSTR-2B vs purchase register reconciliation in your browser',
  operator: process.env.OPERATOR_NAME || '2Bmatch',
  currency: process.env.PRICE_CURRENCY || 'INR',
  prices: {
    proMonthly: +(process.env.PRICE_PRO_MONTHLY || 499),
    proAnnual: +(process.env.PRICE_PRO_ANNUAL || 3999),
    teamMonthly: +(process.env.PRICE_TEAM_MONTHLY || 1499),
  },
  checkout: {
    proMonthly: process.env.CHECKOUT_PRO_MONTHLY || '',
    proAnnual: process.env.CHECKOUT_PRO_ANNUAL || '',
    teamMonthly: process.env.CHECKOUT_TEAM_MONTHLY || '',
  },
};

export const money = (n) => (SITE.currency === 'INR' ? `₹${Number(n).toLocaleString('en-IN')}` : `$${n}`);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const NAV = [
  ['/app', 'Purchases'],
  ['/sales', 'Sales'],
  ['/tools', 'Apps'],
  ['/integrations', 'Integrations'],
  ['/enterprise', 'Enterprise'],
  ['/guides', 'Guides'],
  ['/pricing', 'Pricing'],
];

export function layout({ title, description, path = '/', body, jsonld = null, noindex = false, wide = false, scripts = [] }) {
  const canonical = SITE.url + path;
  const fullTitle = path === '/' ? title : `${title} | ${SITE.name}`;
  return `<!doctype html>
<html lang="en-IN">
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
<link rel="stylesheet" href="/styles.css?v=12">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/"><svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#4338ca"/><path d="M8 16.5l5 5L24 10" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg><span>2B<b>match</b></span></a>
    <nav class="nav">${NAV.map(([h, l]) => `<a href="${h}"${path === h ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
    <a class="btn btn-sm" href="/app">Reconcile free</a>
  </div>
</header>
<main class="${wide ? 'wrap-wide' : 'wrap'}">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div><div class="brand-footer">2Bmatch</div><p class="muted">GST, accounting and group reporting apps for Indian businesses and CA practices: GSTR-2B and GSTR-1 reconciliation, GST invoices, bank reconciliation, Excel to Tally, GSTR-9 and 9C, ISD, TDS vs 26AS, financial statements, consolidation, Ind AS, payroll and more. Your data is processed in your browser and is never uploaded.</p></div>
    <div><h4>Suite</h4><a href="/app">Purchases vs GSTR-2B</a><a href="/sales">Sales vs GSTR-1</a><a href="/tools/hsn-summary">HSN summary</a><a href="/tools/gst-invoice-generator">GST invoice maker</a><a href="/tools/bank-reconciliation">Bank reconciliation</a><a href="/tools/excel-to-tally">Excel to Tally</a><a href="/tools/payroll-pf-esi-calculator">Payroll</a><a href="/tools/gstr-9-annual-return-worksheet">GSTR-9 worksheet</a><a href="/tools/tds-26as-reconciliation">TDS vs 26AS</a><a href="/tools/compliance-calendar">Compliance calendar</a><a href="/tools/isd-credit-distribution">ISD distribution</a><a href="/tools/consolidated-financial-statements">Consolidation</a><a href="/tools/journal-entry-testing">Journal entry testing</a><a href="/tools">All apps</a><a href="/enterprise">Enterprise</a><a href="/integrations">Integrations</a><a href="/pricing">Pricing</a><a href="/security">Security &amp; privacy</a></div>
    <div><h4>Learn</h4><a href="/gstr-2b-reconciliation">GSTR-2B reconciliation guide</a><a href="/guides">All guides</a><a href="/guides/gstr-2a-vs-gstr-2b">GSTR-2A vs 2B</a><a href="/guides/ims-invoice-management-system">IMS explained</a></div>
    <div><h4>Company</h4><a href="/contact">Contact</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></div>
  </div>
  <div class="wrap fine">© ${new Date().getUTCFullYear()} ${esc(SITE.operator)}. 2Bmatch is an independent tool and is not affiliated with GSTN, CBIC or the Government of India. Results are an aid to reconciliation, not tax advice.</div>
</footer>
<script type="module" src="/track.js?v=2"></script>
${scripts.map((s) => `<script type="module" src="${s}"></script>`).join('\n')}
</body>
</html>`;
}
