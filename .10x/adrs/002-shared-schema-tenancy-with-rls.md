# ADR-002: Shared schema with school_id, enforced by a Prisma extension and Row-Level Security

**Status:** Accepted
**Date:** 2026-12-10
**Feature:** foundation-skeleton
**Author:** 10x-Team (Architect + DBA + Security)

## Context

Design goal 1: one school can never see another school's data. Expected scale is hundreds of small and mid-size schools.

## Decision

- One PostgreSQL schema. Platform tables (`schools`, `users`, sign-in tables) have no `school_id`; every school-owned table has `school_id`, an index starting with it, and RLS enabled and forced.
- Layer 1: `createScopedClient()` (`apps/api/src/database/tenancy.ts`) adds `schoolId` to filters and creates for models in `TENANT_MODELS`, and wraps each query in a transaction that runs `set_config('app.school_id' | 'app.user_id' | 'app.platform_admin', ..., true)`.
- Layer 2: RLS policies compare `school_id` with `app_current_school_id()`. `memberships` also lets a person read their own rows across schools (school switcher). `app.platform_admin = 'on'` is used only for audited platform work and seeding.
- The API connects as `school_app` (NOSUPERUSER, NOBYPASSRLS, owns no tables). Migrations run as the owner. `school_app` cannot update or delete `audit_logs`.

## Alternatives Considered

| Alternative           | Pros                | Cons                           | Why Not                          |
| --------------------- | ------------------- | ------------------------------ | -------------------------------- |
| Schema per school     | Stronger isolation  | Migrations repeated per school | Too slow at hundreds of schools  |
| Database per school   | Strongest isolation | Highest cost                   | Keep for a future large customer |
| App-layer filter only | Simple              | One missed filter leaks data   | Fails design goal 1              |

## Consequences

### Positive

- A forgotten filter returns nothing instead of another school's data (tested with raw SQL).

### Negative

- Each scoped query runs in a short transaction (two statements). Interactive transactions must call `setTenantSettings()` themselves.

### Risks

- A new tenant table without a policy. Mitigation: checklist in `AGENTS.md`; follow-up to add a CI check that every table with `school_id` has RLS forced.

## Dependencies

- Every future module table follows this pattern.
