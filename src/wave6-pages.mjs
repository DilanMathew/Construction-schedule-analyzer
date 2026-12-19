// Pages for the sixth wave of apps: income tax and compliance (TDS on payments, salary TDS, advance tax, deferred
// tax, compliance calendar), audit and controls (three-way match, journal entry testing, vendor master audit,
// payroll variance), deferred revenue and prepaid expenses, and physical stock count. Files stay in the browser.
import { layout } from './layout.mjs';

const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
const crumb = (label) => `<div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Apps</a> › ${label}</div>`;
const faqHtml = (faq) => `<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`;
const W = 'style="max-width:1100px"';
const drop = (id, input, title, sub, accept = '.xlsx,.xls,.csv,.txt,.zip', multiple = false) => `<div class="drop" id="${id}" tabindex="0" role="button" aria-label="Choose ${title}"><strong>${title}</strong><br><span class="muted">${sub}</span><input type="file" id="${input}" accept="${accept}"${multiple ? ' multiple' : ''} hidden></div>`;
const noUpload = 'Nothing is uploaded: files are read in your browser.';
const page = ({ title, path, script, faq, description, body, wide = true }) => layout({ title, path, scripts: [`/${script}?v=1`], jsonld: faqLd(faq), wide, description, body });
const lawNote = 'From 1 April 2026 the Income-tax Act, 2025 replaces the 1961 Act: sections and forms are renumbered (TDS on payments sits in section 393, salary in section 392; Form 24Q is now Form 138 and 26Q is Form 140). The app keeps the familiar 1961 section codes as labels because ledgers and Form 26AS history use them. Rates and thresholds follow the 2025 amendments, which carried across; check the current notification before you rely on a figure.';
const taxNote = `<div class="callout">Also for tax: <a href="/tools/tds-on-payments-checker">TDS on payments</a>, <a href="/tools/salary-tds-calculator">salary TDS</a>, <a href="/tools/advance-tax-calculator">advance tax</a>, <a href="/tools/tds-26as-reconciliation">TDS vs Form 26AS</a>, <a href="/tools/deferred-tax-calculator">deferred tax</a> and the <a href="/tools/compliance-calendar">compliance calendar</a>.</div>`;
const auditNote = `<div class="callout">Also for audits and controls: <a href="/tools/three-way-match">three-way match</a>, <a href="/tools/journal-entry-testing">journal entry testing</a>, <a href="/tools/vendor-master-audit">vendor master audit</a>, <a href="/tools/payroll-variance">payroll variance</a>, <a href="/tools/cash-book-audit-checks">cash book checks</a> and <a href="/tools/expense-claim-audit">expense claims</a>. For groups, see <a href="/enterprise">2Bmatch for enterprises</a>.</div>`;
const fyOpts = (sel) => [2025, 2026, 2027].map((y) => `<option value="${y}"${y === sel ? ' selected' : ''}>${y}-${String((y + 1) % 100).padStart(2, '0')}</option>`).join('');

