import { layout, esc, SITE } from './layout.mjs';
import { METRICS, GUIDES } from './content.mjs';

const P = SITE.prices;

const sampleShot = `
<div class="shot" aria-label="Example result">
  <div style="display:flex;align-items:center;gap:14px">
    <svg width="70" height="70" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" stroke-width="3.5"/><circle cx="18" cy="18" r="15.9" fill="none" stroke="#b45309" stroke-width="3.5" stroke-dasharray="50 100" transform="rotate(-90 18 18)"/><text x="18" y="21" text-anchor="middle" font-size="9" font-weight="700">50%</text></svg>
    <div><strong>Example Compressor Station EPC</strong><div class="muted small">Data date 28-Oct-2026 · 59 activities · 7 of 14 checks met</div></div>
  </div>
  <table style="margin-top:12px"><tbody>
  <tr><td>Missing logic</td><td>4.5%</td><td><span class="pill pass">Pass</span></td></tr>
  <tr><td>Leads (negative lag)</td><td>1 link</td><td><span class="pill fail">Fail</span></td></tr>
  <tr><td>Negative float</td><td>8 activities</td><td><span class="pill fail">Fail</span></td></tr>
  <tr><td>Critical path test</td><td>Continuous</td><td><span class="pill pass">Pass</span></td></tr>
  <tr><td>BEI</td><td>0.97</td><td><span class="pill pass">Pass</span></td></tr>
  </tbody></table>
  <p class="small muted" style="margin:10px 0 0">Compare vs last update: <b style="color:#b91c1c">+8 working days</b> slip · 2 added · 1 deleted · 1 changed actual date</p>
</div>`;

export function home() {
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'XERcheck', applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser',
    description: 'DCMA 14-point schedule quality check, update comparison and narrative drafting for Primavera P6 XER files.',
    offers: [{ '@type': 'Offer', price: '0', priceCurrency: 'USD', name: 'Free' }, { '@type': 'Offer', price: String(P.proMonthly), priceCurrency: 'USD', name: 'Pro (monthly)' }],
  };
  return layout({
    title: 'XERcheck — Free DCMA 14-Point Check for Primavera P6 XER Schedules', path: '/', jsonld,
    description: 'Drop a Primavera P6 XER file and get a DCMA 14-point schedule quality report in seconds. Free, no signup, and your file never leaves your browser. Compare updates and draft the monthly narrative with Pro.',
    body: `
<section class="hero">
  <div>
    <span class="eyebrow">For planners, schedulers &amp; project controls</span>
    <h1>Check any P6 schedule in 10 seconds.</h1>
    <p class="lead">Drop an <strong>.xer</strong> file and get a full <strong>DCMA 14-point assessment</strong>: open ends, leads, lags, constraints, float, critical path test, CPLI and BEI. Then compare it with last month’s update and get the narrative drafted for you.</p>
    <div class="cta-row"><a class="btn" href="/app" data-ev="cta_home_check">Check a schedule, free</a><a class="btn btn-ghost" href="/app?sample=1" data-ev="cta_home_sample">See a sample report</a></div>
    <ul class="ticks"><li><b>Private by design.</b> Your XER is analysed in your browser and is never uploaded.</li><li>No signup, no P6 licence, no install</li><li>Works with P6 v5 to v24, multi-project files and Arabic/Cyrillic exports</li></ul>
  </div>
  ${sampleShot}
</section>
<section class="section">
  <div class="grid3">
    <div class="card"><h3>Health check <span class="pill pass">Free</span></h3><p>All 14 DCMA metrics, plus out-of-sequence progress, dangling starts and finishes, duplicate links, LOE logic and a float distribution chart. Each finding lists the activities behind it.</p></div>
    <div class="card"><h3>Update compare <span class="pill info">Pro</span></h3><p>Previous vs current XER: finish slip, started and completed work, missed starts, added and deleted activities, logic, duration, constraint and calendar changes, retroactive actuals, float erosion and critical path changes.</p></div>
    <div class="card"><h3>Narrative draft <span class="pill info">Pro</span></h3><p>A structured monthly narrative (summary, progress, critical path, revisions, quality, actions) generated from the two files. Edit it, then export to Word, Excel or PDF.</p></div>
  </div>
</section>
<section class="section">
  <h2>Why planners use XERcheck</h2>
  <div class="grid2">
    <div><h3>Review a contractor submission before the meeting</h3><p>Owners, PMCs and consultants get a clear list of what to challenge: new hard constraints, deleted logic, changed actual dates, missing narrative items.</p></div>
    <div><h3>Fix your own update before you submit</h3><p>Contractors catch open ends, invalid dates and negative float before the client does, and send a cleaner update first time.</p></div>
    <div><h3>Save a day every month</h3><p>The compare report and narrative draft replace hours of side-by-side Excel work. You spend the time on the explanation, not the bookkeeping.</p></div>
    <div><h3>Confidential schedules stay confidential</h3><p>Nothing is uploaded. Analysis runs locally in your browser, which suits NDAs and client IT policies. <a href="/security">How it works</a>.</p></div>
  </div>
</section>
<section class="section"><h2>Learn the checks</h2>
<div class="grid4">${METRICS.map((m) => `<a class="card" href="/dcma/${m.slug}"><strong>${m.n}. ${esc(m.name)}</strong><div class="small muted">${esc(m.threshold)}</div></a>`).join('')}</div>
<p><a href="/dcma-14-point-assessment">Read the complete DCMA 14-point guide →</a></p></section>
<section class="section center"><h2>Ready when your next update is.</h2><p class="muted">Free health checks forever. Pro from $${P.proMonthly}/month, or try Pro free for 7 days.</p><a class="btn" href="/app">Check a schedule</a> <a class="btn btn-ghost" href="/pricing">See pricing</a></section>`,
  });
}

