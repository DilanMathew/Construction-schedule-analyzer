// Pages for the fourth wave of apps: GSTR-9, TDS vs 26AS, fixed assets, financial statements, cash flow, EMI,
// audit checks, payslips, gratuity and bonus, ABC analysis and MSME interest. Files stay in the browser.
import { layout } from './layout.mjs';

const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
const crumb = (label) => `<div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Apps</a> › ${label}</div>`;
const faqHtml = (faq) => `<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`;
const W = 'style="max-width:1100px"';
const drop = (id, input, title, sub, accept = '.xlsx,.csv,.txt,.zip', multiple = false) => `<div class="drop" id="${id}" tabindex="0" role="button" aria-label="Choose ${title}"><strong>${title}</strong><br><span class="muted">${sub}</span><input type="file" id="${input}" accept="${accept}"${multiple ? ' multiple' : ''} hidden></div>`;
const noUpload = 'Nothing is uploaded: files are read in your browser.';
const page = ({ title, path, script, faq, description, body, wide = true }) => layout({ title, path, scripts: [`/${script}?v=1`], jsonld: faqLd(faq), wide, description, body });

export function gstr9Tool() {
  const faq = [
    ['When is GSTR-9 due?', 'By 31 December after the end of the financial year: for 2025-26, by 31 December 2026. It is compulsory when aggregate turnover is above ₹2 crore, and GSTR-9C (the reconciliation statement) when it is above ₹5 crore. Check the latest notifications for exemptions and extensions.'],
    ['Where does each table come from?', 'Tables 4 and 5 (outward supplies) from your GSTR-1 files, Table 4G (reverse charge you paid) from GSTR-3B 3.1(d), Table 6 (ITC availed) from GSTR-3B Table 4(A), Table 7 (reversals) from GSTR-3B 4(B), Table 8A from GSTR-2B, and Table 9 (tax payable) from GSTR-3B 3.1. The portal fills several of these itself: use this worksheet to check them against your returns and books before you file.'],
    ['What do the checks mean?', 'Output tax in GSTR-1 should equal what GSTR-3B paid; if GSTR-1 is higher, pay the shortfall with interest through DRC-03 and show it in Table 14. ITC in GSTR-2B (8A) should equal ITC claimed (8B + 8C): if you claimed more, expect a notice unless it is explained by imports, ISD or reverse charge; if less, the unclaimed credit lapses.'],
    ['Which rows do I type?', '8C (this year\'s ITC claimed next year up to 30 November), 8E and 8F (ITC not availed or ineligible), 8G (IGST paid on imports), 6H (ITC reclaimed), and amendments in 4K, 4L, 5J and 5K. You can also overwrite any row the files filled.'],
    ['Does it cover GSTR-9C?', 'Yes, in a separate app: the <a href="/tools/gstr-9c-reconciliation">GSTR-9C reconciliation</a> reads the same JSON files and compares GSTR-9 with the audited accounts in Tables 5, 7, 9 and 12. The <a href="/tools/financial-statements-from-trial-balance">financial statements app</a> gives the turnover from your trial balance to start from.'],
  ];
  return page({ title: 'GSTR-9 Annual Return Worksheet from GSTR-1, 3B and 2B JSON', path: '/tools/gstr-9-annual-return-worksheet', script: 'gstr9-app.js', faq,
    description: 'Build the GSTR-9 tables 4 to 9 from a year of GSTR-1, GSTR-3B and GSTR-2B JSON files, with the output tax, turnover and ITC (8D) checks. Free, runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('GSTR-9 worksheet')}<h1>GSTR-9 annual return worksheet</h1><p class="lead">Drop the year's GSTR-1, GSTR-3B and GSTR-2B JSON files to build Tables 4 to 9, then check output tax, turnover and ITC before you file. <b>GSTR-9 for 2025-26 is due by 31 December 2026.</b></p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropG9', 'fileG9', 'GSTR-1, GSTR-3B and GSTR-2B JSON', 'all twelve months at once, or a ZIP', '.json,.zip', true)}<div id="g9Files" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Financial year<select id="g9Fy"></select></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} Download the JSON from the GST portal (Returns dashboard, or GSTR-2B download). No files? <a href="#" id="g9Sample">Try the sample year</a>.</p></div></div>
<div id="g9Out" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Month-by-month gaps? The <a href="/tools/gstr-1-3b-2b-comparison">GSTR-1 vs 3B vs 2B comparison</a> shows them, and the <a href="/app">GSTR-2B reconciliation</a> finds the invoices behind an ITC gap.</div></article>` });
}

export function tdsTool() {
  const faq = [
    ['Which file do I need from TRACES?', 'Form 26AS as a text file: in TRACES, View Tax Credit (Form 26AS), choose the year and "Text" as the format, and unzip the download (the password is your date of birth or incorporation, DDMMYYYY). The text file separates fields with ^. An Excel or CSV export from the AIS, or any sheet with the deductor, TAN and TDS, works too.'],
    ['And from my books?', 'The TDS receivable ledger, or a list of customers with the income booked and TDS deducted. A TAN column makes matching exact; without it, names are matched (Pvt Ltd, Private Limited and similar are ignored).'],
    ['What do the results mean?', '"Less in 26AS" and "Not in 26AS" are credits you may lose: ask the deductor to file or correct the TDS return with your PAN. "More in 26AS" and "Not in books" are income or TDS you have not booked, or not yours. Entries with booking status U (unmatched), P (provisional) or O (overbooked) are not final.'],
    ['Does it handle TCS?', 'Yes: Part VI of Form 26AS (tax collected at source) is read with the TDS parts. Parts on TDS from property purchases, refunds and defaults are counted and left out.'],
  ];
  return page({ title: 'TDS Reconciliation: Books vs Form 26AS and AIS', path: '/tools/tds-26as-reconciliation', script: 'tds-app.js', faq,
    description: 'Reconcile TDS and TCS in your books with Form 26AS (TRACES text file) or AIS, deductor by deductor, by TAN or name. Find credit at risk before you file the return. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('TDS vs 26AS')}<h1>TDS reconciliation: books vs Form 26AS</h1><p class="lead">Drop the Form 26AS text file and your TDS receivable ledger to see, deductor by deductor, which credits are missing, short or unbooked.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropTf', 'fileTf', 'Form 26AS or AIS', 'TRACES text file (^ separated), Excel or CSV', '.txt,.csv,.xlsx,.zip')}<div id="tfFile" class="filelist"></div></div>
  <div>${drop('dropTb', 'fileTb', 'TDS in your books', 'TDS receivable ledger: party, TAN, income, TDS')}<div id="tbFile" class="filelist"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Tolerance (₹)<input type="number" id="tdsTol" value="10" min="0"></label></div><p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="tdsSample">Try the sample</a>.</p></div>
<div id="tdsOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function faTool() {
  const faq = [
    ['Which useful lives are used?', 'Schedule II to the Companies Act, 2013: factory buildings 30 years, other RCC buildings 60, plant and machinery 15 (25 for continuous process plant), furniture and electrical installations 10, motor cars 8, motorcycles 10, vehicles run on hire 6, office equipment 5, computers 3 and servers 6, with a residual value of 5%. Put a different life in a column where your technical assessment supports it.'],
    ['SLM or WDV?', 'Straight line spreads cost less residual value evenly over the life; written down value applies a fixed rate (1 - 0.05^(1/life): 63.16% for computers, 18.10% for plant) to the falling balance. Both are worked out pro rata to the days in use in the year.'],
    ['And income-tax depreciation?', 'By block of assets at the block rate on the written down value: 5% residential buildings, 10% other buildings and furniture, 15% plant, machinery and cars, 30% vehicles on hire, 40% computers and software, 25% intangibles; half the rate on additions put to use for under 180 days. Sales reduce the block; a negative block is a short-term capital gain. These are the rates of the 1961 rules carried into the Income-tax Act, 2025: check them for your year, and use last year\'s closing WDV from the tax audit report.'],
    ['What file do I need?', 'A fixed asset register: asset, class or category, date put to use, cost, and if sold the sale date and value. Accumulated depreciation at the start of the year is optional: without it, it is worked out from the date put to use.'],
  ];
  return page({ title: 'Fixed Asset Register and Depreciation: Schedule II and Income Tax', path: '/tools/fixed-asset-register-depreciation', script: 'fa-app.js', faq,
    description: 'Depreciation from a fixed asset register: Companies Act Schedule II (SLM or WDV, pro rata) with the PPE schedule, and income-tax block depreciation with the 180-day rule. Free, runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Fixed assets')}<h1>Fixed asset register and depreciation</h1><p class="lead">Drop the asset register to get the year's depreciation under Schedule II, the PPE schedule for the accounts, and the income-tax blocks.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropFa', 'fileFa', 'Fixed asset register', 'Excel or CSV: asset, class, date put to use, cost')}<div id="faFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Financial year<select id="faFy"></select></label><label>Method (books)<select id="faMethod"><option value="slm">Straight line (SLM)</option><option value="wdv">Written down value (WDV)</option></select></label>
  <label>Residual value %<input type="number" id="faRes" value="5" min="0" max="100"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="faSample">Try the sample</a>.</p></div></div>
<div id="faOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function finstatTool() {
  const faq = [
    ['What does it make?', 'A draft balance sheet and statement of profit and loss in the Schedule III (Division I) layout used by companies under Indian GAAP, plus the ratios Schedule III asks for. Partnerships and proprietors can use the same layout with capital accounts in place of share capital.'],
    ['How are ledgers placed?', 'By their group first (Tally\'s primary groups such as Sundry Debtors, Duties & Taxes and Indirect Expenses, or account types from other software), then by words in the ledger name (salary, interest, depreciation, term loan). Every ledger is listed with where it went, and you can move any of them.'],
    ['What about closing stock?', 'A trial balance shows opening stock. Type the closing stock (at the lower of cost and net realisable value): it becomes inventory in the balance sheet and reduces cost through "changes in inventories". The <a href="/tools/stock-valuation">stock valuation app</a> works it out from a stock register.'],
    ['Is it ready to file?', 'It is a draft: notes to accounts, previous-year figures, MSME dues, ageing schedules, related parties and the other Schedule III disclosures are yours to add, and the accounts need approval and, where required, audit.'],
  ];
  return page({ title: 'Financial Statements from Trial Balance: Schedule III Balance Sheet and P&L', path: '/tools/financial-statements-from-trial-balance', script: 'finstat-app.js', faq,
    description: 'Turn a trial balance (Tally, Busy, Zoho, Excel) into a Schedule III balance sheet and profit and loss statement with ratios. Ledgers mapped by group and name; move any of them. Free, in your browser.',
    body: `<div class="prose no-print" ${W}>${crumb('Financial statements')}<h1>Financial statements from a trial balance</h1><p class="lead">Drop a trial balance to get a balance sheet and profit and loss statement in the Schedule III layout, with the ratios, and adjust where any ledger goes.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropFs', 'fileFs', 'Trial balance', 'Excel or CSV: ledger, group, debit, credit (or closing balance)')}<div id="fsFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Entity name<input id="fsEntity" placeholder="Demo Engineering Pvt Ltd"></label><label>Year ended<input type="date" id="fsDate"></label>
  <label>Closing stock (₹)<input type="number" id="fsClosing" min="0"></label><label>Business<select id="fsNature"><option value="trading">Trading: purchases of stock-in-trade</option><option value="manufacturing">Manufacturing: cost of materials consumed</option></select></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="fsSample">Try the sample</a>.</p></div></div>
<div id="fsOut" ${W}></div><article class="prose no-print" ${W}>${faqHtml(faq)}</article>` });
}

export function cashflowTool() {
  const faq = [
    ['How does the forecast work?', 'It starts from your cash today and adds, week by week, the customer bills you expect to collect (by due date plus any delay you set), the supplier bills you must pay (by due date), and the regular items: salaries, rent, GST, TDS, PF and ESI, EMIs. Each week shows opening cash, receipts, payments and closing cash.'],
    ['What about overdue bills?', 'Overdue customer bills are spread over the first weeks at the share you expect to collect; the rest is shown as doubtful. Overdue supplier bills are spread over the first two weeks. Change both to match how your customers and suppliers really behave.'],
    ['Which files work?', 'The same outstanding reports as the <a href="/tools/receivables-ageing">receivables</a> and <a href="/tools/payables-ageing">payables</a> apps: Bills Receivable and Bills Payable from Tally, or any sheet with party, bill date, due date and pending amount.'],
    ['How often should I update it?', 'Weekly: replace the files with the latest outstanding reports and set the opening cash to the bank balance. A 13-week forecast is the usual horizon banks and lenders ask for.'],
  ];
  return page({ title: '13-Week Cash Flow Forecast from Receivables and Payables', path: '/tools/cash-flow-forecast', script: 'cashflow-app.js', faq,
    description: 'Forecast cash for the next 13 weeks from your bills receivable and payable and regular payments (salaries, GST, rent, EMIs). See the lowest week before it comes. Free, runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Cash flow forecast')}<h1>13-week cash flow forecast</h1><p class="lead">Drop your receivables and payables, add salaries, GST and other regular payments, and see week by week where cash runs short.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropCr', 'fileCr', 'Bills receivable', 'outstanding report: party, bill date, due date, pending')}<div id="crFile" class="filelist"></div></div>
  <div>${drop('dropCp', 'fileCp', 'Bills payable', 'outstanding report: party, bill date, pending')}<div id="cpFile" class="filelist"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Week starting<input type="date" id="cfStart"></label><label>Cash and bank today (₹)<input type="number" id="cfOpening" value="0"></label><label>Minimum cash to keep (₹)<input type="number" id="cfMin" value="0" min="0"></label>
  <label>Customers pay late by (days)<input type="number" id="cfDelay" value="0"></label><label>Overdue receivables you expect (%)<input type="number" id="cfPct" value="80" min="0" max="100"></label></div>
  <h3 style="margin:16px 0 4px">Regular receipts and payments</h3><div id="cfRec"></div><p class="small" style="margin:6px 0 0"><button class="btn btn-sm btn-ghost" id="cfAdd">+ Add a line</button></p>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="cfSample">Try the sample</a>.</p></div>
<div id="cfOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function emiTool() {
  const faq = [
    ['How is the EMI worked out?', 'EMI = P × r × (1 + r)^n ÷ ((1 + r)^n - 1), where P is the loan, r the monthly rate (annual rate ÷ 12 ÷ 100) and n the number of months. Each month interest is charged on the balance and the rest of the EMI repays principal.'],
    ['Should a prepayment cut the EMI or the tenure?', 'Cutting the tenure saves more interest; cutting the EMI eases monthly cash. The schedule shows both. Floating-rate loans to individuals carry no prepayment charge under RBI rules; check your sanction letter for others.'],
    ['What is the "true rate" of a flat-rate loan?', 'Some vehicle and personal loans quote a flat rate on the full amount for the whole term. Because you repay principal every month, the real (reducing balance) rate is much higher, close to double. Compare loans on the reducing rate.'],
    ['Why the financial-year split?', 'Interest and principal by financial year (April to March) are what you need for the accounts and the income-tax return, such as interest on a business loan or the deductions for a home loan. Check the limits and conditions for your tax regime.'],
  ];
  return page({ title: 'Loan EMI Calculator with Amortisation Schedule and Prepayment', path: '/tools/loan-emi-calculator', script: 'emi-app.js', faq, wide: false,
    description: 'EMI, month-by-month amortisation schedule, interest and principal by financial year, part-prepayment (cut EMI or tenure) and the true rate of a flat-rate loan. Free.',
    body: `<article class="prose" style="max-width:1000px">${crumb('Loan EMI')}<h1>Loan EMI calculator</h1><p class="lead">EMI, the full amortisation schedule, interest and principal by financial year, and what a prepayment saves.</p>
<div class="card"><div class="opts" style="margin:0"><label>Loan amount (₹)<input type="number" id="emiP" value="2500000" min="0"></label><label>Interest rate (% a year)<input type="number" id="emiR" value="9.5" step="0.05" min="0"></label>
<label>Tenure (months)<input type="number" id="emiN" value="120" min="1" max="600"></label><label>First EMI on<input type="date" id="emiFirst"></label></div>
<div class="opts" style="margin:12px 0 0"><label>Prepay (₹)<input type="number" id="emiPre" value="0" min="0"></label><label>After EMI no.<input type="number" id="emiPreAt" value="12" min="1"></label><label>Prepayment cuts<select id="emiMode"><option value="tenure">Tenure (EMI stays)</option><option value="emi">EMI (tenure stays)</option></select></label></div></div>
<div id="emiOut"></div>
<div class="card" style="margin-top:18px"><strong>True rate of a flat-rate loan</strong><div class="opts" style="margin:8px 0 0"><label>Flat rate (% a year)<input type="number" id="flatR" value="7" step="0.05" min="0"></label><label>Tenure (months)<input type="number" id="flatN" value="36" min="1"></label></div><div id="flatOut" style="margin-top:8px"></div></div>
${faqHtml(faq)}</article>` });
}

export function auditTool() {
  const faq = [
    ['Which cash limits are checked?', 'Cash payments to one person in one day over ₹10,000 (disallowed as an expense; ₹35,000 for transporters), cash receipts of ₹2 lakh or more from one person in a day (penalty equal to the amount), and loans or deposits of ₹20,000 or more taken or repaid in cash. These are sections 40A(3), 269ST, 269SS and 269T of the Income-tax Act, 1961, carried into the 2025 Act: check the sections and exceptions for your year.'],
    ['What else does it look for?', 'Entries that look duplicated (same date, party and amount), large round sums, Sunday entries, entries without narration, gaps in voucher numbers, entries outside the period, and days when the cash balance fell below nil.'],
    ['Which file do I need?', 'A cash book, or a day book or ledger with date, particulars, voucher type and number, narration and receipt and payment (debit and credit) columns, from Tally, Busy or any software. Tick "the whole file is the cash book" for a cash book; otherwise cash entries are picked from a mode or voucher type column.'],
    ['Is this an audit?', 'No: it lists entries to look at. Check each against the voucher; many will have a good explanation (rule 6DD exceptions, contra entries, holidays worked).'],
  ];
  return page({ title: 'Cash Book Audit Checks: Cash Limits, Duplicates, Negative Cash', path: '/tools/cash-book-audit-checks', script: 'audit-app.js', faq,
    description: 'Scan a cash book or day book for cash payments over ₹10,000, cash receipts of ₹2 lakh, cash loans, duplicates, round sums, Sunday entries, voucher gaps and negative cash. Free, runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Audit checks')}<h1>Cash book audit checks</h1><p class="lead">Drop a cash book or day book to list the entries an auditor or tax officer will ask about: cash over the limits, duplicates, round sums, voucher gaps and negative cash.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropAu', 'fileAu', 'Cash book or day book', 'Excel or CSV: date, particulars, voucher, narration, receipt, payment')}<div id="auFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label class="chk"><input type="checkbox" id="auCash" checked> The whole file is the cash book</label><label>Cash at the start (₹)<input type="number" id="auOpen" placeholder="from the file"></label>
  <label>Period from<input type="date" id="auFrom"></label><label>to<input type="date" id="auTo"></label><label>Cash payment limit per day (₹)<input type="number" id="auLimit" value="10000" min="0"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="auSample">Try the sample</a>.</p></div></div>
<div id="auOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function payslipTool() {
  const faq = [
    ['What goes on a payslip?', 'The month, the employee\'s name, code, designation, UAN and ESI number, days paid, earnings (basic, DA, HRA, other allowances), deductions (PF, ESI, professional tax, TDS, recoveries), net pay in figures and words, and the employer\'s contributions. The Code on Wages and state rules require wage slips; check the form your state prescribes.'],
    ['Where do the PF and ESI figures come from?', 'From the same engine as the <a href="/tools/payroll-pf-esi-calculator">payroll app</a>: PF at 12% of basic + DA (capped at ₹15,000 unless you choose actual wages), ESI at 0.75% for gross up to ₹21,000.'],
    ['How do I print them?', 'Click Print: one payslip per page, ready to save as PDF. The free plan prints the first five employees; Pro prints everyone and exports the register.'],
    ['Is the bank account shown?', 'Only the last four digits. Nothing leaves your browser.'],
  ];
  return page({ title: 'Payslip Generator from Excel: PF, ESI, PT, Net Pay in Words', path: '/tools/payslip-generator', script: 'payslip-app.js', faq,
    description: 'Make printable payslips for every employee from a salary sheet: earnings, PF, ESI, professional tax, TDS, net pay in words and employer contributions. Free for five, runs in your browser.',
    body: `<div class="prose no-print" ${W}>${crumb('Payslips')}<h1>Payslip generator</h1><p class="lead">Drop the month's salary sheet to print a payslip for every employee, with PF, ESI and net pay in words.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropPs', 'filePs', 'Salary sheet', 'Excel or CSV: name, basic, DA, HRA, allowances, gross')}<div id="psFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Company name<input id="psCo" placeholder="Demo Engineering Pvt Ltd"></label><label>Address<input id="psAddr"></label><label>Month<input type="month" id="psMonth"></label>
  <label>PF on<select id="psCap"><option value="cap">Wages capped at ₹15,000</option><option value="actual">Actual wages</option></select></label><label>Professional tax, if no column (₹)<input type="number" id="psPt" value="0"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="psSample">Try the sample</a>.</p></div></div>
<div id="psOut" ${W}></div><article class="prose no-print" ${W}>${faqHtml(faq)}</article>` });
}

export function gratuityTool() {
  const faq = [
    ['How is gratuity worked out?', '15 days\' wages for every completed year of service, a day\'s wage being the last monthly basic + DA divided by 26. A part year of more than six months counts as a full year. Example: ₹30,000 a month for 7 years 7 months: 30,000 × 15 ÷ 26 × 8 = ₹1,38,462.'],
    ['Who is eligible?', 'Employees with five years of continuous service, on resignation, retirement or termination; on death or disablement there is no minimum. The Code on Social Security, 2020 gives fixed-term employees gratuity after one year. The ceiling is ₹20 lakh. Some High Courts count four years and about 240 days as five years.'],
    ['How much is tax-free?', 'For employees covered by the Act, the least of the gratuity received, the formula above and ₹20 lakh. For employees not covered, half a month\'s average salary for each completed year (no rounding up). Government employees\' gratuity is fully exempt.'],
    ['How is statutory bonus worked out?', 'For employees earning up to ₹21,000 a month who worked at least 30 days: between 8.33% and 20% of salary, salary being taken as ₹7,000 or the minimum wage, whichever is higher. Pay it within eight months of the year end. Check the Code on Wages and your state\'s minimum wage.'],
  ];
  return page({ title: 'Gratuity and Bonus Calculator (India): Eligibility, Tax-Free Limit', path: '/tools/gratuity-bonus-calculator', script: 'gratuity-app.js', faq, wide: false,
    description: 'Work out gratuity (15/26 rule, 5-year eligibility, ₹20 lakh ceiling, tax-free part) and statutory bonus (8.33% to 20%, ₹21,000 limit, ₹7,000 or minimum wage) for every employee. Free.',
    body: `<article class="prose" style="max-width:1000px">${crumb('Gratuity and bonus')}<h1>Gratuity and bonus calculator</h1><p class="lead">Gratuity on exit, with eligibility and the tax-free part, and the year's statutory bonus for every employee.</p>
<div class="card"><strong>Gratuity</strong><div class="opts" style="margin:8px 0 0"><label>Last monthly basic + DA (₹)<input type="number" id="grWage" value="30000" min="0"></label><label>Joined on<input type="date" id="grJoin" value="2019-01-10"></label><label>Leaving on<input type="date" id="grExit" value="2026-08-20"></label>
<label>Reason<select id="grReason"><option value="resignation">Resignation</option><option value="retirement">Retirement</option><option value="termination">Termination</option><option value="death">Death</option><option value="disablement">Disablement</option></select></label>
<label>Gratuity actually paid (₹, optional)<input type="number" id="grPaid" min="0"></label><label>Ceiling (₹)<input type="number" id="grCeil" value="2000000" min="0"></label>
<label class="chk"><input type="checkbox" id="grCovered" checked> Employer covered by the Gratuity Act</label><label class="chk"><input type="checkbox" id="grFixed"> Fixed-term employee</label></div><div id="grOut" style="margin-top:12px"></div></div>
<div class="card" style="margin-top:18px"><div class="toolbar" style="margin:0"><strong>Statutory bonus</strong><span class="right"><button class="btn btn-sm" id="boExport">Excel (Pro)</button></span></div>
<div class="opts" style="margin:8px 0 0"><label>Bonus rate % (8.33 to 20)<input type="number" id="boRate" value="8.33" step="0.01" min="8.33" max="20"></label><label>Eligible up to (₹ a month)<input type="number" id="boElig" value="21000"></label><label>Calculation ceiling (₹)<input type="number" id="boCeil" value="7000"></label><label>Minimum wage (₹ a month)<input type="number" id="boMin" value="0" min="0"></label></div>
${drop('dropBo', 'fileBo', 'Salary sheet (optional)', 'name, basic, DA: one row per employee')}<div id="boFile" class="filelist"></div>
<p class="small" style="margin:8px 0 0"><button class="btn btn-sm btn-ghost" id="boAdd">+ Add an employee</button> <a href="#" id="boSample">Use the sample salary sheet</a></p><div id="boRows"></div><div id="boOut"></div></div>
${faqHtml(faq)}</article>` });
}

export function abcTool() {
  const faq = [
    ['What is ABC analysis?', 'Ranking items by the value used in a period. Typically a few A items make up about 70% of the value, B items the next 20% and many C items the last 10%. A items deserve tight control (frequent counts and orders); C items simple rules. Change the cut-offs to suit.'],
    ['How is the reorder level set?', 'Daily use (issues in the period ÷ days) × (lead time + safety days). When stock falls to it, order. Safety stock is daily use × safety days.'],
    ['What is EOQ?', 'The economic order quantity: √(2 × annual demand × cost per order ÷ (unit cost × carrying cost %)). It balances ordering costs against the cost of holding stock. Treat it as a guide alongside supplier minimums and price breaks.'],
    ['Which file do I need?', 'The same stock movement register as the <a href="/tools/stock-valuation">stock valuation app</a>: date, item, quantity in and out, and rate.'],
  ];
  return page({ title: 'ABC Analysis, Reorder Level and EOQ from a Stock Register', path: '/tools/abc-analysis-reorder-level', script: 'abc-app.js', faq,
    description: 'Classify items into A, B and C by value used, and set reorder levels, safety stock and EOQ from a stock movement register. Find what to order now. Free, runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('ABC and reorder levels')}<h1>ABC analysis and reorder levels</h1><p class="lead">Drop a stock movement register to rank items by value used, set reorder levels and order quantities, and see what to order now.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropAb', 'fileAb', 'Stock movement register', 'Excel or CSV: date, item, quantity in/out, rate')}<div id="abFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>A items: first % of value<input type="number" id="abA" value="70" min="1" max="99"></label><label>B items: next %<input type="number" id="abB" value="20" min="0" max="99"></label>
  <label>Lead time (days)<input type="number" id="abLead" value="15" min="0"></label><label>Safety stock (days)<input type="number" id="abSafety" value="7" min="0"></label><label>Cost per order (₹)<input type="number" id="abOrder" value="500" min="0"></label><label>Carrying cost (% a year)<input type="number" id="abCarry" value="20" min="1"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="abSample">Try the sample</a>.</p></div></div>
<div id="abOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}

export function msmeIntTool() {
  const faq = [
    ['When is interest due to an MSME supplier?', 'Under section 15 of the MSMED Act, a buyer must pay a micro or small enterprise by the agreed day, at most 45 days from acceptance of the goods or services, or within 15 days if there is no written agreement. After that, section 16 makes the buyer pay compound interest with monthly rests at three times the bank rate notified by the RBI.'],
    ['Which bank rate do I enter?', 'The RBI bank rate in force for the period (published on rbi.org.in). The calculator triples it and compounds monthly; a part month is charged pro rata.'],
    ['Is the interest deductible?', 'No: section 23 of the MSMED Act says it is not allowed as a deduction for income tax. Separately, the payment itself is deductible only when paid if it is late (section 43B(h) of the 1961 Act, carried into the 2025 Act). The <a href="/tools/payables-ageing">payables ageing app</a> lists those bills.'],
    ['Do medium enterprises get interest?', 'No: sections 15 and 16 protect micro and small enterprises. Bills marked medium are shown but not charged.'],
  ];
  return page({ title: 'MSME Delayed Payment Interest Calculator (Section 16, MSMED Act)', path: '/tools/msme-interest-calculator', script: 'msmeint-app.js', faq,
    description: 'Work out the compound interest at three times the RBI bank rate on late payments to micro and small enterprises (MSMED Act sections 15 and 16), bill by bill, from a payables report. Free.',
    body: `<div class="prose" ${W}>${crumb('MSME interest')}<h1>MSME delayed payment interest</h1><p class="lead">Work out the interest owed on late payments to micro and small suppliers: compound, with monthly rests, at three times the RBI bank rate.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropMi', 'fileMi', 'Payables report', 'Bills Payable: supplier, bill date, pending, MSME category')}<div id="miFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>RBI bank rate (%)<input type="number" id="miRate" step="0.05" min="0" placeholder="e.g. 5.75"></label><label>Unpaid bills: interest up to<input type="date" id="miAsOf"></label>
  <label>Days allowed without an agreement<input type="number" id="miDays" value="15" min="0" max="45"></label><label class="chk"><input type="checkbox" id="miOnly" checked> Only bills marked micro or small</label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="miSample">Try the sample</a>.</p></div></div>
<div class="card no-print" ${W}><strong>One bill</strong><div class="opts" style="margin:8px 0 0"><label>Amount (₹)<input type="number" id="miAmt" min="0"></label><label>Accepted on<input type="date" id="miAcc"></label><label>Agreed days (up to 45)<input type="number" id="miTerms" min="0" max="45"></label><label>Paid on<input type="date" id="miPaid"></label></div><div id="miOne" style="margin-top:8px"></div></div>
<div id="miOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>` });
}
