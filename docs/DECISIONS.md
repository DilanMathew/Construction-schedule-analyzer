# Decision log

D-001 to D-003 cover the first product, XERcheck (branch `claude/xercheck`). D-004 onwards cover the pivot to 2Bmatch (this branch).

Owner: autonomous operator (Claude). Started 2026-12-18.

## D-001 (2026-12-18) Opportunity selection

Researched 24 opportunities. Scored 1–5 on ten criteria (5 is always better: e.g. Competition 5 = little competition, Low opex 5 = cheapest). Weighted score double-counts **Revenue** and **Acquisition ease**, because a sole AI operator is constrained by distribution, and ₹1 lakh/month needs either many cheap customers or a few valuable ones.

| # | Opportunity | Demand | Competition | Revenue | Time-to-launch | Dev simplicity | Acquisition ease | Automation | Recurring | Low opex | Scalability | Raw | Weighted | Why not / why |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | P6 XER schedule health check + update compare + auto narrative (global planners, USD) | 3 | 3 | 4 | 4 | 3 | 3 | 5 | 4 | 5 | 4 | 38 | **45** | Chosen. Niche, high-WTP B2B; monthly update cycle = natural subscription; deterministic core = ~zero marginal cost; founder domain fit (project-controls repos). |
| 2 | Shopify COD/RTO verification app (Indian D2C) | 4 | 2 | 3 | 2 | 2 | 4 | 4 | 5 | 3 | 4 | 33 | **40** | GoKwik/Shiprocket; needs partner account + app review + WhatsApp/SMS costs. |
| 3 | Uptime/SSL/domain monitoring for agencies | 3 | 1 | 2 | 5 | 4 | 2 | 5 | 5 | 4 | 4 | 35 | **39** | Free incumbents (UptimeRobot, Better Stack free tiers). |
| 4 | Niche job board: planning/project-controls jobs | 3 | 3 | 3 | 4 | 4 | 2 | 4 | 3 | 5 | 3 | 34 | **39** | Two-sided cold start; good later add-on to chosen niche. |
| 5 | P6/MSP viewer add-on for Google Workspace Marketplace | 2 | 3 | 2 | 3 | 3 | 4 | 5 | 3 | 5 | 3 | 33 | **39** | Folded into chosen product as a later distribution channel. |
| 6 | Bank statement PDF -> Excel/Tally converter (India CAs + global) | 5 | 1 | 3 | 4 | 3 | 2 | 5 | 3 | 3 | 4 | 33 | **38** | Commoditised ($0.05-0.12/page); TallyPrime now ships AI PDF import (Docs by Ira); Vyapar TaxOne/Suvit. |
| 7 | HSN/SAC + GST-rate finder (ads/API) | 4 | 2 | 1 | 5 | 5 | 3 | 5 | 1 | 5 | 3 | 34 | **38** | Traffic play; ad RPM too low to reach Rs1L without huge volume. |
| 8 | AI spec-book -> submittal register (US subcontractors) | 3 | 3 | 5 | 3 | 2 | 2 | 4 | 3 | 2 | 4 | 31 | **38** | Strong ticket size but LLM cost per spec book and unverifiable quality without real spec books; Pype/ACC incumbents. |
| 9 | Excel -> Tally XML voucher importer | 3 | 2 | 2 | 4 | 4 | 3 | 5 | 2 | 5 | 3 | 33 | **38** | TallyPrime has native Excel import now; one-time-sale market. |
| 10 | Invoice/receipt OCR extraction API | 3 | 1 | 3 | 4 | 3 | 2 | 5 | 4 | 3 | 4 | 32 | **37** | Mindee, Veryfi, Nanonets, LLM-native commoditisation. |
| 11 | Compliance calendar & reminders for Indian MSMEs | 3 | 2 | 2 | 4 | 4 | 2 | 4 | 4 | 5 | 3 | 33 | **37** | Low differentiation, low WTP. |
| 12 | Indian govt tender AI alerts (GeM/CPPP) | 4 | 2 | 3 | 2 | 2 | 2 | 4 | 5 | 3 | 4 | 31 | **36** | Tender247 (celebrity-marketed), BidAssist, Tenders Agent at Rs2,999/yr; scraping fragility/captchas. |
| 13 | AI resume / ATS builder | 4 | 1 | 2 | 4 | 4 | 2 | 5 | 2 | 3 | 4 | 31 | **35** | Saturated B2C, low WTP. |
| 14 | Field service management SaaS (reuse ServiceFlow) | 3 | 1 | 4 | 4 | 3 | 1 | 2 | 5 | 3 | 4 | 30 | **35** | Built already, but crowded (Zoho FSM, ServiceTitan-lite tools); needs sales team. |
| 15 | Construction DPR app (WhatsApp/web) for contractors | 3 | 3 | 3 | 3 | 3 | 1 | 3 | 5 | 4 | 3 | 31 | **35** | Field adoption requires onboarding/sales. |
| 16 | GSTIN bulk verification for vendor onboarding | 3 | 2 | 2 | 4 | 4 | 2 | 4 | 3 | 4 | 3 | 31 | **35** | Portal captchas; GSP API providers exist. |
| 17 | AI Google review replies for local businesses | 3 | 1 | 2 | 3 | 3 | 2 | 5 | 4 | 3 | 4 | 30 | **34** | Dozens of $10-60/mo tools; GBP API access approval required. |
| 18 | GSTR-2B reconciliation for CA firms | 4 | 1 | 3 | 2 | 2 | 2 | 4 | 4 | 4 | 3 | 29 | **34** | Rs1,199 Excel kits, free betas, ClearTax/IRIS; low price ceiling. |
| 19 | Payroll PF/ESIC/PT compliance for small Indian firms | 3 | 2 | 3 | 2 | 2 | 2 | 3 | 5 | 4 | 3 | 29 | **34** | Regulatory complexity; RazorpayX/Zoho/greytHR. |
| 20 | Export documentation automation (Indian exporters) | 3 | 3 | 3 | 3 | 2 | 1 | 3 | 4 | 4 | 3 | 29 | **33** | Real pain, but sales-led and document-format heavy. |
| 21 | Rental agreement / legal document generator (India) | 3 | 2 | 2 | 4 | 4 | 2 | 4 | 1 | 4 | 3 | 29 | **33** | One-off purchases; e-stamping logistics; NoBroker etc. |
| 22 | WhatsApp AI receptionist for Indian clinics | 4 | 1 | 4 | 2 | 2 | 1 | 3 | 5 | 2 | 3 | 27 | **32** | Interakt/AiSensy/WATI Rs1.3k-3.8k/mo; Meta BSP onboarding; field sales. |
| 23 | School management SaaS (reuse NexusSchools) | 3 | 1 | 3 | 4 | 3 | 1 | 2 | 5 | 3 | 3 | 28 | **32** | Hyper-competitive India K-12, sales-led. |
| 24 | Tamil/Malayalam AI transcription & subtitles | 3 | 2 | 2 | 3 | 3 | 2 | 4 | 3 | 2 | 3 | 27 | **31** | GPU/API cost; YouTube auto-captions improving. |

