# foundation-skeleton (SRE)

- `GET /api/health` checks the database; returns 503 when it is down. Use it for load balancer health checks.
- No monitoring stack yet (none in the plan for this step). Proposed for staging: structured logs to CloudWatch, alarms on 5xx rate and health check failures, OTP send failures.
- Runbook seed: if sign-in codes stop in production, check the SMS gateway config (currently not connected: send-otp fails by design).
