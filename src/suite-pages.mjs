// Suite pages: the tools hub, HSN summary builder, late fee and interest calculator, and integrations.
import { layout, esc } from './layout.mjs';

const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const crumb = (label) => `<div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Tools</a> › ${label}</div>`;

// The modules of the suite, grouped into apps. [href, name, what, when, plan, app, new]
export const APPS = [
  ['gst', 'GST returns', '#4338ca'], ['invoicing', 'Invoicing', '#0e7490'], ['accounting', 'Accounting', '#15803d'], ['tax', 'Income tax, TDS and compliance', '#9a3412'], ['integrations', 'Tally and integrations', '#b45309'],
  ['payroll', 'Payroll', '#be185d'], ['inventory', 'Inventory and finance', '#7c3aed'], ['corporate', 'Group reporting', '#0f766e'], ['audit', 'Audit and controls', '#1e40af'], ['practice', 'Practice', '#334155'], ['calculators', 'Calculators', '#64748b'],
];
export const MODULES = [
  ['/app', 'Purchases vs GSTR-2B', 'Match the purchase register with GSTR-2B: missing, mismatched and duplicate invoices, ITC at risk and supplier follow-ups.', 'Monthly, before GSTR-3B', 'Free · full lists and Excel in Pro', 'gst'],
  ['/sales', 'Sales vs GSTR-1', 'Check that every sale in your books is in GSTR-1 with the right GSTIN and values, so customers get their credit.', 'Before or after filing GSTR-1', 'Free · full lists and Excel in Pro', 'gst'],
  ['/tools/hsn-summary', 'HSN summary builder', 'Build the GSTR-1 HSN table (B2B and B2C) from an item-wise sales register, with HSN digit, UQC and rate checks.', 'Monthly, for GSTR-1', 'Free (10 rows a table) · full table and Excel in Pro', 'gst'],
  ['/tools/invoice-series-check', 'Invoice series and Table 13', 'Check invoice numbers against rule 46, find gaps and numbers out of date order, and build GSTR-1 Table 13 (documents issued).', 'Monthly, for GSTR-1', 'Free (10 checks) · all checks and Excel in Pro', 'gst'],
  ['/tools/gstr-1-3b-2b-comparison', 'GSTR-1 vs 3B vs 2B', 'Month-by-month gaps between GSTR-1 and GSTR-3B tax, and GSTR-2B and GSTR-3B ITC: the gaps behind DRC-01B and DRC-01C.', 'Monthly, and for the annual return', 'Free · Excel in Pro', 'gst'],
  ['/tools/gstr-9-annual-return-worksheet', 'GSTR-9 annual return', 'Tables 4 to 9 of GSTR-9 from a year of GSTR-1, 3B and 2B JSON, with the output tax, turnover and 8D ITC checks.', 'Once a year, by 31 December', 'Free · Excel in Pro', 'gst'],
  ['/tools/gst-set-off-calculator', 'GSTR-3B set-off', 'How IGST, CGST and SGST credit pay the month\'s tax under rule 88A, the cash to deposit and the credit carried forward.', 'Monthly, before GSTR-3B', 'Free · Excel in Pro', 'gst'],
  ['/tools/rule-42-itc-reversal', 'Rule 42 ITC reversal', 'Split common credit between taxable and exempt supplies: C1, C2, D1, D2 and C3 by tax head, monthly and the annual true-up.', 'Monthly, and after the year', 'Free · Excel in Pro', 'gst'],
  ['/tools/payables-ageing', 'Payables ageing (rule 37, MSME)', 'Bills unpaid after 180 days with the ITC to reverse and the GSTR-3B month, and MSME bills past the 45-day limit.', 'Monthly, and at year end', 'Free (10 rows a list) · full lists and Excel in Pro', 'gst'],
  ['/tools/supplier-scorecard', 'Supplier filing scorecard', 'Grade suppliers by how much of their ITC reached your GSTR-2B on time, from several months of GSTR-2B.', 'Quarterly', 'Free (10 suppliers) · all and Excel in Pro', 'gst'],
  ['/tools/isd-credit-distribution', 'ISD credit distribution', 'Distribute an Input Service Distributor\'s credit to each GSTIN by turnover under rule 39, with the cross-utilisation of IGST, CGST and SGST and the GSTR-6 tables.', 'Monthly, for GSTR-6', 'Free (10 invoices) · all and Excel in Pro', 'gst'],
  ['/tools/blocked-itc-reverse-charge-check', 'Blocked ITC and reverse charge', 'Scan the purchase register for section 17(5) blocked credits (cars, food, gifts, works contracts) and reverse charge services (GTA, legal, rent, directors) not yet paid.', 'Monthly, before GSTR-3B', 'Free (10 lines a list) · all and Excel in Pro', 'gst'],
  ['/tools/gstr-9c-reconciliation', 'GSTR-9C reconciliation', 'Tables 5, 7, 9 and 12 of GSTR-9C: turnover, taxable value, tax paid and ITC in the audited accounts against GSTR-9, with the reasons for each gap.', 'Once a year, by 31 December', 'Free · Excel in Pro', 'gst'],
  ['/tools/e-invoice-reconciliation', 'E-invoice and e-way bill check', 'Sales register vs the IRP e-invoice list and the e-way bill list: invoices without an IRN, cancelled IRNs, value and GSTIN gaps, late reporting and missing EWBs.', 'Monthly, before GSTR-1', 'Free (10 findings) · all and Excel in Pro', 'gst'],
  ['/tools/gst-invoice-generator', 'GST invoice maker', 'Tax invoices, credit notes, quotations and delivery challans with CGST/SGST or IGST, HSN, amount in words and UPI. Print or PDF.', 'Every sale', 'Free · e-invoice JSON and sales register in Pro', 'invoicing'],
  ['/tools/e-way-bill-validity-calculator', 'E-way bill validity', 'How long an e-way bill is valid for the distance, with over dimensional cargo and the extension window.', 'For every dispatch', 'Free', 'invoicing'],
  ['/tools/bank-reconciliation', 'Bank reconciliation', 'Bank book vs bank statement: cheques not presented, deposits not credited, charges and credits not in books, and the BRS.', 'Monthly', 'Free (10 rows a list) · Excel BRS in Pro', 'accounting'],
  ['/tools/ledger-reconciliation', 'Party ledger reconciliation', 'Your ledger of a supplier or customer vs their statement: entries only on one side, amount differences and a confirmation letter.', 'Quarterly, and at year end', 'Free (10 rows a list) · Excel in Pro', 'accounting'],
  ['/tools/receivables-ageing', 'Receivables and reminders', 'Debtors aged 0–30 to 180+ days by customer, with payment reminders by WhatsApp or email.', 'Weekly', 'Free (10 customers) · all and Excel in Pro', 'accounting'],
  ['/tools/tds-26as-reconciliation', 'TDS vs Form 26AS', 'TDS and TCS in your books against Form 26AS or AIS, deductor by deductor: credit missing, short or not booked.', 'Quarterly, and before the tax return', 'Free (10 deductors) · all and Excel in Pro', 'tax'],
  ['/tools/fixed-asset-register-depreciation', 'Fixed assets and depreciation', 'Schedule II depreciation (SLM or WDV, pro rata), the PPE schedule, and income-tax blocks with the 180-day rule.', 'At year end', 'Free (10 assets) · all and Excel in Pro', 'accounting'],
  ['/tools/financial-statements-from-trial-balance', 'Financial statements', 'A Schedule III balance sheet and profit and loss from a trial balance, with ratios and a ledger mapping you can change.', 'Quarterly, and at year end', 'Free · Excel in Pro', 'accounting'],
  ['/tools/excel-to-tally', 'Excel to Tally', 'Bank statements, voucher sheets and sales or purchase registers to Tally import XML, with ledger rules and ledger masters.', 'Whenever you post entries', 'Free (25 vouchers a file) · unlimited in Pro', 'integrations'],
  ['/integrations', 'Software integrations', 'Read exports from Tally, Busy, Zoho Books, Odoo, ERPNext, SAP Business One, Marg and Vyapar in every tool.', 'Setup', 'Free', 'integrations'],
  ['/tools/gstin-validator', 'Bulk GSTIN checker', 'Check a whole vendor or customer master: check digit, state, PAN, holder type, repeats and several GSTINs under one PAN.', 'When onboarding vendors', 'Free up to 100 · Excel in Pro', 'integrations'],
  ['/tools/payroll-pf-esi-calculator', 'Payroll: PF, ESI, net pay', 'PF, EPS, EDLI, ESI, professional tax and net pay from a salary sheet, the challan totals and the EPFO ECR file.', 'Monthly', 'Free (10 employees) · all, Excel and ECR in Pro', 'payroll'],
  ['/tools/payslip-generator', 'Payslips', 'Printable payslips for every employee from the salary sheet: earnings, PF, ESI, PT, TDS and net pay in words.', 'Monthly', 'Free (5 employees) · all and Excel in Pro', 'payroll'],
  ['/tools/gratuity-bonus-calculator', 'Gratuity and bonus', 'Gratuity with eligibility, the 15/26 rule and the tax-free part; statutory bonus for every employee.', 'On exit, and yearly', 'Free · Excel in Pro', 'payroll'],
  ['/tools/stock-valuation', 'Stock valuation and ageing', 'Closing stock by FIFO and weighted average from a movement register, with ageing and slow-moving items.', 'Monthly, and at year end', 'Free (10 items) · all and Excel in Pro', 'inventory'],
  ['/tools/drawing-power-calculator', 'Drawing power', 'Drawing power for a cash credit limit from stock, creditors and book debts, with your bank\'s margins.', 'Monthly stock statement', 'Free · Excel in Pro', 'inventory'],
  ['/tools/cash-flow-forecast', 'Cash flow forecast', 'Thirteen weeks of cash from your receivables, payables and regular payments: see the lowest week before it comes.', 'Weekly', 'Free · Excel in Pro', 'inventory'],
  ['/tools/abc-analysis-reorder-level', 'ABC analysis and reorder levels', 'Rank items A, B and C by value used, with reorder levels, safety stock, EOQ and what to order now.', 'Monthly', 'Free (10 items) · all and Excel in Pro', 'inventory'],
  ['/tools/stock-count-reconciliation', 'Stock count reconciliation', 'The physical count against the books by item and location: shortages and excesses in quantity and value, items not counted, and the adjustment entry.', 'At every stock count', 'Free (10 items) · all and Excel in Pro', 'inventory', true],
  ['/tools/intercompany-reconciliation', 'Intercompany reconciliation', 'Each group company\'s ledger of the others, pair by pair: balances that do not agree, entries on one side only, and goods or cash in transit.', 'Monthly, and before consolidation', 'Free (10 items) · all and Excel in Pro', 'corporate'],
  ['/tools/consolidated-financial-statements', 'Consolidation', 'A consolidated balance sheet and profit and loss from each company\'s trial balance: intercompany eliminations, unrealised profit, goodwill and minority interest.', 'Quarterly, and at year end', 'Free · Excel in Pro', 'corporate'],
  ['/tools/ind-as-116-lease-calculator', 'Ind AS 116 leases', 'Lease liability and right-of-use asset for each lease, with interest, depreciation, the year\'s journal entries and the maturity table for the notes.', 'At inception, and at year end', 'Free (12 months shown) · all and Excel in Pro', 'corporate'],
  ['/tools/expected-credit-loss-provision-matrix', 'Expected credit loss', 'An Ind AS 109 provision matrix for trade receivables: loss rates by ageing bucket, forward-looking uplift, credit-impaired debtors and the year\'s movement.', 'Quarterly, and at year end', 'Free (10 customers) · all and Excel in Pro', 'corporate'],
  ['/tools/forex-revaluation', 'Forex revaluation', 'Restate foreign-currency debtors, creditors, loans and bank balances at the closing rate: the gain or loss for each item and the journal entry.', 'Monthly, and at year end', 'Free (10 items) · all and Excel in Pro', 'corporate'],
  ['/tools/deferred-revenue-prepaid-schedule', 'Deferred revenue and prepaid', 'AMCs, subscriptions, insurance and advance rent spread over their periods by days: monthly revenue and expense, and year-end balances split current and non-current.', 'Monthly, and at year end', 'Free (10 items) · all and Excel in Pro', 'corporate', true],
  ['/tools/budget-vs-actual', 'Budget vs actual', 'Year-to-date variances by account and department, favourable or adverse, the lines over your threshold and a full-year outlook.', 'Monthly', 'Free (12 lines) · all and Excel in Pro', 'corporate'],
  ['/tools/expense-claim-audit', 'Expense claim audit', 'Check employee claims against daily limits by grade: duplicates, self-approval, missing bills, late claims and GST credit lost to bills without your GSTIN.', 'Monthly', 'Free (10 findings) · all and Excel in Pro', 'audit'],
  ['/tools/tds-on-payments-checker', 'TDS on payments', 'Section, threshold and rate for every expense and purchase payment: TDS missed or short deducted, 20% without PAN, interest and the monthly deposits.', 'Monthly, before the 7th', 'Free (10 payments) · all and Excel in Pro', 'tax', true],
  ['/tools/salary-tds-calculator', 'Salary TDS', 'Each employee\'s tax under the new and old regimes, the cheaper one, and the TDS to deduct each month for the rest of the year.', 'Monthly, and when declarations change', 'Free (10 employees) · all and Excel in Pro', 'tax', true],
  ['/tools/advance-tax-calculator', 'Advance tax and interest', 'The four instalments, what is still due, and interest under sections 234C and 234B on what was paid and when.', 'Before 15 June, September, December and March', 'Free · Excel in Pro', 'tax', true],
  ['/tools/deferred-tax-calculator', 'Deferred tax', 'Deferred tax assets and liabilities from carrying amounts and tax bases (Ind AS 12, AS 22), the net position and the charge for the year.', 'Quarterly, and at year end', 'Free · Excel in Pro', 'tax', true],
  ['/tools/compliance-calendar', 'Compliance calendar', 'Every GST, TDS, PF, advance tax, income tax and ROC due date in the year for your company, with ticks and a calendar file.', 'All year', 'Free · Excel in Pro', 'tax', true],
  ['/tools/three-way-match', 'Three-way match', 'Supplier bills against purchase orders and goods receipts: bills to hold for over-billing, price or no PO, duplicates, GRNI and open POs.', 'Before every payment run', 'Free (10 exceptions) · all and Excel in Pro', 'audit', true],
  ['/tools/journal-entry-testing', 'Journal entry testing', 'Ledger tests for audit: entries after the close, manual journals to revenue and cash, round sums, rare users, weekends and Benford\'s law.', 'At every audit, and quarterly', 'Free (10 exceptions) · all and Excel in Pro', 'audit', true],
  ['/tools/vendor-master-audit', 'Vendor master audit', 'Duplicate vendors by PAN, GSTIN, bank account or name, vendors paid into employees\' accounts, and PAN, GSTIN, IFSC and Udyam checks.', 'Quarterly, and when onboarding', 'Free (10 findings) · all and Excel in Pro', 'audit', true],
  ['/tools/payroll-variance', 'Payroll variance', 'This month\'s salary register against last month\'s: joiners, leavers, pay changes, shared bank accounts, pay after exit and the gross bridge.', 'Monthly, before salaries are paid', 'Free (10 findings) · all and Excel in Pro', 'audit', true],
  ['/tools/compliance-tracker', 'Compliance tracker', 'Every client\'s GST returns due this month, with what is filed and what is overdue, for CA and tax practices.', 'Daily', 'Free (5 clients) · all and Excel in Pro', 'practice'],
  ['/tools/cash-book-audit-checks', 'Cash book audit checks', 'Cash payments over ₹10,000, receipts of ₹2 lakh, cash loans, duplicates, round sums, voucher gaps and negative cash.', 'Before the audit', 'Free (10 findings) · all and Excel in Pro', 'practice'],
  ['/tools/gst-calculator', 'GST calculator', 'Add GST to a value or take it out of an inclusive price, with the CGST, SGST or IGST split and the amount in words.', 'Any time', 'Free', 'calculators'],
  ['/tools/gst-late-fee-interest-calculator', 'Late fee and interest calculator', 'Late fee for GSTR-3B and GSTR-1 with the turnover caps, and 18% interest on tax paid late or ITC reversed.', 'Whenever a return is late', 'Free', 'calculators'],
  ['/tools/itc-time-limit-calculator', 'ITC time limit calculator', 'The last date to claim ITC on an invoice under section 16(4).', 'Before 30 November', 'Free', 'calculators'],
  ['/tools/loan-emi-calculator', 'Loan EMI calculator', 'EMI, amortisation schedule, interest by financial year, prepayment savings and the true rate of a flat-rate loan.', 'Any time', 'Free · Excel in Pro', 'calculators'],
  ['/tools/msme-interest-calculator', 'MSME interest calculator', 'Compound interest at three times the bank rate on late payments to micro and small suppliers (MSMED Act s.16).', 'Monthly, and at year end', 'Free (10 bills) · all and Excel in Pro', 'calculators'],
];
// Count tools, not the integrations page.
const TOOLS = MODULES.filter(([href]) => href !== '/integrations');
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const words = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? `-${ONES[n % 10]}` : ''}`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const TOOL_TOTAL = TOOLS.length;
export const MODULE_COUNT = cap(words(TOOLS.length));
const abbr = (name) => name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !/^(vs|and|the|of|a)$/i.test(w)).slice(0, 2).map((w) => (/^\d/.test(w) ? w.slice(0, 2) : w[0])).join('').toUpperCase().slice(0, 3);

export function appGrid({ compact = false } = {}) {
  return APPS.map(([key, label, color]) => {
    const list = MODULES.filter((m) => m[5] === key);
    if (!list.length) return '';
    return `<h2 class="appcat">${label}</h2><div class="apps">${list.map(([href, name, what, , plan, , isNew]) => `<a class="app-tile" href="${href}"><span class="app-ic" style="background:${color}">${abbr(name)}</span><span><h3>${name}${isNew ? '<span class="tag-new">new</span>' : ''}</h3><p>${compact ? '' : what}</p>${compact ? '' : `<p style="margin-top:4px">${plan}</p>`}</span></a>`).join('')}</div>`;
  }).join('');
}

export function toolsHub() {
  return layout({
    title: 'GST, Accounting and Group Reporting Apps: Reconciliation, Tally, Payroll, Ind AS', path: '/tools',
    description: `${MODULE_COUNT} apps for Indian businesses and CA practices: GSTR-2B and GSTR-1 reconciliation, GST invoices, bank and ledger reconciliation, Excel to Tally, GSTR-9, TDS vs 26AS, depreciation, financial statements, payroll with PF and ESI, stock valuation, cash-flow forecast, ISD, GSTR-9C, e-invoice checks, intercompany and consolidation, Ind AS 116 leases, expected credit loss, forex revaluation, budgets, TDS and salary TDS, advance and deferred tax, a compliance calendar, three-way match, journal entry testing and vendor and payroll audits. Runs in your browser.`,
    body: `<article class="prose" style="max-width:1100px"><div class="breadcrumb"><a href="/">Home</a> › Tools</div>
