// Pages for the third wave of modules: invoicing, accounting, GST working papers, payroll, inventory, finance and
// practice. Each page loads its own script; files and records stay in the browser.
import { layout } from './layout.mjs';

const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })) });
const crumb = (label) => `<div class="breadcrumb"><a href="/">Home</a> › <a href="/tools">Tools</a> › ${label}</div>`;
const faqHtml = (faq) => `<section class="faq"><h2>FAQ</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>`;
const W = 'style="max-width:1100px"';
const drop = (id, input, title, sub, accept = '.xlsx,.csv,.txt,.zip') => `<div class="drop" id="${id}" tabindex="0" role="button" aria-label="Choose ${title}"><strong>${title}</strong><br><span class="muted">${sub}</span><input type="file" id="${input}" accept="${accept}" hidden></div>`;
const noUpload = 'Nothing is uploaded: the file is read in your browser.';

export function invoiceTool() {
  const faq = [
    ['What must a GST tax invoice show?', 'Rule 46 of the CGST Rules: your name, address and GSTIN; a serial number of up to 16 characters (letters, digits, hyphen and slash) unique in the financial year; the date; the customer\'s name, address and GSTIN if registered; HSN or SAC; description, quantity and unit; taxable value; the rate and amount of each tax; the place of supply with the state name for inter-state supplies; whether tax is payable on reverse charge; and a signature. For an unregistered customer and a value of ₹50,000 or more, the customer\'s name and address are also needed.'],
    ['CGST and SGST or IGST?', 'When your state and the place of supply are the same, the tax is split into CGST and SGST (or UTGST). When they differ, it is IGST. The maker picks this from your GSTIN and the place of supply.'],
    ['Do I need an e-invoice?', 'If your aggregate turnover in any year since 2017-18 was above ₹5 crore, B2B invoices, credit notes and debit notes must be reported to the Invoice Registration Portal (IRP) to get an IRN and a signed QR code. Pro downloads the e-invoice JSON (schema 1.1) for the IRP\'s bulk upload; print the invoice with the IRN and QR code the IRP returns.'],
    ['Where are my invoices kept?', 'In this browser only (local storage). Download a backup now and then, and use the same browser on the same computer. Pro exports every saved document as a sales register in Excel, ready for the HSN summary and Sales vs GSTR-1.'],
    ['Which documents can I make?', 'Tax invoice, bill of supply (composition dealers and exempt supplies), credit note and debit note (with the original invoice reference), proforma invoice, quotation and delivery challan.'],
  ];
  return layout({
    title: 'Free GST Invoice Generator: Tax Invoice, Credit Note, Quotation (India)', path: '/tools/gst-invoice-generator', scripts: ['/invoice-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Make GST invoices, credit notes, quotations and delivery challans with CGST/SGST or IGST worked out, HSN, amount in words and UPI. Print or save as PDF. Free, no login, stored in your browser.',
    body: `<div class="prose no-print" ${W}>${crumb('GST invoice maker')}
<h1>GST invoice maker</h1>
<p class="lead">Make a tax invoice, credit note, quotation or delivery challan that meets rule 46, with the tax split worked out from the place of supply. Print it or save it as a PDF. Your details stay in this browser.</p>
<p class="small"><a href="#" id="invSample">Fill in a sample</a> · <a href="#" id="invNew">New document</a></p></div>
<div class="grid2 inv-grid">
<form id="invForm" class="no-print">
  <details class="card" open><summary><strong>Your business</strong> <span class="small muted">(saved in this browser)</span></summary><div class="opts" style="margin:8px 0 0">
    <label>Business name<input id="bizName" autocomplete="organization"></label><label>GSTIN<input id="bizGstin" spellcheck="false" maxlength="15"></label>
    <label>Address<input id="bizAddress"></label><label>City<input id="bizCity"></label><label>PIN<input id="bizPin" inputmode="numeric" maxlength="6"></label><label>State<select id="bizState"></select></label>
    <label>Phone<input id="bizPhone" inputmode="tel"></label><label>Email<input id="bizEmail" type="email"></label><label>UPI ID (optional)<input id="bizUpi" spellcheck="false" placeholder="name@bank"></label>
    <label>Logo (optional, under 200 KB)<input id="bizLogo" type="file" accept="image/png,image/jpeg"></label></div>
    <label style="display:block;margin-top:8px">Bank details<textarea id="bizBank" rows="2"></textarea></label><label style="display:block;margin-top:8px">Standard terms<textarea id="bizTerms" rows="2"></textarea></label>
    <p class="small"><button class="link" id="invLogoClear">Remove logo</button></p></details>
  <div class="card" style="margin-top:12px"><div class="opts" style="margin:0">
    <label>Document<select id="invType"></select></label><label>Number<input id="invNo" spellcheck="false" maxlength="24"></label>
    <label>Date<input type="date" id="invDate"></label><label>Due date<input type="date" id="invDue"></label>
    <label>Place of supply<select id="invPos"></select></label><label class="check"><input type="checkbox" id="invRcm"> Reverse charge applies</label>
    <label class="ref-only">Against invoice no.<input id="invRefNo"></label><label class="ref-only">Invoice date<input type="date" id="invRefDate"></label></div></div>
  <div class="card" style="margin-top:12px"><strong>Customer</strong><div class="opts" style="margin:8px 0 0">
    <label>Name<input id="custName"></label><label>GSTIN (blank if unregistered)<input id="custGstin" spellcheck="false" maxlength="15"></label>
    <label>Address<input id="custAddress"></label><label>City<input id="custCity"></label><label>PIN<input id="custPin" inputmode="numeric" maxlength="6"></label><label>State<select id="custState"></select></label><label>Phone<input id="custPhone" inputmode="tel"></label></div></div>
  <div class="card" style="margin-top:12px"><strong>Items</strong><div class="items-scroll"><table class="items-in"><thead><tr><th>Description</th><th>HSN/SAC</th><th>Qty</th><th>Unit</th><th>Rate</th><th>Disc %</th><th>GST</th><th class="num">Amount</th><th></th></tr></thead><tbody id="invItems"></tbody></table></div>
    <datalist id="unitList"></datalist><p style="margin:8px 0 0"><button class="btn btn-sm btn-ghost" id="invAdd">+ Add line</button></p>
    <label style="display:block;margin-top:8px">Notes<textarea id="invNotes" rows="2"></textarea></label></div>
  <div id="invWarn" class="card" style="margin-top:12px;display:none"></div>
  <div class="toolbar"><button class="btn" id="invPrint">Print / save PDF</button><button class="btn btn-ghost" id="invSave">Save</button><button class="btn btn-ghost" id="invEinv">E-invoice JSON (Pro)</button></div>
</form>
<div><div id="invPreview"></div></div></div>
<div class="no-print" ${W}><div class="toolbar" style="margin-top:22px"><h2 style="margin:0">Saved documents</h2><span class="right"><button class="btn btn-sm btn-ghost" id="invBackup">Backup</button> <button class="btn btn-sm" id="invRegister">Sales register Excel (Pro)</button></span></div><div id="invSaved"></div>
<article class="prose">${faqHtml(faq)}<div class="callout"><strong>Next:</strong> build the <a href="/tools/hsn-summary">HSN summary</a> from the sales register and <a href="/sales">check it against GSTR-1</a>.</div></article></div>`,
  });
}

export function gstCalcTool() {
  const faq = [
    ['How is GST worked out on a price that includes GST?', 'Value before GST = price × 100 ÷ (100 + rate). For ₹1,180 at 18%: 1,180 × 100 ÷ 118 = ₹1,000, and GST is ₹180.'],
    ['When is it CGST and SGST, and when IGST?', 'Within a state (your state and the place of supply are the same), half the rate is CGST and half SGST or UTGST. Between states, or on imports and exports, the whole rate is IGST.'],
    ['Which rates apply?', 'Most goods and services are taxed at 5% or 18% since the rate changes of 22 September 2025, with 40% for a short list of luxury and sin goods; some items have 0%, 0.25% or 3%. Check the rate notification for your HSN or SAC.'],
  ];
  return layout({
    title: 'GST Calculator: Add or Remove GST, CGST SGST IGST Split', path: '/tools/gst-calculator', scripts: ['/gstcalc-app.js?v=1'], jsonld: faqLd(faq),
    description: 'Free GST calculator: add GST to a price or take it out of an inclusive price, with the CGST, SGST or IGST split and the amount in words.',
    body: `<article class="prose">${crumb('GST calculator')}<h1>GST calculator</h1><p class="lead">Add GST to a value, or take it out of a price that includes it, with the CGST and SGST or IGST split.</p>
<div class="card"><div class="opts" style="margin:0"><label>Amount (₹)<input type="number" id="gcAmount" min="0" step="0.01" value="10000"></label>
<label>GST rate<select id="gcRate"><option>0</option><option>0.25</option><option>3</option><option>5</option><option>12</option><option selected>18</option><option>28</option><option>40</option></select></label>
<label>The amount<select id="gcMode"><option value="exc">excludes GST (add it)</option><option value="inc">includes GST (take it out)</option></select></label>
<label>Supply<select id="gcSupply"><option value="intra">Within the state (CGST + SGST)</option><option value="inter">Between states (IGST)</option></select></label></div>
<div id="gcOut" style="margin-top:12px"></div></div>${faqHtml(faq)}
<div class="callout">Need the whole invoice? Use the <a href="/tools/gst-invoice-generator">GST invoice maker</a>.</div></article>`,
  });
}

export function bankRecTool() {
  const faq = [
    ['What is a bank reconciliation statement?', 'It explains why the bank balance in your books differs from the balance on the bank statement on the same date: cheques issued but not yet presented, cheques deposited but not yet credited, and charges, interest or direct receipts the bank has recorded but you have not.'],
    ['Which files do I need?', 'The bank account ledger from your books (TallyPrime: Display More Reports › Account Books › Cash/Bank Book, exported to Excel; or the bank ledger from Busy, Zoho Books, Odoo or ERPNext) and the bank statement for the same period as Excel or CSV from net banking. Dates, narration, reference or cheque number, and debit and credit (or amount) columns are found by name.'],
    ['How are entries matched?', 'First on the same amount and a shared cheque, UTR or reference number; then on the same amount within a few days (you choose the window); then one entry against two on the other side, such as a deposit of two cheques.'],
    ['What do I do with the bank-only lines?', 'Enter them in your books. "Bank-only lines for Tally" downloads them as a sheet that the <a href="/tools/excel-to-tally">Excel to Tally</a> converter turns into payment and receipt vouchers.'],
  ];
  return layout({
    title: 'Bank Reconciliation Statement (BRS) from Tally Bank Book and Bank Statement', path: '/tools/bank-reconciliation', scripts: ['/bankrec-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Make a bank reconciliation statement in a minute: drop the bank book from Tally, Busy or Zoho and the bank statement from net banking. Cheques not presented, deposits not credited and bank-only entries listed. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Bank reconciliation')}<h1>Bank reconciliation</h1><p class="lead">Drop your bank book and the bank statement to get the bank reconciliation statement: what is in the books but not the bank, and the other way round.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropBook', 'fileBook', 'Bank book (from your books)', 'Tally, Busy, Zoho, Odoo or ERPNext bank ledger')}<div id="bookFile" class="filelist"></div></div>
  <div>${drop('dropBank', 'fileBank', 'Bank statement', 'Excel or CSV from net banking')}<div id="bankFile" class="filelist"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Balance as per books (blank: from the file)<input type="number" id="brBookBal" step="0.01"></label><label>Balance as per bank statement (blank: from the file)<input type="number" id="brBankBal" step="0.01"></label><label>Match amounts within (days)<input type="number" id="brWindow" value="7" min="0" max="60"></label></div>
<p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="brSample">Try the sample</a>.</p></div>
<div id="brOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>`,
  });
}

