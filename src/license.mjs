// Licences: trials and manual keys are stored locally; paid keys are validated against the
// merchant of record (Dodo Payments, Lemon Squeezy or Gumroad), which also handles billing,
// tax, invoices, renewals and cancellations. Activation returns a short-lived signed token.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { q, now } from './db.mjs';

const SECRET = process.env.TOKEN_SECRET || process.env.ADMIN_TOKEN || 'dev-secret-change-me';
const PROVIDER = (process.env.LICENSE_PROVIDER || '').toLowerCase();
const DAY = 86400000;
export const TOKEN_TTL = 3 * DAY;

export function newKey(prefix = 'BM') {
  const b = randomBytes(12).toString('hex').toUpperCase();
  return `${prefix}-${b.slice(0, 6)}-${b.slice(6, 12)}-${b.slice(12, 18)}-${b.slice(18, 24)}`;
}

const b64u = (s) => Buffer.from(s).toString('base64url');
export function signToken(payload) {
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const exp = createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== exp.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > now() ? p : null; } catch { return null; }
}

export function createLicense({ plan = 'pro', email = null, days = null, source = 'manual', note = null, key = null }) {
  const k = key || newKey(source === 'trial' ? 'BT' : 'BM');
  q(`INSERT INTO licenses (key, ts, plan, email, expires_at, source, note) VALUES (?,?,?,?,?,?,?)`)
    .run(k, now(), plan, email, days ? now() + days * DAY : null, source, note);
  return k;
}

function planFromName(name = '') {
  const n = String(name).toLowerCase();
  if (n.includes('team')) return 'team';
  return 'pro';
}