<h1>The 2Bmatch apps</h1>
<p class="lead">${MODULE_COUNT} apps for GST, accounting, income tax, payroll, group reporting, audit and practice work, under one plan. Each reads the same exports from Tally, Busy, Zoho, Odoo, ERPNext or Excel, and each runs in your browser: no files are uploaded.</p>
${appGrid()}
<h2>How the apps fit the month</h2>
<ol><li><strong>Every day:</strong> raise invoices, check e-way bill validity, post bank and journal entries to Tally, and follow up customers who owe you.</li>
<li><strong>Before GSTR-1 (11th):</strong> reconcile sales with GSTR-1 and with the e-invoice and e-way bill lists, build the HSN summary and Table 13 from the invoice series check.</li>
<li><strong>When GSTR-2B arrives (14th):</strong> reconcile purchases, decide IMS actions and send supplier follow-ups.</li>
<li><strong>Before GSTR-3B (20th):</strong> check for blocked credits and reverse charge, distribute ISD credit, reverse ITC on bills unpaid after 180 days and on common credit (rule 42), work out the set-off, and compare GSTR-3B with GSTR-1 and GSTR-2B.</li>
<li><strong>Before the 7th:</strong> check TDS on last month's payments and deposit it; update salary TDS for new declarations.</li>
<li><strong>Before each payment run:</strong> match supplier bills with purchase orders and goods receipts.</li>
<li><strong>Month end:</strong> reconcile the bank, run payroll with PF and ESI and compare it with last month, audit expense claims, compare the budget, recognise deferred revenue and prepaid expenses, value stock and send the bank its drawing power statement.</li>
<li><strong>Quarter and year end:</strong> reconcile party ledgers, grade suppliers, clear MSME bills before the 45-day limit and true up rule 42.</li>
<li><strong>Quarter and year end for groups:</strong> reconcile intercompany balances, consolidate the trial balances, and work out leases, expected credit loss and forex revaluation for Ind AS.</li>
<li><strong>Quarterly:</strong> pay advance tax by the 15th of June, September, December and March, and file TDS returns.</li>
<li><strong>At the audit:</strong> test journal entries, audit the vendor master, reconcile the stock count and work out deferred tax.</li>
<li><strong>Once a year:</strong> GSTR-9 and the GSTR-9C reconciliation with the audited accounts. The compliance calendar keeps every date in view.</li>
<li><strong>For practices:</strong> the compliance tracker shows every client's returns due this month.</li></ol>
<p>For larger companies with several GSTINs or group companies, see <a href="/enterprise">2Bmatch for enterprises</a>.</p>
<p>Files from your accounting software work in every app. <a href="/integrations">See supported software and how to export</a>.</p></article>`,
  });
}

export function hsnTool() {
  const faq = [
    ['How many HSN digits must I report?', 'Since 1 April 2021: businesses with aggregate turnover above ₹5 crore in the previous year report 6 digits on all supplies. Up to ₹5 crore, 4 digits are mandatory on B2B supplies and optional on B2C supplies. Check the current notification for your case.'],
    ['Why are B2B and B2C separate?', 'GSTR-1 Table 12 now takes the HSN summary in two tabs, one for supplies to registered persons (B2B) and one for supplies to unregistered persons (B2C). This tool splits lines by whether the customer has a valid GSTIN.'],
    ['What columns does my sales register need?', 'HSN or SAC on every line, taxable value, and either the tax columns (IGST, CGST, SGST, cess) or the GST rate. Quantity, unit and description are used when present. Item-wise exports from Tally, Zoho, Odoo or ERPNext work.'],
    ['Is my sales data uploaded?', 'No. The file is read in your browser.'],
  ];
  return layout({
    title: 'HSN Summary for GSTR-1: Build Table 12 from Your Sales Register', path: '/tools/hsn-summary', scripts: ['/hsn-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Free HSN summary builder for GSTR-1 Table 12. Drop an item-wise sales register from Tally, Zoho, Odoo or Excel to get the B2B and B2C HSN tables with HSN digit, UQC and rate checks.',
    body: `<div class="prose" style="max-width:1100px">${crumb('HSN summary')}