export function ledgerRecTool() {
  const faq = [
    ['What does it reconcile?', 'Your ledger of a supplier or customer against their statement of your account, for balance confirmations, year-end audits and disputes. Their statement is read as a mirror: their debit is your credit.'],
    ['Why do the balances differ?', 'Usually timing and entries one side has not booked yet: TDS you deducted (they book it when it shows in their Form 26AS or AIS), payments in transit, debit and credit notes, discounts, and invoices booked at a different amount. Each unmatched line gets a likely reason.'],
    ['How are entries matched?', 'On the invoice, bill or reference number and the amount; then on the amount within a window of days; the same document with a different amount is listed separately with the difference.'],
    ['Which files work?', 'Any ledger export with date, particulars, reference or voucher number and debit and credit (or amount with Dr/Cr): TallyPrime ledger vouchers, Busy, Zoho Books, Odoo and ERPNext statements, or the PDF statement saved as Excel.'],
  ];
  return layout({
    title: 'Party Ledger Reconciliation: Vendor and Customer Statement vs Books', path: '/tools/ledger-reconciliation', scripts: ['/ledgerrec-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Reconcile a supplier or customer statement with your ledger: entries only in your books, only in theirs, and amount differences, with a balance confirmation letter. Tally, Busy, Zoho, Excel. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Ledger reconciliation')}<h1>Party ledger reconciliation</h1><p class="lead">Compare your ledger of a supplier or customer with their statement of your account, and see exactly which entries make up the gap.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropOurs', 'fileOurs', 'Our ledger of the party', 'Ledger export from Tally, Busy, Zoho or Excel')}<div id="oursFile" class="filelist"></div></div>
  <div>${drop('dropTheirs', 'fileTheirs', 'Their statement of our account', 'Excel or CSV they sent')}<div id="theirsFile" class="filelist"></div></div></div>
<div class="card no-print" ${W}><div class="opts" style="margin:0"><label>Party<input id="lrParty"></label><label>As on<input type="date" id="lrAsOf"></label><label>Match amounts within (days)<input type="number" id="lrWindow" value="30" min="0" max="120"></label></div>
<p class="small muted" style="margin:8px 0 0">${noUpload} No files? <a href="#" id="lrSample">Try the sample</a>.</p></div>
<div id="lrOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>`,
  });
}

