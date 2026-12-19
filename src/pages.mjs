import { layout, esc, SITE, money } from './layout.mjs';
import { GUIDES, PILLAR_FAQ } from './content.mjs';
import { MODULE_COUNT, appGrid } from './suite-pages.mjs';

const P = SITE.prices;
const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

const sampleShot = `
<div class="shot" aria-label="Example result">
  <div class="small muted">Example: November reconciliation, 30 purchase documents</div>
  <div class="grid2" style="gap:10px;margin:10px 0">
    <div class="kpi"><div class="l">ITC as per books</div><div class="v">₹3,39,429</div></div>
    <div class="kpi"><div class="l">ITC as per GSTR-2B</div><div class="v">₹3,25,668</div></div>
    <div class="kpi" style="border-color:#fecaca"><div class="l">ITC at risk</div><div class="v" style="color:#b91c1c">₹26,757</div></div>
    <div class="kpi"><div class="l">In 2B, not in books</div><div class="v">₹10,836</div></div>
  </div>
  <table><tbody>
  <tr><td><span class="pill fail">Not in GSTR-2B</span></td><td>4 invoices</td><td>₹23,139</td></tr>
  <tr><td><span class="pill warn">Value mismatch</span></td><td>3 invoices</td><td>₹21,600</td></tr>
  <tr><td><span class="pill warn">GSTIN differs</span></td><td>1 invoice</td><td>₹17,820</td></tr>
  <tr><td><span class="pill fail">Duplicate in books</span></td><td>1 invoice</td><td>₹1,542</td></tr>
  <tr><td><span class="pill pass">Matched</span></td><td>19 documents</td><td>₹2,62,962</td></tr>
  </tbody></table>
  <p class="small muted" style="margin:10px 0 0">6 supplier follow-up messages drafted · Excel report with 7 sheets</p>
</div>`;

