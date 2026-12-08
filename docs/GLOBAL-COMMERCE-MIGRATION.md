# Novera global commerce migration

- USD is the canonical catalogue currency. Existing NGN source values remain in `price_ngn` for audit. USD values were derived from a dated provider snapshot (1 USD = NGN 1,367.460956, 8 Dec 2026 00:02 UTC); refresh from `/api/rates` before quoting or checkout.
- Product item dimensions and packed parcel dimensions/weight are separate structured fields. All 178 existing items remain marked `seller_required`; no dimensions or weights have been invented.
- Shipping values shown in checkout are illustrative country estimates only. The configured per-country table is incomplete by design and falls back to a clearly-labelled general international estimate. Production shipping requires verified packed measurements, dispatch origin and courier quotes.
- Checkout is gateway-ready UI only. No payment is processed, no real payment details are collected, and no order is placed.