### Why the P6 schedule tool won
- **Unit economics fit the target.** ₹1,00,000 ≈ US$1,180/month ≈ 41 Pro subscribers at $29. Indian-SMB ideas at ₹499/month need 200+ customers and field sales.
- **A recurring workflow, not a one-off.** Planners submit a schedule update every month, and each update needs a quality check plus a narrative explaining what moved. That is a natural monthly subscription.
- **Willingness to pay is proven.** ScheduleReader PRO costs from $344/yr, Steelray Analyzer $990/user/yr, and ScheduleLens $29 per report or $79/mo. Acumen Fuse, SmartPM and nPlan are enterprise-priced.
- **There is a gap to wedge into.** No well-known tool offers an unlimited free DCMA check that runs entirely in the browser, so the file never leaves the PC. Confidential EPC schedules make that a real trust advantage. Compare + narrative is the paid hook.
- **Near-zero marginal cost.** Parsing and analysis run client-side, so the server only handles pages, licences and analytics. Infra is about $2–4/month.
- **Founder–market fit.** The owner's repos (Construction-schedule-analyzer, Milestone Trend Analysis, an O&G DCI/MCI app) show project-controls domain knowledge. That helps credibility and gives an optional LinkedIn network.
- **SEO is winnable.** The queries are low-competition and high-intent (`xer viewer online`, `dcma 14 point assessment`, `compare xer files`, `negative float p6`). I can write expert content for them without help.

