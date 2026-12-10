# fees-and-payments (QA)

- Unit: pricing, allocation and reversal plans, financial-year and number formats, gateway signatures and secret box (API unit suite 47 passing); types and validation suites.
- Integration: `test/fees.e2e-spec.ts` (26 tests) covers setup, permissions, generation, maker-checker, partial and full payments, a concurrent double-collection race, refund and cheque bounce, no-delete, cancel, late fines, ledger, reports, audit rows, gateway secrets never returned, parent scope, webhook signature and idempotency, Checkout callback, test gateway.
- Tenant isolation: every one of 33 new routes returns 403 for another school; fee rows for school B in every new table stay invisible; a dedicated money test.
- Full integration suite: 205 passing. Manual browser walkthrough of accounts, front office, parent, principal and admin flows: no console errors.
- Gaps: no automated web tests; real Razorpay Checkout not exercised (fake HTTP only).
- Report: `reviews/2026-12-10-fees-qa-report.md`.