export function home() {
  const jsonld = [{
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: '2Bmatch', applicationCategory: 'BusinessApplication', operatingSystem: 'Web browser',
    description: 'GSTR-2B vs purchase register reconciliation in the browser: matched, missing and mismatched invoices, ITC at risk, supplier follow-ups and Excel export.',
    offers: [{ '@type': 'Offer', price: '0', priceCurrency: 'INR', name: 'Free' }, { '@type': 'Offer', price: String(P.proMonthly), priceCurrency: SITE.currency, name: 'Pro (monthly)' }],
  }, faqLd(PILLAR_FAQ)];
  return layout({
    title: '2Bmatch: GSTR-2B Reconciliation with Purchase Register, Free and In-Browser', path: '/', jsonld,
    description: 'Reconcile GSTR-2B with your Tally, Busy or Zoho purchase register in seconds. See matched, missing and mismatched invoices and the ITC at risk, and draft supplier follow-ups. Free, and your data never leaves your browser.',
    body: `
<section class="hero">
  <div>
    <span class="eyebrow">GST suite for businesses, accountants and CA practices</span>
    <h1>Reconcile GSTR-2B in 30 seconds, not 3 hours.</h1>
    <p class="lead">Drop your <strong>GSTR-2B</strong> (JSON or Excel) and your <strong>purchase register</strong> from Tally (Excel or XML), Busy, Zoho Books, Odoo, ERPNext or Excel. 2Bmatch finds every invoice that is <strong>missing, different or duplicated</strong>, shows the <strong>ITC at risk</strong>, and drafts the follow-up to each supplier.</p>
    <div class="cta-row"><a class="btn" href="/app" data-ev="cta_home_app">Reconcile now, free</a><a class="btn btn-ghost" href="/app?sample=1" data-ev="cta_home_sample">See a sample reconciliation</a></div>
    <p class="small">Also in the suite: <a href="/tools/gst-invoice-generator">GST invoices</a>, <a href="/tools/bank-reconciliation">bank reconciliation</a>, <a href="/tools/excel-to-tally">Excel to Tally</a>, <a href="/sales">sales vs GSTR-1</a>, <a href="/tools/payroll-pf-esi-calculator">payroll</a>, <a href="/tools/gstr-9-annual-return-worksheet">GSTR-9</a>, <a href="/tools/tds-26as-reconciliation">TDS vs 26AS</a>, <a href="/tools/tds-on-payments-checker">TDS on payments</a>, <a href="/tools/compliance-calendar">compliance calendar</a>, <a href="/tools/financial-statements-from-trial-balance">financial statements</a>, <a href="/tools/consolidated-financial-statements">consolidation</a>, <a href="/tools/journal-entry-testing">audit tests</a>, <a href="/tools/compliance-tracker">practice tracker</a> and <a href="/tools">${MODULE_COUNT.toLowerCase()} apps in all</a>.</p>
    <ul class="ticks"><li><b>Private by design.</b> Your GST data is matched in your browser and never uploaded.</li><li>No signup, no install, no GSP login or OTP</li><li>Handles invoice number formats, same-PAN GSTINs, IGST vs CGST+SGST swaps, credit notes and duplicates</li></ul>
  </div>
  ${sampleShot}
</section>
<section class="section">
  <div class="grid3">
    <div class="card"><h3>Smart matching <span class="pill pass">Free</span></h3><p>Six passes: exact number, number-format-insensitive ("INV/26-27/0045" = "45"), last-digits, amount and date, same PAN with a different GSTIN, and missing GSTIN. Each row says why it matched or did not.</p></div>
    <div class="card"><h3>ITC at risk <span class="pill pass">Free</span></h3><p>ITC as per books against GSTR-2B, the claimable ITC (lower of the two), the ITC at risk and the credit sitting in 2B that you have not booked, by status and by supplier.</p></div>
    <div class="card"><h3>Follow-ups and Excel <span class="pill info">Pro</span></h3><p>A ready-to-send message for every supplier with missing or wrong invoices (email or WhatsApp), and a 7-sheet Excel report for your file, your client or your auditor.</p></div>
  </div>
</section>
<section class="section">
  <h2>${MODULE_COUNT} apps, one plan</h2>
  <p class="muted">GST returns, invoicing, accounting, Tally, payroll, inventory and practice work, all reading the same exports from Tally, Busy, Zoho Books, Odoo, ERPNext, SAP Business One or Excel. <a href="/tools">See every app</a> · <a href="/integrations">integrations</a>.</p>
  ${appGrid({ compact: true })}
</section>
<section class="section">
  <h2>Why accountants use 2Bmatch</h2>
  <div class="grid2">
    <div><h3>ITC must match GSTR-2B</h3><p>Since 2022, ITC is limited to what appears in GSTR-2B (<a href="/guides/section-16-2-aa-rule-36-4">section 16(2)(aa), rule 36(4)</a>). Every month, every client needs this reconciliation before GSTR-3B.</p></div>
    <div><h3>Decide IMS actions with evidence</h3><p>See which supplier records match your books before you accept, reject or keep them pending in the <a href="/guides/ims-invoice-management-system">Invoice Management System</a>.</p></div>
    <div><h3>No more VLOOKUP marathons</h3><p>The <a href="/guides/gstr-2b-reconciliation-excel">Excel method</a> breaks on number formats, duplicates and wrong GSTINs. 2Bmatch handles them and explains each row.</p></div>
    <div><h3>Client data stays confidential</h3><p>Nothing is uploaded. Matching runs in your browser, which suits client confidentiality and firm IT policies. <a href="/security">How it works</a>.</p></div>
  </div>
</section>
<section class="section">
  <h2>Three steps</h2>
  <div class="grid3">
    <div class="card"><strong>1. Download GSTR-2B</strong><p class="small">JSON or Excel from the GST portal, one month or several. <a href="/guides/download-gstr-2b-json-excel">How</a></p></div>
    <div class="card"><strong>2. Export your purchase register</strong><p class="small">From Tally, Busy, Zoho or any Excel/CSV with GSTIN and invoice number. <a href="/guides/export-purchase-register-tally-busy-zoho">How</a></p></div>
    <div class="card"><strong>3. Drop both into 2Bmatch</strong><p class="small">Columns are detected automatically. Review the results, export them and send the follow-ups.</p></div>
  </div>
</section>
<section class="section faq"><h2>Questions</h2>${PILLAR_FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>
<section class="section center"><h2>Your next GSTR-3B is due soon.</h2><p class="muted">Free reconciliations forever. Pro from ${money(P.proMonthly)}/month, or try Pro free for 7 days.</p><a class="btn" href="/app">Reconcile now</a> <a class="btn btn-ghost" href="/pricing">See pricing</a></section>`,
  });
}

