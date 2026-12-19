# Growth: 2Bmatch

Contacts and prospect lists stay out of this public repo. They are in the owner's private HQ doc.

## Channels, in order of expected return per hour

1. **Search.** Accountants search the exact problem: "gstr 2b reconciliation", "gstr 2a vs 2b", "itc mismatch", "ims gst", "gstin validator". Pages are server-rendered, in the sitemap, and pushed to IndexNow on each deploy. Google needs Search Console (owner step). One new guide a week.
2. **Monthly calendar pushes.** Demand peaks between the 11th and 20th (GSTR-2B around the 14th, GSTR-3B by the 20th). Community posts and messages go out on the 12th–14th.
3. **CA and accountant communities.** CAclubindia forum, LinkedIn (CA network), r/IndiaTax and r/CharteredAccountantsIndia, and WhatsApp/Telegram CA groups the owner already belongs to. The owner posts; each post says the tool is ours.
4. **CA firms directly.** One personal message per small or mid CA practice through its published contact route, offering a free Practice month for feedback. At most one follow-up. No bulk email, no bought lists.
5. **Product-led.** The free reconciliation and the sample lead to a 7-day Pro trial without a card. Supplier follow-up messages sent by users carry no branding (deliberately). Word of mouth comes from usefulness, not spam.
6. **Paid ads.** Not until checkout converts organically (≥ 5 paying customers). A budget needs the owner's approval.

## Content backlog (one guide a week; tick when live)

- [ ] GSTR-3B Table 4: filling ITC from GSTR-2B, line by line
- [ ] Credit notes in IMS: accept, reject or pending, and the effect on both parties
- [ ] Reverse charge and ITC: what GSTR-2B shows and what it does not
- [ ] Import ITC (IMPG/IMPGSEZ) in GSTR-2B
- [ ] GSTR-1A: how suppliers correct invoices in the same period
- [ ] Rule 37A: reversing ITC when a supplier has not paid tax
- [ ] GSTR-9 Table 8A vs books: annual ITC reconciliation
- [ ] QRMP suppliers and IFF: why invoices appear late in GSTR-2B
- [ ] Vendor GST compliance: holding the GST portion until 2B shows it
- [ ] TallyPrime GSTR-2B reconciliation vs a standalone tool

Each guide must be accurate, state law only where well established (pointing to GSTN/CBIC for current rules), end with the tool call-to-action, and pass `npm test` plus a link crawl before it is pushed.

## Experiments

| ID | Start | Hypothesis | Metric | Result |
| --- | --- | --- | --- | --- |
| G1 | launch | 3 community posts timed for the 12th–14th bring 200+ visitors in 14 days | Visitors by utm_source | Waiting for owner to post |
| G2 | launch | 15 personal messages to CA practices produce 3+ real-file feedback sessions | Replies, Practice keys issued | Waiting for owner |
| G3 | launch | 20 pages plus IndexNow produce first organic visits within 30 days | Visitors with search referrer | Running from deploy |
| G4 | after payments | The 7-day trial converts ≥ 5% to paid | trial → payment webhook | Blocked: payments not set up |
| G5 | launch | The free "ITC at risk" figure drives upgrades | upgrade_open after recon_run | Running |

## Suite entry points (added 2026-12-18, D-006)

New indexable pages, each a separate search intent:

| Page | Target searches |
|---|---|
| /sales | gstr 1 reconciliation with books, gstr 1 vs sales register |
| /tools/hsn-summary | hsn summary gstr 1, table 12 hsn, hsn wise summary excel |
| /tools/gstin-validator | bulk gstin verification, gstin validation excel, vendor gstin check |
| /tools/gst-late-fee-interest-calculator | gstr 3b late fee calculator, gst interest calculator |
| /integrations | tally gstr 2b reconciliation, zoho books gstr 2b, odoo gst reconciliation |
| /tools/payables-ageing (D-007) | rule 37 gst 180 days, itc reversal 180 days excel, msme 45 days payment 43b(h) |
| /tools/gstr-1-3b-2b-comparison (D-007) | gstr 1 vs 3b reconciliation, drc-01b, drc-01c, gstr 3b vs 2b |
| /tools/invoice-series-check (D-007) | gstr 1 table 13, documents issued gstr 1, invoice number 16 characters |
| /tools/supplier-scorecard (D-007) | supplier gst filing status, vendor gst compliance rating |
| /tools/e-way-bill-validity-calculator (D-007) | e way bill validity calculator, e way bill validity km |
| /tools/gst-invoice-generator (D-008) | gst invoice generator free, gst bill format, tax invoice format excel |
| /tools/bank-reconciliation (D-008) | bank reconciliation statement excel, brs tally, bank statement vs bank book |
| /tools/ledger-reconciliation (D-008) | vendor ledger reconciliation, party ledger reconciliation excel, balance confirmation letter |
| /tools/receivables-ageing (D-008) | debtors ageing excel, payment reminder whatsapp, receivables ageing report |
| /tools/excel-to-tally (D-008) | excel to tally import, bank statement to tally xml, import sales register into tally |
| /tools/gst-set-off-calculator (D-008) | gst set off calculator, rule 88a set off, gstr 3b utilisation |
| /tools/rule-42-itc-reversal (D-008) | rule 42 itc reversal calculator, common credit reversal, d1 d2 c3 |
| /tools/payroll-pf-esi-calculator (D-008) | pf esi calculator, salary calculator with pf esi, ecr file format |
| /tools/stock-valuation (D-008) | fifo stock valuation excel, inventory ageing report, weighted average stock |
| /tools/drawing-power-calculator (D-008) | drawing power calculation, cc limit drawing power, stock statement for bank |
| /tools/compliance-tracker (D-008) | gst due date tracker for ca, gst compliance calendar clients |
| /tools/gst-calculator (D-008) | gst calculator, gst inclusive calculator, reverse gst calculator |
| /tools/gstr-9-annual-return-worksheet (D-009) | gstr 9 table 4 to 9, gstr 9 excel utility, gstr 9 reconciliation with gstr 1 and 3b |
| /tools/tds-26as-reconciliation (D-009) | 26as reconciliation excel, tds mismatch 26as, form 26as vs books |
| /tools/fixed-asset-register-depreciation (D-009) | depreciation as per companies act excel, fixed asset register format, it depreciation block calculator |
| /tools/financial-statements-from-trial-balance (D-009) | schedule 3 balance sheet format excel, trial balance to balance sheet, profit and loss from tally trial balance |
| /tools/cash-flow-forecast (D-009) | 13 week cash flow forecast template, cash flow projection for small business |
| /tools/cash-book-audit-checks (D-009) | 40a(3) cash payment check, 269st cash receipt, tax audit cash book checks |
| /tools/payslip-generator (D-009) | payslip generator india, salary slip format excel, bulk payslip pdf |
| /tools/gratuity-bonus-calculator (D-009) | gratuity calculator, bonus calculation as per bonus act, gratuity tax exemption |
| /tools/abc-analysis-reorder-level (D-009) | abc analysis inventory excel, reorder level calculation, eoq calculator |
| /tools/loan-emi-calculator (D-009) | emi calculator with prepayment, home loan prepayment calculator, flat rate to reducing rate |
| /tools/msme-interest-calculator (D-009) | msme interest calculator section 16, 43b(h) interest, msme delayed payment interest |
| /tools/isd-credit-distribution (D-010) | isd distribution rule 39, gstr 6 distribution excel, input service distributor calculation |
| /tools/blocked-itc-reverse-charge-check (D-010) | blocked credit 17(5) list, rcm on gta legal rent, reverse charge checklist gstr 3b |
| /tools/gstr-9c-reconciliation (D-010) | gstr 9c table 5 7 9 12, gstr 9c reconciliation excel, books vs gstr 9 turnover |
| /tools/e-invoice-reconciliation (D-010) | e invoice reconciliation with books, irn missing report, e way bill vs invoice reconciliation |
| /tools/intercompany-reconciliation (D-010) | intercompany reconciliation excel, inter company balance mismatch, group company ledger reconciliation |
| /tools/consolidated-financial-statements (D-010) | consolidation excel template, consolidated balance sheet format india, minority interest goodwill calculation |
| /tools/ind-as-116-lease-calculator (D-010) | ind as 116 calculator excel, lease liability calculation, right of use asset depreciation |
| /tools/expected-credit-loss-provision-matrix (D-010) | ecl provision matrix excel, ind as 109 trade receivables, expected credit loss calculation |
| /tools/forex-revaluation (D-010) | forex revaluation entry, foreign currency debtors restatement, as 11 exchange difference |
| /tools/budget-vs-actual (D-010) | budget vs actual excel template, variance analysis by department, mis budget report |
| /tools/expense-claim-audit (D-010) | expense claim audit checklist, employee reimbursement policy check, duplicate expense claims |
| /enterprise (D-010) | gst software for large companies, multi gstin reconciliation, offline gst reconciliation for enterprises |
| /tools/tds-on-payments-checker (D-011) | tds rate chart 194c 194j, tds not deducted check excel, tds deposit due date interest |
| /tools/salary-tds-calculator (D-011) | salary tds calculation new regime, tds on salary monthly calculator, old vs new regime tax |
| /tools/advance-tax-calculator (D-011) | advance tax calculator, interest 234b 234c calculator, advance tax due dates |
| /tools/deferred-tax-calculator (D-011) | deferred tax calculation excel, dta dtl as 22, ind as 12 deferred tax |
| /tools/compliance-calendar (D-011) | compliance calendar 2026-27, gst tds roc due dates, statutory due date calendar ics |
| /tools/three-way-match (D-011) | three way match excel, po grn invoice matching, grni report |
| /tools/journal-entry-testing (D-011) | journal entry testing audit, benford law excel, je testing sa 240 |
| /tools/vendor-master-audit (D-011) | vendor master audit checklist, duplicate vendor check, vendor employee bank match |
| /tools/payroll-variance (D-011) | payroll variance report, month on month salary reconciliation, payroll audit checks |
| /tools/deferred-revenue-prepaid-schedule (D-011) | prepaid expense schedule excel, deferred revenue schedule, amc income recognition |
| /tools/stock-count-reconciliation (D-011) | physical stock verification report, stock count reconciliation excel, inventory shortage report |

