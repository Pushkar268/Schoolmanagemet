# fees-and-payments (Engineering Manager)

One pull request against `main`, in reviewable commits:

1. Spec, ADR-006, decisions (this commit).
2. Types, permission `fees.pay`, validation schemas, pricing functions with unit tests.
3. Prisma models + migration with RLS for 14 tables; `TENANT_MODELS`.
4. Setup API: heads, structures, instalments, items, invoice generation, late fines.
5. Collection API: ledger, concessions, counter payments, reversals, receipts, reports.
6. Gateway: interface, Razorpay and test drivers, encrypted settings, orders, webhook, parent routes.
7. Integration tests: flow, roles, maker-checker, concurrency, webhook, parent scope, cross-school 403, RLS.
8. Web screens; seed data; README; QA and security reviews.

Risks: raw-body webhook with `bodyParser: false`; Next.js version differences; Razorpay checkout script only in the browser.