export function appPage(mode = 'purchase') {
  const sales = mode === 'sales';
  const portal = sales ? 'GSTR-1' : 'GSTR-2B';
  return layout({
    title: sales ? 'GSTR-1 vs Sales Register Reconciliation (Free, In-Browser)' : 'GSTR-2B Reconciliation Tool (Free, In-Browser)', path: sales ? '/sales' : '/app', wide: true, scripts: ['/app.js?v=2'],
    description: sales
      ? 'Free in-browser GSTR-1 vs sales register reconciliation. Find sales not reported in GSTR-1, value and GSTIN mismatches, and documents reported but not booked. Files never leave your computer.'
      : 'Free in-browser GSTR-2B vs purchase register reconciliation. Drop the GSTR-2B JSON or Excel and your Tally, Busy, Zoho or Odoo export. Files never leave your computer.',
    body: `
<span data-mode="${sales ? 'sales' : 'purchase'}" hidden></span>
<div class="toolbar no-print" style="margin-top:18px"><h1 style="margin:0;font-size:1.6rem">${sales ? 'Sales vs GSTR-1 reconciliation' : 'GSTR-2B reconciliation'}</h1><span class="pill pass">Files stay in your browser</span>
  <span class="small">${sales ? '<a href="/app">Purchases vs GSTR-2B</a>' : '<a href="/sales">Sales vs GSTR-1</a>'} · <a href="/tools">All tools</a></span><span id="planBadge" class="right"></span></div>
<div class="grid2 no-print">
  <div>
    <div class="drop" id="drop2b" tabindex="0" role="button" aria-label="Choose ${portal} files"><strong>1. ${portal}</strong><br><span class="muted">${sales ? 'JSON from the GST portal or offline tool, or the GSTR-1 Excel template' : 'JSON, Excel or ZIP from the GST portal · one or more months'}</span><input type="file" id="file2b" accept=".json,.xlsx,.zip,.csv" multiple hidden></div>
    <div id="list2b" class="filelist"></div>
  </div>
  <div>
    <div class="drop" id="dropBooks" tabindex="0" role="button" aria-label="Choose ${sales ? 'sales' : 'purchase'} register files"><strong>2. ${sales ? 'Sales' : 'Purchase'} register</strong><br><span class="muted">Excel, CSV or Tally XML from Tally, Busy, Zoho, Odoo, ERPNext or any sheet · <a href="/integrations">how to export</a></span><input type="file" id="fileBooks" accept=".xlsx,.csv,.txt,.xml,.zip" multiple hidden></div>
    <div id="listBooks" class="filelist"></div>
  </div>
</div>
<div id="mapping" class="no-print"></div>
<div class="card no-print" style="margin-top:14px">
  <div class="opts">
    <label>Tolerance per document (₹)<input type="number" id="optTol" value="1" min="0" step="0.5"></label>
    <label>Books period<select id="optMonth"><option value="">All dates</option></select></label>
    <label>Amount + date match window (days)<input type="number" id="optDays" value="5" min="0" max="60"></label>
    <label class="chk"><input type="checkbox" id="optPan" checked> Match same-PAN GSTINs</label>
  </div>
  <div class="toolbar"><button class="btn" id="run" disabled>Reconcile</button><span class="small muted" id="runHint">Add both files to start. No files? <a href="#" id="trySample">Try the sample data</a>.</span></div>
</div>
<div id="results"></div>
`,
  });
}
export const salesPage = () => appPage('sales');