export function receivablesTool() {
  const faq = [
    ['Which report do I need?', 'Any list of unpaid sales bills with the customer, bill date and pending amount: TallyPrime Bills Receivable (Display More Reports › Statements of Accounts › Outstandings › Receivables), Busy bill-wise outstanding, the Zoho Books, Odoo or ERPNext receivables ageing. A due date column, mobile numbers and emails are used when present.'],
    ['How are bills aged?', 'By days past the due date: the report\'s due date, or the bill date plus the credit days you set. Buckets: not due, 1–30, 31–60, 61–90, 91–180 and over 180 days.'],
    ['How are reminders sent?', 'Each reminder opens in WhatsApp or your email app with the text filled in, listing the customer\'s overdue bills. You review and send it yourself: nothing is sent from 2Bmatch.'],
    ['I am an MSE. Can the reminder say so?', 'Yes. Add your Udyam number and the reminder notes that, under section 15 of the MSMED Act, payment is due within the agreed period, which cannot exceed 45 days. Buyers who pay a micro or small enterprise late also lose the deduction until they pay (section 43B(h)).'],
  ];
  return layout({
    title: 'Receivables Ageing and Payment Reminders (WhatsApp, Email)', path: '/tools/receivables-ageing', scripts: ['/receivables-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Age your debtors from a Tally, Busy, Zoho or ERPNext outstanding report into 0–30, 31–60, 61–90 and 90+ days, and send each customer a payment reminder by WhatsApp or email. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Receivables ageing')}<h1>Receivables ageing and reminders</h1><p class="lead">Drop your outstanding sales bills to see who owes what and for how long, then send each customer a reminder.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropRec', 'fileRec', 'Bills receivable / AR ageing report', 'Excel or CSV from Tally, Busy, Zoho, Odoo or ERPNext')}<div id="recFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>As of<input type="date" id="recAsOf"></label><label>Credit days, if no due date<input type="number" id="recDays" value="30" min="0"></label>
  <label>Your name for reminders<input id="recOur"></label><label>UPI ID (optional)<input id="recUpi" spellcheck="false"></label><label>Udyam no. (if you are an MSE)<input id="recUdyam" spellcheck="false"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="recSample">Try the sample</a>.</p></div></div>
<div id="recOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Working capital limit? Turn these debts into a <a href="/tools/drawing-power-calculator">drawing power statement</a>.</div></article>`,
  });
}

