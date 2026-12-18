// Guides for search. Statements of law are kept to well-established rules and point readers to
// GSTN/CBIC for the current position; amounts and names in examples are illustrative.

const cta = (text = 'Reconcile your GSTR-2B with your purchase register') => `<div class="callout"><strong>Free tool:</strong> <a href="/app">${text}</a> in your browser. Drop the 2B JSON or Excel and your Tally, Busy or Zoho export, and see what matches, what is missing and how much ITC is at risk. Your data is never uploaded.</div>`;

export const GUIDES = [
  {
    slug: 'gstr-2a-vs-gstr-2b',
    title: 'GSTR-2A vs GSTR-2B: differences, and which one decides your ITC',
    description: 'GSTR-2A is dynamic and GSTR-2B is a fixed monthly statement. How they differ, why ITC follows GSTR-2B, and which one to reconcile your purchase register against.',
    body: `
<p class="lead">Both statements list the purchases your suppliers have reported against your GSTIN. The difference is timing: <strong>GSTR-2A keeps changing</strong> as suppliers file, while <strong>GSTR-2B is a fixed statement</strong> for each return period. For claiming input tax credit (ITC), GSTR-2B is the one that counts.</p>
<h2>Side-by-side</h2>
<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th></th><th>GSTR-2A</th><th>GSTR-2B</th></tr></thead><tbody>
<tr><td>Nature</td><td>Dynamic: updates whenever a supplier files or amends GSTR-1/IFF</td><td>Static: generated once for the period, so the numbers do not move under you</td></tr>
<tr><td>When available</td><td>Continuously</td><td>Monthly (quarterly for QRMP taxpayers), around the 14th of the following month</td></tr>
<tr><td>ITC advice</td><td>No availability flag</td><td>Shows whether ITC is available, with a reason when it is not</td></tr>
<tr><td>Basis for ITC in GSTR-3B</td><td>No</td><td>Yes: ITC is restricted to what is communicated in GSTR-2B</td></tr>
<tr><td>Best use</td><td>Tracking which suppliers have filed during the month</td><td>Month-end reconciliation and the ITC you claim in GSTR-3B</td></tr>
</tbody></table></div>
<h2>Why GSTR-2B decides your ITC</h2>
<p>Since 1 January 2022, section 16(2)(aa) of the CGST Act allows ITC on an invoice or debit note only when the supplier has furnished it and it is communicated to you in GSTR-2B. Rule 36(4) was amended at the same time, removing the old provisional credit margin. In practice: if a purchase is not in your GSTR-2B, you should not claim ITC on it yet. More on this in <a href="/guides/section-16-2-aa-rule-36-4">section 16(2)(aa) and rule 36(4)</a>.</p>
<h2>Since IMS, what you do also shapes GSTR-2B</h2>
<p>With the Invoice Management System (IMS), you can accept, reject or keep pending each supplier record before GSTR-2B is generated. Accepted and unactioned records flow into GSTR-2B; pending ones are held back. See <a href="/guides/ims-invoice-management-system">IMS explained</a>.</p>
<h2>Which one should you reconcile?</h2>
<ul><li><strong>Month-end:</strong> reconcile the purchase register against <strong>GSTR-2B</strong>. That gives the ITC you can claim and the suppliers to chase.</li>
<li><strong>During the month:</strong> use GSTR-2A or the IMS dashboard to see early whether key suppliers have filed.</li>
<li><strong>Year-end:</strong> load all twelve GSTR-2B files together, so invoices that suppliers reported late are matched in the month they appeared.</li></ul>
${cta()}
<p class="small muted">2Bmatch also reads GSTR-2A JSON files, which is useful for mid-month checks.</p>`,
  },
  {
    slug: 'ims-invoice-management-system',
    title: 'IMS under GST: what Accept, Reject and Pending mean for your ITC',
    description: 'The Invoice Management System lets you accept, reject or keep pending supplier invoices before GSTR-2B is generated. What each action does, and how to decide using a reconciliation.',
    body: `
<p class="lead">The Invoice Management System (IMS) on the GST portal shows the invoices, debit notes and credit notes your suppliers have reported, before your GSTR-2B is generated. For each record, you can <strong>Accept</strong>, <strong>Reject</strong> or keep it <strong>Pending</strong>.</p>
<h2>The three actions</h2>
<ul>
<li><strong>Accept:</strong> the record goes into GSTR-2B as eligible ITC for the period.</li>
<li><strong>Reject:</strong> the record goes into the rejected section of GSTR-2B and no ITC flows from it. Use it for documents that are not yours or are wrong.</li>
<li><strong>Pending:</strong> the record stays out of GSTR-2B for this period and remains in IMS for a later decision. Use it when goods or services have not been received yet, or you are waiting for the supplier to correct something.</li>
</ul>
<p>If you take no action by the time GSTR-2B is generated, records are <strong>treated as accepted</strong>. If you change actions after GSTR-2B is generated but before filing GSTR-3B, you can ask the portal to recompute GSTR-2B.</p>
<h2>How to decide each action</h2>
<p>You need your purchase register next to the supplier data. A reconciliation does exactly that:</p>
<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Reconciliation result</th><th>Typical IMS action</th></tr></thead><tbody>
<tr><td>Matched with your books</td><td>Accept</td></tr>
<tr><td>Value or tax type differs</td><td>Check with the supplier. Accept if their figure is right; otherwise keep pending until they correct it</td></tr>
<tr><td>In supplier data but not in your books</td><td>Book it if it is a genuine purchase (perhaps not yet entered), keep pending if not received, reject if it is not yours</td></tr>
<tr><td>In your books but not reported by the supplier</td><td>Nothing to act on in IMS: follow up with the supplier to report it</td></tr>
</tbody></table></div>
<p>Take extra care with credit notes. Accepting a supplier's credit note reduces your ITC, and rejecting one affects the supplier's liability, so check the commercial position first.</p>
<h2>Good practice</h2>
<ul><li>Reconcile before the 14th, so your actions are in place when GSTR-2B is generated.</li>
<li>Keep a note of the reason for every reject and pending action. Your auditor will ask.</li>
<li>Follow up with suppliers in writing about missing invoices. 2Bmatch drafts the messages for you.</li></ul>
<p class="small muted">IMS rules have changed several times since launch. Check the latest GSTN advisories on the GST portal before relying on a specific timeline.</p>
${cta('Reconcile before you act in IMS')}`,
  },
  {
    slug: 'itc-mismatch-reasons',
    title: 'ITC mismatch between books and GSTR-2B: 10 common reasons and how to fix each',
    description: 'Why the ITC in your purchase register does not match GSTR-2B: supplier not filed, wrong GSTIN, invoice number formats, tax head errors, period differences, duplicates and more, with the fix for each.',
    body: `
<p class="lead">A difference between the ITC in your books and the ITC in GSTR-2B almost always comes from one of the causes below. Finding which one applies to each invoice is the whole job of a reconciliation.</p>
<ol>
<li><strong>The supplier has not filed GSTR-1/IFF yet.</strong> The invoice will appear in a later GSTR-2B once they file. <em>Fix:</em> follow up with the supplier and claim ITC in the month it appears. See <a href="/guides/supplier-not-filed-gstr-1">supplier not filed GSTR-1</a>.</li>
<li><strong>Different period.</strong> You booked the invoice in November but the supplier reported it in their December GSTR-1. <em>Fix:</em> reconcile several months of GSTR-2B together so it matches.</li>
<li><strong>Invoice number written differently.</strong> "INV/26-27/0045" in 2B and "45" in Tally. <em>Fix:</em> match on the significant part of the number. 2Bmatch does this automatically and labels the row.</li>
<li><strong>Wrong GSTIN.</strong> The supplier has registrations in several states and billed from a different one, or your books carry an old GSTIN. The PAN (characters 3 to 12 of the GSTIN) is the same. <em>Fix:</em> correct the supplier master, or ask the supplier to amend.</li>
<li><strong>IGST instead of CGST+SGST (or the reverse).</strong> The total is right but the tax type is wrong, usually because of a place-of-supply error. <em>Fix:</em> the supplier must correct the invoice. Do not take credit under a different head.</li>
<li><strong>Value differences.</strong> Taxable value or tax differs because of discounts, freight, rounding or a typing error. <em>Fix:</em> agree the correct figure. Claim the lower amount until the supplier amends.</li>
<li><strong>Reported as B2C.</strong> The supplier reported the sale without your GSTIN, so it never reaches your GSTR-2B. <em>Fix:</em> ask them to amend to B2B with your GSTIN.</li>
<li><strong>Duplicate entries in books.</strong> The same supplier invoice booked twice inflates ITC. <em>Fix:</em> delete the duplicate before filing.</li>
<li><strong>Credit notes.</strong> The supplier's credit note reduces your ITC in 2B, but the purchase return or debit note was not booked (or the other way round). <em>Fix:</em> book the matching note.</li>
<li><strong>ITC not available per GSTR-2B.</strong> GSTR-2B can show ITC as unavailable, for example because of place-of-supply rules or the section 16(4) time limit. <em>Fix:</em> do not claim it; check the reason with your consultant.</li>
</ol>
<h2>Prioritise by money</h2>
<p>Start with the suppliers holding the most ITC at risk. A supplier-wise summary that sorts by ITC at risk tells you whom to call first.</p>
${cta('Find the reason for every mismatch automatically')}`,
  },
  {
    slug: 'download-gstr-2b-json-excel',
    title: 'How to download GSTR-2B in Excel and JSON from the GST portal',
    description: 'Step-by-step: where to find GSTR-2B on the GST portal, when to use the Excel or the JSON download, and what to do with large files.',
    body: `
<p class="lead">You need the document-level GSTR-2B, not only the summary PDF, to reconcile invoice by invoice.</p>
<h2>Steps</h2>
<ol>
<li>Log in to the GST portal.</li>
<li>Go to <strong>Services › Returns › Returns Dashboard</strong>, choose the financial year and the return period, and search.</li>
<li>In the GSTR-2B tile, choose <strong>View</strong> or <strong>Download</strong>.</li>
<li>Download the document details as <strong>Excel</strong> or as <strong>JSON</strong>. Repeat for each month you want to reconcile.</li>
</ol>
<p class="small muted">Menu names on the portal change from time to time, but GSTR-2B always sits with the returns for the period.</p>
<h2>Excel or JSON?</h2>
<ul><li><strong>JSON</strong> is the most reliable input for software. It is complete and structured, and 2Bmatch reads it directly.</li>
<li><strong>Excel</strong> is easier to look at. 2Bmatch reads the B2B, B2BA, B2B-CDNR and B2B-CDNRA sheets and finds the columns automatically.</li>
<li>If the portal gives you a ZIP file, you do not need to unzip it: drop the ZIP straight into 2Bmatch.</li></ul>
<h2>Reconciling a quarter or a year</h2>
<p>Download every month and drop them all in together. Invoices that suppliers reported late are then matched instead of showing as missing.</p>
${cta('Drop your GSTR-2B download and reconcile it')}`,
  },
  {
    slug: 'export-purchase-register-tally-busy-zoho',
    title: 'Export your purchase register from Tally, Busy or Zoho Books for GST reconciliation',
    description: 'Which columns a purchase register needs for GSTR-2B reconciliation (supplier GSTIN, supplier invoice number and date, taxable value, IGST, CGST, SGST) and how to export them from common accounting software.',
    body: `
<p class="lead">Any purchase register works if it has one row per purchase document and these columns. The column names do not matter: 2Bmatch recognises the usual names and lets you correct any it misses.</p>
<h2>Columns you need</h2>
<ul><li><strong>Supplier GSTIN</strong> (essential)</li><li><strong>Supplier's invoice number</strong> (essential: the supplier's number, not your voucher number)</li><li>Invoice date</li><li>Taxable value</li><li>IGST, CGST, SGST/UTGST and cess. Separate columns per rate (for example "Input CGST 9%" and "Input CGST 6%") are fine: they are added together.</li><li>Optional: supplier name, voucher type (so purchase returns are recognised) and invoice value</li></ul>
<h2>TallyPrime / Tally.ERP 9</h2>
<ol><li>Open <strong>Purchase Register</strong> for the period.</li>
<li>Switch to a columnar or detailed view that shows the party GSTIN/UIN, the supplier invoice number and date, and the tax ledgers.</li>
<li>Use <strong>Export</strong> (Alt+E) and choose Excel (.xlsx) or CSV.</li></ol>
<p>If supplier invoice numbers are not in the register, check that they are entered in the purchase vouchers ("Supplier Invoice No."). Reconciliation depends on them.</p>
<h2>Busy, Marg and others</h2>
<p>Use the GST purchase register or a purchase book report that shows GSTIN and supplier bill number, and export to Excel or CSV. Old <code>.xls</code> files need re-saving as <code>.xlsx</code> or CSV.</p>
<h2>Zoho Books, QuickBooks, ERPNext, SAP</h2>
<p>Export the bills (purchase invoices) report with vendor GSTIN, bill number, bill date, sub-total and tax breakdown.</p>
<h2>Tips</h2>
<ul><li>Export the same period as your GSTR-2B, or more: you can filter by month inside 2Bmatch.</li>
<li>Include debit notes or purchase returns. 2Bmatch matches them against the supplier's credit notes.</li>
<li>Remove nothing. Totals rows and repeated headers are skipped automatically.</li></ul>
${cta('Try it with your register')}`,
  },
  {
    slug: 'supplier-not-filed-gstr-1',
    title: 'Supplier has not filed GSTR-1? How to follow up and protect your ITC',
    description: 'What to do when a purchase is missing from GSTR-2B because the supplier has not filed or reported it: how to follow up, when you can claim ITC, and the time limit to watch.',
    body: `
<p class="lead">If a supplier has not reported your invoice in GSTR-1 or IFF, it is not in your GSTR-2B, and you cannot claim the ITC yet. The money is not lost. It is delayed, and it becomes lost only if the supplier never reports it before the time limit.</p>
<h2>What to do</h2>
<ol><li><strong>Confirm it is really missing.</strong> Check the next months' GSTR-2B (the supplier may have filed late), other GSTINs of the same supplier (same PAN), and whether it was reported as B2C.</li>
<li><strong>Write to the supplier</strong> with the invoice number, date, taxable value and GST, and ask them to report it in their next GSTR-1/IFF. A clear list per supplier gets results faster than a phone call. 2Bmatch drafts these messages for each supplier from your reconciliation.</li>
<li><strong>Do not claim the ITC</strong> in GSTR-3B until the invoice appears in GSTR-2B.</li>
<li><strong>Claim it in the month it appears</strong>, within the section 16(4) time limit (generally 30 November after the end of the financial year, or the annual return date if earlier). See <a href="/guides/section-16-4-itc-time-limit">ITC time limit</a>.</li>
<li><strong>Use the commercial lever.</strong> Many businesses hold the GST part of the payment until the invoice appears in GSTR-2B. Put this in your purchase terms.</li></ol>
<h2>Track repeat offenders</h2>
<p>A supplier-wise view of ITC at risk, month after month, shows which suppliers consistently file late. That is useful for vendor rating and payment terms.</p>
${cta('Find every supplier who has not reported your invoices')}`,
  },
  {
    slug: 'section-16-2-aa-rule-36-4',
    title: 'Section 16(2)(aa) and Rule 36(4): why your ITC must match GSTR-2B',
    description: 'From 1 January 2022, ITC is available only for invoices and debit notes communicated in GSTR-2B. What section 16(2)(aa) and the amended rule 36(4) mean in practice for monthly GSTR-3B.',
    body: `
<p class="lead">Two changes that took effect on <strong>1 January 2022</strong> made reconciliation with GSTR-2B a monthly necessity rather than a year-end exercise.</p>
<h2>Section 16(2)(aa) of the CGST Act</h2>
<p>This clause, inserted by the Finance Act 2021, adds a condition for ITC: the details of the invoice or debit note must have been furnished by the supplier in their outward supply statement (GSTR-1/IFF) and <strong>communicated to you</strong>, which in practice means it appears in your GSTR-2B.</p>
<h2>Rule 36(4) of the CGST Rules</h2>
<p>Before 2022, rule 36(4) allowed a provisional margin of ITC over what suppliers had reported (20%, then 10%, then 5%). From 1 January 2022 the rule was amended to remove the margin: ITC on supplies that suppliers must report is restricted to what appears in GSTR-2B.</p>
<h2>What this means each month</h2>
<ul><li>ITC in GSTR-3B should not exceed the eligible ITC in GSTR-2B (plus items outside GSTR-2B, such as imports via the bill of entry data in GSTR-2B and reverse-charge tax you paid yourself).</li>
<li>An invoice in your books that is not in GSTR-2B is deferred, not claimed.</li>
<li>Where your books and GSTR-2B disagree on value, claim the lower figure until the difference is resolved.</li>
<li>Department notices for excess ITC usually compare GSTR-3B with GSTR-2B. A monthly reconciliation on file is your best answer.</li></ul>
<p class="small muted">This is a summary, not legal advice. Check the current text of the Act and Rules and any later notifications with your tax adviser.</p>
${cta('Check how much of your ITC is supported by GSTR-2B')}`,
  },
  {
    slug: 'section-16-4-itc-time-limit',
    title: 'ITC time limit under Section 16(4): last date to claim input tax credit',
    description: 'The last date to claim ITC for an invoice under section 16(4): 30 November after the end of the financial year or the annual return date, whichever is earlier. With a quick calculator.',
    body: `
<p class="lead">For invoices and debit notes, ITC must be claimed by <strong>30 November following the end of the financial year</strong> to which the invoice relates, or by the date of filing the annual return for that year, <strong>whichever is earlier</strong>. This is the position after the Finance Act 2022. Before that, the limit was linked to the September return.</p>
<h2>Examples</h2>
<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>Invoice date</th><th>Financial year</th><th>Last date (if annual return not filed earlier)</th></tr></thead><tbody>
<tr><td>15 April 2025</td><td>2025-26</td><td>30 November 2026</td></tr>
<tr><td>28 March 2026</td><td>2025-26</td><td>30 November 2026</td></tr>
<tr><td>2 April 2026</td><td>2026-27</td><td>30 November 2027</td></tr>
</tbody></table></div>
<p>Use the <a href="/tools/itc-time-limit-calculator">ITC time limit calculator</a> for any invoice date.</p>
<h2>Why it matters for reconciliation</h2>
<p>Invoices "not in GSTR-2B" become a real loss if suppliers report them after the time limit. Before each September and October, list invoices of the previous financial year that are still missing from GSTR-2B and chase those suppliers first.</p>
<p class="small muted">Special relaxations apply to some earlier years (for example section 16(5) for FY 2017-18 to 2020-21). Confirm the position for your case with a tax adviser.</p>
${cta()}`,
  },
  {
    slug: 'gstr-2b-reconciliation-excel',
    title: 'How to reconcile GSTR-2B in Excel (and where the VLOOKUP method breaks)',
    description: 'The manual method for GSTR-2B vs purchase register reconciliation in Excel with a concatenated key and VLOOKUP/XLOOKUP, the problems it runs into, and a faster alternative.',
    body: `
<p class="lead">Many accountants reconcile GSTR-2B in Excel with a lookup on GSTIN plus invoice number. It works for small, tidy data. Here is the method, and the cases where it gives wrong answers.</p>
<h2>The manual method</h2>
<ol><li>Put the GSTR-2B B2B rows and the purchase register rows on two sheets with the same column order.</li>
<li>Create a key on both sheets: <code>=UPPER(SUBSTITUTE(A2," ",""))&amp;"|"&amp;UPPER(C2)</code> (GSTIN | invoice number).</li>
<li>Look up each books key in the 2B sheet with <code>XLOOKUP</code> (or <code>VLOOKUP</code>) to bring the 2B taxable value and taxes.</li>
<li>Compute the differences and flag rows beyond a tolerance, for example ₹1.</li>
<li>Look up the other way (2B → books) to find what is in 2B but not booked.</li></ol>
<h2>Where it breaks</h2>
<ul><li><strong>Invoice number formats:</strong> "INV/26-27/0045" vs "45" never match on a lookup, so both rows look missing.</li>
<li><strong>Duplicates:</strong> a lookup returns the first hit, so a double-booked invoice looks matched twice.</li>
<li><strong>Wrong GSTIN, same supplier:</strong> invisible unless you also match on PAN.</li>
<li><strong>Tax head swaps:</strong> IGST vs CGST+SGST needs separate comparisons per head.</li>
<li><strong>Credit notes and amendments</strong> live on other sheets (CDNR, B2BA, CDNRA).</li>
<li><strong>Several months:</strong> late-filed invoices need every month's 2B loaded together.</li>
<li><strong>Time:</strong> rebuilding this every month for every client is where the hours go.</li></ul>
<h2>The faster way</h2>
<p>2Bmatch does the multi-pass match for you: exact key, then number-format-insensitive, then amount and date, then same PAN. It flags duplicates and tax-head swaps, and exports the full result to Excel with a sheet for each status and a supplier-wise summary.</p>
${cta('Reconcile without building lookups')}`,
  },
];