export function pricing() {
  const faq = [
    ['Is the reconciliation really free?', 'Yes. Matching, the ITC summary and the first 10 rows of every list are free with no signup and no limit on files. Pro adds the full lists, the Excel report, the supplier-wise view and supplier follow-up messages.'],
    ['Is my GST data uploaded?', 'No. GSTR-2B and purchase register files are read and matched by JavaScript in your browser. Only anonymous usage counts are sent to our server.'],
    ['Who handles billing?', 'Payments, invoices and taxes are handled by our payment provider (merchant of record). You receive a licence key and can cancel at any time.'],
    ['We are a CA firm with many clients. Which plan?', 'Practice: Pro for up to 5 users with no limit on clients or GSTINs. For larger teams, contact us for a quote.'],
    ['We are a larger company with several GSTINs or group companies.', 'See <a href="/enterprise">2Bmatch for enterprises</a> for what the apps cover at that size, what we do not have yet, and how to <a href="/contact?topic=enterprise">ask for a quote</a>.'],
    ['Can we pay by bank transfer or get a GST invoice?', 'Yes for Practice and annual plans. Use the contact form and we will send a quotation.'],
    ['Do you offer refunds?', 'If Pro does not work for you, contact us within 14 days of your first payment for a full refund.'],
  ];
  const plan = (key, name, price, per, items, featured, note = '') => `
    <div class="card plan${featured ? ' featured' : ''}">
      <h3 style="margin:0">${name}</h3><div class="price">${price}<small>${per}</small></div>${note ? `<div class="small muted">${note}</div>` : ''}
      <ul class="ticks small">${items.map((i) => `<li>${i}</li>`).join('')}</ul>
      ${key === 'free' ? '<a class="btn btn-ghost" href="/app">Start reconciling</a>' : `<button class="btn" data-buy="${key}">${key === 'teamMonthly' ? 'Get Practice' : 'Get Pro'}</button>`}
    </div>`;
  return layout({
    title: 'Pricing', path: '/pricing', scripts: ['/pricing.js?v=4'], jsonld: faqLd(faq),
    description: `2Bmatch pricing: free GSTR-2B reconciliation forever. Pro ${money(P.proMonthly)}/month adds full lists, Excel reports and supplier follow-ups. Practice plan for CA firms.`,
    body: `
<h1 class="center" style="margin-top:36px">Simple pricing</h1>
<p class="center muted">One plan covers the whole suite. Free reconciliation forever; upgrade when you need the full lists, Excel reports and supplier follow-ups.</p>
<div class="grid3" style="margin-top:24px">
${plan('free', 'Free', '₹0', '', ['Unlimited purchase (GSTR-2B) and sales (GSTR-1) reconciliations', 'Tally Excel and XML, Busy, Zoho Books, Odoo, ERPNext, SAP B1 and CSV files', 'ITC summary and ITC at risk', 'GST invoice maker, bank and party ledger reconciliation, receivables reminders', 'HSN summary, Table 13, return comparison, set-off, rule 42 and rule 37, supplier scorecard', 'Excel to Tally (25 vouchers a file), payroll, payslips, gratuity and bonus, stock valuation, ABC analysis, drawing power, compliance tracker (5 clients)', 'GSTR-9 worksheet, TDS vs 26AS, fixed assets and depreciation, financial statements from a trial balance, cash-flow forecast, cash book audit checks', 'Loan EMI and MSME interest calculators', 'GSTIN check (100 at a time), GST, e-way bill, late fee and interest calculators', 'First 10 rows of every list'], false)}
${plan('proMonthly', 'Pro', money(P.proMonthly), '/month', ['Everything in Free, across the whole suite', '<b>Full lists</b> for every status, purchases and sales', '<b>Excel reports</b> from every app: reconciliation, BRS, HSN, Table 13, GSTR-9, depreciation, financial statements, payroll and more', '<b>Unlimited Excel to Tally</b>, e-invoice JSON, EPFO ECR file, every client in the tracker', '<b>Supplier follow-up messages</b>, email or WhatsApp', 'Supplier- and customer-wise totals', 'Any number of GSTINs, months and rows'], true, `or ${money(P.proAnnual)}/year (save ${Math.round(100 - (100 * P.proAnnual) / (P.proMonthly * 12))}%) <button class="btn btn-sm btn-ghost" data-buy="proAnnual" style="margin-left:6px">Annual</button>`)}
${plan('teamMonthly', 'Practice', money(P.teamMonthly), '/month', ['Pro for up to 5 users', 'For CA firms and accounting teams', 'Unlimited clients and GSTINs', 'Priority support', 'Bank transfer and GST invoice available'], false)}
</div>
<p class="center small muted" style="margin-top:14px">Prices in ${SITE.currency === 'INR' ? 'Indian rupees' : 'US dollars'}. Taxes, if applicable, are shown at checkout. Not sure yet? <a href="/app?trial=1">Try Pro free for 7 days</a>, no card needed.</p>
<div id="buyMsg"></div>
<section class="section faq"><h2>Questions</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`,
  });
}

