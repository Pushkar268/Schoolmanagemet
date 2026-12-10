# Security review: fees-and-payments (2026-12-10)

**Verdict:** No blocking findings.

## Checked

- Tenant isolation: RLS on all 14 tables, scoped client only, 403 test on every new route.
- Authorization: permissions only; staff fee routes require a school-wide role; parents limited to their own children via `fees.pay`.
- Webhook and Checkout callback: HMAC-SHA256 over the raw body / `order_id|payment_id`, constant-time comparison, per-school secret, event-id idempotency, amount and order checked against our own order before settling.
- Secrets: Razorpay key secret and webhook secret encrypted with AES-256-GCM; never returned by the API; production requires `PAYMENT_SECRETS_KEY`.
- Integrity: integer paise, CHECK constraints, conditional paid update, DELETE revoked on money tables, audit on every money change, maker-checker on concessions.
- Output: CSV cells starting with `= + - @` are quoted to stop formula injection.

## Follow-ups (not blocking)

- F1 Rate-limit the webhook route (joins S3, shared rate-limit storage).
- F2 Verified guardian links instead of phone matching.
- F3 Documented rotation for `PAYMENT_SECRETS_KEY`.
