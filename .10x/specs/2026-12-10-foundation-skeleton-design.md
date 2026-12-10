# Foundation skeleton: design

**Date:** 2026-12-10
**Feature slug:** `foundation-skeleton`
**Approved by:** Pushkar Singh ("Approve as written" on the architecture plan, then "yes, you can go in sequence")
**Source of truth:** [School management SaaS: architecture plan](https://claude.ai/artifact/MFecYo8e4D95h8Lx8BzqNf)

Phase 0 brainstorming for the whole product happened in the architecture plan. This spec narrows it to step 2 of the agreed sequence: the skeleton that every later module builds on.

## In scope

1. pnpm + Turborepo monorepo: `apps/api` (NestJS), `apps/web` (Next.js), `apps/mobile` (Expo), `packages/types`, `packages/validation` (Zod), `packages/ui` (design tokens).
2. Multi-tenancy: shared PostgreSQL schema, `school_id` on every school-owned row, enforced twice (Prisma extension + Row-Level Security). The API connects as a role that cannot bypass RLS.
3. Sign-in: staff with email + password; parents and students with mobile number + one-time code. No self sign-up. Web uses cookies, mobile uses a bearer token in secure storage.
4. Roles per school (school admin, principal, front office, back office, teacher, student, parent) mapped to named permissions; platform admin as a separate flag.
5. School resolution from subdomain or `x-school-slug` header; school switcher for people with roles at several schools.
6. Audit log (append-only) used by every write in the skeleton.
7. Platform route to onboard a school with its first admin; school route to add members.
8. Web and mobile: sign-in, school picker, a role-aware home screen that lists what each role will get.
9. CI: lint, typecheck, unit tests, integration tests against PostgreSQL, builds.
10. README and local setup (Docker Compose for PostgreSQL and Redis).

## Out of scope (later steps)

- Feature modules (admissions is next), Excel import, school setup screens.
- SMS/WhatsApp gateway (codes are logged in development; production refuses to send until a gateway is configured).
- Second-factor OTP for admin, principal and accounts (listed in `SECOND_FACTOR_ROLES`, not enforced yet).
- Invite emails (temporary password is shown once instead).
- Staging environment and AWS deployment.
- Background jobs (Redis is in Docker Compose for later, unused by code).

## Success criteria

- A person from school A gets 403 on every school route for school B, by header or subdomain.
- With no school set, the API's database role reads zero tenant rows, even with raw SQL.
- Each role sees exactly its permission bundle.
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build` pass, and integration tests pass in CI.
