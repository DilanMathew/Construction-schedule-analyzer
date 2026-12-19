// Operator dashboard + metrics API. Real numbers only: everything is computed from stored events,
// licences and payment webhooks. Revenue = money events received from the payment provider.
import { q, now } from './db.mjs';
import { esc, SITE } from './layout.mjs';

const DAY = 86400000;
const FX = { USD: 1, EUR: 1.08, GBP: 1.27, INR: 1 / +(process.env.USD_INR || 85), AED: 0.272, SAR: 0.267 };

export function metrics(days = 30) {
  // METRICS_SINCE (ISO time) excludes launch-day test traffic from every figure.
  const since = Math.max(now() - days * DAY, Date.parse(process.env.METRICS_SINCE || '') || 0);
  const count = (type) => q('SELECT COUNT(*) n FROM events WHERE type = ? AND ts >= ?').get(type, since).n;
  const uniq = (type) => q('SELECT COUNT(DISTINCT vid) n FROM events WHERE type = ? AND ts >= ?').get(type, since).n;
  const daily = q(`SELECT date(ts/1000,'unixepoch') d,
      COUNT(DISTINCT CASE WHEN type='pageview' THEN vid END) visitors,
      SUM(type='pageview') pageviews, SUM(type='recon_run') analyses, SUM(type='export') compares,
      SUM(type='trial_started') trials, SUM(type IN ('checkout_click','checkout_redirect','buy_intent')) checkout
    FROM events WHERE ts >= ? GROUP BY d ORDER BY d`).all(since);
  const topPages = q(`SELECT path, COUNT(*) n, COUNT(DISTINCT vid) u FROM events WHERE type='pageview' AND ts >= ? GROUP BY path ORDER BY n DESC LIMIT 25`).all(since);
  const refs = q(`SELECT COALESCE(utm_source, substr(ref, 1, 80)) src, COUNT(DISTINCT vid) u FROM events WHERE type='pageview' AND ts >= ? AND (ref IS NOT NULL OR utm_source IS NOT NULL) GROUP BY src ORDER BY u DESC LIMIT 20`).all(since);
  const pay = q(`SELECT provider, event, amount_cents, currency, email, ts FROM payments WHERE ts >= ? ORDER BY ts DESC`).all(since);
  let revenueUsd = 0;
  for (const p of pay) if (p.amount_cents) revenueUsd += (p.amount_cents / 100) * (FX[(p.currency || 'USD').toUpperCase()] ?? 1);
  const lic = q(`SELECT source, plan, COUNT(*) n, SUM(CASE WHEN revoked=0 AND (expires_at IS NULL OR expires_at > ?) THEN 1 ELSE 0 END) active FROM licenses GROUP BY source, plan`).all(now());
  const paidActive = lic.filter((l) => !['trial', 'manual'].includes(l.source)).reduce((s, l) => s + l.active, 0);
  const visitors = uniq('pageview');
  const analysers = q(`SELECT COUNT(DISTINCT vid) n FROM events WHERE type = 'recon_run' AND ts >= ?`).get(since).n;
  return {
    window_days: days, generated_at: new Date().toISOString(),
    traffic: { visitors, pageviews: count('pageview'), top_pages: topPages, referrers: refs },
    product: {
      recon_runs: count('recon_run'), sample_runs: count('sample_run'), files_loaded: count('file_loaded'), followup_copies: count('followup_copy'),
      exports: count('export'), upgrade_modal: count('upgrade_open'), analysers, file_errors: count('file_error'), mapping_edits: count('mapping_edit'),
    },
    funnel: {
      visitors, analysers, upgrade_views: uniq('upgrade_open'), trials: count('trial_started'), buy_intents: count('buy_intent'),
      checkout_clicks: count('checkout_click') + count('checkout_redirect'), activations: count('license_activated'),
      visitor_to_analyser_pct: visitors ? +(100 * analysers / visitors).toFixed(1) : 0,
    },
    revenue: { collected_usd_window: +revenueUsd.toFixed(2), collected_inr_window: Math.round(revenueUsd * +(process.env.USD_INR || 85)), payment_events: pay.length, paid_licences_active: paidActive, recent_payments: pay.slice(0, 20).map((p) => ({ ...p, email: p.email ? p.email.replace(/(.{2}).*(@.*)/, '$1…$2') : null })) },
    licences: lic,
    leads: q(`SELECT email, source, consent, datetime(ts/1000,'unixepoch') at FROM leads ORDER BY ts DESC LIMIT 50`).all(),
    contacts: q(`SELECT id, datetime(ts/1000,'unixepoch') at, email, name, company, message, handled FROM contacts ORDER BY ts DESC LIMIT 30`).all(),
    daily,
    config: { license_provider: process.env.LICENSE_PROVIDER || 'none', checkout_configured: Object.fromEntries(Object.entries(SITE.checkout).map(([k, v]) => [k, !!v])), public_url: SITE.url, indexnow_last: (() => { const r = q('SELECT v, ts FROM kv WHERE k = ?').get('indexnow_last'); return r ? { ...JSON.parse(r.v), at: new Date(r.ts).toISOString() } : null; })() },
  };
}