export function tdsPayTool() {
  const faq = [
    ['What does it check?', 'For each expense or purchase payment: which TDS section applies (contractors, professional and technical fees, rent, commission, interest, partners\' remuneration, purchase of goods), whether the threshold is crossed for that payee in the year (or month, for rent), the TDS due at the right rate, and what you actually deducted. It lists short and missed deductions with interest, the monthly deposit due dates, and a summary by section and by payee.'],
    ['How does it know the section?', 'From a section column if your file has one; otherwise from the ledger or narration ("freight", "legal fees", "office rent", "commission"). Guessed sections are marked so you can check them. GST, electricity, bank charges and salaries are left out.'],
    ['Which rates and thresholds?', '194C: 1% for individuals and HUFs, 2% for others, above ₹30,000 a bill or ₹1 lakh a year. 194J: 10% professional, 2% technical, above ₹50,000 a year. 194I: 10% land, building and furniture, 2% plant and machinery, above ₹50,000 a month. 194H: 2% above ₹20,000. 194A (other than banks): 10% above ₹10,000. 194T: 10% above ₹20,000. 194Q: 0.1% on purchases above ₹50 lakh from a seller, if your turnover last year was above ₹10 crore. Without a valid PAN, at least 20% (5% for 194Q). You can change any of these.'],
    ['How is interest worked out?', 'At 1% a month or part of a month from the date of payment or credit to the date you choose, on the TDS not deducted (section 201(1A)(i)). Once deducted, interest for late deposit is 1.5% a month. Disallowance of 30% of the expense (section 40(a)(ia)) is not computed.'],
    ['What about the new Income-tax Act?', lawNote],
  ];
  return page({ title: 'TDS on Payments Checker: Sections, Thresholds, Short Deduction and Interest', path: '/tools/tds-on-payments-checker', script: 'tdspay-app.js', faq,
    description: 'Check TDS on every expense and purchase payment: 194C, 194J, 194I, 194H, 194A, 194T and 194Q thresholds and rates, 20% without PAN, short deductions, interest and deposit dates. From Tally or Excel. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('TDS on payments')}<h1>TDS on payments checker</h1><p class="lead">Drop the expense and purchase payments for the year to find where TDS was missed or short deducted, what is due by section and payee, the interest so far, and when each month's TDS must be deposited.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropTp', 'fileTp', 'Payments or expense ledger', 'party, PAN, date, ledger or nature, amount and TDS deducted; Tally, Busy, Zoho or Excel')}<div id="tpFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Interest up to<input type="date" id="tpAsOf"></label><label>Tolerance (₹)<input type="number" id="tpTol" value="1" min="0" step="1"></label>
  <label class="chk"><input type="checkbox" id="tpQ"> Our turnover last year was above ₹10 crore (194Q)</label></div>
  <details style="margin-top:10px"><summary class="small"><b>Rates and thresholds</b> (change if needed)</summary><div id="tpRates" class="small" style="margin-top:8px"></div></details>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="tpSample">Try the sample year</a>.</p></div></div>
<div id="tpOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${taxNote}</article>` });
}

export function salaryTdsTool() {
  const faq = [
    ['What does it work out?', 'Each employee\'s tax for the year under the new regime (the default) and the old regime, which is cheaper, and the TDS to deduct each month for the rest of the year after what was already deducted. One employee can be worked out in the form; a salary sheet gives the whole payroll.'],
    ['Which slabs and deductions?', 'New regime: standard deduction ₹75,000; slabs of 5% to 30% from ₹4 lakh to ₹24 lakh; no tax up to ₹12 lakh of taxable income (rebate of up to ₹60,000, with marginal relief just above). Old regime: standard deduction ₹50,000, HRA exemption, professional tax, home-loan interest up to ₹2 lakh, 80C up to ₹1.5 lakh, 80D, 80CCD(1B) up to ₹50,000, rebate up to ₹5 lakh, and higher exemption limits at 60 and 80. Employer NPS up to 14% of salary (new) or 10% (old). Surcharge with marginal relief, capped at 25% in the new regime, and 4% cess. Budget 2026 left these unchanged for tax year 2026-27.'],
    ['How is HRA exemption worked out?', 'The least of the HRA received, rent paid less 10% of basic and DA, and 50% of basic and DA in Mumbai, Delhi, Kolkata and Chennai (40% elsewhere). Old regime only.'],
    ['Are monthly salary sheets supported?', 'Yes. Tick "figures are monthly" and gross, basic, HRA, rent, employer NPS and professional tax are multiplied by 12; declarations (80C, 80D, home loan) are taken as annual.'],
    ['What about the new Income-tax Act?', 'Salary TDS moves from section 192 to section 392 of the Income-tax Act, 2025, and the quarterly return from Form 24Q to Form 138 from April 2026. The computation is the same. This is a planning aid: perquisites, arrears relief (section 89), previous employers\' salary and other income are not included.'],
  ];
  const n = (id, label, val = '') => `<label>${label}<input type="number" id="${id}" min="0" step="1000" value="${val}"></label>`;
  return page({ title: 'Salary TDS Calculator: New vs Old Regime and Monthly TDS for Every Employee', path: '/tools/salary-tds-calculator', script: 'salarytds-app.js', faq,
    description: 'Work out salary TDS for each employee under the new and old regimes for 2026-27: HRA, 80C, 80D, NPS, the ₹12 lakh rebate with marginal relief, surcharge, and the monthly TDS for the rest of the year. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Salary TDS')}<h1>Salary TDS calculator</h1><p class="lead">Tax for each employee under both regimes, the cheaper one, and the TDS to deduct each month for the rest of the year. Work out one employee below, or drop the salary sheet for everyone.</p></div>
<div class="grid2 no-print" ${W}>
  <div class="card"><h3 style="margin-top:0">One employee (annual figures)</h3><div class="opts" style="margin:0">${n('s1Gross', 'Gross salary', 1500000)}${n('s1Basic', 'Basic + DA', 600000)}${n('s1Hra', 'HRA received', 300000)}${n('s1Rent', 'Rent paid', 360000)}
    <label class="chk"><input type="checkbox" id="s1Metro" checked> Metro city</label>${n('s1C80', '80C', 150000)}${n('s1D80', '80D', 25000)}${n('s1Nps', '80CCD(1B)', 0)}${n('s1Home', 'Home loan interest', 0)}${n('s1EmpNps', 'Employer NPS', 0)}
    <label>Age<input type="number" id="s1Age" min="18" max="100" value="35"></label></div><div id="s1Out" style="margin-top:12px"></div></div>
  <div>${drop('dropSt', 'fileSt', 'Salary sheet', 'employee, PAN, regime, gross, basic, HRA, rent, 80C, 80D, TDS so far')}<div id="stFile"></div>
  <div class="card" style="margin-top:12px"><div class="opts" style="margin:0"><label>Months of TDS left<input type="number" id="stLeft" min="1" max="12" value="4"></label><label class="chk"><input type="checkbox" id="stMonthly"> Figures are monthly</label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No sheet? <a href="#" id="stSample">Try the sample payroll</a>.</p></div></div></div>
<div id="stOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${taxNote}</article>` });
}

export function advTaxTool() {
  const faq = [
    ['Who pays advance tax?', 'Anyone whose tax for the year, after TDS and TCS, is ₹10,000 or more (section 208). Resident senior citizens without business income are exempt. Companies and businesses pay in four instalments; those on presumptive income (sections 44AD and 44ADA) pay all of it by 15 March.'],
    ['When are the instalments due?', 'At least 15% of the year\'s tax by 15 June, 45% by 15 September, 75% by 15 December and 100% by 15 March, cumulatively.'],
    ['How is interest under section 234C worked out?', '1% a month on the shortfall for each instalment: three months for June, September and December, one month for March. No interest for June if at least 12% was paid, or for September if at least 36%. Shortfalls are rounded down to the nearest ₹100.'],
    ['And section 234B?', 'If advance tax paid by 31 March is less than 90% of the assessed tax, interest at 1% a month (or part of a month) runs from 1 April on the unpaid tax until it is paid. Enter the date you will pay the balance (self-assessment tax).'],
    ['Does it cover the new Act?', 'The Income-tax Act, 2025 keeps the same instalments and interest from tax year 2026-27, under new section numbers. This estimates interest on the figures you enter; the portal\'s computation on the return is final.'],
  ];
  return page({ title: 'Advance Tax Calculator with Interest under Sections 234B and 234C', path: '/tools/advance-tax-calculator', script: 'advtax-app.js', faq,
    description: 'Advance tax instalments for 2026-27 (15 June, September, December and March), what is still due, and interest under sections 234C and 234B on what you paid and when. For companies, firms and individuals. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Advance tax')}<h1>Advance tax and interest</h1><p class="lead">Enter the year's estimated tax and what you have paid, to see each instalment, what is still due and the interest under sections 234C and 234B.</p></div>
<div class="grid2 no-print" ${W}>
  <div class="card"><div class="opts" style="margin:0"><label>Financial year<select id="atFy">${fyOpts(2026)}</select></label>
    <label>Tax for the year (₹)<input type="number" id="atTax" min="0" step="1000" value="1000000" aria-describedby="atTaxHelp"></label><label>TDS and TCS (₹)<input type="number" id="atTds" min="0" step="1000" value="0"></label>
    <label class="chk"><input type="checkbox" id="atPres"> Presumptive income (44AD / 44ADA)</label></div>
    <p class="small muted" id="atTaxHelp" style="margin:6px 0 0">Including surcharge and cess. Or estimate it:</p>
    <div class="opts" style="margin:6px 0 0"><label>Estimated income (₹)<input type="number" id="atIncome" min="0" step="10000" placeholder="e.g. 40,00,000"></label>
      <label>As<select id="atKind"><option value="company115BAA">Company, section 115BAA (25.17%)</option><option value="company25">Company, turnover up to ₹400 crore (25%)</option><option value="company30">Company, other (30%)</option><option value="firm">Firm or LLP (30%)</option></select></label>
      <button class="btn btn-sm" id="atEst" type="button">Use estimate</button></div></div>
  <div class="card"><label for="atPays"><b>Advance tax paid</b>: one payment a line, date and amount</label>
    <textarea id="atPays" rows="5" style="width:100%" placeholder="14-06-2026, 1,40,000&#10;12-09-2026, 3,00,000"></textarea>
    <div class="opts" style="margin:8px 0 0"><label>Balance to be paid on<input type="date" id="atPayDate"></label></div>
    <p class="small muted" style="margin:8px 0 0">Nothing is sent anywhere. <a href="#" id="atSample">Fill in an example</a>.</p></div></div>
<div id="atOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${taxNote}</article>` });
}

export function defTaxTool() {
  const faq = [
    ['How is deferred tax worked out?', 'For each asset and liability, the difference between its carrying amount in the books and its tax base (Ind AS 12, balance sheet approach). For an asset, a carrying amount above the tax base is a taxable difference (deferred tax liability); for a liability such as a provision for gratuity or bonus unpaid under section 43B, it is a deductible difference (deferred tax asset). Tax losses and unabsorbed depreciation give a deferred tax asset. Each difference is taxed at the rate expected to apply.'],
    ['Which rate should I use?', '25.168% for a company under section 115BAA (22% plus 10% surcharge and 4% cess) is the most common. Pick another from the list, or type the rate for your case.'],
    ['When is a deferred tax asset recognised?', 'Only to the extent it is probable that future taxable profit will be available to use it. Mark items "N" in the Recognise column to leave them out; they are shown separately. Under AS 22, assets from unabsorbed depreciation or losses need virtual certainty.'],
    ['What is the charge for the year?', 'The closing net deferred tax liability less the opening one (enter the opening as a negative figure if it was a net asset). It goes to profit and loss, except for items recognised in other comprehensive income or equity, which you should take out first.'],
    ['What file do I need?', 'One row per item with the carrying amount and the tax base, and optionally the type (asset, liability or loss) and whether to recognise it. Paste from Excel or drop a file. The fixed-asset register gives the book and tax written-down values: see <a href="/tools/fixed-asset-register-depreciation">fixed assets and depreciation</a>.'],
  ];
  return page({ title: 'Deferred Tax Calculator (Ind AS 12 and AS 22): DTA, DTL and the Year\'s Charge', path: '/tools/deferred-tax-calculator', script: 'deftax-app.js', faq,
    description: 'Work out deferred tax from carrying amounts and tax bases: property, plant and equipment, leases, provisions, section 43B items and tax losses, at 25.168% or your rate. Net DTL or DTA, unrecognised assets and the charge for the year. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Deferred tax')}<h1>Deferred tax calculator</h1><p class="lead">List each item's carrying amount and tax base to get the deferred tax asset or liability on each, the net position and the charge for the year.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropDt', 'fileDt', 'Deferred tax working', 'item, type, carrying amount, tax base, recognise (Y/N)')}<div id="dtFile"></div>
    <label for="dtPaste" class="small" style="display:block;margin-top:10px"><b>Or paste from Excel</b> (with a header row)</label><textarea id="dtPaste" rows="5" style="width:100%" placeholder="Item	Type	Carrying amount	Tax base&#10;Property, plant and equipment	Asset	4,85,00,000	4,12,00,000"></textarea></div>
  <div class="card"><div class="opts" style="margin:0"><label>Tax rate<select id="dtRateSel"></select></label><label>Rate %<input type="number" id="dtRate" step="0.001" min="0" max="60" value="25.168"></label>
    <label>Opening net DTL (₹; negative for a DTA)<input type="number" id="dtOpen" step="1000" value="0"></label></div>
    <p class="small muted" style="margin:8px 0 0">${noUpload} No working? <a href="#" id="dtSample">Try the sample company</a>.</p></div></div>
<div id="dtOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${taxNote}</article>` });
}

