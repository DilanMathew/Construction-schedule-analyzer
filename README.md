# 2Bmatch

GST and accounting apps for Indian businesses and CA practices that run in the browser. There are fifty-six apps, grouped like an app store at `/tools`, and an `/enterprise` page for larger companies.

**GST returns**
- purchases vs GSTR-2B (below);
- sales vs GSTR-1 (`/sales`);
- an HSN summary builder for GSTR-1 Table 12 (`/tools/hsn-summary`);
- an invoice series check with GSTR-1 Table 13, documents issued (`/tools/invoice-series-check`);
- GSTR-1 vs GSTR-3B vs GSTR-2B, month by month (`/tools/gstr-1-3b-2b-comparison`);
- payables ageing: rule 37 (180 days) and the MSME 45-day limit (`/tools/payables-ageing`);
- a supplier filing scorecard from several GSTR-2B months (`/tools/supplier-scorecard`);
- a bulk GSTIN checker (`/tools/gstin-validator`);
- an e-way bill validity calculator (`/tools/e-way-bill-validity-calculator`);
- a late fee and interest calculator (`/tools/gst-late-fee-interest-calculator`);
- an ITC time limit calculator;
- a GSTR-3B set-off calculator under rule 88A (`/tools/gst-set-off-calculator`);
- a rule 42 ITC reversal calculator, monthly and annual (`/tools/rule-42-itc-reversal`);
- a GST calculator (`/tools/gst-calculator`).

**Invoicing, accounting, payroll, inventory and practice** (wave 3, D-008)
- a GST invoice maker: tax invoice, bill of supply, credit and debit notes, proforma, quotation, delivery challan; e-invoice JSON in Pro (`/tools/gst-invoice-generator`);
- bank reconciliation: bank book vs statement, with the BRS (`/tools/bank-reconciliation`);
- party ledger reconciliation and a balance confirmation letter (`/tools/ledger-reconciliation`);
- receivables ageing with WhatsApp and email reminders (`/tools/receivables-ageing`);
- Excel to Tally: bank statements, journal sheets and sales or purchase registers to Tally import XML, with ledger masters (`/tools/excel-to-tally`);
- payroll with PF, ESI, PT and the EPFO ECR file (`/tools/payroll-pf-esi-calculator`);
- stock valuation by FIFO and weighted average, with ageing (`/tools/stock-valuation`);
- a drawing power calculator for cash credit limits (`/tools/drawing-power-calculator`);
- a GST compliance tracker for CA practices (`/tools/compliance-tracker`).

**Year end, tax, payroll and finance** (wave 4, D-009)
- a GSTR-9 annual return worksheet: Tables 4 to 9 from twelve months of GSTR-1, GSTR-3B and GSTR-2B JSON, with output tax, turnover and ITC checks (`/tools/gstr-9-annual-return-worksheet`);
- TDS in the books vs Form 26AS, deductor by deductor, from the TRACES text file (`/tools/tds-26as-reconciliation`);
- a fixed asset register with Schedule II depreciation (SLM or WDV) and income-tax blocks (`/tools/fixed-asset-register-depreciation`);
- a Schedule III balance sheet and profit and loss from a trial balance, with ratios (`/tools/financial-statements-from-trial-balance`);
- a 13-week cash-flow forecast from receivables, payables and fixed outgoings (`/tools/cash-flow-forecast`);
- cash book audit checks: cash limits under s.40A(3), 269ST and 269SS/T, negative cash, duplicates, round sums, gaps (`/tools/cash-book-audit-checks`);
- payslips from a salary sheet (`/tools/payslip-generator`);
- gratuity and statutory bonus (`/tools/gratuity-bonus-calculator`);
- ABC analysis with reorder levels and EOQ (`/tools/abc-analysis-reorder-level`);
- a loan EMI calculator with prepayments and a flat-rate converter (`/tools/loan-emi-calculator`);
- MSME delayed payment interest under section 16 of the MSMED Act (`/tools/msme-interest-calculator`).

