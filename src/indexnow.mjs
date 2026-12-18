// IndexNow: tell participating search engines (Bing, Yandex, Seznam, Naver and
// the engines that use Bing's index) which URLs exist or changed. No account
// needed: ownership is proven by serving the key at /<key>.txt.
import { createHash } from 'node:crypto';
import { TOKEN_SECRET } from './secrets.mjs';
import { q, now } from './db.mjs';
import { SITE } from './layout.mjs';

const SEED = TOKEN_SECRET;
export const INDEXNOW_KEY = SEED ? createHash('sha256').update(`indexnow|${SEED}`).digest('hex').slice(0, 32) : '';

export function urlsFromSitemap(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

// Submits the sitemap's URLs when the set or the content version changed since
// the last successful submission. Safe to call on every start.
export async function submitIfChanged(sitemapXml, version) {
  const u = new URL(SITE.url);
  if (!INDEXNOW_KEY || u.protocol !== 'https:' || /localhost|127\.0\.0\.1/.test(u.hostname)) return { skipped: 'not a public https site' };
  const urlList = urlsFromSitemap(sitemapXml);
  const digest = createHash('sha256').update(`${version}|${urlList.join('\n')}`).digest('hex');
  const prev = q('SELECT v FROM kv WHERE k = ?').get('indexnow_digest');
  if (prev && prev.v === digest) return { skipped: 'unchanged' };
  const body = { host: u.hostname, key: INDEXNOW_KEY, keyLocation: `${SITE.url}/${INDEXNOW_KEY}.txt`, urlList };
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000),
  });
  const ok = r.status === 200 || r.status === 202;
  if (ok) q('INSERT INTO kv (k, v, ts) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ts = excluded.ts').run('indexnow_digest', digest, now());
  q('INSERT INTO kv (k, v, ts) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ts = excluded.ts').run('indexnow_last', JSON.stringify({ status: r.status, urls: urlList.length }), now());
  return { status: r.status, urls: urlList.length };
}