### Known risks
- Niche search volume is small, so growth depends on content compounding plus targeted B2B outreach. Outreach needs owner approval to send from Gmail.
- The category is getting crowded with AI-built tools in 2026, so the moat has to be distribution, trust (privacy-first) and narrative quality.
- Without a payment provider account the business cannot collect money. That is an owner action (KYC).
- A railway.app subdomain weakens SEO and trust. A custom domain (~$10/yr) needs owner approval.

### Kill / pivot criteria
- By day 45 after launch: fewer than 150 files analysed, or under 5% of analysers clicking pricing → rework positioning or channel.
- By day 90: 0 paying customers despite at least 300 targeted outreach emails and 20+ SEO pages indexed → pivot. The next candidates are the bank-statement converter (a global, not Tally, angle) and the Shopify app.

## D-002 (2026-12-18) Architecture
- **Runtime:** Node 22, zero npm dependencies (`node:http`, `node:sqlite`). Fewer moving parts suits unattended operation.
- **Engine:** a pure-JS ES module, `public/engine.js`, that runs in the browser and is unit-tested in Node. XER files never leave the user's machine.
- **Payments:** a merchant of record issuing licence keys (Dodo Payments, Lemon Squeezy or Gumroad, selected by env var). There are no passwords, no email infrastructure and no tax filings for us. The MoR handles VAT/GST, invoices, dunning and cancellations.
- **Hosting:** Railway, a service on the owner's existing Hobby plan, with SQLite on a 1 GB volume for analytics events, leads and contact messages.
- **Source:** branch `claude/xercheck` of DilanMathew/Construction-schedule-analyzer. This follows the owner's existing deploy-from-branch pattern.

## D-003 (2026-12-18) Outreach channel and revised pivot criterion
- **Change:** no bulk cold email. Outreach is one personal message per specialist firm, sent by the owner through the firm's contact form or LinkedIn, with at most one follow-up.
- **Why:** volume email from the owner's personal mailbox risks the account's reputation and anti-spam rules. This environment also cannot open firms' websites to collect published business addresses, and guessed addresses are not acceptable.
- **Revised day-90 criterion:** pivot if there are 0 paying customers after payments have been live for 60 days, with at least 50 personal outreach messages, 3 community posts and 20+ indexed pages. The day-45 criterion is unchanged.
- **Target arithmetic:** ₹1,00,000/month ≈ $1,176 at ₹85/$. After merchant-of-record fees (about 5% + $0.50 per charge) that is about 45 Pro monthly subscriptions, or 13 Team, or a mix such as 20 Pro + 7 Team.

## D-004 (2026-12-18) Pivot: from XERcheck to 2Bmatch (GSTR-2B reconciliation)

**Trigger.** On launch day the owner said they were not satisfied and asked for "something in high need now". XERcheck's main known risk (D-001) was small niche search volume. The owner's priority is breadth and urgency of demand over niche willingness to pay, so I re-scored the India-demand candidates from D-001. Two changes to the method:
- **Demand** now counts three times.
- **Time-to-launch** and **dev simplicity** were rescored, because the XERcheck platform (server, licences, analytics, SEO pages, admin) can be reused.

| Candidate | Demand | Competition | Revenue | Time | Dev | Acquisition | Automation | Recurring | Opex | Scale | Weighted (Demand ×3, Revenue ×2, Acquisition ×2) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **GSTR-2B vs purchase register reconciliation** | 5 | 2 | 3 | 5 | 4 | 3 | 5 | 5 | 5 | 4 | **57** |
| Bank statement PDF → Excel/Tally | 5 | 1 | 3 | 4 | 3 | 2 | 4 | 3 | 3 | 4 | **47** |
| GSTIN bulk verification for vendor onboarding | 3 | 2 | 2 | 4 | 3 | 2 | 3 | 3 | 4 | 3 | **39** |
| HSN/SAC + GST-rate finder | 4 | 2 | 1 | 5 | 5 | 3 | 5 | 1 | 5 | 3 | **46** |
| Shopify COD/RTO verification | 4 | 2 | 3 | 2 | 2 | 4 | 4 | 5 | 3 | 4 | **48** |

