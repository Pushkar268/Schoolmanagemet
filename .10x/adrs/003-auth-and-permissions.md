# ADR-003: Better Auth in the API, roles per school as permission bundles

**Status:** Accepted
**Date:** 2026-12-10
**Feature:** foundation-skeleton
**Author:** 10x-Team (Architect + Security)

## Context

Parents and students in India expect mobile number + OTP; staff use email + password. One person can be a teacher at one school and a parent at another. We want no per-user auth vendor bill.

## Decision

- Better Auth 1.7, mounted at `/api/auth` inside the API with the Prisma adapter. Plugins: `phoneNumber` (OTP), `bearer` (mobile), `expo`. Email/password sign-up disabled; the phone plugin does not sign up on verification. Codes are sent only to numbers a school registered.
- `memberships (school_id, user_id, role)` holds roles per school. `@school/types` maps each role to named permissions (`fees.collect`, `marks.publish`, ...). Routes declare `@SchoolRoute('permission')`; `SchoolAccessGuard` resolves the school, loads the person's roles there, checks the permission and attaches a scoped DB client.
- Platform admin is a user flag checked by `PlatformAdminGuard`, not a school role.
- Web calls the API through a Next.js rewrite (`/api/*`), so cookies are first-party. Mobile stores the session token in SecureStore and sends `Authorization: Bearer`.

## Alternatives Considered

| Alternative                                 | Pros                   | Cons                                                | Why Not                          |
| ------------------------------------------- | ---------------------- | --------------------------------------------------- | -------------------------------- |
| Hosted auth (Clerk, Auth0)                  | Less code              | Per-user cost at parent scale, data outside India   | Cost and data residency          |
| @nestjs/authentication + own sessions       | First-party Nest       | We would write OTP, sessions, rate limits           | Better Auth already has them     |
| Better Auth organization plugin for tenancy | Built-in members/roles | Its roles live outside our RLS and permission model | Keep tenancy in our tables       |
| Hard-coded role checks                      | Simple                 | No custom roles later                               | Plan requires permission bundles |

## Consequences

### Positive

- Custom roles later need only a table, not code changes to routes.

### Negative

- Scope rules (own classes, own children) are declared (`ROLE_SCOPE`) but enforced per module as modules arrive.

### Risks

- Second factor for admin/principal/accounts not yet enforced. Tracked in security decisions.

## Dependencies

- SMS gateway (phase 3) for production OTP.
