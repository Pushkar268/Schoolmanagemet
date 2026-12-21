# ADR-010: Per-person support capabilities as extra virtual roles

**Status:** Accepted
**Date:** 2026-12-21
**Feature:** support-capabilities
**Author:** 10x-Team (Architect + Security)

## Context

ADR-009 made the support team read-only. The user wants to set each support user's access (read, write, update, delete) and to let support users add users.

## Decision

- `users.support_access text[]` (check: subset of `edit`, `delete`, `users`). Empty means read only.
- Each capability is a virtual access role: `support` (always, every `*.read`), `support_edit` (every school permission except `users.manage` and deletes), `support_delete` (`records.delete`), `support_users` (`users.read`, `users.manage`). `SchoolAccessGuard` reads the flags fresh on each request and adds `supportRolesFor(capabilities)`, so a change applies on the next request and `permissionsForRoles` needs no change.
- `PATCH /platform/support-staff/:userId { capabilities }`, super admin only, audited `support_staff.access_changed` with before/after. `POST` takes optional `capabilities`.
- The console shows ticks per support user (save on change) and, for support with `users`, the per-school Users panel.

## Alternatives Considered

| Alternative                        | Pros           | Cons                                              | Why Not                                     |
| ---------------------------------- | -------------- | ------------------------------------------------- | ------------------------------------------- |
| Three levels (read / write / full) | One dropdown   | Cannot give "add users" without "edit everything" | The user asked for add users separately     |
| Per-area read/write grid           | Finest control | Many ticks per person; mirrors 30+ permissions    | Too much to set up; can be layered on later |
| Better Auth session field          | No extra query | Stale until the session refreshes                 | A removed capability must stop at once      |

## Consequences

- Positive: create and update are one tick because the permission model has one `*.manage` per area; delete and add users are separate.
- Negative: one extra small query per school request for support staff only.
- Risk: `users` lets support grant any school role, including school admin. Mitigation: only the super admin ticks it, audited; every membership created is audited with the support user as actor.

## Dependencies

ADR-008, ADR-009.