export function calendarTool() {
  const faq = [
    ['What is in the calendar?', 'The statutory due dates that fall in the year for your company: GST returns (GSTR-1, GSTR-3B, IFF and PMT-06 under QRMP, CMP-08, GSTR-4, GSTR-9 and 9C, ITC-04), TDS and TCS deposits, returns and certificates, PF and ESI, advance tax, the income tax return, tax audit and transfer pricing reports, and ROC filings (AGM, AOC-4, MGT-7, ADT-1, DPT-3, MSME-1, DIR-3 KYC, and LLP Forms 11 and 8).'],
    ['Which dates does it use?', 'The dates in the law: the 11th and 20th for monthly GST returns, the 13th and the 22nd or 24th under QRMP, the 7th for TDS (30 April for March), 31 July, 31 October, 31 January and 31 May for TDS returns, 31 August for businesses not under audit, 31 October for companies and audited businesses and 30 November for transfer pricing cases (from Budget 2026). Extensions announced later by CBIC, CBDT or MCA are not tracked: check the portal.'],
    ['Can I add it to my calendar?', 'Yes. Download the .ics file and import it into Google Calendar, Outlook or Apple Calendar; each date comes with a reminder three days before. Tick filings as you finish them: the ticks are kept in this browser.'],
    ['What changed with the new Income-tax Act?', 'From tax year 2026-27, TDS returns and certificates have new numbers: Form 138 (was 24Q), Form 140 (was 26Q), Form 143 (was 27EQ), Form 130 (was Form 16) and Form 131 (was 16A). Returns for earlier periods still use the old forms. The calendar shows the right one for each period.'],
    ['Is this for CA practices too?', 'This is one company\'s calendar. For every client\'s GST returns in one view, use the <a href="/tools/compliance-tracker">compliance tracker</a>.'],
  ];
  const ck = (id, label, on = true) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}> ${label}</label>`;
  return page({ title: 'Compliance Calendar for Companies: GST, TDS, Income Tax, PF and ROC Due Dates', path: '/tools/compliance-calendar', script: 'calendar-app.js', faq,
    description: 'Every GST, TDS, TCS, PF, ESI, advance tax, income tax and ROC due date for your company in 2026-27, from a short profile. Tick what is filed and add the dates to Google Calendar or Outlook. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Compliance calendar')}<h1>Compliance calendar</h1><p class="lead">Answer a few questions about the company to get every statutory due date in the year, month by month, with what is coming up next. Tick filings as you go and add the dates to your calendar.</p></div>
<div class="card no-print" id="calProfile" ${W}><div class="opts" style="margin:0"><label>Financial year<select id="calFy">${fyOpts(2026)}</select></label>
  <label>Entity<select id="calEntity"><option value="company">Company</option><option value="llp">LLP</option><option value="firm">Partnership firm</option><option value="proprietor">Proprietor</option></select></label>
  <label>GST<select id="calGst"><option value="monthly">Monthly returns</option><option value="qrmp">Quarterly (QRMP)</option><option value="composition">Composition</option><option value="none">Not registered</option></select></label>
  <label>QRMP GSTR-3B day<select id="calQd"><option value="22">22nd (western and southern States)</option><option value="24">24th (other States)</option></select></label>
  <label>Turnover (₹ crore)<input type="number" id="calTo" min="0" step="0.5" value="10"></label>
  <label>Advance tax<select id="calAdv"><option value="quarterly">Four instalments</option><option value="presumptive">Presumptive (15 March)</option><option value="none">Not liable</option></select></label>
  <label>AGM date (last year's accounts)<input type="date" id="calAgm"></label></div>
  <div class="opts" style="margin-top:6px">${ck('calTds', 'Deducts TDS')}${ck('calSal', 'Salary TDS')}${ck('calTcs', 'Collects TCS', false)}${ck('calPf', 'PF and ESI')}${ck('calAudit', 'Tax audit')}${ck('calTp', 'Transfer pricing', false)}${ck('calJob', 'Job work (ITC-04)', false)}
  ${ck('calMsme', 'Owes MSME suppliers')}${ck('calDpt', 'Loans or deposits (DPT-3)')}${ck('calKyc', 'Director KYC')}${ck('calAdt', 'Auditor appointed at AGM', false)}</div></div>
<div id="calOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${taxNote}</article>` });
}

