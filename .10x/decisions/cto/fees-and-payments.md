# fees-and-payments (CTO)

- Build, not buy: fees are the module schools pay for; a hosted fee product would split data and logins.
- Gateway: Razorpay (Cashfree fallback via the `PaymentGateway` interface). Each school uses its own Razorpay account (Pushkar Singh, 2026-12-10), so the platform never holds school money.
- No live credentials in this phase: Razorpay test keys or the built-in test gateway.
- Deferred: settlement reconciliation job, PDF and SMS/WhatsApp receipts and reminders (phase 3 messaging), GST (needs a chartered accountant).
