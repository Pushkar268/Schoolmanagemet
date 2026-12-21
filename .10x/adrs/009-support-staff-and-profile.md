# ADR-009: Support staff as a platform flag with a read-only virtual role; password change through Better Auth

**Status:** Accepted
**Date:** 2026-12-21
**Feature:** profile-and-support-team
**Author:** 10x-Team (Architect + Staff Engineer + Security)

## Context

The operator needs support staff who can look inside any school to help users, without the super admin's power to change or delete. Everyone needs a profile page where they can change their password. ADR-008 already models the super admin as a user flag plus a virtual access role added by `SchoolAccessGuard`.

## Decision

- `users.is_support_staff boolean not null default false`, exposed to Better Auth as an additional field with `input: false` (nobody can set it through sign-in endpoints).
- Virtual access role `support` in `@school/types` with `ROLE_PERMISSIONS.support = every *.read permission` and scope `school`. `SchoolAccessGuard` adds it when the flag is set and the school is active. The tenant client stays bound to one school, without the RLS platform bypass.
- `PlatformRoute({ allowSupport: true })` opens a platform route to support staff; by default platform routes stay super-admin only. Only `GET /platform/schools` allows support.
- `GET|POST /platform/support-staff`, `DELETE /platform/support-staff/:userId` for the super admin. Changes are audited with no school id, and removal deletes the person's sessions.
- Password change uses Better Auth's `changePassword` (verifies the current password, rehashes, can revoke other sessions). The API adds only `PATCH /me` for the name and `hasPassword` on `GET /me`.

## Alternatives Considered

| Alternative                                               | Pros                              | Cons                                                         | Why Not                                                |
| --------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------ |
| `platform_role` enum column replacing `is_platform_admin` | One column for all operator roles | Migrates an existing column, touches every super admin check | Two flags are enough for two roles; revisit at a third |
| Support as a school role granted per school               | Fits memberships                  | A row per school, backfill for new schools                   | Support must reach every school, like the super admin  |
| Our own password endpoint                                 | Full control, easy to audit       | Re-implements hashing and session revocation                 | Better Auth already does it correctly                  |

## Consequences

### Positive

- Support reads exactly what a school-wide reader sees, through the same guards and scopes; any new `*.read` permission reaches them automatically.

### Negative

- Support staff can read every active school's data, including fee and marks records. That is the job; it is limited to reading and to one school per request.

### Risks

- A support account is a wide read credential. Mitigation: only the super admin (or seed) creates them, removal signs them out, S1 (second factor) in status.md now covers support staff too.
- Password changes are not in our audit log (Better Auth handles them). Acceptable: not money, marks, admissions or roles.

## Dependencies

- ADR-003 (auth and permissions), ADR-008 (super admin virtual role).
