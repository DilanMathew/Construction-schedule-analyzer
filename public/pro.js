// Licence state, upgrade modal, trials and checkout — shared by /app and /pricing.
import { track } from '/track.js';

const KEY = 'bm_lic';
let config = { currency: 'INR', prices: { proMonthly: 499, proAnnual: 3999, teamMonthly: 1499 }, checkout: {} };
const money = (n) => (config.currency === 'INR' ? `₹${Number(n).toLocaleString('en-IN')}` : `$${n}`);
const listeners = new Set();
export const onLicenseChange = (fn) => listeners.add(fn);

export function license() {
  try { const l = JSON.parse(localStorage.getItem(KEY) || 'null'); return l && l.exp > Date.now() ? l : null; } catch { return null; }
}
export const isPro = () => !!license();
function save(r, key) {
  const exp = r.token ? JSON.parse(atob(r.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).exp : Date.now() + 3 * 864e5;
  localStorage.setItem(KEY, JSON.stringify({ key, plan: r.plan, trial: !!r.trial, exp, expiresAt: r.expiresAt || null }));
  listeners.forEach((fn) => fn(license()));
}
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({ ok: false, error: 'Unexpected server response.' }));
}
export async function activateKey(key) {
  const r = await post('/api/license/activate', { key });
  if (r.ok) save(r, key);
  return r;
}
// Re-validate a stored key a day before its token expires (keeps cancelled subscriptions honest).
(async () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && raw.key && raw.exp - Date.now() < 864e5) {
      const r = await post('/api/license/activate', { key: raw.key });
      if (r.ok) save(r, raw.key); else { localStorage.removeItem(KEY); listeners.forEach((fn) => fn(null)); }
    }
  } catch { /* offline */ }
})();
fetch('/api/config').then((r) => r.json()).then((c) => { config = c; }).catch(() => {});

export function planBadge() {
  const l = license();
  if (!l) return '<button class="btn btn-sm" data-upgrade="badge">Upgrade to Pro</button>';
  const days = l.expiresAt ? Math.max(0, Math.ceil((l.expiresAt - Date.now()) / 864e5)) : null;
  return `<span class="pill pass">${l.plan === 'team' ? 'Practice' : 'Pro'}${l.trial ? ' trial' : ''}${days != null && l.trial ? ` · ${days} day${days === 1 ? '' : 's'} left` : ''}</span>`;
}

// ---------------------------------------------------------------- modal
const modalHtml = () => `
<div class="modal" id="upgrade" role="dialog" aria-modal="true" aria-labelledby="upTitle"><div class="card">
  <button class="close" data-close aria-label="Close">×</button>
  <h2 id="upTitle" style="margin-top:0">Unlock 2Bmatch Pro</h2>
  <p class="muted" id="upReason">Full lists, the Excel report, supplier-wise ITC at risk and supplier follow-up messages.</p>
  <div class="grid3" id="upPlans"></div>
  <div id="buyBox"></div>
  <div class="grid2" style="margin-top:14px">
    <div class="card"><h3 style="margin-top:0">Try Pro free for 7 days</h3><p class="small muted">No card needed. Your key appears instantly and is saved in this browser.</p>
      <form id="trialForm"><label for="trialEmail">Work email</label><input type="email" id="trialEmail" required placeholder="you@firm.in" autocomplete="email">
      <label class="small" style="font-weight:400"><input type="checkbox" id="trialConsent"> Email me occasional product updates</label>
      <button class="btn" style="margin-top:8px">Start free trial</button></form><div id="trialMsg"></div></div>
    <div class="card"><h3 style="margin-top:0">Have a licence key?</h3><form id="keyForm"><label for="licKey">Licence key</label><input type="text" id="licKey" placeholder="BM-XXXXXX-…" autocomplete="off"><button class="btn btn-ghost" style="margin-top:8px">Activate</button></form><div id="keyMsg"></div></div>
  </div>
</div></div>`;