export function pillar() {
  return layout({
    title: 'GSTR-2B Reconciliation: Step-by-Step Guide with a Free Tool', path: '/gstr-2b-reconciliation',
    description: 'How to reconcile GSTR-2B with your purchase register: what to download, how invoices are matched, what each result means, what to do about it, and a free in-browser tool that does it in seconds.',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: 'GSTR-2B Reconciliation: Step-by-Step Guide', author: { '@type': 'Organization', name: '2Bmatch' } }, faqLd(PILLAR_FAQ)],
    body: `
<article class="prose">
<div class="breadcrumb"><a href="/">Home</a> › GSTR-2B reconciliation</div>
<h1>GSTR-2B reconciliation: a step-by-step guide</h1>
<p class="lead">GSTR-2B reconciliation means comparing the purchase documents in your books with those your suppliers reported, as shown in your GSTR-2B. Since ITC is restricted to what appears in GSTR-2B, it decides how much credit you can claim in GSTR-3B, and which suppliers you need to chase.</p>
<div class="callout"><strong>Short on time?</strong> <a href="/app">Reconcile your files now</a>. It is free, takes about 30 seconds, and your data is never uploaded.</div>
<h2>1. Get the two inputs</h2>
<ul><li><strong>GSTR-2B</strong> for the period, as JSON or Excel. <a href="/guides/download-gstr-2b-json-excel">How to download it</a>.</li>
<li><strong>Purchase register</strong> with supplier GSTIN, the supplier's invoice number and date, taxable value and IGST/CGST/SGST/cess. <a href="/guides/export-purchase-register-tally-busy-zoho">How to export it</a>.</li></ul>
<h2>2. Match document by document</h2>
<p>A good match does not rely on an exact invoice number alone. 2Bmatch runs these passes in order, and each document is used once:</p>
<ol><li><strong>Exact:</strong> same GSTIN and same invoice number (ignoring spaces and punctuation).</li>
<li><strong>Format:</strong> same GSTIN, same number once financial-year tags and leading zeros are removed ("SST/26-27/0045" = "SST-45").</li>
<li><strong>Last digits:</strong> same GSTIN and the same final number group, when unique ("GJ-CHEM-4512" = "4512").</li>
<li><strong>Amount and date:</strong> same GSTIN, the same tax and taxable value within tolerance, and dates a few days apart. Reported as a <em>probable</em> match for you to confirm.</li>
<li><strong>Same PAN:</strong> a different GSTIN of the same supplier (another state registration).</li>
<li><strong>Missing GSTIN:</strong> a books entry without a GSTIN that matches a 2B document on number and amount.</li></ol>
<h2>3. Understand each result</h2>
<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Result</th><th>Meaning</th><th>Usual action</th></tr></thead><tbody>
<tr><td><span class="pill pass">Matched</span></td><td>Same document, values within tolerance</td><td>Claim ITC; accept in IMS</td></tr>
<tr><td><span class="pill warn">Value mismatch</span></td><td>Taxable value, tax or tax type differs</td><td>Agree with supplier; claim the lower amount until corrected</td></tr>
<tr><td><span class="pill warn">GSTIN differs</span></td><td>Same supplier PAN, different GSTIN, or GSTIN missing in books</td><td>Fix the supplier master, or ask supplier to amend</td></tr>
<tr><td><span class="pill fail">Not in GSTR-2B</span></td><td>In books, not reported by supplier</td><td>Defer ITC; follow up with supplier</td></tr>
<tr><td><span class="pill info">Not in books</span></td><td>Reported by supplier, not booked</td><td>Book it, or keep pending or reject in IMS</td></tr>
<tr><td><span class="pill fail">Duplicate in books</span></td><td>Same supplier invoice booked twice</td><td>Remove the duplicate</td></tr>
<tr><td><span class="pill info">Probable match</span></td><td>Matched on supplier, amount and date, but not number</td><td>Confirm it is the same document</td></tr>
</tbody></table></div>
<h2>4. Work out the ITC</h2>
<ul><li><strong>Claimable ITC:</strong> for matched documents, the lower of books and GSTR-2B, excluding documents marked "ITC not available".</li>
<li><strong>ITC at risk:</strong> books ITC not supported by GSTR-2B (missing documents, excess over 2B, duplicates).</li>
<li><strong>ITC in 2B not booked:</strong> credit you may be missing because the purchase is not in your books.</li></ul>
<h2>5. Follow up and record</h2>
<p>Send each supplier one clear list of their missing or wrong documents. 2Bmatch writes the message for you. Keep the Excel report with your GSTR-3B working papers.</p>
<h2>Common reasons for differences</h2>
<p>Supplier not filed, period differences, invoice number formats, wrong GSTIN, tax head errors, B2C reporting, duplicates and credit notes. <a href="/guides/itc-mismatch-reasons">See all 10 with fixes</a>.</p>
<section class="faq"><h2>FAQ</h2>${PILLAR_FAQ.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>
<p><a class="btn" href="/app">Reconcile my GSTR-2B</a></p>
</article>`,
  });
}

