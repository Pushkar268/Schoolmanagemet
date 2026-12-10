# QA report: fees-and-payments (2026-12-10)

**Verdict:** Ready for review.

| Suite                                                   | Result   |
| ------------------------------------------------------- | -------- |
| `pnpm lint`, `pnpm typecheck`, `pnpm test`              | pass     |
| API unit (pricing, gateway, secrets)                    | 47 pass  |
| `test/fees.e2e-spec.ts`                                 | 26 pass  |
| Full integration incl. tenant isolation (33 new routes) | 205 pass |
| `pnpm build`                                            | pass     |

## Scenarios checked

- Structure with three terms, generation for a class, re-run does not duplicate invoices.
- Concession requested by accounts, refused when the same person approves, approved by principal; open invoices re-priced.
- Cash, cheque, UPI and DD at the counter; reference and bank rules; future dates refused; overpayment refused.
- Two simultaneous payments for the same balance: exactly one succeeds.
- Refund and cheque bounce reopen invoices newest allocation first; payments cannot be deleted.
- Late fines after grace, once per invoice.
- Parent sees only their children; pays with the test gateway; Razorpay order, Checkout callback and webhook with a fake Razorpay; duplicate webhook ignored; bad signature 400.
- Reports: dues by class and day book totals match the payments; CSV export.
- Manual browser run: accounts, front office, parent, principal, admin. No console errors.

## Not covered

- Real Razorpay Checkout in a browser (needs a school's test keys).
- Automated web tests.