/** Aggregate counts only (no emails, no messages), for the daily ops log line. */
export function opsSummary() {
  const win = (days) => {
    const m = metrics(days);
    const since = Math.max(now() - days * DAY, Date.parse(process.env.METRICS_SINCE || '') || 0);
    const c = (type, like = '%') => q('SELECT COUNT(*) n FROM events WHERE type = ? AND ts >= ? AND COALESCE(meta, \'\') LIKE ?').get(type, since, like).n;
    const modules = { sales_runs: c('recon_run', '%"mode":"sales"%'), hsn_builds: c('hsn_build'), gstin_checks: c('gstin_check'), calc_uses: c('calc_use'),
      payables_runs: c('payables_run'), returns_runs: c('returns_run'), series_runs: c('series_run'), scorecard_runs: c('scorecard_run'),
      invoices_saved: c('invoice_saved'), bankrec_runs: c('bankrec_run'), ledgerrec_runs: c('ledgerrec_run'), receivables_runs: c('receivables_run'), tally_runs: c('tally_run'),
      payroll_runs: c('payroll_run'), stock_runs: c('stock_run'), practice_runs: c('practice_run'),
      gstr9_runs: c('gstr9_run'), tds_runs: c('tds_run'), fa_runs: c('fa_run'), finstat_runs: c('finstat_run'), cashflow_runs: c('cashflow_run'), emi_runs: c('emi_run'),
      audit_runs: c('audit_run'), payslip_runs: c('payslip_run'), gratuity_runs: c('gratuity_run'), bonus_runs: c('bonus_run'), abc_runs: c('abc_run'), msmeint_runs: c('msmeint_run'),
      isd_runs: c('isd_run'), itc_runs: c('itc_run'), gstr9c_runs: c('gstr9c_run'), einv_runs: c('einv_run'), ic_runs: c('ic_run'), consol_runs: c('consol_run'),
      lease_runs: c('lease_run'), ecl_runs: c('ecl_run'), fx_runs: c('fx_run'), budget_runs: c('budget_run'), expense_runs: c('expense_run'),
      tdspay_runs: c('tdspay_run'), salarytds_runs: c('salarytds_run'), advtax_runs: c('advtax_run'), deftax_runs: c('deftax_run'), calendar_runs: c('calendar_run'),
      threeway_runs: c('threeway_run'), jet_runs: c('jet_run'), vendor_runs: c('vendor_run'), payvar_runs: c('payvar_run'), deferral_runs: c('deferral_run'), stockcount_runs: c('stockcount_run') };
    return { visitors: m.traffic.visitors, pageviews: m.traffic.pageviews, recon_runs: m.product.recon_runs, sample_runs: m.product.sample_runs, reconcilers: m.product.analysers,
      file_errors: m.product.file_errors, exports: m.product.exports, followups: m.product.followup_copies, upgrade_views: m.funnel.upgrade_views, trials: m.funnel.trials,
      buy_intents: m.funnel.buy_intents, checkout_clicks: m.funnel.checkout_clicks, activations: m.funnel.activations, payment_events: m.revenue.payment_events,
      collected_inr: m.revenue.collected_inr_window, top_referrers: m.traffic.referrers.slice(0, 5).map((r) => `${r.src}:${r.u}`), modules };
  };
  const m30 = metrics(30);
  return { at: new Date().toISOString(), d1: win(1), d7: win(7), d30: win(30), paid_licences_active: m30.revenue.paid_licences_active,
    leads_total: q('SELECT COUNT(*) n FROM leads').get().n, contacts_unhandled: q('SELECT COUNT(*) n FROM contacts WHERE handled = 0').get().n,
    license_provider: m30.config.license_provider, checkout_configured: m30.config.checkout_configured, indexnow_last: m30.config.indexnow_last };
}