export function guidesIndex() {
  return layout({
    title: 'GST reconciliation guides', path: '/guides',
    description: 'Practical guides for accountants and businesses: GSTR-2B reconciliation, GSTR-2A vs 2B, IMS, ITC mismatches, time limits and exporting purchase registers.',
    body: `<article class="prose"><h1>Guides</h1><ul>
<li><a href="/gstr-2b-reconciliation">GSTR-2B reconciliation: step-by-step guide</a></li>
${GUIDES.map((g) => `<li><a href="/guides/${g.slug}">${esc(g.title)}</a><br><span class="small muted">${esc(g.description)}</span></li>`).join('')}
<li><a href="/tools/gstin-validator">GSTIN validator</a> · <a href="/tools/itc-time-limit-calculator">ITC time limit calculator</a></li>
</ul></article>`,
  });
}

export function guidePage(g) {
  return layout({
    title: g.title, path: `/guides/${g.slug}`, description: g.description,
    jsonld: { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.description, author: { '@type': 'Organization', name: '2Bmatch' } },
    body: `<article class="prose"><div class="breadcrumb"><a href="/">Home</a> › <a href="/guides">Guides</a></div><h1>${esc(g.title)}</h1>${g.body}
<p class="small muted">Related: <a href="/gstr-2b-reconciliation">GSTR-2B reconciliation guide</a> · <a href="/guides/itc-mismatch-reasons">ITC mismatch reasons</a> · <a href="/guides/ims-invoice-management-system">IMS explained</a></p></article>`,
  });
}

export function gstinTool() {
  const faq = [
    ['How is a GSTIN structured?', 'Two digits for the state code, the ten-character PAN of the business, one character for the registration number under that PAN in the state, the letter Z by default, and a check character.'],
    ['What does the check digit prove?', 'That the GSTIN is typed correctly. It does not prove that the registration exists or is active. Use the "Search Taxpayer" option on the GST portal for that.'],
    ['Is the GSTIN sent anywhere?', 'No. The check runs in your browser.'],
  ];
  return layout({
    title: 'Bulk GSTIN Validator: Check a Vendor Master for Invalid GST Numbers', path: '/tools/gstin-validator', scripts: ['/tools.js?v=2'], jsonld: faqLd(faq),
    description: 'Free bulk GSTIN checker: paste GST numbers or upload your vendor or customer master (Excel or CSV) to check the check digit, state, PAN, holder type, repeats and several GSTINs under one PAN.',
    body: `<article class="prose"><div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Tools</a> › GSTIN validator</div>
<h1>Bulk GSTIN validator</h1>
<p class="lead">Paste GSTINs, or upload your vendor or customer master, to check the format, state code and check digit, and to find repeats and PANs with several GSTINs. Typing mistakes in supplier GSTINs are a common reason why purchases do not match GSTR-2B.</p>
<div class="card" id="gstinTool"><label for="gstins">GSTINs (one per line, or paste a column from Excel)</label><textarea id="gstins" spellcheck="false" placeholder="27AAAAA0000A1Z5"></textarea>
<div class="toolbar"><button class="btn" id="checkGstin">Check</button><label class="btn btn-ghost" style="margin:0">Upload Excel or CSV<input type="file" id="gstinFile" accept=".xlsx,.csv,.txt,.zip" hidden></label><span class="small muted">Free up to 100 GSTINs at a time</span></div>
<div id="gstinOut" style="margin-top:12px"></div></div>
<h2>How a GSTIN is built</h2>
<p>A GSTIN has 15 characters: the <strong>state code</strong> (2 digits), the <strong>PAN</strong> (10 characters, whose fourth letter shows the holder type: C company, F firm or LLP, P individual, H HUF, T trust and so on), the <strong>entity number</strong> for that PAN in the state (1 character), <strong>Z</strong> by default, and a <strong>check character</strong> calculated from the first 14. A valid check character means the GSTIN is well formed. It does not show whether the registration is active.</p>
<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>
<div class="callout"><strong>Reconciling purchases?</strong> <a href="/app">2Bmatch</a> flags invalid GSTINs in your purchase register and matches suppliers by PAN when the GSTIN differs.</div></article>`,
  });
}

