// Pages for the second wave of suite modules: payables ageing, return comparison, invoice series check,
// supplier filing scorecard and e-way bill validity.
import { layout } from './layout.mjs';

const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const crumb = (label) => `<div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Tools</a> › ${label}</div>`;
const faqHtml = (faq) => `<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`;

export function payablesTool() {
  const faq = [
    ['What does rule 37 require?', 'If you do not pay a supplier the value of a supply and the tax on it within 180 days of the invoice date, you pay or reverse the ITC taken on it, in proportion to the amount still unpaid, with interest under section 50, in GSTR-3B for the tax period after the 180 days (rule 37 of the CGST Rules with the second proviso to section 16(2)). You can take the credit again once you pay.'],
    ['From when is the interest counted?', 'Section 50 interest applies to the reversed credit. Whether it runs from the date the credit was taken or from the 181st day is read differently by practitioners, so this tool leaves interest out. Work it out with the <a href="/tools/gst-late-fee-interest-calculator">interest calculator</a> on the basis you and your adviser use.'],
    ['What is the MSME 45-day rule?', 'Section 15 of the MSMED Act requires payment to a micro or small enterprise by the agreed date, which cannot be more than 45 days from acceptance of the goods or services, or within 15 days where there is no written agreement. A sum still unpaid past that limit is allowed as a deduction only in the year it is paid: section 43B(h) of the Income-tax Act, 1961, carried into section 37(2)(g) of the Income-tax Act, 2025 from tax year 2026-27. Medium enterprises are outside it.'],
    ['Which report do I need?', 'Any list of unpaid bills with the supplier, bill date and pending amount: TallyPrime Bills Payable (Display More Reports › Statements of Accounts › Outstandings › Payables), Busy bill-wise outstanding, the Zoho Books or Odoo payables ageing, or the ERPNext Accounts Payable report. A GST amount column gives exact ITC figures; an MSME category column (or your list of MSME suppliers) enables the 45-day check.'],
    ['Is my data uploaded?', 'No. The report is read in your browser.'],
  ];
  return layout({
    title: 'Payables Ageing: GST Rule 37 (180 Days) and MSME 45-Day Check', path: '/tools/payables-ageing', scripts: ['/payables-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Find bills unpaid after 180 days (ITC to reverse under GST rule 37, and the GSTR-3B month) and MSME bills past the 45-day limit of section 43B(h). Drop a Tally, Busy, Zoho or ERPNext payables report. Runs in your browser.',
    body: `<div class="prose" style="max-width:1100px">${crumb('Payables ageing')}
<h1>Payables ageing: rule 37 and the MSME 45-day limit</h1>
<p class="lead">Drop your outstanding bills report to see the ITC to reverse on bills unpaid after 180 days, the bills about to cross it, and MSME bills past their payment limit.</p></div>
<div class="grid2 no-print" style="max-width:1100px">
  <div><div class="drop" id="dropPay" tabindex="0" role="button" aria-label="Choose payables report"><strong>Bills payable / AP ageing report</strong><br><span class="muted">Excel or CSV from Tally, Busy, Zoho, Odoo or ERPNext · <a href="/integrations">how to export</a></span><input type="file" id="filePay" accept=".xlsx,.csv,.txt,.zip" hidden></div><div id="payFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0">
    <label>As of<input type="date" id="payAsOf"></label>
    <label>MSME credit terms<select id="payTerms"><option value="45">Written agreement: 45 days</option><option value="15">No agreement: 15 days</option></select></label>
    <label>GST rate, if the report has no GST column<select id="payRate"><option value="">None</option><option>5</option><option>12</option><option selected>18</option><option>28</option></select></label></div>
    <label style="margin-top:10px;display:block">MSME suppliers (optional: GSTINs or names, one per line)<textarea id="payMsme" rows="2" spellcheck="false" placeholder="27AAAAA0000A1Z5"></textarea></label>
    <p class="small muted" style="margin:8px 0 0">No file? <a href="#" id="paySample">Try the sample</a> (as of 15-12-2026).</p></div>
</div>
<div id="payOut" style="max-width:1100px"></div>
<article class="prose" style="max-width:1100px">
<h2>What it checks</h2>
<ul><li><strong>Rule 37:</strong> each bill over 180 days old with an amount pending, the ITC on the unpaid part, and the GSTR-3B month to reverse it in.</li>
<li><strong>Coming up:</strong> bills that reach 180 days in the next 30 days, so you can pay them and keep the credit.</li>
<li><strong>MSME limit:</strong> bills from micro and small enterprises unpaid past 45 days (or 15 without an agreement), and those due in the next 15 days.</li></ul>
${faqHtml(faq)}
<div class="callout"><strong>Next:</strong> <a href="/app">reconcile purchases with GSTR-2B</a> before you claim the credit again.</div></article>`,
  });
}

export function returnsTool() {
  const faq = [
    ['Why compare GSTR-1, GSTR-3B and GSTR-2B?', 'The GST system compares them every month. When the tax in GSTR-1 exceeds the tax paid in GSTR-3B beyond a set limit it sends an intimation in DRC-01B (rule 88C); when GSTR-3B claims more ITC than GSTR-2B shows beyond a set limit it sends DRC-01C (rule 88D). Each asks you to pay the difference or explain it, and an unanswered intimation can block GSTR-1 filing. The limits are set by notification: check the current one.'],
    ['Which figures go in?', 'GSTR-1: the total tax on outward supplies. GSTR-3B output tax: Table 3.1(a) and (b). GSTR-2B ITC: the ITC available. GSTR-3B ITC: Table 4(A). Each is IGST + CGST + SGST + cess in rupees.'],
    ['Which files can I drop?', 'The GSTR-1 JSON (from the offline tool or the portal), the GSTR-2B JSON and a GSTR-3B JSON in the API layout. The tool reads the month from each file. Anything else can be typed or pasted from Excel.'],
    ['Why is there a gap when nothing is wrong?', 'Timing: amendments, credit notes, invoices a supplier filed late, and ITC taken in a later month all move tax between months. The yearly totals help: a gap that reverses the next month is usually timing.'],
  ];
  return layout({
    title: 'GSTR-1 vs GSTR-3B vs GSTR-2B Comparison (DRC-01B, DRC-01C Check)', path: '/tools/gstr-1-3b-2b-comparison', scripts: ['/returns-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Compare GSTR-1 liability with GSTR-3B and GSTR-2B ITC with GSTR-3B for every month of the year, before a DRC-01B or DRC-01C intimation does. Drop the JSON files or paste the figures. Free, in your browser.',
    body: `<div class="prose" style="max-width:1100px">${crumb('Return comparison')}
<h1>GSTR-1 vs GSTR-3B vs GSTR-2B</h1>
<p class="lead">See, month by month, where GSTR-3B paid less tax than GSTR-1 reports or claimed more ITC than GSTR-2B shows: the gaps behind DRC-01B and DRC-01C intimations.</p></div>
<div class="grid2 no-print" style="max-width:1100px">
  <div><div class="drop" id="dropRet" tabindex="0" role="button" aria-label="Choose return files"><strong>GSTR-1, GSTR-2B and GSTR-3B JSON</strong><br><span class="muted">Several files at once, any months · or type the figures below</span><input type="file" id="fileRet" accept=".json,.zip" multiple hidden></div><div id="retFiles" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0">
    <label>Financial year<select id="retFy"></select></label>
    <label>Ignore differences up to (₹)<input type="number" id="retTol" value="10" min="0" step="1"></label></div>
    <p class="small muted" style="margin:8px 0 0">No files? <a href="#" id="retSample">Try the sample</a> · <a href="#" id="retClear">Clear</a>. Paste a column from Excel into any cell to fill down.</p></div>
</div>
<div id="retGrid" style="max-width:1100px;margin-top:14px"></div>
<div id="retOut" style="max-width:1100px"></div>
<article class="prose" style="max-width:1100px">${faqHtml(faq)}
<div class="callout"><strong>Find the invoices behind an ITC gap:</strong> <a href="/app">reconcile purchases with GSTR-2B</a>. For a liability gap, <a href="/sales">reconcile sales with GSTR-1</a>.</div></article>`,
  });
}

export function seriesTool() {
  const faq = [
    ['What are the rules for invoice numbers?', 'Rule 46(b) of the CGST Rules: a consecutive serial number of at most 16 characters, in one or more series, using letters, digits, hyphen (-) and slash (/) only, unique for a financial year. Credit and debit notes follow the same pattern under rule 53.'],
    ['What is GSTR-1 Table 13?', 'The summary of documents issued in the period: for each kind of document and each series, the first and last number, the total, the number cancelled and the net issued. This tool builds it from your sales register for any month.'],
    ['How does it treat missing numbers?', 'A number missing inside a series is counted under "Cancelled" in Table 13 and listed, because Table 13 expects every number in the range to be either issued or cancelled. If the invoice was issued, it is missing from your export: find it before filing.'],
    ['Which files work?', 'The sales register from Tally (Excel or XML; cancelled vouchers in the XML are counted as cancelled), Busy, Zoho Books, Odoo, ERPNext or any sheet with the invoice number, date and document type. Not the GSTR-1 JSON: it does not list B2C invoice numbers.'],
  ];
  return layout({
    title: 'Invoice Series Check and GSTR-1 Table 13 (Documents Issued)', path: '/tools/invoice-series-check', scripts: ['/series-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Check invoice numbers against GST rule 46 (16 characters, allowed characters, unique per year), find missing numbers and build GSTR-1 Table 13 (documents issued) from your sales register. Free, in your browser.',
    body: `<div class="prose" style="max-width:1100px">${crumb('Invoice series check')}
<h1>Invoice series check and GSTR-1 Table 13</h1>
<p class="lead">Drop the sales register to find numbers that break rule 46, gaps in each series and numbers out of date order, and get the "documents issued" table for GSTR-1.</p></div>
<div class="grid2 no-print" style="max-width:1100px">
  <div><div class="drop" id="dropSer" tabindex="0" role="button" aria-label="Choose sales register"><strong>Sales register</strong><br><span class="muted">Excel, CSV or Tally XML with invoice number, date and voucher type · <a href="/integrations">how to export</a></span><input type="file" id="fileSer" accept=".xlsx,.csv,.txt,.xml,.zip" multiple hidden></div><div id="serFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Table 13 for<select id="serMonth"></select></label></div>
    <p class="small muted" style="margin:8px 0 0">No file? <a href="#" id="serSample">Try the sample</a>.</p></div>
</div>
<div id="serOut" style="max-width:1100px"></div>
<article class="prose" style="max-width:1100px">${faqHtml(faq)}
<div class="callout"><strong>Filing GSTR-1?</strong> Also build the <a href="/tools/hsn-summary">HSN summary</a> and <a href="/sales">reconcile sales with GSTR-1</a>.</div></article>`,
  });
}

export function scorecardTool() {
  const faq = [
    ['How is a supplier graded?', 'Each document in GSTR-2B carries the supplier\'s own tax period. When that period is earlier than the GSTR-2B month the document appeared in, the supplier filed late and your ITC arrived late. The grade is the share of a supplier\'s ITC that arrived on time: A 98% or more, B 90%, C 75%, D below 75%.'],
    ['How many months should I use?', 'Three to twelve. One month cannot show lateness that spills into the next GSTR-2B. Drop the JSON or Excel download for each month.'],
    ['What can I do with it?', 'Follow up with C and D suppliers before the 11th, move purchases to suppliers who file on time, and plan for ITC that tends to arrive a month late. <a href="/app">Reconcile each month</a> to find invoices that never arrived at all.'],
    ['Is the data uploaded?', 'No. The files are read in your browser.'],
  ];
  return layout({
    title: 'Supplier GST Filing Scorecard from GSTR-2B', path: '/tools/supplier-scorecard', scripts: ['/scorecard-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Grade suppliers by how much of their ITC reached your GSTR-2B on time, from several months of GSTR-2B JSON or Excel. Find late filers before they cost you credit. Free, in your browser.',
    body: `<div class="prose" style="max-width:1100px">${crumb('Supplier scorecard')}
<h1>Supplier filing scorecard</h1>
<p class="lead">Drop a few months of GSTR-2B to see which suppliers file late, how much of your ITC arrives a month or more late, and who to follow up first.</p></div>
<div class="grid2 no-print" style="max-width:1100px">
  <div><div class="drop" id="dropSc" tabindex="0" role="button" aria-label="Choose GSTR-2B files"><strong>GSTR-2B, several months</strong><br><span class="muted">JSON or Excel downloads, or the ZIP</span><input type="file" id="fileSc" accept=".json,.xlsx,.zip" multiple hidden></div><div id="scFiles" class="filelist"></div></div>
  <div class="card"><p class="small" style="margin:0">Each file adds a month. Repeated documents are counted once.</p>
    <p class="small muted" style="margin:8px 0 0">No files? <a href="#" id="scSample">Try the sample</a> (three months).</p></div>
</div>
<div id="scOut" style="max-width:1100px"></div>
<article class="prose" style="max-width:1100px">${faqHtml(faq)}</article>`,
  });
}

export function ewbTool() {
  const faq = [
    ['How long is an e-way bill valid?', 'One day for up to 200 km, and one more day for every further 200 km or part of it (rule 138(10) of the CGST Rules, from 1 January 2021). For over dimensional cargo, and for multimodal movement that includes a ship, it is one day for every 20 km or part.'],
    ['When does a day end?', 'Each day ends at midnight of the day after the date of generation. An e-way bill generated at 15:30 on the 10th for 150 km is valid until 23:59 on the 11th.'],
    ['From when is validity counted?', 'From the time the e-way bill is generated with vehicle details (the first entry in Part-B). When Part-B is filled in later, validity starts then.'],
    ['Can it be extended?', 'Yes, by the generator, while the goods are in transit for reasons such as a breakdown or transhipment. The portal allows the extension in a window of 8 hours before to 8 hours after expiry.'],
  ];
  return layout({
    title: 'E-Way Bill Validity Calculator (200 km a Day, ODC 20 km)', path: '/tools/e-way-bill-validity-calculator', scripts: ['/ewb-app.js?v=1'], jsonld: faqLd(faq),
    description: 'Work out how long an e-way bill is valid: one day per 200 km (20 km for over dimensional cargo), ending at midnight, with the extension window. Free and instant.',
    body: `<article class="prose">${crumb('E-way bill validity')}
<h1>E-way bill validity calculator</h1>
<p class="lead">Enter the distance and when the e-way bill was generated to see the last day it is valid and when it can be extended.</p>
<div class="card"><div class="opts" style="margin:0">
  <label>Distance (km)<input type="number" id="ewbKm" min="1" step="1" value="450"></label>
  <label>Generated (Part-B entered) on<input type="datetime-local" id="ewbFrom"></label>
  <label>Cargo<select id="ewbCargo"><option value="normal">Normal: 200 km a day</option><option value="odc">Over dimensional, or by ship: 20 km a day</option></select></label>
</div><div id="ewbOut" style="margin-top:12px;font-size:1.05rem"></div></div>
<p class="small muted">An aid. The e-way bill portal's validity prevails. Not tax advice.</p>
${faqHtml(faq)}</article>`,
  });
}
