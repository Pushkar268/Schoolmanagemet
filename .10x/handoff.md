# Handoff

## Current

From: EM + Senior Engineer -> SDE (fees-and-payments)

- Plan in `decisions/engineering-manager/fees-and-payments.md`, approach in `decisions/senior-engineer/fees-and-payments.md`, ADR-006.
- Each school uses its own Razorpay account (test keys or the test gateway now).

## Previous


From: QA + Security -> reviewer, then fees team

- Admissions and student records are ready for review. Fees (phase 2) can build on `students` and `enrolments` (ADR-004); invoices per enrolment.
- Use `ctx.transaction()` for multi-table writes and set `schoolId` yourself inside it.
- Open items: `decisions/security/admissions-and-records.md` (A1-A3), tech debt in `decisions/sde/admissions-and-records.md`.
- Every new `/api/school/*` route must be added to the cross-school table in `apps/api/test/tenant-isolation.e2e-spec.ts` (a test enforces it).

## History

- EM + Senior Engineer -> SDE (admissions-and-records): plan and ADR-004, ADR-005.

- QA + Security -> admissions team: skeleton ready; permissions `admissions.*` and `students.*` already exist.
- SDE (API) -> SDE (web, mobile): API complete; web uses the `/api` rewrite; mobile uses SecureStore.