export function appPage() {
  return layout({
    title: 'XER Schedule Health Check, Compare & Viewer (Free, In-Browser)', path: '/app', wide: true, scripts: ['/app.js?v=6'],
    description: 'Free in-browser tool for Primavera P6 XER files: DCMA 14-point assessment, schedule update comparison, narrative draft and XER viewer. Files never leave your computer.',
    body: `
<div class="toolbar no-print" style="margin-top:18px"><h1 style="margin:0;font-size:1.6rem">Schedule check</h1><span class="pill pass">Files stay in your browser</span><span id="planBadge" class="right"></span></div>
<div class="tabs" role="tablist">
  <button role="tab" data-tab="health" aria-selected="true">Health check</button>
  <button role="tab" data-tab="compare" aria-selected="false">Compare updates</button>
  <button role="tab" data-tab="activities" aria-selected="false">Activities (XER viewer)</button>
</div>
<section id="tab-health">
  <div class="drop" id="drop1" tabindex="0"><strong>Drop a P6 .xer file here</strong><br><span class="muted">or click to choose · analysed locally, never uploaded</span><input type="file" id="file1" accept=".xer" hidden></div>
  <p class="small muted">No file handy? <a href="#" id="trySample">Try the sample schedule</a>.</p>
  <div id="health"></div>
</section>
<section id="tab-compare" class="hidden">
  <div class="grid2">
    <div class="drop" id="dropA" tabindex="0"><strong>Previous update (.xer)</strong><br><span class="muted" id="nameA">drop or click</span><input type="file" id="fileA" accept=".xer" hidden></div>
    <div class="drop" id="dropB" tabindex="0"><strong>Current update (.xer)</strong><br><span class="muted" id="nameB">drop or click</span><input type="file" id="fileB" accept=".xer" hidden></div>
  </div>
  <p class="small muted">Try it with <a href="#" id="trySampleCmp">two sample updates</a>. Activities are matched by Activity ID.</p>
  <div id="compare"></div>
</section>
<section id="tab-activities" class="hidden"><div id="activities"><p class="muted">Load a file in the Health check tab to browse its activities.</p></div></section>
`,
  });
}