export const PILLAR_FAQ = [
  ['What is GSTR-2B reconciliation?', 'Comparing the purchase invoices in your books with the invoices your suppliers reported, as shown in your GSTR-2B, to confirm the ITC you can claim and find invoices that are missing, different or duplicated.'],
  ['How often should I reconcile GSTR-2B?', 'Every month, before filing GSTR-3B, because ITC is restricted to what appears in GSTR-2B. Ideally also before the 14th, so you can act in IMS before GSTR-2B is generated.'],
  ['Is my GST data uploaded to 2Bmatch?', 'No. Files are read and matched by JavaScript in your browser. Only anonymous usage counts are sent to our server, such as "a reconciliation of 120 invoices was run".'],
  ['Which accounting software does it work with?', 'Any that can export a purchase register to Excel or CSV with supplier GSTIN and invoice number: TallyPrime, Tally.ERP 9, Busy, Marg, Zoho Books, QuickBooks, ERPNext, SAP or a hand-made Excel sheet.'],
  ['Can I reconcile a full year?', 'Yes. Drop all twelve GSTR-2B files and the full-year register together. Invoices reported late are matched to the month in which they appeared.'],
  ['Does it replace my CA or my judgement?', 'No. It does the matching and the arithmetic, and suggests the usual action for each case. The decision to claim, defer or reject ITC stays with you and your adviser.'],
];
