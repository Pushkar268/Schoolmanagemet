# fees-and-payments (Security)

- Threats considered: cross-school money access, parent reading other children, forged webhooks and callbacks, replayed events, over-collection, deleting money rows, leaking gateway secrets, CSV formula injection, staff self-approving concessions.
- Controls: RLS + scoped client; `fees.pay` scoped to children whose guardian phone matches the parent's sign-in phone; staff routes require a school-wide role; HMAC-SHA256 with constant-time compare over the raw body for webhooks and Checkout callbacks; gateway event ids unique per school; conditional paid update; DELETE revoked; secrets AES-256-GCM encrypted with `PAYMENT_SECRETS_KEY`, only "set / not set" returned; maker-checker on concessions; audit on every money change; test gateway disabled in production.
- Open items: webhook has no rate limit (shared item S3); a guardian phone typo exposes a child to the wrong parent (needs verified guardian links later); key rotation for `PAYMENT_SECRETS_KEY` is manual.
- Review: `reviews/2026-12-10-fees-security-review.md`.
