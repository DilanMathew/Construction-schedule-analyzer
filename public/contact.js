import { track } from '/track.js';
const f = document.getElementById('contactForm');
const hp = document.createElement('input'); hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.style.cssText = 'position:absolute;left:-9999px'; f.appendChild(hp);
const topic = new URLSearchParams(location.search).get('topic');
if (topic === 'enterprise' && !cMsg.value) {
  cMsg.value = 'We are looking at 2Bmatch for our company.\nNumber of GSTINs / group companies: \nApps we are interested in: \nWhat we need (offline install, security questionnaire, invoices, training): ';
  track('contact_enterprise_view');
}
f.addEventListener('submit', async (e) => {
  e.preventDefault(); const out = document.getElementById('cOut');
  const body = { email: cEmail.value, name: cName.value, company: cCompany.value, message: cMsg.value, website: hp.value };
  const r = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false }));
  out.innerHTML = r.ok ? '<div class="notice">Thanks, your message has been received. We usually reply within one business day.</div>' : `<div class="err">${r.error || 'Something went wrong. Please try again.'}</div>`;
  if (r.ok) { f.reset(); track('contact_form_ok', topic === 'enterprise' ? { topic: 'enterprise' } : {}); }
});
