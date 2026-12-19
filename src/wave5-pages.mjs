// Pages for the fifth wave of apps, for larger companies and groups: ISD distribution, blocked ITC and reverse
// charge, GSTR-9C, e-invoice and e-way bill reconciliation, intercompany reconciliation, consolidation, Ind AS 116
// leases, expected credit loss, forex revaluation, budget vs actual and expense claim audit; and /enterprise.
// Files stay in the browser.
import { layout } from './layout.mjs';

const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
const crumb = (label) => `<div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Apps</a> › ${label}</div>`;
const faqHtml = (faq) => `<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`;
const W = 'style="max-width:1100px"';
const drop = (id, input, title, sub, accept = '.xlsx,.xls,.csv,.txt,.zip', multiple = false) => `<div class="drop" id="${id}" tabindex="0" role="button" aria-label="Choose ${title}"><strong>${title}</strong><br><span class="muted">${sub}</span><input type="file" id="${input}" accept="${accept}"${multiple ? ' multiple' : ''} hidden></div>`;
const noUpload = 'Nothing is uploaded: files are read in your browser.';
const page = ({ title, path, script, faq, description, body, wide = true }) => layout({ title, path, scripts: [`/${script}?v=1`], jsonld: faqLd(faq), wide, description, body });
const groupNote = '<div class="callout">For groups and larger companies: see <a href="/enterprise">2Bmatch for enterprises</a>, or the other group apps: <a href="/tools/intercompany-reconciliation">intercompany</a>, <a href="/tools/consolidated-financial-statements">consolidation</a>, <a href="/tools/ind-as-116-lease-calculator">leases</a>, <a href="/tools/expected-credit-loss-provision-matrix">ECL</a> and <a href="/tools/forex-revaluation">forex</a>.</div>';