export function tallyTool() {
  const faq = [
    ['What can I import into Tally?', 'Four kinds of sheet: a bank statement (each line becomes a payment or receipt voucher, with the ledger chosen by your rules on the narration), a voucher sheet (date, voucher type, ledger, debit, credit: journals, contras and others), and a sales or purchase register (one voucher per invoice with the party, the sales or purchase ledger, CGST, SGST, IGST and round-off).'],
    ['How do I import the XML?', 'Back up the company first, or try a test company. TallyPrime: Gateway of Tally › Import › Masters for the ledgers file, then Import › Transactions for the vouchers file. Tally.ERP 9: Gateway of Tally › Import of Data. Tally lists any voucher it could not import, usually because a ledger name does not match.'],
    ['Do the ledgers have to exist?', 'Yes, with exactly the same names, or tick "Ledger masters" for registers to get a ledgers file: parties under Sundry Debtors or Sundry Creditors (bill-wise on), sales and purchase under their accounts, taxes under Duties &amp; Taxes. Check GST details on party ledgers after import: newer TallyPrime releases keep them in a separate GST registration section.'],
    ['Is it free?', 'The first 25 vouchers of every file are free. Pro converts files of any size.'],
  ];
  return layout({
    title: 'Excel to Tally XML: Import Bank Statements, Vouchers and Sales Registers', path: '/tools/excel-to-tally', scripts: ['/tally-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Convert a bank statement, voucher sheet or sales/purchase register in Excel into Tally import XML for TallyPrime and Tally.ERP 9, with ledger rules and ledger masters. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Excel to Tally')}<h1>Excel to Tally</h1><p class="lead">Turn a bank statement, a voucher sheet or a sales or purchase register into an XML file that Tally imports as vouchers.</p></div>
<div class="grid2 no-print" ${W}>
  <div><div class="drop" id="dropTx" tabindex="0" role="button" aria-label="Choose file"><strong id="txDropLabel">Bank statement</strong><br><span class="muted">Excel or CSV</span><input type="file" id="fileTx" accept=".xlsx,.csv,.txt,.zip" hidden></div><div id="txFile" class="filelist"></div></div>
  <div class="card" id="txOpts"><div class="opts" style="margin:0">
    <label>Convert<select id="txMode"><option value="bank">Bank statement → payments and receipts</option><option value="journal">Voucher sheet → journals and others</option><option value="sales">Sales register → sales vouchers</option><option value="purchase">Purchase register → purchase vouchers</option></select></label>
    <label>Company name in Tally (optional)<input id="txCompany"></label>
    <label data-mode="bank">Bank ledger<input id="txBank"></label><label data-mode="bank">Ledger when no rule matches<input id="txFallback" value="Suspense"></label>
    <label data-mode="journal">Voucher type when the sheet has none<select id="txVchType"><option>Journal</option><option>Payment</option><option>Receipt</option><option>Contra</option></select></label>
    <label data-mode="sales purchase">Sales / purchase ledger<input id="txMain" placeholder="Sales or Purchase"></label><label data-mode="sales purchase">IGST ledger<input id="txIgst" placeholder="Output IGST / Input IGST"></label>
    <label data-mode="sales purchase">CGST ledger<input id="txCgst" placeholder="Output CGST / Input CGST"></label><label data-mode="sales purchase">SGST ledger<input id="txSgst" placeholder="Output SGST / Input SGST"></label>
    <label data-mode="sales purchase">Round-off ledger<input id="txRound" value="Round Off"></label><label class="check"><input type="checkbox" id="txMasters" checked> Ledger masters file</label></div>
    <label data-mode="bank" style="display:block;margin-top:8px">Rules: words in the narration = ledger (one per line; use | for either word)<textarea id="txRules" rows="5" spellcheck="false"></textarea></label>
    <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="txSample">Try the sample</a>.</p></div></div>
<div id="txOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Got bank lines missing from your books? Find them with <a href="/tools/bank-reconciliation">bank reconciliation</a> first.</div></article>`,
  });
}