export function pricing() {
  const faq = [
    ['Is the health check really free?', 'Yes. The DCMA 14-point check, extra logic checks and the XER viewer are free with no signup and no limit on files. Pro adds full activity lists, update comparison, narrative drafts and exports.'],
    ['Are my schedules uploaded?', 'No. XER files are read and analysed by JavaScript in your browser. Only anonymous usage counts (for example “a file with 1,200 activities was analysed”) are sent to our server.'],
    ['Who handles billing?', 'Payments, invoices and sales tax/VAT/GST are handled by our merchant of record. You receive a licence key by email and can cancel at any time.'],
    ['Can my company pay by invoice or bank transfer?', 'Yes, for Team and annual plans. Use the contact form and we will send a quotation.'],
    ['Do you offer refunds?', 'If Pro does not work for you, contact us within 14 days of your first payment for a full refund.'],
  ];
  const plan = (key, name, price, per, items, featured, note = '') => `
    <div class="card plan${featured ? ' featured' : ''}">
      <h3 style="margin:0">${name}</h3><div class="price">${price}<small>${per}</small></div>${note ? `<div class="small muted">${note}</div>` : ''}
      <ul class="ticks small">${items.map((i) => `<li>${i}</li>`).join('')}</ul>
      ${key === 'free' ? '<a class="btn btn-ghost" href="/app">Start checking</a>' : `<button class="btn" data-buy="${key}">${key === 'teamMonthly' ? 'Get Team' : 'Get Pro'}</button>`}
    </div>`;
  return layout({
    title: 'Pricing', path: '/pricing', scripts: ['/pricing.js?v=3'],
    jsonld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    description: `XERcheck pricing: free DCMA 14-point checks forever. Pro $${P.proMonthly}/month adds P6 update comparison, narrative drafts and Excel/Word exports. Team plans for project controls groups.`,
    body: `
<h1 class="center" style="margin-top:36px">Simple pricing</h1>
<p class="center muted">Free health checks forever. Upgrade when you need compare, narratives and exports.</p>
<div class="grid3" style="margin-top:24px">
${plan('free', 'Free', '$0', '', ['DCMA 14-point assessment', 'Extra logic checks', 'XER activity viewer', 'Top 10 findings per check', 'Compare summary preview'], false)}
${plan('proMonthly', 'Pro', `$${P.proMonthly}`, '/month', ['Everything in Free', '<b>Full findings</b> for every check', '<b>Update compare</b> (unlimited)', '<b>Narrative draft</b>, editable', 'Excel, Word and printable PDF reports', 'Baseline XER for BEI and missed tasks'], true, `or $${P.proAnnual}/year (save ${Math.round(100 - (100 * P.proAnnual) / (P.proMonthly * 12))}%) <button class="btn btn-sm btn-ghost" data-buy="proAnnual" style="margin-left:6px">Annual</button>`)}
${plan('teamMonthly', 'Team', `$${P.teamMonthly}`, '/month', ['Pro for up to 5 planners', 'Shared licence key', 'Priority support', 'Invoice and bank transfer available'], false)}
</div>
<p class="center small muted" style="margin-top:14px">Prices in USD. Local taxes may apply at checkout. Not sure yet? <a href="/app?trial=1">Try Pro free for 7 days</a>, no card needed.</p>
<div id="buyMsg"></div>
<section class="section faq"><h2>Questions</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`,
  });
}