export function adminPage() {
  const m = metrics(30);
  const k = (l, v, sub = '') => `<div class="kpi"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="small muted">${sub}</div>` : ''}</div>`;
  const tbl = (rows, cols) => rows.length ? `<div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">None yet.</p>';
  const maxV = Math.max(1, ...m.daily.map((d) => d.visitors));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>2Bmatch: operator dashboard</title><link rel="stylesheet" href="/styles.css?v=7"></head><body><main class="wrap-wide">
<h1>Operator dashboard <span class="small muted">last 30 days · ${esc(m.generated_at)}</span></h1>
<div class="notice">All figures are measured, not projected. Revenue counts only payments reported by the payment provider’s webhooks (provider: <b>${esc(m.config.license_provider)}</b>; checkout links configured: ${Object.entries(m.config.checkout_configured).map(([a, b]) => `${a} ${b ? '✅' : '❌'}`).join(' · ')}).</div>
<h2>Revenue</h2><div class="grid4">${k('Collected (30d)', `$${m.revenue.collected_usd_window}`, `≈ ₹${m.revenue.collected_inr_window.toLocaleString('en-IN')}`)}${k('Paid licences active', m.revenue.paid_licences_active)}${k('Payment events', m.revenue.payment_events)}${k('Target', '₹1,00,000/mo', `${Math.round(100 * m.revenue.collected_inr_window / 100000)}% of target`)}</div>
<h2>Funnel</h2><div class="grid4">${k('Visitors', m.funnel.visitors)}${k('Ran a reconciliation', m.funnel.analysers, `${m.funnel.visitor_to_analyser_pct}% of visitors`)}${k('Saw upgrade', m.funnel.upgrade_views)}${k('Trials started', m.funnel.trials)}${k('Buy intents', m.funnel.buy_intents)}${k('Checkout clicks', m.funnel.checkout_clicks)}${k('Licence activations', m.funnel.activations)}${k('File errors', m.product.file_errors)}</div>
<h2>Usage</h2><div class="grid4">${k('Reconciliations', m.product.recon_runs, `${m.product.sample_runs} on sample`)}${k('Files loaded', m.product.files_loaded, `${m.product.mapping_edits} column edits`)}${k('Follow-ups copied', m.product.followup_copies)}${k('Excel exports', m.product.exports)}</div>
<h2>Daily</h2>${m.daily.length ? m.daily.map((d) => `<div class="bar"><span style="width:90px">${d.d}</span><span class="b" style="width:${Math.round(300 * d.visitors / maxV)}px"></span><span>${d.visitors} visitors · ${d.analyses} reconciliations · ${d.compares} exports · ${d.trials} trials · ${d.checkout} checkout</span></div>`).join('') : '<p class="muted">No traffic yet.</p>'}
<div class="grid2"><div><h2>Top pages</h2>${tbl(m.traffic.top_pages, ['path', 'n', 'u'])}</div><div><h2>Referrers</h2>${tbl(m.traffic.referrers, ['src', 'u'])}</div></div>
<h2>Licences</h2>${tbl(m.licences, ['source', 'plan', 'n', 'active'])}
<h2>Recent payments</h2>${tbl(m.revenue.recent_payments, ['provider', 'event', 'amount_cents', 'currency', 'email'])}
<h2>Leads</h2>${tbl(m.leads, ['at', 'email', 'source', 'consent'])}
<h2>Contact messages</h2>${tbl(m.contacts, ['at', 'email', 'name', 'company', 'message', 'handled'])}
<p class="small muted">JSON: <code>GET /api/admin/metrics?days=30</code> with <code>Authorization: Bearer &lt;ADMIN_TOKEN&gt;</code>.</p>
</main></body></html>`;
}