export function threeWayTool() {
  const faq = [
    ['What is a three-way match?', 'Before a supplier bill is paid, its quantity and rate are checked against the purchase order (what was agreed) and the goods receipt note (what arrived). This app does it line by line on PO number and item code for a month\'s bills.'],
    ['Which bills are held?', 'Bills that charge for more than was received, or more than was ordered, at a rate above the PO rate (beyond your tolerance), bills with no matching PO line, and the same bill number entered twice by a supplier. Everything else is clear to pay.'],
    ['What else does it list?', 'Goods received but not yet billed (the GRNI accrual at month end, valued at the PO rate), receipts above the PO quantity, and PO quantities not yet received.'],
    ['What files do I need?', 'Three exports, from Tally, SAP, Oracle, Odoo, ERPNext or Excel: PO lines (PO number, item, quantity, rate), GRN lines (PO number, item, quantity received) and purchase invoice lines (invoice number, PO number, item, quantity, rate). Bills without a PO number are matched on the item where only one PO line has it.'],
    ['Is it the same as GSTR-2B reconciliation?', 'No. This checks bills against your own orders and receipts before you pay. <a href="/app">GSTR-2B reconciliation</a> checks the same bills against what suppliers reported, for ITC.'],
  ];
  return page({ title: 'Three-Way Match: Purchase Orders, Goods Receipts and Supplier Invoices', path: '/tools/three-way-match', script: 'threeway-app.js', faq,
    description: 'Match supplier invoices to purchase orders and GRNs line by line: hold over-billing, price differences, bills without a PO and duplicates, and list goods received not invoiced (GRNI) and open POs. From SAP, Tally or Excel. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Three-way match')}<h1>Three-way match</h1><p class="lead">Drop the purchase orders, goods receipts and supplier invoices to see which bills to hold and why, which are clear to pay, and what to accrue for goods received but not billed.</p></div>
<div class="grid3 no-print" ${W}>
  <div>${drop('dropPo', 'filePo', 'Purchase orders', 'PO number, item, quantity, rate')}<div id="twPoFile"></div></div>
  <div>${drop('dropGrn', 'fileGrn', 'Goods receipts (GRN)', 'PO number, item, quantity received')}<div id="twGrnFile"></div></div>
  <div>${drop('dropInv', 'fileInv', 'Supplier invoices', 'invoice number, PO number, item, quantity, rate')}<div id="twInvFile"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Quantity tolerance %<input type="number" id="twQty" min="0" step="0.5" value="0"></label><label>Price tolerance %<input type="number" id="twPrice" min="0" step="0.5" value="1"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="twSample">Try the sample month</a>.</p></div>
<div id="twOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${auditNote}</article>` });
}

