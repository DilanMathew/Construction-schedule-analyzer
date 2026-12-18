// First-party, cookie-free analytics. Sends event names and counts only — never file contents.
const LS = window.localStorage;
let sid = sessionStorage.getItem('bm_sid');
if (!sid) { sid = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('bm_sid', sid); }
const params = new URLSearchParams(location.search);
const utm = { source: params.get('utm_source'), medium: params.get('utm_medium'), campaign: params.get('utm_campaign') };
if (utm.source && !LS.getItem('bm_utm')) LS.setItem('bm_utm', JSON.stringify(utm));
export function track(type, meta) {
  try {
    const body = JSON.stringify({ type, meta: meta || null, sid, path: location.pathname, ref: document.referrer || '', utm: JSON.parse(LS.getItem('bm_utm') || '{}') });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/e', new Blob([body], { type: 'application/json' }));
    else fetch('/api/e', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true });
  } catch { /* ignore */ }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-ev]');
  if (el) track(el.dataset.ev);
});
