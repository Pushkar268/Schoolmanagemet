# Handoff

## Current

From: SDE + QA + Security -> reviewer (password-reset-and-avatar)

- ADR-012. Reset links are logged in development; production needs an email provider.
- CLI reset: `pnpm --filter api password:reset <email>`.

## Before that (session security)

From: SDE + QA + Security -> reviewer (session-security)

- ADR-011: one sign-in per person; 2-minute idle and 30-second lock sign-out on web and mobile; 30-minute server expiry. Numbers in `SESSION_POLICY`.
- Follow-up idea: make the idle time a school setting.

## Before that (support capabilities)

From: SDE + QA + Security -> reviewer (support-capabilities)

- ADR-010: per-person support ticks (edit, delete, users); one additive migration (`users.support_access`).
- User said they will take up the rest (forced password change etc.).

## Before that (profile and support team)

From: DevOps + SRE -> reviewer (profile-and-support-team)

- Ready for review (ADR-009). One additive migration (`users.is_support_staff`).
- Support staff: read-only `support` role in every active school; managed by the super admin in the console. Seeded `support1@school.dev`, `support2@school.dev`.
- Profile: web `/profile`, mobile Profile screen; password change via Better Auth.
- Reviews: `reviews/2026-12-21-profile-and-support-*`. Tech debt in `decisions/sde/profile-and-support-team.md`.

## Before that (super admin)

From: DevOps + SRE -> reviewer (super-admin-and-school-settings)

- Ready for review (ADR-008). One additive migration. First super admin: `pnpm --filter api super-admin:create`.
- Reviews: `reviews/2026-12-20-super-admin-and-settings-*`. Tech debt in `decisions/sde/super-admin-and-school-settings.md` (stored-only settings, no mobile settings screen).
- Behaviour change to call out: school admins and staff can no longer delete anything; only the super admin can.

## Before that (setup)

From: DevOps -> SRE, then whoever picks hosting

- Setup: `pnpm bootstrap` then `pnpm dev`; or the whole app in Docker with `pnpm stack:up`. See `decisions/devops/local-setup-and-images.md`.
- Images: `docker build --target api|web|migrate .` (web needs `--build-arg API_URL=<api address>`). The CI `docker` job proves they start and sign in.
- Next: choose hosting (provider, region, domain), then a staging deploy with managed PostgreSQL, S3 storage and `NODE_ENV=production`.

## Before that (academics delivery)

From: DevOps + SRE -> reviewer, then next feature team

- Academics is ready for review (ADR-007). One additive migration; no new settings.
- Reviews: `reviews/2026-12-14-academics-qa-report.md`, `-security-review.md`. Tech debt in `decisions/sde/academics.md`.
- Next: notices and messaging (absence SMS needs it), homework, substitutions.

## Before that

From: EM + Senior Engineer -> SDE (academics)

- Spec `specs/2026-12-14-academics-design.md`, ADR-007, plan in `decisions/engineering-manager/academics.md`, approach in `decisions/senior-engineer/academics.md`.
- Teacher reach = class teacher or teaching assignment (current year). Marks entry needs the exact subject assignment.

## Previous

From: DevOps + SRE -> reviewer, then daily-school-life team

- Fees and payments are ready for review (ADR-006). Deploy needs `PAYMENT_SECRETS_KEY`; see `decisions/devops/fees-and-payments.md`.
- Each school connects its own Razorpay account in Fees > Settings, with test keys first; the test gateway works without keys outside production.
- Open items: F1-F3 in `reviews/2026-12-10-fees-security-review.md`, tech debt in `decisions/sde/fees-and-payments.md`.
- Money is append-only: corrections are reversals, never deletes or edits.

## Older

From: EM + Senior Engineer -> SDE (fees-and-payments)

- Plan in `decisions/engineering-manager/fees-and-payments.md`, approach in `decisions/senior-engineer/fees-and-payments.md`, ADR-006.
- Each school uses its own Razorpay account (test keys or the test gateway now).

## History

- QA + Security -> reviewer, then fees team (admissions-and-records).
- EM + Senior Engineer -> SDE (admissions-and-records): plan and ADR-004, ADR-005.

- QA + Security -> admissions team: skeleton ready; permissions `admissions.*` and `students.*` already exist.
- SDE (API) -> SDE (web, mobile): API complete; web uses the `/api` rewrite; mobile uses SecureStore.