**GST and group reporting for larger companies** (wave 5, D-010)
- ISD credit distribution by turnover under rule 39, with the GSTR-6 tables (`/tools/isd-credit-distribution`);
- blocked ITC under section 17(5) and reverse charge services not yet paid (`/tools/blocked-itc-reverse-charge-check`);
- GSTR-9C reconciliation: Tables 5, 7, 9 and 12 from GSTR-9 JSON and the audited accounts (`/tools/gstr-9c-reconciliation`);
- e-invoice and e-way bill reconciliation against the sales register (`/tools/e-invoice-reconciliation`);
- intercompany reconciliation, pair by pair, across group companies (`/tools/intercompany-reconciliation`);
- consolidated statements from each company's trial balance: eliminations, unrealised profit, goodwill or capital reserve, NCI (`/tools/consolidated-financial-statements`);
- Ind AS 116 lease liability and right-of-use asset, with entries and maturity (`/tools/ind-as-116-lease-calculator`);
- an Ind AS 109 expected credit loss provision matrix (`/tools/expected-credit-loss-provision-matrix`);
- forex revaluation of monetary items at closing rates (`/tools/forex-revaluation`);
- budget vs actual by account and department, with a full-year outlook (`/tools/budget-vs-actual`);
- an expense claim audit against grade limits, with GST credit lost (`/tools/expense-claim-audit`).

**Income tax, TDS, audit and controls** (wave 6, D-011)
- TDS on payments: section, threshold and rate by payee from the expense ledger, PAN-missing at 20%, short or missed deduction, and deposit due dates and interest (`/tools/tds-on-payments-checker`);
- salary TDS under the new and old regimes, with surcharge, marginal relief and the monthly deduction for the rest of the year (`/tools/salary-tds-calculator`);
- advance tax instalments with interest under sections 234B and 234C (`/tools/advance-tax-calculator`);
- deferred tax under AS 22 / Ind AS 12 from book and tax bases, with the year's charge (`/tools/deferred-tax-calculator`);
- a compliance calendar for GST, TDS, income tax, ROC and labour law from a short profile, with an `.ics` file for any calendar app (`/tools/compliance-calendar`);
- three-way match of purchase orders, goods received notes and supplier invoices, with GRNI and open POs (`/tools/three-way-match`);
- journal entry testing: unbalanced vouchers, entries after the period closed, Sundays and holidays, round sums, amounts just under an approval limit, rare users, manual journals to revenue or cash, duplicates and Benford's first-digit test (`/tools/journal-entry-testing`);
- a vendor master audit: GSTIN, PAN, IFSC and Udyam checks, duplicate codes and names, shared bank accounts, and vendors paid into an employee's bank account (`/tools/vendor-master-audit`);
- payroll variance between two months, employee by employee, with joiners, leavers and a bridge (`/tools/payroll-variance`);
- deferred revenue and prepaid expense schedules by day, with the current and non-current split (`/tools/deferred-revenue-prepaid-schedule`);
- stock count reconciliation of physical counts against the books, with tolerances and value at cost (`/tools/stock-count-reconciliation`).

**Integrations are file-based** (`/integrations`):
- Tally Excel and Tally XML (`public/tally.js`, UTF-16 or UTF-8);
- exports from Busy, Zoho Books, Odoo, ERPNext, SAP Business One, Marg and Vyapar, recognised by column names;
- item-level exports, summed per document;
- GSTR-2B, GSTR-2A and GSTR-1 JSON, and the GSTR-1 Excel template.

