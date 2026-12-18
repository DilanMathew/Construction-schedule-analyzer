# XERcheck

A web tool for Primavera P6 schedulers. Drop an `.xer` export and get:

- **Health check (free):** the DCMA 14-point assessment plus extra checks (out-of-sequence progress, dangling starts and finishes, duplicate links, LOE logic, float distribution), with the activities behind every finding.
- **Update compare (Pro):** previous vs current update, covering finish slip, progress, added and deleted activities, logic, duration, constraint and calendar changes, retroactive actuals, float erosion and critical path movement.
- **Narrative draft (Pro):** a monthly update narrative written from the two files.
- **Exports (Pro):** Excel, Word and print/PDF.

Schedule files are parsed in the browser (`public/engine.js`) and are never uploaded.

## Run locally

Node 22, no npm dependencies.

```bash
npm start            # http://localhost:3000
npm test             # engine regression tests
npm run samples      # analyse every XER in public/samples
```

## Layout

| Path | What |
| --- | --- |
| `public/engine.js` | XER decoder and parser, calendars, DCMA 14, compare, narrative (runs in browser and Node) |
| `public/app.js`, `public/pro.js` | Tool UI, licence gating, upgrade modal |
| `public/xlsx.js` | Dependency-free .xlsx writer |
| `server.mjs` | HTTP server: pages, static files, API, webhooks, admin |
| `src/pages.mjs`, `src/content.mjs` | Server-rendered pages and SEO content |
| `src/license.mjs` | Licence keys, provider validation, webhook verification |
| `src/db.mjs` | SQLite (`node:sqlite`): events, leads, licences, payments, contacts |
| `src/admin.mjs` | Operator dashboard metrics |
| `tools/make-sample.mjs` | Generates the fictional sample XER files |
| `docs/` | Decisions, operations runbook, ledger, growth log |

See `docs/OPS.md` for deployment, environment variables and payment setup.
