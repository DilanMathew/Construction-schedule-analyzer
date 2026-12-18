# Operations runbook

## Hosting

- **Railway**, one service built from this repo (`claude/xercheck` branch). It starts with `npm start` and needs Node 22 (`.nvmrc`, `engines`).
- **Volume** mounted at `/data`, with `DATA_DIR=/data`. SQLite lives there (`xercheck.db`).
- **Health check:** `GET /api/health` returns `{"ok":true,...}`.
- **Operator dashboard:** `/admin`. Browser login is Basic auth with any username and `ADMIN_TOKEN` as the password; `/api/admin/metrics` also accepts `Authorization: Bearer <ADMIN_TOKEN>`.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_TOKEN` | yes | Admin dashboard password. Long random string. Never commit. |
| `TOKEN_SECRET` | yes | HMAC key for short-lived Pro tokens. Long random string. |
| `DATA_DIR` | yes on Railway | `/data` (the volume). |
| `PUBLIC_URL` | yes | Canonical origin, e.g. `https://xercheck.up.railway.app` (no trailing slash). |
| `METRICS_SINCE` | no | ISO time; the dashboard ignores events before it (set at launch to drop our own test traffic). |
| `USD_INR` | no | FX rate for the ₹ revenue figure on the dashboard (default 85). |
| `OPERATOR_NAME` | no | Legal/trading name shown in the footer and terms. |
| `PRICE_PRO_MONTHLY`, `PRICE_PRO_ANNUAL`, `PRICE_TEAM_MONTHLY` | no | Displayed prices in USD (defaults 29 / 249 / 99). |
| `LICENSE_PROVIDER` | for sales | `dodo`, `lemonsqueezy` or `gumroad`. |
| `CHECKOUT_PRO_MONTHLY`, `CHECKOUT_PRO_ANNUAL`, `CHECKOUT_TEAM_MONTHLY` | for sales | Hosted checkout URLs from the provider. While unset, "Buy" opens a form that records the lead and issues a 14-day manual key. |
| `DODO_ENV` | Dodo | `test` or `live` (default `live`). |
| `DODO_WEBHOOK_SECRET` | Dodo | `whsec_...` from the Dodo webhook settings. |
| `LS_STORE_ID`, `LS_WEBHOOK_SECRET` | Lemon Squeezy | Store id (licence keys are checked against it) and webhook signing secret. |
| `GUMROAD_PRODUCT_IDS`, `GUMROAD_WEBHOOK_SECRET` | Gumroad | Comma-separated product ids; secret appended as `?secret=` on the ping URL. |

## Turning on payments (needs the owner: KYC and payout account)

The owner must do this step: a merchant of record requires identity verification and a bank account for payouts. Recommended: **Dodo Payments**. It onboards Indian sellers, sells globally in USD, handles VAT/GST as merchant of record, and issues licence keys. Lemon Squeezy or Gumroad work the same way here.

1. Create the account and finish KYC.
2. Create three subscription products with licence keys enabled:
   - Pro monthly at $29.
   - Pro annual at $249.
   - Team monthly at $99, with an activation limit of 5.
3. Copy each product's hosted checkout link into `CHECKOUT_PRO_MONTHLY`, `CHECKOUT_PRO_ANNUAL` and `CHECKOUT_TEAM_MONTHLY`. Set `LICENSE_PROVIDER=dodo`.
4. Add a webhook to `https://<PUBLIC_URL>/api/webhooks/dodo` for payment and subscription events, and put its secret in `DODO_WEBHOOK_SECRET`.
5. Buy once in test mode (`DODO_ENV=test`), confirm the payment appears on `/admin`, then switch to live.

Revenue on the dashboard comes **only** from verified webhook events, with refunds stored as negative amounts. Trials and manual keys are never counted as revenue.

## Manual keys (invoice or bank-transfer customers)

`POST /api/admin/license` with a Bearer token and JSON `{"plan":"pro","email":"...","days":365,"note":"invoice #"}` returns a key. Record the payment in `docs/LEDGER.md`.

## Daily checks (automated)

A scheduled task fetches `/api/health` and `/api/admin/metrics` once a day and appends a line to `docs/OPS-LOG.md`.

## Incident basics

- **Site down:** check Railway deployment logs, then redeploy the last good commit.
- **Database corrupted:** the volume holds only analytics, leads and licence records. Paid licences can be re-validated with the provider, so restart with an empty DB if needed. Do not delete the volume without a backup.
- **Leaked admin token:** rotate `ADMIN_TOKEN` and `TOKEN_SECRET` in Railway. Existing Pro tokens re-validate within 3 days.
