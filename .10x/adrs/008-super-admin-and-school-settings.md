# ADR-008: Super admin as a virtual role, deletes reserved for it, settings as one row per school

**Status:** Accepted
**Date:** 2026-12-20
**Feature:** super-admin-and-school-settings
**Author:** 10x-Team (Architect + Staff Engineer + Security + DBA)

## Context

The developers need full access to every school, a way to create schools from the web, and per-school policy settings that the principal can edit. Deleting data must be reserved for the developers. ADR-003 already has a platform-admin flag on users, used only by `/platform` routes. School routes look only at memberships.

## Decision

- **Virtual role.** `super_admin` is an access role in `@school/types` (`AccessRole = SchoolRole | 'super_admin'`), never stored in `memberships`. `SchoolAccessGuard` adds it when `user.isPlatformAdmin`, so permission checks, scopes and `ctx.roles` work unchanged. A super admin may open a suspended school. The tenant client is created with the school id and **without** the RLS platform-admin bypass, so they get exactly one school's rows.
- **Deletes.** New permission `records.delete`, granted only to `super_admin`. `@Delete` routes require it instead of their old permission. `school_admin` is no longer "all permissions": it is every permission except `records.delete`.
- **Settings.** Table `school_settings` (school_id primary key, three `jsonb` columns `front_office`, `administration`, `academics`, `updated_at`, `updated_by`). Each column is validated by a zod schema in `@school/validation` on write and parsed with defaults on read, so a missing row or a missing key means "default". RLS and `TENANT_MODELS` as rule 1.
- **Enforcement.** A small `SchoolSettingsService.get(ctx)` is read where a rule applies (admissions open, admission prefix, working days). Every settings change is audited with before and after.
- **School deletion.** `DELETE /platform/schools/:id` needs the slug typed back and a super admin. It deletes the school row; every school table cascades. An audit row with `school_id` null records who deleted what.

## Alternatives Considered

| Alternative                                          | Pros                         | Cons                                                                  | Why Not                                      |
| ---------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------- | -------------------------------------------- |
| Store `super_admin` memberships in every school      | Fits the membership model    | A row per school to keep in step; new schools need backfill           | The flag already exists and is checked once  |
| Typed columns per setting                            | Database types every value   | A migration for every new setting                                     | Settings will grow often; zod gives the type |
| Key/value rows per setting                           | Very flexible                | Many rows, weak typing, awkward reads                                 | Three sections map naturally to three columns |
| Soft delete flags instead of `records.delete`        | Reversible                   | Every query must filter deleted rows; large change                    | Reserving the permission meets the ask now   |
| Give super admin the RLS bypass inside a school      | Simpler                      | One wrong query reads every school                                    | Keep one-school blast radius                 |

## Consequences

### Positive
- One permission (`records.delete`) answers "who can delete" across the product.
- New settings are a schema change in one package, no migration.

### Negative
- School admins lose deletes they had (fee instalments, periods, exam papers, documents, guardian links): they ask a super admin.
- Settings JSON is not type-checked by PostgreSQL; zod on both write and read is the guard.

### Risks
- Deleting a school is permanent. Mitigation: typed confirmation, super admin only, audited; suspend is offered first.
- A super admin account is very powerful. Mitigation: only via the CLI script or the seed; S1 (second factor) in status.md now covers super admins too.

## Dependencies
- ADR-002 (tenancy and RLS), ADR-003 (auth and permissions).