export function pillar() {
  const faq = [
    ['What is the DCMA 14-point assessment?', 'A set of 14 schedule quality metrics published by the US Defense Contract Management Agency to assess whether an integrated master schedule is sound. It is now used worldwide, far beyond defence, as a standard check for Primavera P6 and Microsoft Project schedules.'],
    ['Is the DCMA 14-point check mandatory?', 'Only where a contract or owner specifies it. Many owners, PMCs and lenders use it, or a variant, as an acceptance check for baseline and update submissions.'],
    ['What is a good DCMA score?', 'There is no official single score. XERcheck reports the share of applicable checks passed. Most healthy update schedules pass 10 or more of the 14 metrics; the important thing is to understand and justify each exception.'],
    ['Can I run DCMA checks without Primavera P6?', 'Yes. XERcheck reads the XER file directly in your browser. No P6 licence or installation is needed.'],
  ];
  return layout({
    title: 'DCMA 14-Point Assessment: The Complete Guide for Primavera P6', path: '/dcma-14-point-assessment',
    description: 'All 14 DCMA schedule assessment metrics explained with thresholds, formulas, P6 causes and fixes, plus a free tool that runs the full assessment on your XER file.',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: 'DCMA 14-Point Assessment: The Complete Guide for Primavera P6', author: { '@type': 'Organization', name: 'XERcheck' } },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
    body: `
<article class="prose">
<div class="breadcrumb"><a href="/">Home</a> › DCMA 14-point assessment</div>
<h1>DCMA 14-Point Assessment: the complete guide for Primavera P6</h1>
<p class="lead">The DCMA 14-point assessment is the most widely used checklist for schedule quality. This guide explains each metric, its threshold and formula, why it matters, what usually causes failures in P6, and how to fix them.</p>
<div class="callout"><strong>Want your numbers now?</strong> <a href="/app">Run the full 14-point assessment on your XER file</a>. It is free and takes about 10 seconds, and your file is never uploaded.</div>
<h2>Summary of the 14 checks</h2>
<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>#</th><th>Metric</th><th>Threshold</th><th>What it tells you</th></tr></thead><tbody>
${METRICS.map((m) => `<tr><td>${m.n}</td><td><a href="/dcma/${m.slug}">${esc(m.name)}</a></td><td>${esc(m.threshold)}</td><td>${esc(m.short)}</td></tr>`).join('')}
</tbody></table></div>
<h2>How the population is counted</h2>
<p>Most metrics are percentages of <strong>incomplete activities</strong> (not started or in progress), excluding level of effort and WBS summary activities. Relationship metrics use relationships whose successor is incomplete. Float and durations are converted from P6 hours to days using each activity’s calendar. “44 working days” is the DCMA rule of thumb for about two months.</p>
<h2>The metrics in detail</h2>
${METRICS.map((m) => `<h3 id="${m.slug}">${m.n}. ${esc(m.name)} <span class="small muted">(${esc(m.threshold)})</span></h3><p>${esc(m.short)} ${m.why.split('. ').slice(0, 2).join('. ')}.</p><p><a href="/dcma/${m.slug}">How to find and fix ${esc(m.name.toLowerCase())} in P6 →</a></p>`).join('')}
<h2>DCMA in practice: what reviewers really look at</h2>
<p>Passing all 14 metrics does not make a schedule correct, and failing one does not make it wrong. Experienced reviewers use the metrics to <em>find questions</em>. Typical priorities:</p>
<ol><li><strong>Logic integrity first:</strong> missing logic, the critical path test and dangling activities. If the network is broken, every date is suspect.</li>
<li><strong>Constraints and negative float:</strong> they show where the schedule has been forced.</li>
<li><strong>Invalid dates:</strong> they show a careless update.</li>
<li><strong>Performance (missed tasks, BEI, CPLI):</strong> it shows whether the forecast is credible.</li></ol>
<p>For monthly updates, the <em>trend</em> matters more than the snapshot. Compare each update with the last one; <a href="/guides/compare-p6-schedule-updates">here is a checklist</a>.</p>
<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>
<p><a class="btn" href="/app">Run the DCMA check on my XER</a></p>
</article>`,
  });
}

export function metricPage(m) {
  const i = METRICS.indexOf(m);
  const prev = METRICS[i - 1], next = METRICS[i + 1];
  return layout({
    title: `DCMA ${m.n}: ${m.name} — threshold, formula & how to fix in P6`, path: `/dcma/${m.slug}`,
    description: `DCMA check ${m.n}, ${m.name} (${m.threshold}): what it means, the formula, common causes in Primavera P6 schedules and how to fix them. Check your XER free.`,
    jsonld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: m.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    body: `
<article class="prose">
<div class="breadcrumb"><a href="/">Home</a> › <a href="/dcma-14-point-assessment">DCMA 14-point</a> › ${m.n}. ${esc(m.name)}</div>
<h1>DCMA check ${m.n}: ${esc(m.name)}</h1>
<p class="lead">${esc(m.short)}</p>
<div class="grid2"><div class="kpi"><div class="l">Threshold</div><div class="v" style="font-size:1.2rem">${esc(m.threshold)}</div></div><div class="kpi"><div class="l">Formula</div><div style="font-weight:600">${esc(m.formula)}</div></div></div>
<h2>Why it matters</h2><p>${m.why}</p>
<h2>Common causes in P6 schedules</h2><ul>${m.causes.map((c) => `<li>${c}</li>`).join('')}</ul>
<h2>How to find it</h2><p>${m.find}</p>
<h2>How to fix it</h2><ul>${m.fix.map((c) => `<li>${c}</li>`).join('')}</ul>
<div class="callout"><strong>Check your schedule now:</strong> <a href="/app">drop your XER into XERcheck</a> to see your ${esc(m.name.toLowerCase())} result and the exact activities behind it, together with the other 13 DCMA metrics. It is free, and the file is never uploaded.</div>
<section class="faq"><h2>FAQ</h2>${m.faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>
<p class="muted">${prev ? `← <a href="/dcma/${prev.slug}">${prev.n}. ${esc(prev.name)}</a>` : ''} ${prev && next ? ' · ' : ''} ${next ? `<a href="/dcma/${next.slug}">${next.n}. ${esc(next.name)}</a> →` : ''}</p>
</article>`,
  });
}

