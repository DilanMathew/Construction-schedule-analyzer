# XERcheck — Decision Log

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