<h1>HSN summary builder for GSTR-1</h1>
<p class="lead">Drop an item-wise sales register to get the HSN summary for GSTR-1 Table 12, split into B2B and B2C, with checks on HSN digits, units and rates.</p></div>
<div class="grid2 no-print" style="max-width:1100px">
  <div><div class="drop" id="dropHsn" tabindex="0" role="button" aria-label="Choose sales register"><strong>Item-wise sales register</strong><br><span class="muted">Excel or CSV with HSN/SAC on each line · <a href="/integrations">how to export</a></span><input type="file" id="fileHsn" accept=".xlsx,.csv,.txt,.zip" hidden></div><div id="hsnFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0">
    <label>Turnover last year<select id="hsnAato"><option value="upto5">Up to ₹5 crore (4 digits for B2B)</option><option value="above5">Above ₹5 crore (6 digits)</option></select></label>
    <label>Your GSTIN (optional, to split tax by state)<input type="text" id="hsnGstin" placeholder="27AAAAA0000A1Z5" spellcheck="false"></label></div>
    <p class="small muted" style="margin:8px 0 0">No file? <a href="#" id="hsnSample">Try the sample</a>.</p></div>
</div>
<div id="hsnOut" style="max-width:1100px"></div>
<article class="prose" style="max-width:1100px">
<h2>What the summary contains</h2>
<p>One row per HSN, rate and unit, with total quantity, taxable value, IGST, CGST, SGST and cess. Credit notes are subtracted. Services (SAC starting with 99) are reported with unit NA and quantity 0. The Excel download has the B2B and B2C tables and a sheet of checks. Check the column order against the current GSTR-1 offline tool template before you paste.</p>
<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>
<div class="callout"><strong>Filing GSTR-1?</strong> <a href="/sales">Reconcile sales with GSTR-1</a> to catch invoices that were left out or reported under the wrong GSTIN.</div></article>`,
  });
}

export function feeTool() {
  const faq = [
    ['What is the late fee for GSTR-3B and GSTR-1?', '₹50 a day (₹25 CGST + ₹25 SGST), or ₹20 a day for a nil return, from the day after the due date. For tax periods from June 2021 the total is capped at ₹500 for nil returns, ₹2,000 for turnover up to ₹1.5 crore, ₹5,000 for ₹1.5 to 5 crore and ₹10,000 above ₹5 crore (Notifications 19/2021 and 20/2021 – Central Tax).'],
    ['How is interest on late GST payment worked out?', '18% a year, for each day from the day after the due date until the day the tax is paid, on the part of the tax paid in cash (section 50(1)). The same 18% applies to ITC wrongly availed and utilised (section 50(3) read with rule 88B).'],
    ['Does it work for quarterly (QRMP) returns?', 'Yes: the same daily fee and caps apply. Type the due date for your state category (the 22nd or 24th after the quarter for GSTR-3B), since it is not filled in automatically.'],
  ];
  return layout({
    title: 'GST Late Fee and Interest Calculator (GSTR-3B, GSTR-1)', path: '/tools/gst-late-fee-interest-calculator', scripts: ['/calc-app.js?v=1'], jsonld: faqLd(faq),
    description: 'Calculate the late fee for GSTR-3B and GSTR-1 with the turnover caps, and 18% interest on GST paid late or ITC reversed. Free, instant, in your browser.',
    body: `<article class="prose">${crumb('Late fee and interest')}
