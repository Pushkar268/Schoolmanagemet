# Fees and payments: design

**Date:** 2026-12-10
**Feature slug:** `fees-and-payments`
**Phase:** 2 of the build order in the architecture plan
**Approved scope:** Pushkar Singh approved moving to phase 2 ("sure"). Build fees end to end: fee heads and structures per class and year, concessions, invoices per student, payment recording (cash, cheque, online), receipts, dues and reports for accounts staff, with tenant-isolation tests. Online payments use Razorpay in test mode, and each school connects **its own Razorpay account** (chosen by Pushkar Singh on 2026-12-10).

## Who does what

| Step                                                                      | Who                                     | Permission                |
| ------------------------------------------------------------------------- | --------------------------------------- | ------------------------- |
| Fee heads, structures, instalments, late-fine rule; generate invoices     | Back office (accounts), school admin    | `fees.structure.manage`   |
| Cancel an unpaid invoice, apply late fines                                | Back office, school admin               | `fees.structure.manage`   |
| Request a concession for a student                                        | Front office, back office, school admin | `fees.collect`            |
| Approve or reject a concession (not one you requested yourself)           | Principal, back office, school admin    | `fees.concession.approve` |
| Record a counter payment (cash, cheque, DD, bank transfer, UPI at desk)   | Front office, back office, school admin | `fees.collect`            |
| Refund a payment, or mark a cheque as bounced                             | Back office, school admin               | `fees.refund`             |
| Read invoices, payments, receipts, dues and collection reports            | Front office, back office, principal    | `fees.read` (school)      |
| Connect the school's Razorpay account                                     | School admin                            | `school.settings.manage`  |
| See their children's fees and pay online                                  | Parent                                  | `fees.read` + `fees.pay`  |

## Model

- **Fee head:** a kind of charge (Tuition, Transport, Exam, Activity, Admission).
- **Fee structure:** one per class per academic year, with a late-fine rule (flat amount, grace days).
- **Instalment:** a named due date inside a structure (April, Term 1, Annual).
- **Structure item:** amount for one head in one instalment, optionally for **new admissions only** (students admitted on or after the year's start).
- **Invoice:** one per student per instalment, numbered `INV/2026-27/00001`. Lines copy the items, minus concessions. Status `issued`, `partially_paid`, `paid`, `cancelled`. Payable = total − concession + fine; balance = payable − paid.
- **Concession:** per student per year, for one head or all heads, a percentage or a fixed amount per instalment, with a category (sibling, staff ward, merit, need-based, other) and reason. Status `requested`, `approved`, `rejected`. On approval it re-prices that student's invoices that have nothing paid yet; invoices generated later include it.
- **Payment:** money received, numbered receipt `RCT/2026-27/000001` (financial year of the payment date), allocated across one or more invoices of one student (oldest due first unless chosen). Never more than the balance. Paying a later instalment early is how advance payments work.
- **Reversal:** a refund (part or whole) or a bounced cheque (whole). It takes money back off the newest allocations first and reopens those invoices.
- **Online order:** a Razorpay order for chosen invoices; settled only after the server has verified it (webhook signature, or checkout signature plus a server-to-server fetch of the order). Each webhook event is processed once.

## Online payments (ADR-006)

- Each school saves its Razorpay key id, key secret and webhook secret. Secrets are encrypted at rest (AES-256-GCM, key from `PAYMENT_SECRETS_KEY`) and never returned by the API.
- Webhook URL per school: `POST /api/webhooks/razorpay/<school-slug>`; signature is HMAC-SHA256 of the raw body with the school's webhook secret.
- Without keys, development uses a **test gateway** that completes payments on a button press; it is refused in production.

## Reports

- **Dues:** outstanding by class and section, and a per-student list with overdue amounts, filterable by class, section and "overdue only".
- **Collections:** payments in a date range, totals by method and by collector (the day book), reversals listed separately.
- **Summary:** collected today and this month, total outstanding, overdue students, concessions waiting.

## Web

Accounts and front office: Fees home (summary), Collect (find student → ledger → record payment, print receipt), Fee setup (heads, structures, instalments, items, generate invoices, apply fines), Concessions (pending approvals), Reports (dues, collections), Payment settings. Parent: "My children's fees" with online payment. Receipts are printable pages (the browser saves them as PDF).

## Defaults we chose

- Invoices for the whole year are generated at once per structure; re-running only adds missing ones (newly admitted students).
- Late fine is a flat amount per overdue instalment, added by the "apply late fines" action (auditable), not silently.
- Maker-checker: a concession cannot be approved by the person who requested it.
- A parent sees a child when the parent's sign-in mobile number matches one of the child's guardians.
- Amounts are integer paise everywhere; the web enters and shows rupees.

## Out of scope for this phase

PDF files and SMS/WhatsApp receipt links and reminders (need the messaging module, phase 3), daily Razorpay settlement reconciliation job (needs live settlements), refunds pushed to Razorpay (recorded here, issued from the Razorpay dashboard), GST on fee heads (pending a chartered accountant), mobile screens (phase 3), transport-route-based fees (phase 5).

## Testing

Unit tests for pricing (concessions, caps, rounding), allocation, reversals, numbering, signature checks and encryption. Integration tests for the full flow (structure → invoices → concession → counter payment → receipt → refund → dues), permissions per role, maker-checker, overpayment refusal, concurrent payments, online order + webhook (signed, duplicate, bad signature), parent scope, a cross-school 403 for every new route, and RLS on every new table.
