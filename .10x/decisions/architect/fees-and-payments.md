# fees-and-payments (Architect)

ADR-006. Module `apps/api/src/fees/` with:

- `pricing.ts` (pure): invoice lines from items and concessions; allocation plan; reversal plan.
- `fees-setup.controller.ts`: heads, structures, instalments, items, invoice generation, late fines.
- `fees.controller.ts`: invoices, student ledger, concessions, counter payments, reversals, receipts, reports.
- `fees.service.ts`: the transactional parts (generation, payment + allocation, reversal, concession re-pricing, settleOrder).
- `gateway/`: `PaymentGateway` interface, `RazorpayGateway` (fetch to api.razorpay.com, HMAC checks), `TestGateway`; `secrets.ts` AES-256-GCM.
- `my-fees.controller.ts`: parent view and online orders; `payment-settings.controller.ts`.
- `webhooks.controller.ts`: public `POST /api/webhooks/razorpay/:slug` with raw body.

Tables (all tenant, RLS): fee_heads, fee_structures, fee_instalments, fee_structure_items, fee_concessions, invoices, invoice_lines, payments, payment_allocations, payment_reversals, payment_orders, payment_order_invoices, gateway_events, payment_gateway_settings.

Failure modes: duplicate webhooks (event id unique + order claim), concurrent counter payments (conditional update), missing webhook (callback settles too), lost encryption key (re-enter keys).