Content backlog additions (one per Monday, after the existing list):
- [ ] GSTR-1 vs books: why customers lose ITC and how to find the gap
- [ ] HSN in GSTR-1 Table 12: digits by turnover, B2B/B2C tabs, UQC for services
- [ ] Tally purchase register to GSTR-2B: Excel vs XML export, step by step
- [ ] GST late fee and interest: worked examples for GSTR-3B and GSTR-1
- [ ] Rule 37 and section 43B(h) at year end: which unpaid bills cost ITC and which cost a deduction
- [ ] DRC-01B and DRC-01C: reading the gap between GSTR-1, GSTR-3B and GSTR-2B
- [ ] GSTR-9 for 2025-26 before 31 December: Tables 4 to 9 from your own returns
- [ ] Form 26AS vs books: the five reasons TDS credit goes missing
- [ ] ISD from 1 April 2025: distributing common credit by turnover under rule 39
- [ ] Section 17(5) and reverse charge: a monthly check before GSTR-3B
- [ ] GSTR-9C without a CA certificate: Tables 5, 7, 9 and 12 in practice
- [ ] TDS on payments under the Income-tax Act, 2025: what changed from 1 April 2026 and what did not
- [ ] A compliance calendar for 2026-27: GST, TDS, ROC and labour dates in one file
- [ ] Journal entry testing for small audits: Benford, weekends and round sums