export function isdTool() {
  const faq = [
    ['Who must register as an ISD?', 'From 1 April 2025, a company that receives input services for its other registrations under the same PAN (distinct persons) must register as an Input Service Distributor and distribute that credit through it (section 20 of the CGST Act and rule 39). This includes services charged to the head office under reverse charge.'],
    ['How is common credit split?', 'Credit for a service used by one registration goes to that registration alone. Credit for a service used by several (or all) goes to them in proportion to their turnover in their State in the relevant period: the previous financial year, or the last quarter with figures for a new unit. Only registrations that are operational in the current year share it.'],
    ['IGST, CGST or SGST?', 'IGST is distributed as IGST. CGST and SGST are distributed as CGST and SGST to a registration in the ISD\'s own State, and as IGST to registrations in other States. Cess goes as cess.'],
    ['What about credit notes and blocked credit?', 'A credit note reduces the credit in the same proportion as the original invoice was distributed. Credit blocked under section 17(5) is distributed separately as ineligible credit, so the recipient reports and reverses it.'],
    ['What do I file?', 'An ISD invoice to each recipient for the month, and GSTR-6 by the 13th of the next month. The recipients see the credit in GSTR-6A and their GSTR-2B. Export the allocation to Excel to prepare both.'],
  ];
  return page({ title: 'ISD Credit Distribution Calculator (Rule 39) for Multi-GSTIN Companies', path: '/tools/isd-credit-distribution', script: 'isd-app.js', faq,
    description: 'Distribute input service credit from an ISD to every GSTIN of the company under rule 39: pro rata on turnover, CGST/SGST to IGST across States, credit notes and blocked credit. For GSTR-6. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('ISD credit distribution')}<h1>ISD credit distribution</h1><p class="lead">Drop the month's input-service invoices received by your Input Service Distributor, list the company's registrations with their turnover, and get each GSTIN's credit by tax head for the ISD invoices and GSTR-6.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropIsd', 'fileIsd', 'Invoices received by the ISD', 'supplier, IGST, CGST, SGST and (optionally) the units each is for')}<div id="isdFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>ISD GSTIN<input type="text" id="isdGstin" maxlength="15" placeholder="27ABCDE1234F9Z5" autocomplete="off"></label><label>Month<input type="text" id="isdMonth" placeholder="April 2026"></label></div>
  <label for="isdRec" style="margin-top:10px;display:block"><b>Recipients</b>: one per line, GSTIN, name, turnover in the relevant period (paste from Excel)</label>
  <textarea id="isdRec" rows="6" style="width:100%" placeholder="27ABCDE1234F1Z5, Pune plant, 42,00,00,000&#10;29ABCDE1234F1Z3, Bengaluru office, 18,00,00,000"></textarea>
  <p class="small muted" style="margin:8px 0 0">${noUpload} In the "For" column of the invoices, write "all", GSTINs, State codes or State names, separated by ;. No files? <a href="#" id="isdSample">Try the sample month</a>.</p></div></div>
<div id="isdOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${groupNote}</article>` });
}

export function itcCheckTool() {
  const faq = [
    ['What does it look for?', 'Credits blocked by section 17(5): food and catering, beauty and health services, life and health insurance, motor cars and their repairs and insurance, car hire, club and gym memberships, holiday travel for staff, construction of buildings, CSR spending, gifts and free samples, and personal use. And services under reverse charge: goods transport agencies, advocates, security (from non-corporate suppliers), directors, sponsorship (from non-corporate sponsors), rent from unregistered landlords, metal scrap from unregistered suppliers, and import of services.'],
    ['How does it decide?', 'By words in the description, ledger or supplier name and by the HSN or SAC code. Items that are blocked except in specific cases are marked "likely"; items that depend on the facts (car hire, car repairs, construction) are marked "check". Review every hit: it is a first pass over a long register, not a decision.'],
    ['How is reverse charge worked out?', 'Tax at the usual rate on the taxable value (5% for GTA), as IGST when the supplier is in another State or outside India and as CGST and SGST otherwise. Rows marked reverse charge in your register count as booked; a GTA that charged GST is taken as forward charge; any other supplier that charged GST on a reverse-charge service is flagged to check. Unregistered suppliers need a self-invoice.'],
    ['Where does the tax go?', 'Reverse-charge tax is paid in cash in GSTR-3B Table 3.1(d), and the credit (where allowed) is claimed in Table 4A(3) in the same return. Blocked credit is not claimed, or is reversed in Table 4B(1).'],
    ['Is the list current?', 'It follows the long-standing lists and the changes from October 2024 (commercial rent and metal scrap) and January 2025 (sponsorship). Rates and exemptions change: check the notifications for your period. An aid, not legal advice.'],
  ];
  return page({ title: 'Blocked ITC 17(5) and Reverse Charge Checker for the Purchase Register', path: '/tools/blocked-itc-reverse-charge-check', script: 'itccheck-app.js', faq,
    description: 'Scan the purchase register for credit blocked under section 17(5) and services under reverse charge (GTA, legal, security, rent, import of services), with the RCM tax to pay and self-invoices needed. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Blocked ITC and reverse charge')}<h1>Blocked ITC and reverse charge check</h1><p class="lead">Drop the purchase or expense register to find credit you should not claim under section 17(5) and services on which you owe GST under reverse charge, before you file GSTR-3B.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropItc', 'fileItc', 'Purchase or expense register', 'supplier, description or ledger, taxable value and GST; Tally, Busy, Zoho or Excel')}<div id="itcFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Your GSTIN<input type="text" id="itcGstin" maxlength="15" placeholder="decides CGST+SGST or IGST" autocomplete="off"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No register? <a href="#" id="itcSample">Try the sample month</a>.</p></div></div>
<div id="itcOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Reconcile the credit you keep with GSTR-2B in the <a href="/app">GSTR-2B reconciliation</a>, and split common credit with <a href="/tools/rule-42-itc-reversal">rule 42</a>.</div></article>` });
}

export function gstr9cTool() {
  const faq = [
    ['Who files GSTR-9C?', 'A registered person whose aggregate turnover in the year is above ₹5 crore files GSTR-9C with GSTR-9: a reconciliation of the audited financial statements with the annual return, self-certified by the taxpayer since August 2021. It is due with GSTR-9, by 31 December after the year.'],
    ['What does each table do?', 'Table 5 takes the turnover in the audited accounts (for this GSTIN) and adjusts it for unbilled revenue, advances, deemed supplies, credit notes and other items to reach the turnover that should be in GSTR-9; 5R is the unexplained gap. Table 7 does the same for taxable turnover, Table 9 compares tax payable per the books with tax paid, and Table 12 compares ITC in the books with ITC claimed in GSTR-9.'],
    ['Where do the GSTR-9 figures come from?', 'Drop the year\'s GSTR-1, GSTR-3B and GSTR-2B JSON files (the same as for the <a href="/tools/gstr-9-annual-return-worksheet">GSTR-9 worksheet</a>) to fill them, or type them from your filed GSTR-9.'],
    ['Why can I flip the signs?', 'The printed form and practice differ on a few lines (credit notes issued after the year end, for one). Each adjustment has a + or − you can change; the default moves from the books\' figure towards GSTR-9\'s.'],
    ['What if a difference remains?', 'Explain it in Tables 6, 8, 10 and 13. Tax still payable goes in Table 11 and is paid through DRC-03 with interest. This worksheet prepares the figures; file on the portal or the offline tool.'],
  ];
  return page({ title: 'GSTR-9C Reconciliation Worksheet: Audited Accounts vs GSTR-9', path: '/tools/gstr-9c-reconciliation', script: 'gstr9c-app.js', faq,
    description: 'Prepare GSTR-9C: turnover (Table 5), taxable turnover (Table 7), tax (Table 9) and ITC (Table 12) from the audited accounts against GSTR-9, with the unreconciled differences. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('GSTR-9C reconciliation')}<h1>GSTR-9C reconciliation worksheet</h1><p class="lead">Reconcile the audited accounts with GSTR-9: type the books' figures, drop the year's return JSON (or type GSTR-9's figures), and see the unreconciled turnover, tax and ITC before you self-certify.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropG9c', 'fileG9c', 'GSTR-1, GSTR-3B and GSTR-2B JSON (optional)', 'the year\'s files, to fill GSTR-9\'s figures', '.json,.zip', true)}<div id="g9cFiles" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>GSTIN<input type="text" id="g9cGstin" maxlength="15" autocomplete="off"></label><label>Financial year<select id="g9cFy"></select></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="g9cSample">Try the sample year</a>.</p></div></div>
<div id="g9cForm" ${W} class="no-print"></div><div id="g9cOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function einvTool() {
  const faq = [
    ['Who must issue e-invoices?', 'Businesses whose aggregate turnover in any year from 2017-18 crossed ₹5 crore, for B2B invoices, credit and debit notes and exports. From 1 April 2025, those with turnover of ₹10 crore or more cannot report a document to the IRP more than 30 days after its date.'],
    ['Which files do I need?', 'Your sales register (with the buyer GSTIN), the list of e-invoices from the IRP or the e-invoice download on the GST portal (document number, IRN, acknowledgement date, value, status), and optionally the e-way bills generated in the month from the e-way bill portal.'],
    ['What does it find?', 'B2B invoices with no IRN, IRNs that were cancelled but are still in the books, IRNs not in the books, buyer GSTIN and value differences, documents reported late, invoices over ₹50,000 with no e-way bill, e-way bill values that differ, and e-way bills for documents not in the books.'],
    ['Why does an IRN not in the books matter?', 'E-invoices flow into GSTR-1 and the buyer\'s GSTR-2B. An IRN raised by mistake shows up as your sale and the buyer\'s credit unless it is cancelled within 24 hours or reversed by a credit note.'],
    ['What about services?', 'An e-way bill is needed only when goods move. Ignore "no e-way bill" for services, and check State limits and exempt goods.'],
  ];
  return page({ title: 'E-invoice and E-way Bill Reconciliation with the Sales Register', path: '/tools/e-invoice-reconciliation', script: 'einv-app.js', faq,
    description: 'Reconcile the sales register with e-invoices (IRN) and e-way bills: missing or cancelled IRNs, IRNs not booked, GSTIN and value differences, late reporting and missing e-way bills. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('E-invoice reconciliation')}<h1>E-invoice and e-way bill reconciliation</h1><p class="lead">Check the month's sales register against the IRNs on the IRP and the e-way bills, before GSTR-1 is filed and before a buyer asks where their credit is.</p></div>
<div class="grid3 no-print" ${W}>
  <div>${drop('dropEiB', 'fileEiB', 'Sales register', 'invoice no., date, buyer GSTIN, values')}<div id="eiBFile"></div></div>
  <div>${drop('dropEiI', 'fileEiI', 'E-invoices (IRN list)', 'from the IRP or the GST portal')}<div id="eiIFile"></div></div>
  <div>${drop('dropEiW', 'fileEiW', 'E-way bills (optional)', 'from the e-way bill portal')}<div id="eiWFile"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Value tolerance (₹)<input type="number" id="eiTol" value="1" min="0" step="1"></label><label>Late after (days)<input type="number" id="eiLate" value="30" min="1"></label><label>E-way bill above (₹)<input type="number" id="eiLimit" value="50000" min="0" step="1000"></label></div>
<p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="eiSample">Try the sample month</a>.</p></div>
<div id="eiOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Then check the sales register against GSTR-1 with <a href="/sales">Sales vs GSTR-1</a>, and the e-way bill's validity with the <a href="/tools/e-way-bill-validity-calculator">validity calculator</a>.</div></article>` });
}

export function icTool() {
  const faq = [
    ['What file do I need?', 'The intercompany ledgers of each group company: one file with an entity column (whose books), the counterparty, date, reference and debit and credit; or one file per company, naming the company when it is loaded. Exports from Tally, SAP, Oracle, Zoho or Excel work.'],
    ['How are the pairs matched?', 'Counterparty names are matched to group companies (Pvt Ltd, Private Limited and similar are ignored), or by the aliases you type. For each pair, A\'s balance with B plus B\'s balance with A should be nil. Entries are then paired: the same reference and amount, the same amount within the date window, and the same reference with a different amount.'],
    ['What usually explains a difference?', 'Goods or cash in transit at the period end, invoices booked by one side only, TDS deducted by the payer, foreign exchange differences, and entries posted to the wrong company. The entries in one set of books only are listed for each pair.'],
    ['Why does it matter?', 'Intercompany balances and transactions are eliminated on consolidation. If they do not agree, the consolidated accounts carry a difference that the auditor will ask about, and related-party disclosures may be wrong.'],
  ];
  return page({ title: 'Intercompany Reconciliation for Group Companies', path: '/tools/intercompany-reconciliation', script: 'ic-app.js', faq,
    description: 'Reconcile intercompany balances across group companies: the pair-by-pair matrix, entries in one set of books only, amount differences and third parties. For month-end close and consolidation. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Intercompany reconciliation')}<h1>Intercompany reconciliation</h1><p class="lead">Drop the intercompany ledgers of the group's companies to see which pairs do not agree, by how much, and the entries behind each difference.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropIc', 'fileIc', 'Intercompany ledgers', 'one file with an entity column, or one file per company', '.xlsx,.xls,.csv,.txt,.zip', true)}<div id="icFiles"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Date window (days)<input type="number" id="icWindow" value="15" min="0" max="120"></label><label>Tolerance (₹)<input type="number" id="icTol" value="1" min="0"></label></div>
  <label for="icAlias" style="margin-top:10px;display:block">Aliases (optional): <span class="small muted">one per line, ledger name = company</span></label><textarea id="icAlias" rows="3" style="width:100%" placeholder="HO Current Account = Demo Holdings Ltd"></textarea>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="icSample">Try the sample group</a>.</p></div></div>
<div id="icOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Then consolidate the group's trial balances with <a href="/tools/consolidated-financial-statements">consolidated financial statements</a>.</div></article>` });
}

export function consolTool() {
  const faq = [
    ['What does it prepare?', 'A consolidated balance sheet and statement of profit and loss in the Schedule III layout from one trial balance per company: line-by-line addition, the elimination of intercompany balances, income and expenses, unrealised profit in closing stock, and the parent\'s investment against each subsidiary\'s equity, with goodwill or capital reserve and the non-controlling interest.'],
    ['How are intercompany ledgers found?', 'A ledger named after another group company (for example "Demo Steel Pvt Ltd" in sundry debtors, or "Sales to Demo Steel Pvt Ltd") is eliminated. Investment ledgers named after a subsidiary are set against its equity. If the two sides do not cancel, the gap is shown as an unreconciled intercompany line so the profit is not changed by it: find it with the <a href="/tools/intercompany-reconciliation">intercompany reconciliation</a>.'],
    ['How are goodwill and NCI worked out?', 'Goodwill is the cost of the investment less the group\'s share of the subsidiary\'s equity at acquisition (type it; the share capital is used if you do not). A negative figure is a capital reserve. The non-controlling interest is its share of the subsidiary\'s equity at the reporting date and of the year\'s profit.'],
    ['What does it not do?', 'Fair value adjustments on acquisition, associates and joint ventures (equity method), foreign subsidiaries\' translation, step acquisitions, deferred tax on eliminations and changes in holding during the year. It is a working paper for AS 21 or Ind AS 110, not audited accounts.'],
  ];
  return page({ title: 'Consolidated Financial Statements from Trial Balances (AS 21, Ind AS 110)', path: '/tools/consolidated-financial-statements', script: 'consol-app.js', faq,
    description: 'Consolidate a parent and its subsidiaries from their trial balances: intercompany eliminations, unrealised profit, goodwill or capital reserve and non-controlling interest, in the Schedule III layout. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Consolidated financial statements')}<h1>Consolidated financial statements</h1><p class="lead">Drop one trial balance for each group company, say which is the parent and how much it owns of the others, and get the consolidated balance sheet and profit and loss with every elimination shown.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropCs', 'fileCs', 'Trial balances', 'one file per company: Tally, Busy, Zoho or Excel', '.xlsx,.xls,.csv,.txt,.zip', true)}</div>
  <div class="card"><div class="opts" style="margin:0"><label>Unrealised profit in closing stock (₹)<input type="number" id="csUrp" value="0" min="0" step="1000"></label><label>As at<input type="text" id="csDate" placeholder="31-03-2026"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="csSample">Try the sample group</a>.</p></div></div>
<div id="csEnts" ${W} class="no-print"></div><div id="csOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function leaseTool() {
  const faq = [
    ['What does Ind AS 116 require?', 'A lessee recognises a right-of-use asset and a lease liability for every lease, except short-term leases (12 months or less) and leases of low-value assets if it chooses. The liability is the present value of the lease payments at the incremental borrowing rate; the asset is the liability plus initial direct costs and restoration costs, less incentives. Rent then becomes interest on the liability and depreciation of the asset.'],
    ['Which companies apply it?', 'Companies under Ind AS: listed companies, and unlisted companies with a net worth of ₹250 crore or more, and their holding, subsidiary and associate companies. Companies under the Indian accounting standards (AS 19) expense operating lease rent instead.'],
    ['How is the schedule worked out?', 'Monthly, at the monthly equivalent of the annual rate. Payments in advance reduce the liability before interest for the month; payments in arrears after. Escalations step up the rent every period you set. The asset is depreciated straight line over the lease term.'],
    ['What do I put in the accounts?', 'For the year: interest (finance costs), depreciation, the closing liability split into current (repaid in the next 12 months) and non-current, the closing right-of-use asset, and new leases as additions. The rent paid is shown in financing activities in the cash flow statement.'],
    ['What is not covered?', 'Lease modifications, reassessment of the term, variable payments linked to an index, sale and leaseback and lessor accounting. Remeasure by entering the remaining lease as a new one from the modification date.'],
  ];
  return page({ title: 'Ind AS 116 Lease Calculator: Lease Liability, ROU Asset and Schedule', path: '/tools/ind-as-116-lease-calculator', script: 'lease-app.js', faq,
    description: 'Lease liability, right-of-use asset, interest and depreciation under Ind AS 116 for every lease in a register: monthly schedules, escalations, advance or arrears, current and non-current split for the year. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Ind AS 116 leases')}<h1>Ind AS 116 lease calculator</h1><p class="lead">Drop the lease register (or type one lease) to get the lease liability, right-of-use asset, interest and depreciation for the year, with the current and non-current split and a monthly schedule for each lease.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropLs', 'fileLs', 'Lease register', 'premises, start date, term or end date, rent; escalation and rate if known')}<div id="lsFile"></div>
  <details class="card" style="margin-top:10px"><summary><strong>Or type one lease</strong></summary><div class="opts" style="margin-top:8px">
    <label>Name<input type="text" id="lsName" placeholder="Office"></label><label>Start date<input type="date" id="lsStart"></label><label>Term (months)<input type="number" id="lsMonths" min="1" placeholder="60"></label>
    <label>Rent per period (₹)<input type="number" id="lsPay" min="0" placeholder="100000"></label><label>Paid<select id="lsFreq"><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="half-yearly">Half-yearly</option><option value="yearly">Yearly</option></select></label>
    <label>Timing<select id="lsTiming"><option value="advance">In advance</option><option value="arrears">In arrears</option></select></label><label>Escalation %<input type="number" id="lsEsc" min="0" step="0.5" value="0"></label><label>Every (months)<input type="number" id="lsEvery" min="1" value="12"></label>
    <label>Initial direct costs (₹)<input type="number" id="lsIdc" min="0" value="0"></label></div></details></div>
  <div class="card"><div class="opts" style="margin:0"><label>Financial year<select id="lsFy"></select></label><label>Discount rate % (IBR) if the file has none<input type="number" id="lsIbr" value="9" min="0" step="0.25"></label></div>
  <label class="small" style="display:block;margin-top:8px"><input type="checkbox" id="lsShort" checked> Expense short-term leases (12 months or less)</label>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No register? <a href="#" id="lsSample">Try the sample leases</a>.</p></div></div>
<div id="lsOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${groupNote}</article>` });
}

export function eclTool() {
  const faq = [
    ['What is the simplified approach?', 'Under Ind AS 109, trade receivables without a significant financing component are provided for at lifetime expected credit losses from day one. A provision matrix is the usual way: a loss rate for each age bucket from past experience, adjusted for the outlook, applied to the receivables in that bucket.'],
    ['How do I get the loss rates?', 'From history: for each bucket, the part of past year-end balances in that bucket that was later written off. Three to five years is usual. Then adjust for forward-looking information (an industry slowdown, a customer group under stress) with the uplift.'],
    ['What about disputed or insolvent customers?', 'Invoices with a remark such as dispute, legal, NCLT, insolvency, liquidation or doubtful are taken out of the matrix and provided for separately (100% unless you change it). Advances and unapplied receipts are listed apart, not netted.'],
    ['What goes in the accounts?', 'The closing allowance is set against trade receivables, and the change from the opening allowance (net of write-offs) is the impairment charge in profit and loss. Companies under AS make a provision for doubtful debts on a similar basis, though AS has no expected-loss model.'],
  ];
  return page({ title: 'Expected Credit Loss (ECL) Provision Matrix for Trade Receivables (Ind AS 109)', path: '/tools/expected-credit-loss-provision-matrix', script: 'ecl-app.js', faq,
    description: 'Work out the expected credit loss on trade receivables with a provision matrix (Ind AS 109 simplified approach): age buckets, loss rates, forward-looking uplift and specific provisions for disputed debts. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Expected credit loss')}<h1>Expected credit loss provision matrix</h1><p class="lead">Drop the open invoices of your debtors to age them, apply loss rates by bucket and provide separately for disputed and insolvent customers: the allowance and the charge for the year.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropEcl', 'fileEcl', 'Open invoices (debtors)', 'customer, invoice date, due date, amount, remarks')}<div id="eclFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>As at<input type="date" id="eclAsOf"></label><label>Credit days (if no due date)<input type="number" id="eclDays" value="30" min="0"></label>
  <label>Forward-looking uplift %<input type="number" id="eclFwd" value="0" step="1"></label><label>Opening allowance (₹)<input type="number" id="eclOpen" value="0" min="0"></label><label>Specific provision %<input type="number" id="eclImp" value="100" min="0" max="100"></label></div>
  <p class="small" style="margin:10px 0 4px"><b>Loss rates %</b> by days past due</p><div class="opts" id="eclRates" style="margin:0"></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="eclSample">Try the sample debtors</a>.</p></div></div>
<div id="eclOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Chase what is overdue with <a href="/tools/receivables-ageing">receivables and reminders</a>.</div></article>` });
}

export function fxTool() {
  const faq = [
    ['Which items are restated?', 'Monetary items in a foreign currency: receivables, payables, loans given and taken (ECB, buyer\'s credit, packing credit), and foreign currency bank balances (EEFC). They are translated at the closing rate, and the difference from the booked amount is an exchange gain or loss (Ind AS 21 and AS 11).'],
    ['And advances?', 'Advances paid or received for goods or services are non-monetary: they stay at the rate on the date of payment and are not restated. They are listed but not revalued.'],
    ['Which closing rate?', 'Use the rate your policy names, usually the RBI reference rate or the FEDAI rate at the balance sheet date, or your bank\'s rate. Type one rate for each currency found in the file.'],
    ['Anything special for long-term loans?', 'Companies under AS that opted for paragraph 46A may add exchange differences on long-term foreign currency loans to the asset financed or amortise them over the loan (FCMITDA). Ind AS companies may continue that only for loans taken before their first Ind AS year. Otherwise the difference goes to profit and loss.'],
  ];
  return page({ title: 'Forex Revaluation of Foreign Currency Balances at Period End', path: '/tools/forex-revaluation', script: 'fx-app.js', faq,
    description: 'Restate foreign currency receivables, payables, loans and bank balances at closing rates (Ind AS 21, AS 11): gain or loss by item and currency, with advances left at historical rates. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Forex revaluation')}<h1>Forex revaluation</h1><p class="lead">Drop the open foreign currency items, type the closing rates, and get the exchange gain or loss for each item, each currency and the journal entry.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropFx', 'fileFx', 'Open foreign currency items', 'party, type, currency, amount in foreign currency, booked rate or ₹ amount')}<div id="fxFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>As at<input type="date" id="fxAsOf"></label></div>
  <p class="small" style="margin:10px 0 4px"><b>Closing rates</b> (₹ for one unit)</p><div class="opts" id="fxRates" style="margin:0"><span class="small muted">The currencies in your file appear here.</span></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="fxSample">Try the sample items</a>.</p></div></div>
<div id="fxOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${groupNote}</article>` });
}

export function budgetTool() {
  const faq = [
    ['What files work?', 'The budget and the actuals, each with accounts in rows and months in columns (Apr-26, April 2026, 2026-04 and similar), as most budgets are kept; or a long list of account, month and amount, like a monthly trial balance export. A department or group column is used if present.'],
    ['How are lines matched?', 'By department and account name, then by account name alone. Actual lines with no budget are shown as unbudgeted; budget lines with no actuals show the whole budget as unspent.'],
    ['What is favourable?', 'Income above budget, and expenses below budget. Lines are flagged when the variance is at least the percentage you set (and the amount, if you set one).'],
    ['What is the forecast?', 'Actuals to date plus the budget for the remaining months: a simple full-year outlook to compare with the full-year budget.'],
  ];
  return page({ title: 'Budget vs Actual Variance Analysis by Month and Department', path: '/tools/budget-vs-actual', script: 'budget-app.js', faq,
    description: 'Compare the budget with actuals by account, department and month: year-to-date variances, favourable and adverse, unbudgeted spend and a full-year forecast, from Excel files. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Budget vs actual')}<h1>Budget vs actual</h1><p class="lead">Drop the budget and the actuals to see, for the year to date, which lines are over or under, by how much, and where the year is heading.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropBvB', 'fileBvB', 'Budget', 'accounts in rows, months in columns')}<div id="bvBFile"></div></div>
  <div>${drop('dropBvA', 'fileBvA', 'Actuals', 'the same layout, or account, month, amount')}<div id="bvAFile"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Year to date up to<select id="bvUpto"></select></label><label>Flag at variance %<input type="number" id="bvPct" value="10" min="0"></label><label>and at least (₹)<input type="number" id="bvMin" value="0" min="0" step="1000"></label></div>
<p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="bvSample">Try the sample budget</a>.</p></div>
<div id="bvOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Plan the cash side with the <a href="/tools/cash-flow-forecast">cash flow forecast</a>.</div></article>` });
}

export function expenseTool() {
  const faq = [
    ['What does it check?', 'Claims over the daily limit for the category and grade, possible duplicates (the same employee, date, amount and category, or the same bill twice), claims approved by the claimant, claims above the bill limit with no bill number, claims submitted late, expenses on a Sunday, round amounts, and GST bills that do not carry your GSTIN.'],
    ['How do limits work?', 'Set a daily limit for each category (hotel, meals, local travel, phone, client entertainment). For grades with other limits, add lines like "M3, hotel, 10000". Claims on the same day and category are added up before comparing.'],
    ['Why does the GSTIN on the bill matter?', 'A company can claim the GST on a hotel, flight or other business expense only if the bill is in the company\'s name with its GSTIN. Bills in the employee\'s name, or with no GSTIN, lose the credit. Meals, entertainment and gifts are blocked anyway.'],
    ['Is a flag a finding?', 'No: it is a claim to look at. A Sunday or a round amount can be fine; a duplicate may be two different meals. Read the note, then ask.'],
  ];
  return page({ title: 'Employee Expense Claim Audit: Limits, Duplicates and Lost GST', path: '/tools/expense-claim-audit', script: 'expense-app.js', faq,
    description: 'Audit employee expense claims: over-limit by grade, duplicates, self-approval, missing bills, late claims, weekend and round amounts, and GST credit lost on bills without your GSTIN. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Expense claim audit')}<h1>Expense claim audit</h1><p class="lead">Drop the month's expense claims to find what breaks the policy, what looks duplicated, and how much GST credit is lost on bills not in the company's name.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropEx', 'fileEx', 'Expense claims', 'employee, date, category, amount; bill no., GSTIN, approver if kept')}<div id="exFile"></div></div>
  <div class="card"><p class="small" style="margin:0 0 4px"><b>Daily limits (₹)</b></p><div class="opts" id="exLimits" style="margin:0"></div>
  <label for="exOver" style="margin-top:8px;display:block">Limits by grade: <span class="small muted">grade, category, limit</span></label><textarea id="exOver" rows="2" style="width:100%" placeholder="M3, hotel, 10000"></textarea>
  <div class="opts" style="margin:8px 0 0"><label>Bill needed above (₹)<input type="number" id="exBill" value="500" min="0"></label><label>Late after (days)<input type="number" id="exLate" value="60" min="1"></label><label>Our GSTINs<input type="text" id="exGstins" placeholder="comma separated"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="exSample">Try the sample claims</a>.</p></div></div>
<div id="exOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Check the cash book the same way with the <a href="/tools/cash-book-audit-checks">cash book audit checks</a>.</div></article>` });
}

export function enterprisePage() {
  const faq = [
    ['Do our files leave our network?', 'No. Every app reads the files in the browser and works them out there; nothing is uploaded to our server. The server keeps only licence records, the email addresses of people who sign up or write to us, and anonymous usage counts.'],
    ['Are you SOC 2 or ISO 27001 certified?', 'Not yet. We can answer your security questionnaire and explain the architecture, and because files are not uploaded, most of the controls those reports cover do not touch your data. If certification is a hard requirement for you, tell us.'],
    ['Is there single sign-on, an API or an on-premise version?', 'Not today. The apps are a single Node.js program with no third-party dependencies, so a private deployment on your own server is possible: write to us with what you need.'],
    ['Which standards do the apps follow?', 'GST law as amended to the time of writing, Schedule III, AS and Ind AS for the accounting apps (Ind AS 109, 110 and 116, and Ind AS 21 with AS 11), and Indian payroll law. Each app says what it covers and what it does not. They are working papers to review, not advice.'],
    ['How is it priced for a group?', 'Pro and Practice are on the <a href="/pricing">pricing page</a>. For more users, many entities or a private deployment, write to us with the numbers and we will send a quotation.'],
  ];
  const apps = [
    ['/tools/isd-credit-distribution', 'ISD credit distribution', 'Input service credit to every GSTIN under rule 39, by turnover, with CGST/SGST to IGST across States.'],
    ['/tools/blocked-itc-reverse-charge-check', 'Blocked ITC and reverse charge', 'Section 17(5) credits and reverse-charge services in the purchase register, with the tax to pay.'],
    ['/tools/gstr-9c-reconciliation', 'GSTR-9C reconciliation', 'Audited accounts against GSTR-9: turnover, taxable turnover, tax and ITC.'],
    ['/tools/e-invoice-reconciliation', 'E-invoice and e-way bills', 'The sales register against IRNs and e-way bills: missing, cancelled, late and different.'],
    ['/tools/intercompany-reconciliation', 'Intercompany reconciliation', 'Every pair of group companies, the balance gap and the entries behind it.'],
    ['/tools/consolidated-financial-statements', 'Consolidation', 'Group balance sheet and profit and loss from trial balances, with eliminations, goodwill and NCI.'],
    ['/tools/ind-as-116-lease-calculator', 'Ind AS 116 leases', 'Lease liability, right-of-use asset, interest and depreciation for a whole lease register.'],
    ['/tools/expected-credit-loss-provision-matrix', 'Expected credit loss', 'Ind AS 109 provision matrix for trade receivables, with specific provisions.'],
    ['/tools/forex-revaluation', 'Forex revaluation', 'Foreign currency balances restated at closing rates, by item and currency.'],
    ['/tools/budget-vs-actual', 'Budget vs actual', 'Year-to-date variances by account and department, with a full-year forecast.'],
    ['/tools/expense-claim-audit', 'Expense claim audit', 'Limits by grade, duplicates, self-approval and GST lost on employee claims.'],
    ['/tools/three-way-match', 'Three-way match', 'Supplier bills against purchase orders and goods receipts, before every payment run.'],
    ['/tools/journal-entry-testing', 'Journal entry testing', 'SA 240 ledger tests and Benford\'s law for the statutory and internal audit.'],
    ['/tools/vendor-master-audit', 'Vendor master audit', 'Duplicate vendors, employee bank accounts, PAN, GSTIN, IFSC and Udyam checks.'],
    ['/tools/payroll-variance', 'Payroll variance', 'Month-on-month salary register: joiners, leavers, pay changes and red flags.'],
    ['/tools/tds-on-payments-checker', 'TDS on payments', 'Section, threshold and rate for every payment, with short deduction and interest.'],
    ['/tools/deferred-tax-calculator', 'Deferred tax', 'Ind AS 12 deferred tax from carrying amounts and tax bases.'],
  ];
  return layout({ title: '2Bmatch for Enterprises: GST and Group Reporting Apps for Larger Companies', path: '/enterprise', jsonld: faqLd(faq), wide: true,
    description: 'GST and group reporting apps for multi-GSTIN companies, groups and their CA firms: ISD, GSTR-9C, e-invoice reconciliation, intercompany, consolidation, Ind AS 116, ECL and forex. Files never leave the browser.',
    body: `<article class="prose" ${W}><div class="breadcrumb"><a href="/">Home</a> › Enterprise</div>
<h1>2Bmatch for larger companies and groups</h1>
<p class="lead">Companies with many GSTINs and group reporting have more to reconcile every month. These apps take the exports you already have, from SAP, Oracle, Tally, Zoho or Excel, and do the matching in the browser, so the files never leave your machines.</p>
<p><a class="btn" href="/contact?topic=enterprise">Talk to us about your group</a> <a class="btn btn-ghost" href="/tools">See all the apps</a></p>
<h2>Apps for multi-GSTIN companies and groups</h2>
<div class="apps">${apps.map(([h, n, w]) => `<a class="app-tile" href="${h}"><span><h3>${n}</h3><p>${w}</p></span></a>`).join('')}</div>
<p>They sit with the rest of the suite: <a href="/app">GSTR-2B reconciliation</a> for every GSTIN, <a href="/tools/gstr-9-annual-return-worksheet">GSTR-9</a>, <a href="/tools/tds-26as-reconciliation">TDS vs 26AS</a>, <a href="/tools/bank-reconciliation">bank</a> and <a href="/tools/ledger-reconciliation">party ledger</a> reconciliation, <a href="/tools/financial-statements-from-trial-balance">financial statements</a>, <a href="/tools/fixed-asset-register-depreciation">fixed assets</a> and <a href="/tools/payroll-pf-esi-calculator">payroll</a>.</p>
<h2>Your data stays with you</h2>
<ul><li><b>No upload.</b> Files are read and matched in the browser. Our server never receives a purchase register, a trial balance or a payroll sheet.</li>
<li><b>What the server keeps:</b> licence records, the email of people who sign up or write to us, and anonymous counts of which apps are used. See <a href="/security">security and privacy</a>.</li>
<li><b>Works with any system:</b> columns are found by their headings, and you can change the mapping. No connector or credentials to your ERP are needed.</li></ul>
<h2>Volumes we have tested</h2>
<p>Measured on our own test machine with generated data (Node.js 22, the same code the browser runs):</p>
<div class="tbl-wrap"><table><thead><tr><th>Job</th><th class="num">Rows</th><th class="num">Time</th></tr></thead><tbody>
<tr><td>Purchase register vs GSTR-2B</td><td class="num">1,00,000 vs 95,000</td><td class="num">0.5 seconds</td></tr>
<tr><td>Purchase register vs GSTR-2B</td><td class="num">2,50,000 vs 2,37,500</td><td class="num">1.4 seconds</td></tr>
<tr><td>Bank book vs bank statement</td><td class="num">50,000 vs 45,000</td><td class="num">0.1 seconds</td></tr>
<tr><td>Bank book vs bank statement</td><td class="num">1,25,000 vs 1,12,500</td><td class="num">0.4 seconds</td></tr></tbody></table></div>
<p class="small muted">On a laptop, reading a large Excel file takes longer than the matching, and very large files need a machine with enough memory (about 0.5 GB for 2,50,000 rows a side). CSV files read fastest.</p>
<h2>What we do not have yet</h2>
<p>We would rather say it now than in procurement: no SOC 2 or ISO 27001 report, no single sign-on, no API and no packaged on-premise version. The apps are working papers for your finance and tax teams to review; they do not file returns or post to your ledger.</p>
<h2>Next step</h2>
<p>Tell us the number of GSTINs and entities, the systems you export from, and what you want to reconcile first. We will reply with what fits, a quotation, and answers to your security questions.</p>
<p><a class="btn" href="/contact?topic=enterprise">Contact us</a></p>
${faqHtml(faq)}</article>` });
}
