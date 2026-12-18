# 2Bmatch

GSTR-2B vs purchase register reconciliation for Indian businesses and CA practices, in the browser.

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
| `server.mjs` | HTTP server: pages, static files, API, webhooks, admin |
| `src/pages.mjs`, `src/content.mjs` | Server-rendered pages and SEO guides |
| `src/license.mjs` | Licence keys, provider validation, webhook verification |
| `src/db.mjs` | SQLite (`node:sqlite`): events, leads, licences, payments, contacts |
| `src/admin.mjs` | Operator dashboard metrics |
| `tools/make-sample.mjs` | Generates the fictitious sample GSTR-2B and purchase register |
| `docs/` | Decisions, operations runbook, ledger, growth plan |

The first product built on this platform, XERcheck (Primavera P6 checks), lives on branch `claude/xercheck`.