export function itcLimitTool() {
  return layout({
    title: 'ITC Time Limit Calculator: Section 16(4) Last Date', path: '/tools/itc-time-limit-calculator', scripts: ['/tools.js?v=2'],
    description: 'Find the last date to claim input tax credit for an invoice under section 16(4) of the CGST Act: 30 November after the financial year, or the annual return date if earlier.',
    body: `<article class="prose"><div class="breadcrumb"><a href="/">Home</a> › Tools</div>
<h1>ITC time limit calculator</h1>
<p class="lead">Enter the invoice date to see the last date to claim the ITC under section 16(4), as amended by the Finance Act 2022.</p>
<div class="card" id="itcTool"><label for="invDate">Invoice or debit note date</label><input type="text" id="invDate" placeholder="dd-mm-yyyy" value="">
<label for="annDate">Date you filed (or will file) the annual return for that year, if earlier than 30 November (optional)</label><input type="text" id="annDate" placeholder="dd-mm-yyyy">
<div id="itcOut" style="margin-top:14px;font-size:1.1rem"></div></div>
<p>Rule: the earlier of <strong>30 November following the end of the financial year</strong> of the invoice, and the <strong>date of filing the annual return</strong> for that year. Some earlier years have special relaxations (for example section 16(5) for FY 2017-18 to 2020-21). <a href="/guides/section-16-4-itc-time-limit">Read the guide</a>.</p>
<div class="callout"><strong>Invoices still missing from GSTR-2B?</strong> <a href="/app">Reconcile the year</a> to list them before the deadline.</div></article>`,
  });
}

export function simplePage(slug) {
  const pages = {
    security: ['Security & privacy: how 2Bmatch processes your GST data', '2Bmatch reconciles GSTR-2B and purchase registers locally in your browser. Files are never uploaded. Here is exactly what is and is not sent.', `
<h1>Security &amp; privacy</h1>
<p class="lead">Your GST data never leaves your computer.</p>
<h2>How it works</h2>
<p>When you choose or drop a GSTR-2B or purchase register file, the browser reads it locally and our JavaScript (<a href="/recon.js">viewable here</a>) matches it in memory. Nothing is sent to any server. Close the tab and the data is gone.</p>
<h2>What we do send</h2>
<ul><li>Anonymous usage events, for example "reconciliation run, 120 books documents, 110 GSTR-2B documents, 85% matched". They contain no GSTINs, names, invoice numbers, dates or amounts.</li>
<li>If you start a trial, buy or contact us: your email address, and what you choose to type.</li>
<li>Licence activation: your licence key, to check it is valid.</li></ul>
<h2>What we do not do</h2>
<ul><li>No upload of GST files, ever. No GST portal login, OTP or GSP access.</li><li>No third-party advertising or tracking scripts.</li><li>No selling of data.</li></ul>
<h2>Verify it yourself</h2><p>Open your browser's developer tools (Network tab) while reconciling. You will see only small JSON requests to <code>/api/e</code>, with no file data.</p>`],
    privacy: ['Privacy policy', '2Bmatch privacy policy: what data we collect, why, and your rights.', `
<h1>Privacy policy</h1><p class="muted">Last updated: 18 December 2026</p>
<p>2Bmatch ("we") provides GST reconciliation tools at this website. Files you reconcile are processed locally in your browser and are not transmitted to us.</p>
<h2>Data we collect</h2><ul>
<li><strong>Usage analytics:</strong> page views and product events with no personal data and no GST data. We do not use cookies for analytics. A random identifier is stored in your browser's session storage to group events from one visit, and visitor counts use a daily-rotating, non-reversible hash.</li>
<li><strong>Email address:</strong> when you start a trial, request a purchase or contact us. We use it to deliver your licence, support you and, if you opted in, send occasional product updates.</li>
<li><strong>Billing data:</strong> handled by our payment provider (merchant of record). We receive your email, the plan and the licence key, never card or bank details.</li></ul>
<h2>Retention</h2><p>Analytics events are kept for up to 24 months. You can ask us to delete your email and licence records at any time via the <a href="/contact">contact form</a>.</p>
<h2>Your rights</h2><p>You may request access to, correction of or deletion of your personal data, and you may opt out of product emails at any time.</p>`],
    terms: ['Terms of service', 'Terms of service for 2Bmatch.', `
<h1>Terms of service</h1><p class="muted">Last updated: 18 December 2026</p>
<p>By using 2Bmatch you agree to these terms.</p>
<h2>The service</h2><p>2Bmatch compares GSTR-2B (or GSTR-2A) data with purchase records and suggests the usual action for each result. Results are generated automatically from the files you provide and are an aid to reconciliation, not tax, legal or accounting advice. You are responsible for checking results before claiming, deferring or rejecting input tax credit or filing any return.</p>
<h2>Licences</h2><p>Pro licences are for the purchaser. Practice licences are for up to five users in one firm. Do not share licence keys publicly. Subscriptions renew automatically until cancelled through the payment provider's customer portal or by contacting us.</p>
<h2>Refunds</h2><p>Contact us within 14 days of your first payment for a full refund.</p>
<h2>Acceptable use</h2><p>Do not attempt to disrupt the service, circumvent licensing or misuse the contact and trial forms.</p>
<h2>Liability</h2><p>The service is provided "as is". To the extent permitted by law, our total liability is limited to the fees you paid in the 12 months before the claim. We are not liable for tax, interest or penalties arising from decisions made on the basis of automated outputs.</p>
<h2>Independence</h2><p>2Bmatch is not affiliated with the Goods and Services Tax Network (GSTN), CBIC or any government body. Tally, Busy, Zoho and other product names belong to their owners.</p>`],
    contact: ['Contact', 'Contact 2Bmatch: questions, Practice plans, invoices and feedback.', `
<h1>Contact us</h1><p>Questions, feedback, Practice plans or invoices. We usually reply within one business day.</p>
<form id="contactForm" class="card" style="max-width:620px"><label for="cEmail">Your email</label><input type="email" id="cEmail" required>
<label for="cName">Name (optional)</label><input type="text" id="cName"><label for="cCompany">Firm or company (optional)</label><input type="text" id="cCompany">
<label for="cMsg">Message</label><textarea id="cMsg" required maxlength="4000"></textarea><button class="btn" style="margin-top:10px">Send</button><div id="cOut"></div></form>`],
  };
  const p = pages[slug];
  if (!p) return null;
  return layout({ title: p[0], description: p[1], path: `/${slug}`, body: `<article class="prose">${p[2]}</article>`, scripts: slug === 'contact' ? ['/contact.js?v=2'] : [] });
}

