# ADR-006: Fees as invoices and allocated payments; each school's own Razorpay account

**Status:** Accepted
**Date:** 2026-12-10
**Feature:** fees-and-payments
**Author:** 10x-Team (Architect + Staff Engineer + DBA + Security)

## Context

Schools bill per instalment, take money at the counter and online, give concessions, fine late payers, refund and see cheques bounce. Accounts staff need to know, at any moment, what each student owes. The platform must not hold school money (RBI payment-aggregator rules). Payments must be confirmed by the server, and an amount can never be counted twice, even when Razorpay sends the same webhook twice or two clerks collect at once.

## Decision

- **Invoices are the unit of what is owed.** One invoice per student per instalment, generated from the class's fee structure, with lines per fee head. Concessions and fines are stored on the lines and totals, so history does not change when a structure is edited later.
- **Payments are allocated to invoices** through `payment_allocations`. An invoice's `paid_paise` changes only in the same transaction as an allocation or reversal, with a single conditional `UPDATE ... WHERE paid_paise + x <= payable` so concurrent payments can never overpay.
- **Reversals** (refund, bounced cheque) are rows of their own that take money back off allocations; payments and allocations are never deleted.
- **Numbers** for invoices and receipts come from `school_counters` (ADR-004), per academic year and financial year.
- **Gateway behind an interface** (`PaymentGateway`: create order, fetch order, verify signatures) with a Razorpay driver and a test driver. Each school stores its own Razorpay keys, encrypted with AES-256-GCM; money settles straight to the school.
- **Settlement is server-side and idempotent.** An online order becomes a payment only via `settleOrder`, which claims the order row (`status created -> paid`) in a transaction. Both the signed webhook and the signed checkout callback (plus a server fetch of the order) call it; webhook event ids are stored so each is processed once.

## Alternatives Considered

| Alternative                                     | Pros                       | Cons                                                                   | Why Not                                           |
| ----------------------------------------------- | -------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------- |
| Running balance per student (no invoices)       | Simple                     | Cannot say which instalment is overdue, or show concessions per head   | Schools think and report in instalments           |
| Double-entry ledger tables                      | Full accounting            | Much more work, accountants already use Tally                          | Later export to Tally covers the need             |
| Razorpay Route linked accounts under our account| One set of keys            | We onboard and KYC every school, and sit closer to the money flow      | The person chose each school's own account        |
| Trust the browser's success redirect            | Fewer moving parts         | Anyone can fake a redirect                                             | Plan requires server confirmation                 |
| Store gateway secrets in plain text             | Simpler                    | A database leak exposes every school's Razorpay account                | Encryption is cheap                               |

## Consequences

### Positive

- Dues, receipts and reports come straight from invoices, allocations and reversals.
- Concurrent collection and duplicate webhooks are safe by construction.
- A second gateway (Cashfree) is a new driver, not a redesign.

### Negative

- Editing a structure after invoices exist does not change those invoices; accounts cancels and regenerates unpaid ones.
- Each school has to create its own Razorpay account and paste keys and a webhook secret.

### Risks

- Losing `PAYMENT_SECRETS_KEY` makes stored secrets unreadable: schools re-enter keys. It is kept in the secrets manager with the other keys.
- A webhook that never arrives leaves an order `created`; the checkout callback also settles it, and the reconciliation job (later) will catch the rest.

## Dependencies

- ADR-002 (RLS), ADR-003 (permissions), ADR-004 (students, enrolments, counters).
- Constrains the parent app (phase 3): it uses the same `my-fees` endpoints.