export function guidesIndex() {
  return layout({
    title: 'Guides for Primavera P6 planners', path: '/guides',
    description: 'Practical guides for P6 planners and schedulers: XER files, comparing updates, narrative templates, out-of-sequence progress and the DCMA 14-point assessment.',
    body: `<article class="prose"><h1>Guides</h1><ul>
<li><a href="/dcma-14-point-assessment">DCMA 14-point assessment: the complete guide</a></li>
${GUIDES.map((g) => `<li><a href="/guides/${g.slug}">${esc(g.title)}</a><br><span class="small muted">${esc(g.description)}</span></li>`).join('')}
<li><a href="/tools/cpli-calculator">CPLI calculator</a> · <a href="/tools/bei-calculator">BEI calculator</a></li>
</ul></article>`,
  });
}

export function guidePage(g) {
  return layout({
    title: g.title, path: `/guides/${g.slug}`, description: g.description,
    jsonld: { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.description, author: { '@type': 'Organization', name: 'XERcheck' } },
    body: `<article class="prose"><div class="breadcrumb"><a href="/">Home</a> › <a href="/guides">Guides</a></div><h1>${esc(g.title)}</h1>${g.body}
<div class="callout"><strong>Free tool:</strong> <a href="/app">check any P6 XER file</a> against the DCMA 14 points in seconds, privately in your browser.</div></article>`,
  });
}

export function calculator(kind) {
  const cpli = kind === 'cpli';
  return layout({
    title: cpli ? 'CPLI Calculator (Critical Path Length Index)' : 'BEI Calculator (Baseline Execution Index)', path: `/tools/${kind}-calculator`, scripts: ['/calc.js?v=2'],
    description: cpli ? 'Free CPLI calculator: enter the remaining critical path length and total float to get the Critical Path Length Index and what it means for your completion date.'
      : 'Free BEI calculator: enter completed activities and activities due by the data date to get the Baseline Execution Index with a plain-English interpretation.',
    body: `<article class="prose"><div class="breadcrumb"><a href="/">Home</a> › <a href="/guides">Tools</a></div>
<h1>${cpli ? 'CPLI calculator' : 'BEI calculator'}</h1>
<p class="lead">${cpli ? 'The Critical Path Length Index shows whether the remaining critical path is achievable. CPLI = (CPL + TF) ÷ CPL. DCMA threshold: ≥ 0.95.' : 'The Baseline Execution Index measures how many of the activities due by the data date have actually been completed. BEI = completed ÷ due. DCMA threshold: ≥ 0.95.'}</p>
<div class="card" id="calc" data-kind="${kind}">
${cpli ? `<label for="a">Remaining critical path length (working days, data date → forecast finish)</label><input type="number" id="a" value="180" min="1">
<label for="b">Total float at project finish (days, negative if late)</label><input type="number" id="b" value="-12">`
    : `<label for="a">Activities completed (to date)</label><input type="number" id="a" value="342" min="0">
<label for="b">Activities with a baseline finish on or before the data date</label><input type="number" id="b" value="380" min="1">`}
<div id="out" style="margin-top:14px;font-size:1.2rem"></div></div>
<p>Rather than calculating by hand, <a href="/app">drop your XER into XERcheck</a>: CPLI and BEI are calculated automatically together with the other 12 DCMA checks.</p>
<p><a href="/dcma/${cpli ? 'cpli' : 'bei'}">Read more about ${cpli ? 'CPLI' : 'BEI'} →</a></p></article>`,
  });
}