export function notFound() {
  return layout({ title: 'Page not found', description: 'Page not found', path: '/404', noindex: true, body: '<article class="prose"><h1>Page not found</h1><p><a href="/">Go to the home page</a> or <a href="/app">reconcile GSTR-2B</a>.</p></article>' });
}

export const STATIC_PATHS = ['/', '/app', '/sales', '/tools', '/integrations', '/pricing', '/gstr-2b-reconciliation', '/guides', '/tools/gstin-validator', '/tools/itc-time-limit-calculator',
  '/tools/hsn-summary', '/tools/gst-late-fee-interest-calculator', '/tools/payables-ageing', '/tools/gstr-1-3b-2b-comparison', '/tools/invoice-series-check',
  '/tools/supplier-scorecard', '/tools/e-way-bill-validity-calculator', '/tools/gst-invoice-generator', '/tools/gst-calculator', '/tools/bank-reconciliation',
  '/tools/ledger-reconciliation', '/tools/receivables-ageing', '/tools/excel-to-tally', '/tools/gst-set-off-calculator', '/tools/rule-42-itc-reversal',
  '/tools/payroll-pf-esi-calculator', '/tools/stock-valuation', '/tools/drawing-power-calculator', '/tools/compliance-tracker', '/tools/gstr-9-annual-return-worksheet',
  '/tools/tds-26as-reconciliation', '/tools/fixed-asset-register-depreciation', '/tools/financial-statements-from-trial-balance', '/tools/cash-flow-forecast', '/tools/loan-emi-calculator',
  '/tools/cash-book-audit-checks', '/tools/payslip-generator', '/tools/gratuity-bonus-calculator', '/tools/abc-analysis-reorder-level', '/tools/msme-interest-calculator',
  '/tools/isd-credit-distribution', '/tools/blocked-itc-reverse-charge-check', '/tools/gstr-9c-reconciliation', '/tools/e-invoice-reconciliation', '/tools/intercompany-reconciliation',
  '/tools/consolidated-financial-statements', '/tools/ind-as-116-lease-calculator', '/tools/expected-credit-loss-provision-matrix', '/tools/forex-revaluation', '/tools/budget-vs-actual',
  '/tools/expense-claim-audit', '/tools/tds-on-payments-checker', '/tools/salary-tds-calculator', '/tools/advance-tax-calculator', '/tools/deferred-tax-calculator', '/tools/compliance-calendar',
  '/tools/three-way-match', '/tools/journal-entry-testing', '/tools/vendor-master-audit', '/tools/payroll-variance', '/tools/deferred-revenue-prepaid-schedule', '/tools/stock-count-reconciliation',
  '/enterprise', '/security', '/privacy', '/terms', '/contact'];
export function sitemap() {
  const urls = [...STATIC_PATHS, ...GUIDES.map((g) => `/guides/${g.slug}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${SITE.url}${u}</loc></url>`).join('\n')}\n</urlset>\n`;
}
