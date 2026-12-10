# fees-and-payments (Senior Engineer)

- Pricing: concession percent applies per line (floor to paise); fixed concession per invoice for its head, or spread over lines in order when for all heads; total concession on a line never exceeds the line.
- Allocation: chosen invoices or oldest due first; refuse any amount above the total balance (400), so there is no unallocated money.
- Paid update: one raw `UPDATE invoices SET paid_paise = paid_paise + x, status = CASE ... WHERE id = ... AND status <> 'cancelled' AND paid_paise + x <= total - concession + fine`; zero rows means someone else paid first, so roll back with 409.
- Reversal: newest allocations first; `paid_paise - x >= 0` guard; payment keeps `reversed_paise` and refuses reversals above what remains.
- settleOrder: `updateMany where status='created'` claims the order; then allocates like a counter payment, method `online`, gateway payment id unique.
- Webhook: verify signature on the raw bytes before parsing; store event id (unique) inside the same transaction as settlement.
