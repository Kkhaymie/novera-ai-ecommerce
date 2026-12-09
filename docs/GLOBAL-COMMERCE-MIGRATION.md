# Novera global commerce migration

## Currency and catalogue price policy
- USD is the canonical display/reference currency in the application model.
- The current source catalogue contains NGN list prices only. Until each seller approves an actual USD list price, the USD value is explicitly provisional: source NGN amount divided by the documented legacy snapshot rate (NGN 1,367.460956 per USD, dated 8 Dec 2026 00:02 UTC).
- `src/data/usdPricing.ts` is the controlled USD price-book. Only seller-approved values belong in `APPROVED_USD_PRICE_BOOK`; live FX updates never rewrite seller list prices.
- The original NGN source value remains in `price_ngn` for audit and reconciliation. Product price source is tracked as `legacy_ngn_snapshot` or `seller_approved`.
- Live USD-base rates are fetched through `/api/rates`; the UI refreshes on a 15-minute interval and when the tab becomes visible. The upstream provider may publish a new snapshot less frequently. Rate timestamps are validated; stale or unavailable rates are not presented as valid local currency, and checkout review is disabled when a fresh local rate is unavailable.
- Cart items are rehydrated from the current catalogue on load so old browser-stored product prices cannot override the current price book.

## Measurements and shipping
- Product item dimensions and packed parcel dimensions/weight are separate structured fields. All 178 existing items remain marked `seller_required`; no dimensions or weights have been invented.
- Shipping values shown in checkout are illustrative country estimates only. The configured per-country table is incomplete by design and falls back to a clearly-labelled general international estimate. Production shipping requires verified packed measurements, dispatch origin and courier quotes.

## Payment and release status
- Checkout is gateway-ready UI only. No payment is processed, no real payment details are collected, and no order is placed.
- Provisional USD conversions are not approved seller prices. Before real sales, obtain seller-approved USD price lists, shipping quotes, tax/duty rules and payment-provider eligibility/configuration.


## Security and support review status
- The chat API has a best-effort in-memory guard of 12 requests per minute per observed client IP. It is per serverless instance and must not be represented as a global abuse-control measure.
- Chat responses now send no-store cache headers. Operational logs record only upstream HTTP status, error class, timeout state, or missing configuration; customer message text, session contents, credentials and webhook URLs are not logged.
- A Vercel Firewall / edge rate-limit rule for `/api/chat` remains a production prerequisite. Firewall configuration could not be verified or changed through the available Vercel connection.
- Help Centre copy now distinguishes global country/currency selection from confirmed delivery availability. Payment, refund, return and cancellation information describes future live-order handling and clearly states that the demo does not accept payments or create orders.
- The preview branch has a branch-scoped `NOVERA_AI_WEBHOOK_URL` secret. The Production environment and existing n8n workflow remain unchanged.