<h1>GST late fee and interest calculator</h1>
<p class="lead">Work out the late fee for a late GSTR-3B or GSTR-1, and the interest on tax paid late. Dates are day-first (dd-mm-yyyy).</p>
<div class="card" id="feeTool"><h2 style="margin-top:0">Late fee</h2>
  <div class="opts" style="margin:0">
    <label>Return<select id="feeRet"><option value="3b">GSTR-3B</option><option value="1">GSTR-1</option></select></label>
    <label>Tax period<input type="month" id="feePeriod"></label>
    <label>Turnover last year<select id="feeAato"><option value="upto1_5">Up to ₹1.5 crore</option><option value="1_5to5">₹1.5 crore to ₹5 crore</option><option value="above5">Above ₹5 crore</option></select></label>
    <label class="chk"><input type="checkbox" id="feeNil"> Nil return</label>
    <label>Due date<input type="text" id="feeDue" placeholder="dd-mm-yyyy"></label>
    <label>Filed on (or will file on)<input type="text" id="feeFiled" placeholder="dd-mm-yyyy"></label>
  </div><div id="feeOut" style="margin-top:12px;font-size:1.05rem"></div>
  <p class="small muted">Monthly due dates are filled in: GSTR-3B on the 20th and GSTR-1 on the 11th of the next month. Quarterly (QRMP) filers and extended dates: type the due date that applies.</p></div>