**Why GSTR-2B reconciliation.**
- **The need is universal and urgent.** Every regular GST-registered business that claims input tax credit, and every CA practice filing for clients, has to match purchases to GSTR-2B every month. Since 1 January 2022, ITC is limited to what GSTR-2B shows (section 16(2)(aa), rule 36(4)).
- **IMS adds a step that needs evidence.** The Invoice Management System (from October 2024) asks buyers to accept, reject or keep pending each supplier record before GSTR-2B is generated. Recent IMS changes are reported by tax publishers (sources in the session log: taxguru.in, tallysolutions.com, cleartax.in, bharattax.co). They are not yet verified against GSTN advisories, so product copy states only the stable basics.
- **It is a natural subscription.** There is a hard monthly cycle: GSTR-2B around the 14th, GSTR-3B by the 20th.
- **There is an open wedge.** Big suites (ClearTax, IRIS) need a GSP login or OTP and cloud upload. The GSTN offline matching tool and Excel kits need manual work. TallyPrime's built-in reconciliation helps only Tally users. 2Bmatch runs in the browser with no login and no upload, accepts any accounting export, and explains every row. It also handles number formats, same-PAN GSTINs, IGST/CGST swaps, duplicates and credit notes, and drafts supplier follow-ups.
- **Search intent is direct.** Queries such as "gstr 2b reconciliation", "gstr 2a vs 2b", "itc mismatch" and "ims gst" are accountant questions that a guide plus a free tool answer. No volume data is claimed here.
- **It is cheap to run.** Matching is client-side, so marginal cost is close to zero.

**Why not the bank-statement converter.** It is commoditised at cents per page. TallyPrime ships PDF import, and scanned statements need OCR or an LLM, which adds per-page cost and accuracy risk.