export function setoffTool() {
  const faq = [
    ['In what order is ITC used?', 'Section 49(5) of the CGST Act with sections 49A and 49B and rule 88A: IGST credit pays IGST first, and what is left may pay CGST and SGST in any order and proportion; IGST credit must be used up before CGST or SGST credit is used. CGST credit pays CGST, then IGST; SGST credit pays SGST, then IGST. CGST credit can never pay SGST, nor SGST credit CGST.'],
    ['What must be paid in cash?', 'Tax under reverse charge, interest, late fee and any tax not covered by credit. Cash is paid through PMT-06 into the electronic cash ledger; a balance under one head can be moved to another with PMT-09.'],
    ['Why does the split of IGST credit matter?', 'Because CGST credit cannot pay SGST. If IGST credit goes to the head that already has enough of its own credit, the other head may need cash that a different split would have avoided. The calculator sends leftover IGST credit first to the shortfalls.'],
  ];
  return layout({
    title: 'GST Set-Off Calculator: ITC Utilisation for GSTR-3B (Rule 88A)', path: '/tools/gst-set-off-calculator', scripts: ['/setoff-app.js?v=1'], jsonld: faqLd(faq),
    description: 'Work out how IGST, CGST, SGST and cess credit pay the GSTR-3B liability under section 49 and rule 88A, the cash to deposit and the credit carried forward. Free.',
    body: `<article class="prose" style="max-width:1000px">${crumb('GST set-off')}<h1>GST set-off calculator</h1><p class="lead">Enter the month's tax and credit to see how the credit is used under rule 88A, the cash to pay and the credit left over: the figures for GSTR-3B Table 6.1.</p>
<div class="card"><div class="tbl-wrap"><table class="inputs" id="soGrid"></table></div><p class="small muted" style="margin:8px 0 0"><a href="#" id="soSample">Try the sample</a> · <a href="#" id="soClear">Clear</a></p></div>
<div id="soOut"></div>${faqHtml(faq)}<div class="callout">Paying late? Work out the <a href="/tools/gst-late-fee-interest-calculator">interest and late fee</a>.</div></article>`,
  });
}

