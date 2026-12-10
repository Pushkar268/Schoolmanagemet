# fees-and-payments (SRE)

- Watch: 400/401 rate on `/api/webhooks/razorpay/*` (signature failures mean a wrong webhook secret), 5xx on `/api/school/fees/*` and `/api/school/my-fees/*`.
- Watch: payment orders stuck in `created` for more than an hour after a parent reached Checkout; online payments with unallocated money (a parent paid after the invoice was settled at the counter).
- Runbook: a missed webhook is safe to replay from the Razorpay dashboard (event ids are idempotent). A paid order without a payment row: replay the webhook. Wrong secret: admin re-enters it in Fees > Settings.
- Capacity: invoice generation for a whole class runs in one transaction with a 60 s limit; split by section if a school exceeds ~5k students per structure.