export function jetTool() {
  const faq = [
    ['Why test journal entries?', 'SA 240 requires the auditor to test journal entries and other adjustments for management override of controls, and SA 330 to respond to assessed risks. Unusual entries (posted after the books closed, to revenue or cash by journal, by people who rarely post, on holidays, in round sums or just under an approval limit) are the ones to look at.'],
    ['What tests does it run?', 'Vouchers whose debits and credits differ; entries dated in the period but entered after the close; manual journals to revenue and to cash or bank; amounts within a band under your approval limit; users with a small share of entries; Sunday and holiday dates (and Saturdays if you choose); round amounts; missing narration; the same account, date and amount on two vouchers; and Benford\'s first-digit test on all amounts.'],
    ['What does Benford\'s test tell me?', 'In many natural sets of amounts, 1 is the first digit about 30% of the time and 9 under 5%. The app compares your amounts with that pattern using the mean absolute deviation (close conformity up to 0.006, acceptable to 0.012, marginal to 0.015) and the chi-square test. A poor fit is a reason to look closer at the digits that stand out, not proof of anything. It needs at least 300 amounts.'],
    ['What file do I need?', 'The general ledger or day book with voucher number, date and account on each line, and debit and credit (or an amount with Dr/Cr). The entry date, user, voucher type and narration make more tests possible. Tally\'s day book export, SAP FBL3N or any ERP\'s journal listing works.'],
    ['Is the data uploaded?', 'No. The ledger is read in your browser, which matters for client data under audit.'],
  ];
  return page({ title: 'Journal Entry Testing for Audit (SA 240) with Benford\'s Law', path: '/tools/journal-entry-testing', script: 'jet-app.js', faq,
    description: 'Test a general ledger for audit: entries after the close, manual journals to revenue and cash, round sums, amounts under the approval limit, rare users, weekend postings, duplicates, unbalanced vouchers and Benford\'s first-digit test. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Journal entry testing')}<h1>Journal entry testing</h1><p class="lead">Drop the general ledger or day book to pick out the entries an auditor should look at, with Benford's first-digit test on every amount.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropJt', 'fileJt', 'General ledger or day book', 'voucher, date, account, debit and credit; entered on, user, type and narration if available')}<div id="jtFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Period end<input type="date" id="jtEnd"></label><label>Books closed after (days)<input type="number" id="jtClose" min="0" value="7"></label>
    <label>Approval limit (₹)<input type="number" id="jtLimit" min="0" step="1000" value="100000"></label><label>Round to (₹)<input type="number" id="jtRound" min="0" step="1000" value="100000"></label>
    <label>Rare user below (% of lines)<input type="number" id="jtRare" min="0" step="0.5" value="1"></label><label class="chk"><input type="checkbox" id="jtSat"> Saturdays are holidays</label></div>
    <label for="jtHol" class="small" style="display:block;margin-top:8px">Holidays (dates, one a line or comma separated)</label><textarea id="jtHol" rows="2" style="width:100%" placeholder="26-01-2026, 04-03-2026"></textarea>
    <p class="small muted" style="margin:8px 0 0">${noUpload} No ledger? <a href="#" id="jtSample">Try the sample quarter</a>.</p></div></div>