export function rule42Tool() {
  const faq = [
    ['When does rule 42 apply?', 'When inputs or input services are used partly for taxable supplies and partly for exempt supplies or non-business purposes. The credit used only for one purpose is kept or dropped as it is; the common credit is split by turnover.'],
    ['What counts as exempt turnover (E)?', 'Nil-rated and wholly exempt supplies and non-taxable supplies. Section 17(3) also counts supplies on which the recipient pays tax under reverse charge, transactions in securities and the sale of land and buildings (other than under construction), and the explanations to rules 42 and 43 exclude some items, such as most interest on deposits and loans. Check these before entering E.'],
    ['What is D2?', 'Where common inputs are used partly for non-business purposes, 5% of the common credit is treated as for non-business use and reversed.'],
    ['What happens at year end?', 'Rule 42(2): D1 and D2 are worked out again on the year\'s turnover. An excess over what the months reversed is reversed by the return for September after the year, with interest under section 50 from 1 April; a shortfall may be claimed back in the same period.'],
  ];
  return layout({
    title: 'Rule 42 ITC Reversal Calculator: Common Credit, Exempt Supplies (D1, D2, C3)', path: '/tools/rule-42-itc-reversal', scripts: ['/rule42-app.js?v=1'], jsonld: faqLd(faq),
    description: 'Calculate the reversal of common input tax credit under rule 42 of the CGST Rules: C1, C2, D1, D2 and C3 by tax head, monthly and for the annual true-up. Free.',
    body: `<article class="prose" style="max-width:1000px" id="r42Form">${crumb('Rule 42 reversal')}<h1>Rule 42: common credit reversal</h1><p class="lead">Split common input tax credit between taxable and exempt supplies, and see what to reverse in GSTR-3B.</p>
<div class="card"><div class="opts" style="margin:0"><label>Work out<select id="r42Mode"><option value="month">For a tax period</option><option value="annual">Annual true-up (rule 42(2))</option></select></label>
<label>E: exempt turnover (₹)<input type="number" id="r42E" min="0" step="0.01"></label><label>F: total turnover (₹)<input type="number" id="r42F" min="0" step="0.01"></label>
<label class="check"><input type="checkbox" id="r42Nb"> Common inputs are partly used for non-business purposes (D2)</label></div>
<div class="tbl-wrap" style="margin-top:10px"><table class="inputs" id="r42Grid"></table></div><p class="small muted" style="margin:8px 0 0"><a href="#" id="r42Sample">Try the sample</a></p></div>
<div id="r42Out"></div>${faqHtml(faq)}</article>`,
  });
}

export function payrollTool() {
  const faq = [
    ['How is PF worked out?', 'Employee: 12% of PF wages (basic + DA). Employer: 12% too, of which 8.33% goes to the pension scheme (EPS) on wages up to ₹15,000 (₹1,250 at most) and the rest to EPF. EDLI is 0.5% and EPF admin charges 0.5% (at least ₹500 a month). Many employers pay on wages capped at ₹15,000; choose "actual wages" if you pay on the full amount.'],
    ['Who is covered by ESI?', 'Employees earning up to ₹21,000 a month gross (₹25,000 for persons with a disability), in covered establishments: 0.75% from the employee and 3.25% from the employer, rounded up to the next rupee. An employee covered at the start of a contribution period stays covered to its end even if pay rises.'],
    ['What is the ECR file?', 'The electronic challan-cum-return uploaded on the EPFO employer portal each month: one line per member with UAN, name, gross wages, EPF, EPS and EDLI wages, contributions and NCP (absent) days, separated by #~#. Pro downloads it; check it against the portal\'s current format before upload.'],
    ['Professional tax and TDS?', 'Professional tax depends on the state: put it in a column, or one amount for all. TDS on salary comes from your own working: put it in a TDS column.'],
  ];
  return layout({
    title: 'Payroll Calculator: PF, ESI, PT, Net Pay and EPFO ECR File', path: '/tools/payroll-pf-esi-calculator', scripts: ['/payroll-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Run monthly payroll from an Excel sheet: PF (EPF, EPS, EDLI), ESI, professional tax and net pay for every employee, PF and ESI challan totals and the EPFO ECR text file. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Payroll')}<h1>Payroll: PF, ESI and net pay</h1><p class="lead">Drop the month's salary sheet to get each employee's PF, ESI, professional tax and net pay, the challan totals and the ECR file for EPFO.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropPr', 'filePr', 'Salary sheet', 'Excel or CSV: name, UAN, basic, DA, gross, LOP days')}<div id="prFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Month<input type="month" id="prMonth"></label><label>PF on<select id="prCap"><option value="cap">Wages capped at the ceiling</option><option value="actual">Actual wages</option></select></label>
  <label>PF wage ceiling (₹)<input type="number" id="prCeiling" value="15000"></label><label>ESI wage limit (₹)<input type="number" id="prEsiLimit" value="21000"></label><label>Professional tax, if no column (₹)<input type="number" id="prPt" value="0"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="prSample">Try the sample</a>.</p></div></div>
<div id="prOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}</article>`,
  });
}