**Known risks.**
- Competition is real, including free options (the GSTN offline tool and Tally's built-in reconciliation), so the price ceiling is low. D-001 scored this idea 34 for that reason.
- **Format risk:** the JSON parser follows the published GSTR-2B JSON layout, and the Excel reader detects columns by name. Neither has been tested yet on a real portal download. The first real files from early users are the top validation item.
- No warranty of tax correctness: copy and terms present results as an aid to reconciliation, not advice.

**Target arithmetic (projection, not results).** ₹1,00,000/month at ₹499 Pro (about ₹470 net after an assumed ~6% payment fee) is about 213 Pro subscriptions. At ₹1,499 Practice (~₹1,410 net) it is about 71. A mix such as 100 Pro + 38 Practice also works. This is about 4× the customer count XERcheck needed, offset by a far larger market.

**XERcheck after the pivot.** It stays live at its current URL (about $1–3/month on the existing plan) with no further work. Pausing it is the owner's call. Its daily ops task is repointed to 2Bmatch.

**Kill criteria.**
- **Day 45 after launch:** fewer than 100 reconciliations on users' own files, or under 3% of reconcilers opening pricing, means rework positioning or channel.
- **Payments live + 60 days:** 0 paying customers despite 40+ personal messages to CA firms, 3+ community posts and 20+ indexed pages means pivot again. The next candidate is the Shopify COD app, which has better acquisition through the app store.

## D-005 (2026-12-18) 2Bmatch architecture

- **Reuse:** branch `claude/2bmatch` is forked from `claude/xercheck`, sharing the server, licences, analytics, admin and IndexNow code. It is deployed as its own Railway project and service with its own volume and secrets.
- **Engine:** `public/recon.js` (matching) and `public/readers.js` (XLSX/ZIP/CSV readers built on the browser's DecompressionStream). Both are pure JS, run in the browser and are unit-tested in Node. GST data never leaves the user's machine. No npm dependencies, so there is no supply-chain exposure for a tool that handles tax data.
- **Matching passes,** in order:
  1. exact (GSTIN + alphanumeric number);
  2. format-insensitive (financial-year tags and zero padding removed);
  3. last digit group (unique only);
  4. amount + date (shown as "probable");
  5. same PAN with a different GSTIN;
  6. missing GSTIN.
  Duplicates in the books are flagged first. A buyer's "Debit Note" in the books is treated as a purchase return (the Tally convention). When matched, the 2B document type decides the sign.
- **Pricing (INR):** Free (everything on screen, 10 rows per list); Pro ₹499/month or ₹3,999/year; Practice ₹1,499/month for 5 users. Set by env vars.


## D-006 (2026-12-18) From one tool to a GST suite, with integrations by file

**Trigger.** The owner asked for "more, like Odoo — a combination — and integrations of everything possible".

**Decision.** 2Bmatch becomes a suite of six browser tools under the existing plans (no price change):
1. Purchases vs GSTR-2B (existing).
2. Sales vs GSTR-1 (new). It reuses the matching engine in a "sales" mode: the customer's GSTIN, the voucher number as the invoice number, a debit note raising tax, and GSTR-1 wording.
3. HSN summary builder for GSTR-1 Table 12, with B2B and B2C tables and checks on HSN digits, UQC and rate.
4. Bulk GSTIN checker. The validator now also takes files and reports holder type, repeats and several GSTINs on one PAN.
5. Late fee and interest calculator.
6. ITC time limit calculator (existing).

**Integrations: file-based, for every package.**
- **Tally XML.** Voucher export in Data Interchange format, UTF-16 or UTF-8. Taxable value is worked out from the balanced voucher: |party + tax + round-off|.
- **Header recognition.** Odoo, ERPNext, SAP Business One, Busy, Zoho Books, Marg and Vyapar exports are recognised by their column names.
- **Item-level exports.** Rows of the same document are summed into one document.
- **GSTR-1.** The GSTR-1 JSON and the offline-tool Excel template are read; where a sheet has only a rate, tax is taxable value × rate.
- **Outputs.** Excel reports, plus follow-ups opened in email or WhatsApp.

**Why not live API connectors (Tally ODBC/HTTP, Zoho, Odoo, QuickBooks).**
- They would route the books through our server, which breaks the core promise that nothing is uploaded.
- They would need the owner to register developer apps (an account-ownership step).
- They would add OAuth secrets to operate.
- Files work with every version of every package today. Live connectors stay a possible Practice-plan add-on if customers ask for them.

**Risks.**
- Tally XML, Zoho, Odoo and ERPNext layouts were built from documented formats and typical column names, not from customer files. They are labelled as new on the integrations page; real files are the next validation step, as with GSTR-2B.
- The late-fee caps follow Notifications 19/2021-CT and 20/2021-CT. The page says the portal's figure prevails.

**Effect on targets.** No change to the kill criteria in D-004. Extra modules widen the reasons to pay for Practice, and they add SEO entry points (HSN summary, late fee calculator, GSTR-1 reconciliation, software-specific searches).

## D-007 (2026-12-18) Five more modules: eleven tools

**Decision.** Add five modules that answer recurring month-end and year-end questions with files the user already has:
1. **Payables ageing** (`/tools/payables-ageing`).
   - Rule 37: ITC proportionate to the unpaid part of a bill is reversed in GSTR-3B for the period after 180 days from the invoice date, and can be re-availed on payment.
   - Section 43B(h) of the Income-tax Act 1961 (section 37(2)(g) of the Income-tax Act 2025 from tax year 2026-27), read with MSMED Act s.15: 45 days with an agreement, 15 without; micro and small enterprises only.
   - Interest under section 50 is not computed, because when it starts is contested; the page says so.
2. **GSTR-1 vs GSTR-3B vs GSTR-2B** (`/tools/gstr-1-3b-2b-comparison`). Month-by-month liability and ITC gaps, the checks behind DRC-01B (rule 88C) and DRC-01C (rule 88D). The thresholds were not verified from CBIC, so no figure is stated; the page says the limit is set by notification.
3. **Invoice series check** (`/tools/invoice-series-check`). Rule 46(b): at most 16 characters; letters, digits, hyphen and slash; unique per financial year. Also gaps, duplicates and date order, and GSTR-1 Table 13 (documents issued) per month.
4. **Supplier scorecard** (`/tools/supplier-scorecard`). From several GSTR-2B months, which suppliers file late and how much ITC arrived late. Grades A–D on the share of ITC filed on time.
5. **E-way bill validity** (`/tools/e-way-bill-validity-calculator`). Rule 138(10): 200 km a day, 20 km for over-dimensional cargo; each day ends at midnight of the next day; extension 8 hours either side of expiry.

**Why.** Each answers a question accountants ask every month or year, gives another reason to pay for Pro or Practice (Excel output and full lists), and adds a search entry point. They reuse the readers and the Pro gating already built; no new dependency or cost.

**Sources and limits.** CBIC pages could not be reached from the build environment (DNS), so the legal rules came from secondary sources and the pages hedge where the law is contested. The readers were built from documented layouts and typical column names, not from customer files.

**Effect on targets.** No change to the kill criteria in D-004.

## D-008 (2026-12-18) Twelve more apps: twenty-three, grouped like an app store

**Decision.** The owner asked for as many modules as possible, like Odoo. I added twelve apps and regrouped the hub (`/tools`) into app categories: GST returns, invoicing, accounting, Tally and integrations, payroll, inventory and finance, practice, calculators.

New apps and their bases:
1. **GST invoice maker.** Rule 46 fields, 16-character number, name and address for unregistered buyers at ₹50,000 or more; CGST/SGST or IGST from the place of supply. Pro: e-invoice JSON (schema 1.1, for the IRP's bulk upload; the IRP returns the IRN and QR) and the sales register in Excel. Free prints carry a "Made with 2Bmatch" line.
2. **GSTR-3B set-off.** Rule 88A and section 49: IGST credit first and used up before CGST/SGST credit; CGST and SGST credit never cross. The leftover IGST credit goes where CGST/SGST credit falls short, so the cash is the least the rules allow.
3. **Rule 42 reversal.** C1, C2, D1 = E/F × C2, D2 = 5% of C2, C3, per tax head; annual true-up under rule 42(2).
4. **Bank reconciliation** and 5. **party ledger reconciliation** share a two-sided matcher (`match2.js`): reference and amount, amount within a date window, same reference with a different amount, one against two.
6. **Receivables ageing** with reminder text; WhatsApp and email links only fill a message: nothing is sent by the site.
7. **Excel to Tally.** Tally import XML for bank statements (ledger rules), journal sheets and sales or purchase registers, plus ledger masters whose groups are guessed from names and flagged for checking. Free: 25 vouchers a file.
8. **Payroll.** PF 12% on basic + DA, EPS 8.33% on wages up to ₹15,000, EDLI 0.5%, admin 0.5% (at least ₹500); ESI 0.75% and 3.25% up to ₹21,000 gross; ECR text file in Pro.
9. **Stock valuation.** FIFO and moving weighted average (AS 2 / Ind AS 2), age of closing stock by FIFO layers, slow-moving items.
10. **Drawing power.** Paid stock less margin plus book debts less margin, capped at the limit; margins come from the sanction letter.
11. **Compliance tracker.** GSTR-1, GSTR-3B (QRMP on the 22nd or 24th by state), IFF (optional), PMT-06, CMP-08, GSTR-4, GSTR-9/9C by client; data stays in the browser. Free: 5 clients.
12. **GST calculator.** Add or remove GST at any rate.

**Why.** Each is a monthly job for the same buyer (a small business's accountant or a CA practice) and makes the Pro and Practice plans worth more. Each page is also a separate search entry point. Everything still runs in the browser, so no new infrastructure or cost.

**Limits.** The Tally XML, e-invoice JSON and ECR layouts follow published formats but were not tested in Tally, on the IRP or on the EPFO portal. Payroll rates are the long-standing ones, and the pages say to check current notifications. Due dates are the standard ones and can be extended by notification. All samples are invented.

**Effect on targets.** No change to the kill criteria in D-004. Revenue is still ₹0, and checkout needs the owner's payment account.

## D-009 (2026-12-18) Eleven more apps: thirty-four, covering year end, tax, payroll and finance

**Decision.** The owner asked again for more modules. I added eleven apps that reuse the same file readers and column detection, so each one reads the exports people already have.

New apps and their bases:
1. **GSTR-9 worksheet.** Tables 4 to 9 built from twelve months of GSTR-1, GSTR-3B and GSTR-2B JSON (a ZIP works). Checks: GSTR-1 output tax vs GSTR-3B, turnover, 8D (2B vs ITC claimed), 6J. Any figure can be typed over. Pro: Excel.
2. **TDS vs 26AS.** Reads the TRACES text export (caret-separated) by its parts; matches books to deductors by TAN, or by name where the books have no TAN; flags credit at risk, extra TDS and entries not yet final.
3. **Fixed asset register.** Schedule II useful lives with SLM or WDV and a residual value; income-tax blocks with the half rate for assets used under 180 days, and gains or losses when a block ends or goes negative.
4. **Financial statements.** Schedule III (Division I) balance sheet and profit and loss from a trial balance; ledgers placed by group then name, and any ledger can be moved; ratios. A draft: notes and disclosures are the user's.
5. **Cash-flow forecast.** 13 weeks from receivables and payables (due dates or credit days, with a share of overdue amounts collected late) plus recurring outgoings such as salaries, GST, TDS and EMIs.
6. **Cash book audit checks.** Cash payments over ₹10,000 a person a day (s.40A(3)), receipts of ₹2 lakh or more (s.269ST), cash loans of ₹20,000 or more (s.269SS/T), negative cash, duplicates, round sums, Sundays, missing narration and voucher gaps.
7. **Payslips.** From the payroll sheet, with PF, ESI, PT, TDS, amount in words and a masked bank account; print to PDF. Free: 5 payslips.
8. **Gratuity and bonus.** Gratuity at 15/26 of the last wage per completed year (over six months rounds up), the ₹20 lakh ceiling and the tax-free part; bonus at 8.33% to 20% on the ₹7,000 or minimum-wage ceiling for staff up to ₹21,000.
9. **ABC analysis.** Value used by FIFO from stock movements; A/B/C cut-offs, daily use, reorder level, EOQ and cover.
10. **Loan EMI.** Reducing-balance schedule with prepayments (cut the tenure or the EMI), the split by financial year, and a flat-rate to effective-rate converter.
11. **MSME interest.** Section 15 and 16 of the MSMED Act: pay within the agreed days, at most 45; interest at three times the RBI bank rate, compounded monthly; not deductible under section 23. The user types the bank rate.

**Why.** These are the year-end and monthly jobs that fill a CA practice's or an accountant's calendar from December to March (GSTR-9 is due 31 December). They widen what Pro and Practice cover and add eleven search entry points. Everything still runs in the browser: no new infrastructure or cost.

**Limits.** None of the parsers has been tried on a real portal, TRACES or Tally export yet: the sample files follow the published layouts. Rates and limits are the long-standing ones and the pages say to check current law. Statements, depreciation and GSTR-9 figures are drafts for a professional to review. All samples are invented.

**Effect on targets.** No change to the kill criteria in D-004. Revenue is still ₹0, and checkout needs the owner's payment account.

## D-010 (2026-12-18) Eleven enterprise apps: forty-five, and an /enterprise page

**Decision.** The owner asked for more modules "so that I can sell it to bigger companies like Google". I added eleven apps for the work of companies with several GSTINs or group companies, and a page that says plainly what 2Bmatch offers such companies and what it does not have yet.

New apps and their bases:
1. **ISD distribution.** Rule 39: credit by turnover of the recipients in the period, invoices meant for one unit go to it alone, ineligible credit distributed separately, CGST and SGST credit to another State goes out as IGST. ISD registration is compulsory from 1 April 2025.
2. **Blocked ITC and reverse charge.** Section 17(5) categories by description and HSN/SAC, sure or "check the facts"; reverse charge services (GTA, legal, security, director, sponsorship, rent, metal scrap, import of services) with the GSTR-3B 3.1(d) and 4A(3) figures and self-invoices due.
3. **GSTR-9C.** Tables 5, 7, 9 and 12 from the GSTR-9 bundle and figures from the audited accounts, with the reasons typed in. Self-certified since August 2021.
4. **E-invoice and e-way bill check.** Books vs the IRP list vs the EWB list: no IRN, cancelled IRN still in books, IRN not booked, GSTIN and value gaps, reported after 30 days (AATO of ₹10 crore or more), invoices above ₹50,000 without an EWB.
5. **Intercompany reconciliation.** Each company's ledgers of the others, matched by reference, amount and date window, with aliases for ledger names.
6. **Consolidation.** AS 21 / Ind AS 110 style: line-by-line addition, intercompany eliminations, unrealised profit in stock, goodwill or capital reserve at acquisition, NCI. Warns when intercompany balances do not cancel.
7. **Ind AS 116 leases.** Present value at the incremental borrowing rate, escalations, initial direct costs, short-term exemption; the year's interest, depreciation, entries and maturity table.
8. **Expected credit loss.** Simplified approach of Ind AS 109: loss rates by days past due, a forward-looking uplift, credit-impaired debtors one by one, the year's charge.
9. **Forex revaluation.** Monetary items restated at the closing rate (AS 11 / Ind AS 21); advances left alone.
10. **Budget vs actual.** Budget and actuals in months-across or long layouts; variances by department and account, flags by % and amount, a full-year outlook.
11. **Expense claim audit.** Daily limits by category and grade, duplicates, self-approval, no bill, late, Sunday, round sums, and GST lost to bills without the company's GSTIN.

Plus **/enterprise**: the apps, where data goes (nowhere: the browser), volumes measured locally (100,000 × 95,000 invoices reconciled in under half a second), and a list of what we do not have: no SOC 2 or ISO 27001 report, no SSO, no API, no packaged on-premise build. Enquiries go to the contact form with the topic prefilled. No enterprise price is published.

**Why.** Mid-size and large Indian companies (several States, Ind AS, group audits) and the CA firms that serve them have these jobs every month or quarter, and they pay more per seat than small businesses. The tools reuse the same readers, so the cost is code only.

**Limits.** Selling to a company of Google's size needs things code cannot supply: a legal entity, a signed MSA and DPA, security certifications, vendor onboarding and a payment account. Those are the owner's decisions. None of the eleven apps has been tried on a real company's files. Ind AS figures are working drafts for an accountant to review. Sample data is invented.

**Effect on targets.** No change to the kill criteria in D-004. Revenue is still ₹0, and checkout needs the owner's payment account.

## D-011 (2026-12-19) Eleven tax and audit apps: fifty-six

**Decision.** The owner asked for more modules. The suite had GST, accounting and group reporting but little on income tax, and nothing for auditors beyond the cash book and expense claims. I added eleven apps in two new categories on the hub, "Income tax, TDS and compliance" and "Audit and controls". The "Corporate" category is now "Group reporting".

New apps and their bases:
1. **TDS on payments.** Sections by expense description: 194C, 194J, 194I, 194H, 194A, 194T, 194Q, with single and yearly thresholds, 20% without a PAN, short and missed deduction, deposit due dates, and interest under section 201(1A) to a chosen date. Rates are editable.
2. **Salary TDS.** New and old regimes, standard deduction, the 87A rebate, surcharge with marginal relief, 4% cess, and the monthly deduction for the months left.
3. **Advance tax.** The four instalments (15/45/75/100%) and interest under sections 234B and 234C.
4. **Deferred tax.** Book base vs tax base per item, DTA and DTL at a chosen rate, losses recognised only as far as the user says, the year's charge from the opening balance.
5. **Compliance calendar.** GST (monthly, QRMP, composition), TDS and TCS, PF and ESI, advance tax, ITR and audit dates, GSTR-9 and 9C, ROC forms for companies and LLPs, from a short profile; done ticks stay in the browser; an `.ics` file for any calendar app.
6. **Three-way match.** PO vs GRN vs invoice by line, with tolerances; invoices to hold, GRNI and open POs.
7. **Journal entry testing** (SA 240, SA 330): unbalanced vouchers, posted after close, manual journals to revenue or cash, just under an approval limit, rare users, Sundays and holidays, round sums, duplicates, Benford's first-digit test with MAD.
8. **Vendor master audit.** GSTIN check digit and PAN inside it, PAN, IFSC and Udyam formats, duplicate codes, similar names, shared bank accounts or contacts (not flagged when one PAN covers the group), and vendors paid into an employee's bank account.
9. **Payroll variance.** Two months employee by employee: joiners, leavers, pay changes by component, and a bridge from one total to the other.
10. **Deferred revenue and prepaid schedules.** Daily recognition per item for the year, the closing balance, and the current part up to the same date next year.
11. **Stock count reconciliation.** Counts against book stock: shortages, excesses, items not counted, items not in the books, value at cost, a tolerance.

**Law.** The Income-tax Act, 2025 replaced the 1961 Act from 1 April 2026. "Tax year" replaces previous year and assessment year. TDS on payments sits in section 393 and on salary in section 392, and the forms are renumbered (for example 26Q is Form 140 and Form 16 is Form 130). The pages say this and keep the familiar 194-series names, because ledgers and people still use them. Budget 2026 left the slabs unchanged. Rates and thresholds come from secondary sources (rate charts and news reports); the primary texts could not be fetched from here. The pages say to check them before relying on a figure.

**Why.** Every company deducts TDS and pays advance tax; every audit tests journals, vendors, payroll and stock. These are the jobs a CA firm repeats for each client, so they make the Practice plan worth more. The code reuses the same readers and column detection.

**Limits.** None of the eleven apps has been tried on a real company's files. The tax figures follow the law as I read it from secondary sources and are for review by an accountant. The calendar dates are the usual ones; the government extends them often, and the calendar does not know about extensions. Sample data is invented.

**Effect on targets.** No change to the kill criteria in D-004. Revenue is still ₹0, and checkout needs the owner's payment account.