<div id="jtOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${auditNote}</article>` });
}

export function vendorTool() {
  const faq = [
    ['What does it find?', 'Duplicate vendors (the same PAN, GSTIN, bank account, phone or email on different vendor codes, or names that are nearly the same), vendors paid into an employee\'s bank account or carrying an employee\'s PAN, GSTINs that fail the check digit or do not contain the vendor\'s PAN, vendors without a valid PAN (TDS at 20%), IFSC codes in the wrong format, MSME vendors without a valid Udyam number, and vendors with no bank details.'],
    ['Why does it matter?', 'Duplicate vendor codes are how bills get paid twice, and a vendor sharing an employee\'s bank account is a classic sign of a fictitious vendor. A wrong GSTIN means lost ITC; a missing PAN means TDS at a higher rate; an MSME vendor must be paid within 45 days under section 43B(h).'],
    ['Is one PAN with several GSTINs a duplicate?', 'No. A supplier registered in several States has one PAN and a GSTIN in each; vendor codes with the same PAN and different GSTINs are not reported, nor are their shared bank accounts or contacts.'],
    ['What files do I need?', 'The vendor master from your ERP or Tally (name, and whichever of PAN, GSTIN, bank account, IFSC, phone, email, MSME status and Udyam number you keep). The employee master with bank accounts is optional, for the employee check.'],
    ['Does it check GSTINs online?', 'No: it checks the format, the State code, the PAN inside and the check digit, which catches typing errors. Whether a GSTIN is active is on the GST portal. For a GSTIN-only check of a long list, see the <a href="/tools/gstin-validator">bulk GSTIN checker</a>.'],
  ];
  return page({ title: 'Vendor Master Audit: Duplicate Vendors, Employee Bank Accounts, PAN and GSTIN Checks', path: '/tools/vendor-master-audit', script: 'vendor-app.js', faq,
    description: 'Audit the vendor master: duplicate vendors by PAN, GSTIN, bank account or similar name, vendors paid into employee accounts, GSTIN check digits and PAN, missing PAN, IFSC format and MSME Udyam numbers. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Vendor master audit')}<h1>Vendor master audit</h1><p class="lead">Drop the vendor master, and the employee master if you have it, to find duplicate vendors, vendors paid into employees' accounts, and PAN, GSTIN, bank and MSME details that need fixing.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropVm', 'fileVm', 'Vendor master', 'name, PAN, GSTIN, bank account, IFSC, phone, email, MSME, Udyam')}<div id="vmFile"></div></div>
  <div>${drop('dropEm', 'fileEm', 'Employee master (optional)', 'name, PAN and bank account')}<div id="emFile"></div>
  <div class="card" style="margin-top:12px"><div class="opts" style="margin:0"><label>Similar names from (%)<input type="number" id="vmMin" min="50" max="100" value="85"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="vmSample">Try the sample masters</a>.</p></div></div></div>
