# Handoff

## Current

From: DevOps + SRE -> reviewer, then daily-school-life team

- Fees and payments are ready for review (ADR-006). Deploy needs `PAYMENT_SECRETS_KEY`; see `decisions/devops/fees-and-payments.md`.
- Each school connects its own Razorpay account in Fees > Settings, with test keys first; the test gateway works without keys outside production.
- Open items: F1-F3 in `reviews/2026-12-10-fees-security-review.md`, tech debt in `decisions/sde/fees-and-payments.md`.
- Money is append-only: corrections are reversals, never deletes or edits.

## Previous

From: EM + Senior Engineer -> SDE (fees-and-payments)

- Plan in `decisions/engineering-manager/fees-and-payments.md`, approach in `decisions/senior-engineer/fees-and-payments.md`, ADR-006.
- Each school uses its own Razorpay account (test keys or the test gateway now).

## History

- QA + Security -> reviewer, then fees team (admissions-and-records).
- EM + Senior Engineer -> SDE (admissions-and-records): plan and ADR-004, ADR-005.

- QA + Security -> admissions team: skeleton ready; permissions `admissions.*` and `students.*` already exist.
- SDE (API) -> SDE (web, mobile): API complete; web uses the `/api` rewrite; mobile uses SecureStore.