export function stockTool() {
  const faq = [
    ['Which costing methods are allowed?', 'AS 2 and Ind AS 2 allow first-in first-out (FIFO) or weighted average cost; LIFO is not allowed. Stock is then carried at the lower of cost and net realisable value. The tool shows both FIFO and weighted average, so you can compare them and keep to the one your accounts use.'],
    ['What file do I need?', 'A stock movement register: date, item, and quantity in and out (or a signed quantity, or a quantity with a type such as Purchase or Sales), with the rate or value on receipts. Item-wise stock vouchers from Tally, Busy, Zoho Inventory, Odoo or ERPNext stock ledgers work. Opening stock goes in as a receipt dated at the start.'],
    ['What is the ageing for?', 'FIFO leaves the latest receipts in stock, so each remaining layer has a receipt date. Stock older than 180 days or a year, and items with no issue for months, are the lines to check for obsolescence and NRV write-downs, and that banks often exclude from drawing power.'],
  ];
  return layout({
    title: 'Stock Valuation: FIFO and Weighted Average with Inventory Ageing', path: '/tools/stock-valuation', scripts: ['/stock-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Value closing stock by FIFO and weighted average from a stock movement register, with ageing of the closing stock and slow-moving items. Tally, Busy, Zoho, Excel. Runs in your browser.',
    body: `<div class="prose" ${W}>${crumb('Stock valuation')}<h1>Stock valuation and ageing</h1><p class="lead">Drop a stock movement register to value closing stock by FIFO and weighted average, see how old it is, and find slow-moving items.</p></div>
<div class="grid2 no-print" ${W}>
  <div>${drop('dropSk', 'fileSk', 'Stock movement register', 'Excel or CSV: date, item, quantity in/out, rate')}<div id="skFile" class="filelist"></div></div>
  <div class="card"><div class="opts" style="margin:0"><label>Value as on<input type="date" id="skAsOf"></label><label>Slow-moving after (days without issue)<input type="number" id="skSlow" value="180" min="1"></label></div>
  <p class="small muted" style="margin:8px 0 0">${noUpload} No file? <a href="#" id="skSample">Try the sample</a>.</p></div></div>
<div id="skOut" ${W}></div><article class="prose" ${W}>${faqHtml(faq)}<div class="callout">Monthly stock statement for the bank? Use the values in the <a href="/tools/drawing-power-calculator">drawing power calculator</a>.</div></article>`,
  });
}

export function dpTool() {
  const faq = [
    ['What is drawing power?', 'The amount a borrower may actually draw from a cash credit limit in a month, worked out from the stock and book-debt statement: paid stock (stock less trade creditors) and eligible book debts, each less the bank\'s margin. It is capped at the sanctioned limit.'],
    ['Which margins apply?', 'The ones in your sanction letter. Common terms are 25% on stock and 40% on book debts up to 90 days old, but banks and accounts differ: older debts, related-party debts and slow-moving stock are often excluded. Change the figures to match yours.'],
    ['Can it take book debts from a file?', 'Yes. Drop a receivables report and it adds up bills up to the age limit you set, leaving older ones out.'],
  ];
  return layout({
    title: 'Drawing Power Calculator for Cash Credit (Stock and Book Debts)', path: '/tools/drawing-power-calculator', scripts: ['/dp-app.js?v=1'], jsonld: faqLd(faq),
    description: 'Work out drawing power for a cash credit limit from stock, trade creditors and book debts, with your bank\'s margins, and see the headroom or over-drawing. Free.',
    body: `<article class="prose" style="max-width:1000px" id="dpForm">${crumb('Drawing power')}<h1>Drawing power calculator</h1><p class="lead">Work out the month's drawing power from the stock and book-debt statement, with the margins in your sanction letter.</p>
<div class="grid2"><div class="card"><strong>Stock</strong><div class="opts" style="margin:8px 0 0"><label>As on<input type="date" id="dpAsOf"></label><label>Raw materials (₹)<input type="number" id="dpRm" min="0"></label><label>Work in progress (₹)<input type="number" id="dpWip" min="0"></label><label>Finished goods (₹)<input type="number" id="dpFg" min="0"></label><label>Stores and spares (₹)<input type="number" id="dpStores" min="0"></label>
<label>Trade creditors for goods (₹)<input type="number" id="dpCred" min="0"></label><label class="check"><input type="checkbox" id="dpDeduct" checked> Deduct creditors</label><label>Margin on stock (%)<input type="number" id="dpSm" value="25" min="0" max="100"></label></div></div>
<div class="card"><strong>Book debts and limit</strong><div class="opts" style="margin:8px 0 0"><label>Eligible book debts (₹)<input type="number" id="dpDebt" min="0"></label><label>Age limit for debts (days)<input type="number" id="dpAge" value="90" min="1"></label><label>Margin on book debts (%)<input type="number" id="dpDm" value="40" min="0" max="100"></label>
<label>Sanctioned limit (₹)<input type="number" id="dpLimit" min="0"></label><label>Balance used in the account (₹)<input type="number" id="dpUsed" min="0"></label></div>
${drop('dropDp', 'fileDp', 'Or drop a receivables report', 'bills up to the age limit are added up')}<div id="dpDebtFile" class="filelist"></div></div></div>
<p class="small muted"><a href="#" id="dpSample">Try the sample</a></p><div id="dpOut"></div>${faqHtml(faq)}</article>`,
  });
}

export function practiceTool() {
  const faq = [
    ['Which due dates does it use?', 'The standard ones under the CGST Act and Rules: monthly GSTR-1 on the 11th and GSTR-3B on the 20th of the next month; for QRMP, GSTR-1 on the 13th after the quarter (IFF optional for the first two months), GSTR-3B on the 22nd or 24th depending on the state, and PMT-06 on the 25th for the first two months; for composition, CMP-08 on the 18th after the quarter and GSTR-4 on 30 April; GSTR-9 and 9C on 31 December. Extensions notified by CBIC override them.'],
    ['Can I add TDS, ROC or other tasks?', 'Yes. Add your recurring tasks with the day of the month they fall due, and tick "Other tasks" for the clients they apply to.'],
    ['Where is the data kept?', 'In this browser only. Download a backup now and then; restore it on another computer. Client lists import from Excel (name, GSTIN and return type columns).'],
    ['Is it free?', 'Free for up to 5 clients. Pro tracks every client and exports the month\'s sheet to Excel.'],
  ];
  return layout({
    title: 'GST Compliance Tracker for CA Practices: Due Dates by Client', path: '/tools/compliance-tracker', scripts: ['/compliance-app.js?v=1'], jsonld: faqLd(faq), wide: true,
    description: 'Track GSTR-1, GSTR-3B, QRMP, CMP-08, GSTR-4 and GSTR-9 due dates for every client in one monthly board, mark them filed and see what is overdue. For CA and tax practices. Stored in your browser.',
    body: `<div class="prose" ${W}>${crumb('Compliance tracker')}<h1>Compliance tracker for your clients</h1><p class="lead">Add your clients once and see every return due this month, client by client, with what is filed and what is overdue.</p></div>
<div class="grid2" ${W}>
  <div class="card"><strong>Add a client</strong> <span class="small muted" id="ccCount"></span><div class="opts" style="margin:8px 0 0"><label>Name<input id="ccName"></label><label>GSTIN<input id="ccGstin" spellcheck="false" maxlength="15"></label><label>GST returns<select id="ccType"></select></label></div>
  <p style="margin:8px 0 0"><button class="btn btn-sm" id="ccAdd">Add client</button> <a href="#" id="ccSample" class="small">or add demo clients</a></p></div>
  <div>${drop('dropCc', 'fileCc', 'Import clients from Excel', 'columns: name, GSTIN, return type (monthly, QRMP, composition)')}<div id="ccImportFile" class="filelist"></div></div></div>
<div ${W}><details class="card" style="margin-top:12px"><summary><strong>Clients</strong></summary><div id="ccClients" style="margin-top:8px"></div>
<label style="display:block;margin-top:10px">Your recurring tasks, for clients with "Other tasks" ticked (task = day of the month)<textarea id="ccCustom" rows="3" spellcheck="false" placeholder="TDS/TCS payment = 7&#10;Payroll and PF = 15"></textarea></label>
<p class="small" style="margin:8px 0 0"><button class="link" id="ccBackup">Download backup</button> · <label class="link" style="cursor:pointer">Restore backup<input type="file" id="ccRestore" accept=".json" hidden></label></p></details>
<div class="opts" style="margin-top:14px"><label>Month<input type="month" id="ccMonth"></label></div><div id="ccBoard"></div>
<article class="prose">${faqHtml(faq)}</article></div>`,
  });
}