<div id="vmOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${auditNote}</article>` });
}

export function payVarTool() {
  const faq = [
    ['What does it compare?', 'This month\'s salary register with last month\'s, employee by employee: who joined, who left, whose gross pay changed by more than your threshold, and a bridge from last month\'s gross to this month\'s that must add up.'],
    ['What red flags does it look for?', 'Two employees paid into one bank account, staff paid after their exit date, the same employee code twice, net pay above gross (or zero), and employees without a PAN, UAN or bank account.'],
    ['Why reconcile payroll every month?', 'Most payroll frauds (ghost employees, leavers kept on the roll, pay changes nobody approved) show up as an unexplained joiner, a leaver who is still paid or a change in pay. A monthly bridge, reviewed by someone outside payroll, catches them early and is evidence for internal financial controls.'],
    ['What files do I need?', 'Two salary registers in the same layout, from any payroll software or Excel: employee code and gross pay at least, and name, department, PAN, UAN, bank account, net pay and exit date if available.'],
    ['Does it work out PF and ESI?', 'No. For PF, ESI, PT and net pay use <a href="/tools/payroll-pf-esi-calculator">payroll</a>, and for TDS the <a href="/tools/salary-tds-calculator">salary TDS calculator</a>.'],
  ];
  return page({ title: 'Payroll Variance Report: Month-on-Month Salary Register Reconciliation', path: '/tools/payroll-variance', script: 'payvar-app.js', faq,
    description: 'Compare this month\'s salary register with last month\'s: joiners, leavers, pay changes above a threshold, shared bank accounts, staff paid after exit, missing PAN or UAN, and a gross pay bridge. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Payroll variance')}<h1>Payroll variance</h1><p class="lead">Drop last month's and this month's salary registers to see every joiner, leaver and pay change, the red flags, and a bridge from last month's gross to this month's.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropPv1', 'filePv1', 'Last month\'s register', 'employee code, name, gross, net, bank account')}<div id="pv1File"></div></div>
  <div>${drop('dropPv2', 'filePv2', 'This month\'s register', 'the same columns')}<div id="pv2File"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Flag pay changes from (%)<input type="number" id="pvPct" min="0" step="1" value="10"></label><label>and at least (₹)<input type="number" id="pvMin" min="0" step="500" value="1000"></label>
  <label>This month<input type="month" id="pvMonth"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No registers? <a href="#" id="pvSample">Try the sample months</a>.</p></div>
<div id="pvOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${auditNote}</article>` });
}