function ensureModal() {
  let m = document.getElementById('upgrade');
  if (m) return m;
  document.body.insertAdjacentHTML('beforeend', modalHtml());
  m = document.getElementById('upgrade');
  m.addEventListener('click', (e) => { if (e.target === m || e.target.hasAttribute('data-close')) m.classList.remove('open'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') m.classList.remove('open'); });
  m.querySelector('#trialForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = m.querySelector('#trialMsg');
    out.innerHTML = '<p class="muted">Starting trial…</p>';
    const r = await post('/api/trial', { email: m.querySelector('#trialEmail').value, consent: m.querySelector('#trialConsent').checked, sid: sessionStorage.getItem('bm_sid') });
    if (r.ok) { save(r, r.key); out.innerHTML = `<div class="notice">Pro trial active. Your key: <code>${r.key}</code>. Keep it to use Pro on another browser.</div>`; setTimeout(() => m.classList.remove('open'), 2200); }
    else out.innerHTML = `<div class="err">${r.error || 'Could not start the trial.'}</div>`;
  });
  m.querySelector('#keyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = m.querySelector('#keyMsg');
    out.innerHTML = '<p class="muted">Checking…</p>';
    const r = await activateKey(m.querySelector('#licKey').value);
    out.innerHTML = r.ok ? '<div class="notice">Licence activated. Thank you!</div>' : `<div class="err">${r.error || 'Invalid key.'}</div>`;
    if (r.ok) setTimeout(() => m.classList.remove('open'), 1200);
  });
  return m;
}

export function planCards(compact = false) {
  const p = config.prices;
  const card = (key, name, price, per, note, featured) => `<div class="card plan${featured ? ' featured' : ''}"><strong>${name}</strong><div class="price" style="font-size:1.5rem">${money(price)}<small>${per}</small></div><div class="small muted">${note}</div><button class="btn btn-sm" data-buy="${key}">Choose</button></div>`;
  return card('proMonthly', 'Pro monthly', p.proMonthly, '/mo', 'Cancel any time', true)
    + card('proAnnual', 'Pro annual', p.proAnnual, '/yr', `Save ${Math.round(100 - (100 * p.proAnnual) / (p.proMonthly * 12))}%`, false)
    + card('teamMonthly', 'Practice (5 users)', p.teamMonthly, '/mo', 'For CA firms · invoice available', false);
}

export function openUpgrade(reason) {
  const m = ensureModal();
  m.querySelector('#upReason').textContent = reason || 'Full lists, the Excel report, supplier-wise ITC at risk and supplier follow-up messages.';
  m.querySelector('#upPlans').innerHTML = planCards();
  m.querySelector('#buyBox').innerHTML = '';
  m.classList.add('open');
  track('upgrade_open', { reason: (reason || '').slice(0, 60) });
}

export function startBuy(plan, box) {
  track('checkout_click', { plan });
  if (config.checkout && config.checkout[plan]) { location.href = `/api/checkout?plan=${encodeURIComponent(plan)}`; return; }
  // Checkout not configured yet: capture purchase intent and give immediate access.
  box.innerHTML = `<div class="card" style="margin-top:14px;border-color:#c7d2fe"><h3 style="margin-top:0">Get ${plan === 'teamMonthly' ? 'Practice' : 'Pro'}</h3>
    <p class="small">Online checkout is being set up. Leave your work email and <b>you get full Pro access for 14 days right now</b>. We'll contact you with payment options (UPI, card, or bank transfer with a GST invoice for firms).</p>
    <form id="intentForm" class="toolbar"><input type="email" id="intentEmail" required placeholder="you@firm.in" style="max-width:320px" autocomplete="email"><button class="btn">Get access</button></form><div id="intentMsg"></div></div>`;
  box.querySelector('#intentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await post('/api/buy-intent', { email: box.querySelector('#intentEmail').value, plan });
    box.querySelector('#intentMsg').innerHTML = r.ok ? `<div class="notice">Done. Pro is active in this browser. Your key: <code>${r.key}</code>.</div>` : `<div class="err">${r.error || 'Something went wrong.'}</div>`;
    if (r.ok) save(r, r.key);
  });
}

document.addEventListener('click', (e) => {
  const up = e.target.closest('[data-upgrade]');
  if (up) { e.preventDefault(); openUpgrade(up.dataset.reason); return; }
  const buy = e.target.closest('[data-buy]');
  if (buy) {
    e.preventDefault();
    const modalBox = buy.closest('#upgrade') ? document.getElementById('buyBox') : document.getElementById('buyMsg');
    startBuy(buy.dataset.buy, modalBox || document.body);
    modalBox?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
});
