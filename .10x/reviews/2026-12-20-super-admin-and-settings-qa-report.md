# QA report: super admin and school settings

**Date:** 2026-12-20 · **Verdict:** ready for review

| Check                   | Result                            |
| ----------------------- | --------------------------------- |
| `pnpm lint`             | pass                              |
| `pnpm typecheck`        | pass (api, web, mobile, packages) |
| `pnpm test`             | pass                              |
| `pnpm test:integration` | 301 passed                        |
| `pnpm build`            | pass                              |
| `pnpm format:check`     | pass                              |

Covered

- Super admin opens a school without membership, gets every permission; opens a suspended school while its staff get 403.
- `records.delete` only for super admin: school admin, front office and accounts get 403 on period, guardian and instalment deletes; super admin succeeds and existing business rules (409) still apply.
- Settings: defaults, principal edits, teacher reads but cannot edit, parent 403, another school's principal 403, validation 400, unknown section 404, edits only change the edited school, audit with before and after.
- Enforcement: admissions closed refuses enquiries and applications (409); prefix gives `GV-2026-nnnn`; non-working day refuses attendance (400) and hides "can mark".
- Modules: principal 403, school admin and super admin switch; module off closes its routes; unbuilt module 400.
- Platform: non-super-admin 403 on list, patch and delete; delete needs the slug; deleted school leaves a `school.deleted` audit row.

Not covered: mobile (no change beyond a type), browser tests are manual screenshots only.