export function simplePage(slug) {
  const pages = {
    security: ['Security & privacy: how XERcheck processes your schedules', 'XERcheck analyses Primavera P6 XER files locally in your browser. Files are never uploaded. Here is exactly what is and is not sent.', `
<h1>Security &amp; privacy</h1>
<p class="lead">Your schedule files never leave your computer.</p>
<h2>How it works</h2>
<p>When you choose or drop an XER file, the browser reads it locally and our JavaScript engine (<a href="/engine.js">viewable here</a>) parses and analyses it in memory. Nothing is sent to any server. Close the tab and the data is gone.</p>
<h2>What we do send</h2>
<ul><li>Anonymous usage events, for example “health check run, 1,240 activities, P6 version 19.12”. These are used to improve the product. They contain no activity names, IDs, dates, project names or file contents.</li>
<li>If you start a trial, buy or contact us: your email address, and what you choose to type.</li>
<li>Licence activation: your licence key, to check it is valid.</li></ul>
<h2>What we do not do</h2>
<ul><li>No upload of XER files, ever.</li><li>No third-party advertising or tracking scripts.</li><li>No selling of data.</li></ul>
<h2>Verify it yourself</h2><p>Open your browser’s developer tools (Network tab) while analysing a file. You will see only small JSON requests to <code>/api/e</code>, with no file data.</p>`],
    privacy: ['Privacy policy', 'XERcheck privacy policy: what data we collect, why, and your rights.', `
<h1>Privacy policy</h1><p class="muted">Last updated: 18 December 2026</p>
<p>XERcheck (“we”) provides schedule analysis tools at this website. Schedule files you analyse are processed locally in your browser and are not transmitted to us.</p>
<h2>Data we collect</h2><ul>
<li><strong>Usage analytics:</strong> page views and product events with no personal data. We do not use cookies for analytics. A random identifier is stored in your browser’s local storage to group events from one session, and visitor counts use a daily-rotating, non-reversible hash.</li>
<li><strong>Email address:</strong> when you start a trial, request a purchase or contact us. We use it to deliver your licence, support you and, if you opted in, send occasional product updates.</li>
<li><strong>Billing data:</strong> handled entirely by our payment provider (merchant of record). We receive your email, the plan and the licence key, but never card details.</li></ul>
<h2>Retention</h2><p>Analytics events are kept for up to 24 months. You can ask us to delete your email and licence records at any time via the <a href="/contact">contact form</a>.</p>
<h2>Your rights</h2><p>You may request access to, correction of or deletion of your personal data, and you may opt out of product emails at any time.</p>`],
    terms: ['Terms of service', 'Terms of service for XERcheck.', `
<h1>Terms of service</h1><p class="muted">Last updated: 18 December 2026</p>
<p>By using XERcheck you agree to these terms.</p>
<h2>The service</h2><p>XERcheck provides automated schedule quality checks, comparisons and draft narratives for Primavera P6 XER files. Results are generated automatically and are a first pass, not a certified expert review. You are responsible for reviewing outputs before relying on them or issuing them.</p>
<h2>Accounts and licences</h2><p>Pro and Team licences are for the purchaser (Pro) or up to five named users in one organisation (Team). Do not share licence keys publicly. Subscriptions renew automatically until cancelled through the payment provider’s customer portal or by contacting us.</p>
<h2>Refunds</h2><p>Contact us within 14 days of your first payment for a full refund.</p>
<h2>Acceptable use</h2><p>Do not attempt to disrupt the service, circumvent licensing or misuse the contact and trial forms.</p>
<h2>Liability</h2><p>The service is provided “as is”. To the extent permitted by law, our total liability is limited to the fees you paid in the 12 months before the claim. We are not liable for decisions made on the basis of automated outputs.</p>
<h2>Trademarks</h2><p>Primavera and P6 are trademarks of Oracle Corporation. XERcheck is independent and not affiliated with Oracle or the U.S. Defense Contract Management Agency.</p>`],
    contact: ['Contact', 'Contact the XERcheck team: questions, invoices, team plans and feedback.', `
<h1>Contact us</h1><p>Questions, feedback, team plans or invoices. We usually reply within one business day.</p>
<form id="contactForm" class="card" style="max-width:620px"><label for="cEmail">Your email</label><input type="email" id="cEmail" required>
<label for="cName">Name (optional)</label><input type="text" id="cName"><label for="cCompany">Company (optional)</label><input type="text" id="cCompany">
<label for="cMsg">Message</label><textarea id="cMsg" required maxlength="4000"></textarea><button class="btn" style="margin-top:10px">Send</button><div id="cOut"></div></form>`],
  };
  const p = pages[slug];
  if (!p) return null;
  return layout({ title: p[0], description: p[1], path: `/${slug}`, body: `<article class="prose">${p[2]}</article>`, scripts: slug === 'contact' ? ['/contact.js?v=1'] : [] });
}

export function notFound() {
  return layout({ title: 'Page not found', description: 'Page not found', path: '/404', noindex: true, body: '<article class="prose"><h1>Page not found</h1><p><a href="/">Go to the home page</a> or <a href="/app">check a schedule</a>.</p></article>' });
}

export function sitemap() {
  const urls = ['/', '/app', '/pricing', '/dcma-14-point-assessment', '/guides', '/tools/cpli-calculator', '/tools/bei-calculator', '/security', '/privacy', '/terms', '/contact',
    ...METRICS.map((m) => `/dcma/${m.slug}`), ...GUIDES.map((g) => `/guides/${g.slug}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${SITE.url}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
}