Pure modules, tested in `tests/suite.test.mjs` and `tests/modules.test.mjs`:
- `public/recon.js`: engine, sales mode;
- `public/hsn.js`;
- `public/gstcheck.js`;
- `public/gstcalc.js`;
- `public/tally.js`;
- `public/payables.js`, `public/returns.js`, `public/docseries.js`, `public/scorecard.js`, `public/ewaybill.js`, with `public/cols.js` for column detection;
- wave 3, tested in `tests/apps.test.mjs`: `public/setoff.js`, `public/rule42.js`, `public/invoice.js`, `public/match2.js` (two-sided matching), `public/bankrec.js`, `public/receivables.js`, `public/tallyxml.js`, `public/payroll.js`, `public/stockval.js`, `public/drawingpower.js`, `public/compliance.js`;
- wave 4, tested in `tests/wave4.test.mjs`: `public/gstr9.js`, `public/tds26as.js`, `public/depreciation.js`, `public/finstat.js`, `public/cashflow.js`, `public/emi.js`, `public/auditchecks.js`, `public/payslip.js`, `public/gratuity.js`, `public/abc.js`, `public/msmeinterest.js`;
- wave 5, tested in `tests/wave5.test.mjs`: `public/isd.js`, `public/itccheck.js`, `public/gstr9c.js`, `public/einvrec.js`, `public/intercompany.js`, `public/consolidation.js`, `public/leases.js`, `public/ecl.js`, `public/forex.js`, `public/budget.js`, `public/expenses.js`.
- wave 6, tested in `tests/wave6.test.mjs`: `public/tdspay.js`, `public/salarytds.js`, `public/advtax.js`, `public/deferredtax.js`, `public/calendar.js`, `public/threeway.js`, `public/jet.js`, `public/vendormaster.js`, `public/payrollvar.js`, `public/deferrals.js`, `public/stockcount.js`.

Samples are generated by `tools/make-sample.mjs`, `tools/make-sample-sales.mjs`, `tools/make-sample-modules.mjs`, `tools/make-sample-apps.mjs`, `tools/make-sample-wave4.mjs`, `tools/make-sample-wave5.mjs` and `tools/make-sample-wave6.mjs`. Every name and number in them is invented.

## Purchases vs GSTR-2B

Drop the GSTR-2B download (JSON, Excel or ZIP, one or more months) and a purchase register exported from Tally, Busy, Zoho or any spreadsheet. You get:

- **Matching (free):** six passes:
  1. exact number;
  2. format-insensitive (`INV/26-27/0045` = `45`);
  3. last digits;
  4. amount and date;
  5. same PAN, different GSTIN;
  6. missing GSTIN.

  Duplicates, IGST vs CGST+SGST swaps, credit notes and "ITC not available" flags are detected too.
- **ITC summary (free):** ITC as per books and as per 2B, claimable ITC, ITC at risk, and ITC in 2B not booked.
- **Pro:** full lists, a supplier-wise view, a 7-sheet Excel report, and supplier follow-up messages (email, WhatsApp or copy).

Files are read and matched in the browser (`public/readers.js`, `public/recon.js`) and are never uploaded.

## Run locally

Node 22, no npm dependencies.

```bash
npm start            # http://localhost:3000
npm test             # engine, reader and sample regression tests
npm run samples      # regenerate the fictitious sample files in public/samples
```

## Layout

| Path | What |
| --- | --- |
| `public/recon.js` | Parsing (GSTR-2B/2A JSON, column detection), matching, summaries, follow-ups, export sheets |
| `public/readers.js` | Dependency-free .xlsx, .zip and .csv readers |
| `public/xlsx.js` | Dependency-free .xlsx writer |
| `public/app.js`, `public/pro.js` | Tool UI, licence gating, upgrade modal |
| `public/tools.js` | GSTIN validator and ITC time-limit calculator |
| `public/ui.js`, `public/*-app.js` | Shared UI helpers and the page scripts of the newer modules |
| `src/suite-pages.mjs`, `src/modules-pages.mjs` | Tools hub, integrations and module pages |
| `server.mjs` | HTTP server: pages, static files, API, webhooks, admin |
| `src/pages.mjs`, `src/content.mjs` | Server-rendered pages and SEO guides |
| `src/license.mjs` | Licence keys, provider validation, webhook verification |
| `src/db.mjs` | SQLite (`node:sqlite`): events, leads, licences, payments, contacts |
| `src/admin.mjs` | Operator dashboard metrics |
| `tools/make-sample.mjs` | Generates the fictitious sample GSTR-2B and purchase register |
| `docs/` | Decisions, operations runbook, ledger, growth plan |

The first product built on this platform, XERcheck (Primavera P6 checks), lives on branch `claude/xercheck`.
