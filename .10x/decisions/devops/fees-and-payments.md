# fees-and-payments (DevOps)

- New env: `PAYMENT_SECRETS_KEY` (32 random bytes, base64; required in production, the API refuses to start without it), `RAZORPAY_API_URL` (optional, defaults to the live API).
- Migration is additive and runs with `prisma migrate deploy` before the new API starts. Rollback: deploy the previous API; the new tables are unused by it.
- Each school sets its Razorpay webhook to `https://<api-host>/api/webhooks/razorpay/<school-slug>` with events `payment.captured`, `order.paid`, `payment.failed`.
- The proxy or load balancer must pass the webhook body through unmodified (no JSON re-encoding).
