# Operations runbook

## Hosting

- **Railway**, project `2bmatch`, service `2bmatch-web`, built from this repo's `claude/2bmatch` branch. It starts with `npm start` and needs Node 22 (`.nvmrc`, `engines`). XERcheck is a separate Railway project built from `claude/xercheck`.
- **Volume** mounted at `/data`, with `DATA_DIR=/data`. SQLite lives there (`app.db`, or `DB_FILE`).
- **Health check:** `GET /api/health` returns `{"ok":true,...}`.
- **Operator dashboard:** `/admin`. Browser login is Basic auth with any username and `ADMIN_TOKEN` as the password; `/api/admin/metrics` also accepts `Authorization: Bearer <ADMIN_TOKEN>`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_TOKEN` | for `/admin` | Admin dashboard password, set by the owner in the Railway Variables tab. Long random string. Never commit or paste it into chats. While unset, `/admin` is disabled. |
| `TOKEN_SECRET` | no | HMAC key for Pro tokens and the IndexNow key. If unset, one is generated on first start and kept in `DATA_DIR/.secrets.json` (mode 600). |
| `DATA_DIR` | yes on Railway | `/data` (the volume). |
| `PUBLIC_URL` | yes | Canonical origin, e.g. `https://2bmatch-web-production.up.railway.app` (no trailing slash). |
| `METRICS_SINCE` | no | ISO time; the dashboard ignores events before it (set at launch to drop our own test traffic). |
| `USD_INR` | no | FX rate for the ₹ revenue figure on the dashboard (default 85). |
| `OPERATOR_NAME` | no | Legal/trading name shown in the footer and terms. |
| `PRICE_CURRENCY` | no | `INR` (default) or `USD`. |
| `PRICE_PRO_MONTHLY`, `PRICE_PRO_ANNUAL`, `PRICE_TEAM_MONTHLY` | no | Displayed prices (defaults ₹499 / ₹3,999 / ₹1,499; Team is shown as "Practice"). |
| `LICENSE_PROVIDER` | for sales | `dodo`, `lemonsqueezy` or `gumroad`. |
| `CHECKOUT_PRO_MONTHLY`, `CHECKOUT_PRO_ANNUAL`, `CHECKOUT_TEAM_MONTHLY` | for sales | Hosted checkout URLs from the provider. While unset, "Buy" opens a form that records the lead and issues a 14-day manual key. |
| `DODO_ENV` | Dodo | `test` or `live` (default `live`). |
| `DODO_WEBHOOK_SECRET` | Dodo | `whsec_...` from the Dodo webhook settings. |
| `LS_STORE_ID`, `LS_WEBHOOK_SECRET` | Lemon Squeezy | Store id (licence keys are checked against it) and webhook signing secret. |
| `GUMROAD_PRODUCT_IDS`, `GUMROAD_WEBHOOK_SECRET` | Gumroad | Comma-separated product ids; secret appended as `?secret=` on the ping URL. |

## Turning on payments (needs the owner: KYC and payout account)

The owner must do this step: a merchant of record requires identity verification and a bank account for payouts. Recommended: **Dodo Payments**. It onboards Indian sellers, handles tax as merchant of record and issues licence keys. Before committing, check in its dashboard that INR pricing and UPI are offered for Indian buyers. Lemon Squeezy or Gumroad work the same way here. Razorpay suits Indian buyers best but issues no licence keys; it would need a small integration (payment-link webhook → `createLicense`), so ask the operator to build it if you choose Razorpay.

1. Create the account and finish KYC.
2. Create three subscription products with licence keys enabled:
   - Pro monthly at ₹499.
   - Pro annual at ₹3,999.
   - Practice (Team) monthly at ₹1,499, with an activation limit of 5. Put "Team" or "Practice" in the product name so the plan is recognised.
3. Copy each product's hosted checkout link into `CHECKOUT_PRO_MONTHLY`, `CHECKOUT_PRO_ANNUAL` and `CHECKOUT_TEAM_MONTHLY`. Set `LICENSE_PROVIDER=dodo`.
4. Add a webhook to `https://<PUBLIC_URL>/api/webhooks/dodo` for payment and subscription events, and put its secret in `DODO_WEBHOOK_SECRET`.
5. Buy once in test mode (`DODO_ENV=test`), confirm the payment appears on `/admin`, then switch to live.

Revenue on the dashboard comes **only** from verified webhook events, with refunds stored as negative amounts. Trials and manual keys are never counted as revenue.

## Manual keys (invoice or bank-transfer customers)

`POST /api/admin/license` with a Bearer token and JSON `{"plan":"pro","email":"...","days":365,"note":"invoice #"}` returns a key. Record the payment in `docs/LEDGER.md`.

## Daily checks (automated)

Every 6 hours (and 1 minute after each start) the server logs one `ops_metrics` line with aggregate counts for 1, 7 and 30 days: visitors, reconciliations, trials, checkout clicks, payment events, collected revenue, and the number of unhandled contact messages. It never logs emails, messages or GST data. The daily ops run reads that line from the Railway logs.


A scheduled task fetches `/api/health` and `/api/admin/metrics` once a day and writes the figures to the owner's private HQ doc (the repo is public, so running figures stay out of it).

## Incident basics

- **Site down:** check Railway deployment logs, then redeploy the last good commit.
- **Database corrupted:** the volume holds only analytics, leads and licence records. It never holds GST data. Paid licences can be re-validated with the provider, so restart with an empty DB if needed. Do not delete the volume without a backup.
- **Leaked admin token:** rotate `ADMIN_TOKEN` and `TOKEN_SECRET` in Railway. Existing Pro tokens re-validate within 3 days.
