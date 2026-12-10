# fees-and-payments (SDE)

## Built

- `packages/types/src/fees.ts`: enums, labels, `formatPaise`, `rupeesToPaise`, DTOs. Permission `fees.pay` granted to parents.
- `packages/validation/src/fees.ts`: every fee request body (paise integers, reference rules per method, gateway settings union).
- `apps/api/src/fees/`: pure pricing and allocation (`pricing.ts`), `FeesService` (generation, late fines, concessions with maker-checker and re-pricing, counter payments, reversals, cancel), `OnlinePaymentsService` (orders, Checkout callback, webhook, test gateway), five controllers, `gateway/` (Razorpay over fetch, test gateway, AES-256-GCM secret box).
- `SchoolRoute(permission, module, 'school')`: a route can require a school-wide role, so a parent's `fees.read` cannot open staff routes.
- Raw body for `/api/webhooks/*` so the Razorpay HMAC is checked over the exact bytes.
- Web: `/fees` (staff overview or parent "My fees"), student ledger, printable receipt, setup, structure, concessions, reports (dues + day book + CSV), gateway settings.
- Seed: fee heads, a Class 1 structure, one student with a guardian phone, test gateway on.

## Deviations from plan

- Payment dates in the future are refused (found while testing the day book).
- CSV export guards cells that start with `= + - @` against spreadsheet formula injection.
- Payment method label "Online payment" rather than "Online (Razorpay)", since the test gateway also records online payments.

## Tech debt

- No automated web tests; walkthrough was manual with Playwright scripts.
- Dues report loads open invoices into memory; fine for a school, revisit past ~50k open invoices.
- Invoice generation runs in one 60 s transaction.
- Online refunds are recorded only; the money is returned from the Razorpay dashboard.
- No reconciliation job against Razorpay settlements; no reminders, PDF or SMS receipts.
