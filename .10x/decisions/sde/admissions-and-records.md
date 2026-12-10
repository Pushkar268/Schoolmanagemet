# admissions-and-records (SDE)

Built:

- `packages/types`: `admissions.ts` (enums, labels, response shapes), `scopeFor()` in permissions, `href` on areas, "School setup" area, `BUILT_PHASE = 1`.
- `packages/validation`: `admissions.ts` (setup, enquiry, application, guardians, decision, admit, students, documents); phone schema moved to `phone.ts`.
- API: `setup/`, `admissions/` (enquiries, applications, `AdmissionsService`, state machine, numbering), `students/`, `documents/` (service, controllers, file checks), `storage/` (FileStorage + local driver), `common/http.ts`, `common/scope.ts`, `ctx.transaction()` and module switch on `@SchoolRoute(permission, module)`, `AuditService.recordInTransaction()`.
- Web: `/setup`, `/admissions`, `/admissions/new`, `/admissions/[id]`, `/students`, `/students/[id]`; `SchoolShell` + `useSchool()`; document panel; dashboard tiles link to built areas.
- Seed: 2026-27, Classes 1-5 (A, B), class teacher, two enquiries.

Deviations from plan:

- Removed compiled `.js`/`.d.ts` files that PR 1 committed inside `packages/*/src`; they shadowed the TypeScript sources in tests. Added them to `.gitignore`.
- Application number added (`APP-2026-0001`), using the same counter table.

Tech debt:

- Section capacity is checked without a lock; two admissions at the same second could overfill a section by one.
- `application.updated` audit entries record which fields changed, not their old values.
- No S3 driver yet (ADR-005); no virus scanning of uploads.