<div class="card" id="intTool" style="margin-top:16px"><h2 style="margin-top:0">Interest</h2>
  <div class="opts" style="margin:0">
    <label>Tax paid late in cash, or ITC to reverse (₹)<input type="number" id="intAmt" min="0" step="1" value="100000"></label>
    <label>Due date<input type="text" id="intDue" placeholder="dd-mm-yyyy"></label>
    <label>Paid on<input type="text" id="intPaid" placeholder="dd-mm-yyyy"></label>
    <label>Rate (% a year)<input type="number" id="intRate" value="18" min="0" step="0.5"></label>
  </div><div id="intOut" style="margin-top:12px;font-size:1.05rem"></div></div>
<p class="small muted">This calculator is an aid. Late fee and interest rules change by notification and the GST portal's figures prevail. It is not tax advice.</p>
<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>
<div class="callout"><strong>Avoid reversals and interest:</strong> <a href="/app">reconcile purchases with GSTR-2B</a> before claiming ITC.</div></article>`,
  });
}

// Accounting software and portal files the suite reads, with export steps.
const SOFTWARE = [
  ['tally', 'TallyPrime and Tally.ERP 9', 'Excel or Tally XML', [
    '<strong>Excel:</strong> open Display More Reports › Account Books › Purchase Register (or Sales Register), pick the month, then Export (Alt+E) as Excel. Voucher-level registers with tax ledger columns work best.',
    '<strong>XML:</strong> export the vouchers (Transactions, or the Day Book) for the period in <em>XML (Data Interchange)</em> format. 2Bmatch reads purchases, debit notes and GST journals (sales and credit notes on the sales side), with GSTIN, supplier invoice number and tax from the ledger entries. XML reading is new: tell us if your file does not read.']],
  ['busy', 'Busy Accounting', 'Excel or CSV', ['Open the purchase or sales register report with GSTIN, bill number, bill date, taxable amount and tax columns, and export it to Excel.']],
  ['zoho', 'Zoho Books', 'CSV or XLSX', ['Export bills (or invoices for sales) from the list view as CSV or XLSX. Item-level exports are fine: lines with the same bill number are added up, and HSN/SAC is used for the HSN summary.']],
  ['odoo', 'Odoo', 'XLSX', ['In Accounting, open Vendors › Bills (or Customers › Invoices), select the records and use Export. Include Partner, Partner/Tax ID, Reference (the vendor\'s bill number), Invoice/Bill Date, Untaxed Amount, Tax and Total.']],
  ['erpnext', 'ERPNext', 'Excel', ['Open the Purchase Register or Sales Register report and export it. The Tax Id, Bill No, Bill Date, Net Total, tax account columns and Grand Total are recognised.']],
  ['sap', 'SAP Business One', 'Excel', ['Export the A/P invoice (or A/R invoice) list with BP name, GSTIN, Vendor Ref. No., document date, total before tax, tax and document total.']],
  ['others', 'Marg, Vyapar, myBillBook and others', 'Excel or CSV', ['Any purchase or sales report with GSTIN, invoice number and tax (or taxable value and GST rate) works. If a column is not recognised, pick it by hand: the choice is shown before matching.']],
  ['sheets', 'Excel and Google Sheets', 'XLSX or CSV', ['Any sheet with one row per invoice (or per item). In Google Sheets use File › Download › Microsoft Excel or CSV.']],
];
const PORTAL = [
  ['GSTR-2B', 'JSON or Excel (one or more months, or the ZIP)', '/app'],
  ['GSTR-2A', 'JSON', '/app'],
  ['GSTR-1', 'JSON (portal or offline tool) or the GSTR-1 Excel template', '/sales'],
];

export function integrationsPage() {
  return layout({
    title: 'Integrations: Tally, Busy, Zoho Books, Odoo, ERPNext, SAP B1 and GST Portal Files', path: '/integrations',
    description: '2Bmatch reads exports from TallyPrime (Excel and XML), Busy, Zoho Books, Odoo, ERPNext, SAP Business One, Marg, Vyapar and Excel, plus GSTR-2B, GSTR-2A and GSTR-1 files from the GST portal.',
    body: `<article class="prose" style="max-width:960px"><div class="breadcrumb"><a href="/">Home</a> › Integrations</div>