async function providerValidate(key) {
  const form = (o) => new URLSearchParams(o);
  try {
    if (PROVIDER === 'dodo') {
      const base = process.env.DODO_ENV === 'test' ? 'https://test.dodopayments.com' : 'https://live.dodopayments.com';
      const r = await fetch(`${base}/licenses/validate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ license_key: key }) });
      const j = await r.json().catch(() => ({}));
      return j.valid ? { valid: true, plan: planFromName(j.product_name || ''), expiresAt: j.expires_at ? Date.parse(j.expires_at) : null } : { valid: false };
    }
    if (PROVIDER === 'lemonsqueezy') {
      const r = await fetch('https://api.lemonsqueezy.com/v1/licenses/validate', { method: 'POST', headers: { accept: 'application/json' }, body: form({ license_key: key }) });
      const j = await r.json().catch(() => ({}));
      const storeOk = !process.env.LS_STORE_ID || String(j?.meta?.store_id) === String(process.env.LS_STORE_ID);
      if (j.valid && storeOk && j.license_key?.status !== 'expired' && j.license_key?.status !== 'disabled')
        return { valid: true, plan: planFromName(`${j.meta?.product_name} ${j.meta?.variant_name}`), expiresAt: j.license_key?.expires_at ? Date.parse(j.license_key.expires_at) : null };
      return { valid: false };
    }
    if (PROVIDER === 'gumroad') {
      const ids = (process.env.GUMROAD_PRODUCT_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
      for (const product_id of ids) {
        const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: form({ product_id, license_key: key, increment_uses_count: 'false' }) });
        const j = await r.json().catch(() => ({}));
        if (!j.success) continue;
        const p = j.purchase || {};
        const ended = p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at || p.refunded || p.chargebacked || p.disputed;
        if (ended) return { valid: false, reason: 'subscription ended' };
        return { valid: true, plan: planFromName(`${p.product_name} ${p.variants}`), expiresAt: null };
      }
      return { valid: false };
    }
  } catch (e) {
    return { valid: false, error: 'provider_unreachable' };
  }
  return { valid: false };
}

export async function activate(key) {
  key = String(key || '').trim();
  if (key.length < 8 || key.length > 100) return { ok: false, error: 'Invalid licence key.' };
  const local = q('SELECT * FROM licenses WHERE key = ?').get(key);
  let plan, expiresAt, isTrial = false;
  if (local) {
    isTrial = local.source === 'trial';
    if (local.revoked) return { ok: false, error: 'This licence key has been revoked.' };
    if (local.expires_at && local.expires_at < now()) return { ok: false, error: local.source === 'trial' ? 'Your free trial has ended. Upgrade to keep Pro features.' : 'This licence has expired.' };
    plan = local.plan; expiresAt = local.expires_at;
    if (local.source !== 'trial' && local.source !== 'manual' && PROVIDER) {
      const v = await providerValidate(key);
      if (!v.valid && !v.error) { q('UPDATE licenses SET revoked = 1 WHERE key = ?').run(key); return { ok: false, error: 'This subscription is no longer active.' }; }
    }
  } else {
    if (!PROVIDER) return { ok: false, error: 'Licence key not recognised.' };
    const v = await providerValidate(key);
    if (!v.valid) return { ok: false, error: v.error === 'provider_unreachable' ? 'Could not reach the licence server. Please try again in a minute.' : 'Licence key not recognised or no longer active.' };
    plan = v.plan; expiresAt = v.expiresAt;
    q(`INSERT OR IGNORE INTO licenses (key, ts, plan, expires_at, source) VALUES (?,?,?,?,?)`).run(key, now(), plan, expiresAt, PROVIDER);
  }
  q('UPDATE licenses SET last_check = ?, activations = activations + 1 WHERE key = ?').run(now(), key);
  const exp = Math.min(now() + TOKEN_TTL, expiresAt || Infinity);
  return { ok: true, plan, trial: isTrial, expiresAt, token: signToken({ k: key.slice(-6), plan, trial: isTrial, exp }) };
}

// ---------------------------------------------------------------- webhooks
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export function verifyWebhook(provider, headers, raw, url) {
  if (provider === 'lemonsqueezy') {
    const s = process.env.LS_WEBHOOK_SECRET; if (!s) return false;
    return safeEq(createHmac('sha256', s).update(raw).digest('hex'), headers['x-signature'] || '');
  }
  if (provider === 'dodo') {
    const s = process.env.DODO_WEBHOOK_SECRET; if (!s) return false;
    const id = headers['webhook-id'], ts = headers['webhook-timestamp'], sigs = String(headers['webhook-signature'] || '');
    if (!id || !ts || Math.abs(now() / 1000 - Number(ts)) > 600) return false;
    const key = Buffer.from(s.replace(/^whsec_/, ''), 'base64');
    const exp = createHmac('sha256', key).update(`${id}.${ts}.${raw}`).digest('base64');
    return sigs.split(' ').some((p) => safeEq(p.split(',')[1] || '', exp));
  }
  if (provider === 'gumroad') {
    const s = process.env.GUMROAD_WEBHOOK_SECRET; if (!s) return false;
    return safeEq(url.searchParams.get('secret') || '', s);
  }
  return false;
}

export function recordWebhook(provider, raw) {
  let ev = '', amount = null, currency = null, email = null, ref = null;
  if (provider === 'gumroad') {
    const p = new URLSearchParams(raw);
    ev = p.get('refunded') === 'true' ? 'refund' : 'sale'; amount = +p.get('price') || 0; currency = (p.get('currency') || 'usd').toUpperCase();
    email = p.get('email'); ref = p.get('sale_id');
    if (p.get('license_key')) q(`INSERT OR IGNORE INTO licenses (key, ts, plan, email, source) VALUES (?,?,?,?,?)`).run(p.get('license_key'), now(), planFromName(`${p.get('product_name')} ${p.get('variants')}`), email, 'gumroad');
  } else {
    const j = JSON.parse(raw);
    if (provider === 'lemonsqueezy') {
      ev = j.meta?.event_name; const a = j.data?.attributes || {};
      amount = a.total ?? a.subtotal ?? null; currency = a.currency || null; email = a.user_email || null; ref = String(j.data?.id || '');
      if (ev === 'subscription_payment_success') { amount = a.total; }
      if (ev === 'license_key_created' && a.key) q(`INSERT OR IGNORE INTO licenses (key, ts, plan, email, source) VALUES (?,?,?,?,?)`).run(a.key, now(), 'pro', a.user_email || null, 'lemonsqueezy');
    } else if (provider === 'dodo') {
      ev = j.type; const d = j.data || {};
      amount = d.total_amount ?? d.recurring_pre_tax_amount ?? null; currency = d.currency || null; email = d.customer?.email || null;
      ref = d.payment_id || d.subscription_id || d.id || j.timestamp;
      if (ev === 'license_key.created' && d.key) q(`INSERT OR IGNORE INTO licenses (key, ts, plan, email, source) VALUES (?,?,?,?,?)`).run(d.key, now(), 'pro', email, 'dodo');
    }
  }
  const moneyEvents = new Set(['sale', 'refund', 'order_created', 'subscription_payment_success', 'order_refunded', 'payment.succeeded', 'refund.succeeded']);
  if (!moneyEvents.has(ev)) amount = null;
  if (ev && /refund/.test(ev) && amount) amount = -Math.abs(amount);
  q(`INSERT OR IGNORE INTO payments (ts, provider, event, amount_cents, currency, email, ref, raw) VALUES (?,?,?,?,?,?,?,?)`)
    .run(now(), provider, ev, amount, currency, email, ref, raw.slice(0, 20000));
  return { ev, amount, currency };
}