export function deferralTool() {
  const faq = [
    ['What does it work out?', 'For amounts billed or paid for a period (annual maintenance contracts, subscriptions, warranties, insurance, licences, advance rent), how much belongs to each month of the year, how much was brought forward, and the balance at the year end split into current (the next twelve months) and non-current.'],
    ['How is it spread?', 'By days: an amount for 1 July to 30 June is recognised in proportion to the days of each month in the period. Rounding goes to the last month so each item adds up exactly. Revenue is recognised over time as the service is provided (Ind AS 115); an expense paid in advance is expensed as the period passes.'],
    ['What entries does it give?', 'Deferred revenue: the monthly revenue to recognise (debit deferred revenue, credit revenue), and the closing contract liability. Prepaid expenses: the monthly expense (debit expense, credit prepaid), and the closing prepaid asset. Both split into current and non-current for Schedule III.'],
    ['What file do I need?', 'One row per invoice or payment with the amount and the period from and to, and optionally the party, reference, description and type (revenue or prepaid). Rows without a type take the default you choose.'],
    ['Does it handle GST?', 'Enter amounts without GST. GST is due when the invoice is issued, whatever period it covers.'],
  ];
  return page({ title: 'Deferred Revenue and Prepaid Expenses Schedule: Monthly Recognition and Year-End Balances', path: '/tools/deferred-revenue-prepaid-schedule', script: 'deferral-app.js', faq,
    description: 'Spread AMCs, subscriptions, warranties, insurance and advance rent over their periods by days: month-by-month revenue and expense, opening and closing deferred revenue and prepaid balances, current and non-current. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Deferred revenue and prepaid expenses')}<h1>Deferred revenue and prepaid expenses</h1><p class="lead">Drop the invoices and payments that cover a period to get what to recognise each month, and the deferred revenue and prepaid balances at the year end.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropDf', 'fileDf', 'Invoices and payments for a period', 'description, amount, period from and to; party, reference and type if available')}<div id="dfFile"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Financial year<select id="dfFy">${fyOpts(2026)}</select></label><label>Balances as of<input type="date" id="dfAsOf"></label>
    <label>Rows without a type are<select id="dfKind"><option value="revenue">Deferred revenue</option><option value="prepaid">Prepaid expenses</option></select></label></div>
    <p class="small muted" style="margin:8px 0 0">${noUpload} Leave "as of" empty for the year end. No file? <a href="#" id="dfSample">Try the sample year</a>.</p></div></div>
<div id="dfOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">For leases, use the <a href="/tools/ind-as-116-lease-calculator">Ind AS 116 lease calculator</a>; for receivables, <a href="/tools/expected-credit-loss-provision-matrix">expected credit loss</a>.</div></article>` });
}

export function stockCountTool() {
  const faq = [
    ['What does it reconcile?', 'The book stock (from Tally, SAP or your inventory system) against the physical count, item by item and by location if both lists have one: shortages and excesses in quantity and value, items in the books that were not counted, and items counted that are not in the books.'],
    ['How do tolerances work?', 'A difference within your tolerance (a percentage of the book quantity, a value in rupees, or both) counts as agreeing. With no tolerance, only an exact count agrees. Count accuracy is the share of counted items that agree.'],
    ['What entries does it give?', 'The adjustment: shortages written off (debit stock loss, credit inventory) and excesses brought in (debit inventory, credit stock gain), valued at the book rate. Investigate before you post: cut-off errors, unit mix-ups and items counted in the wrong location are common causes. GST input credit on goods lost or written off must be reversed (section 17(5)(h)).'],
    ['What files do I need?', 'The book stock with item code, quantity and rate (or value), and the count sheet with item code and counted quantity. If one sheet has both the book and counted columns, drop just that one.'],
    ['Is this for auditors too?', 'Yes. SA 501 asks auditors to attend the count and test it; this gives the full comparison and the items to recount. For valuation and ageing use <a href="/tools/stock-valuation">stock valuation</a>.'],
  ];
  return page({ title: 'Physical Stock Count Reconciliation: Book vs Physical, Shortages and Adjustments', path: '/tools/stock-count-reconciliation', script: 'stockcount-app.js', faq,
    description: 'Reconcile the physical stock count with the books, item by item and location by location: shortages and excesses in quantity and value, uncounted items, tolerances, count accuracy and the adjustment entry. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Stock count reconciliation')}<h1>Physical stock count reconciliation</h1><p class="lead">Drop the book stock and the count sheet to see every shortage and excess in quantity and value, what was not counted, and the adjustment entry.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropScB', 'fileScB', 'Book stock', 'item code, location, quantity, rate or value')}<div id="scBFile"></div></div>
  <div>${drop('dropScC', 'fileScC', 'Count sheet (optional if the book stock has a counted column)', 'item code, location, counted quantity')}<div id="scCFile"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Tolerance %<input type="number" id="scPct" min="0" step="0.5" value="0"></label><label>Tolerance (₹)<input type="number" id="scVal" min="0" step="100" value="0"></label>
  <label class="chk"><input type="checkbox" id="scLoc" checked> Match by location</label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="scSample">Try the sample count</a>.</p></div>
<div id="scOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}${auditNote}</article>` });
}