<h1>Works with the software you already use</h1>
<p class="lead">Every 2Bmatch tool reads the exports your accounting software already makes, plus the files the GST portal gives you. Columns are detected by name, item-level exports are added up per invoice, and you can correct any column by hand.</p>
<div class="tbl-wrap"><table><thead><tr><th>Software</th><th>File</th><th>Purchases</th><th>Sales</th><th>HSN summary</th></tr></thead><tbody>
${SOFTWARE.map(([id, name, file]) => `<tr><td><a href="#${id}">${esc(name)}</a></td><td>${file}</td><td>Yes</td><td>Yes</td><td>${['tally', 'busy', 'sap'].includes(id) ? 'Item-wise Excel' : 'Yes'}</td></tr>`).join('')}
</tbody></table></div>
<h2>GST portal files</h2>
<ul>${PORTAL.map(([r, f, href]) => `<li><strong>${r}:</strong> ${f}. <a href="${href}">Use it</a></li>`).join('')}</ul>
${SOFTWARE.map(([id, name, , steps]) => `<h2 id="${id}">${esc(name)}</h2>${steps.map((st) => `<p>${st}</p>`).join('')}`).join('\n')}
<h2>What you get out</h2>
<ul><li><strong>Excel reports</strong> that open in Excel, Google Sheets and LibreOffice (Pro).</li>
<li><strong>Supplier follow-ups</strong> opened in your email or WhatsApp with the message filled in; you choose the contact and press send.</li>
<li><strong>Print or save as PDF</strong> from any results page.</li></ul>
<h2>Why files, not a live connection</h2>
<p>A live link to Tally, Zoho or Odoo would need your books to pass through our server. Reading an export keeps your data on your computer, and works with every version of every package. If your export does not read, <a href="/contact">send us the column names</a> (not the data) and we will add it.</p>
</article>`,
  });
}
