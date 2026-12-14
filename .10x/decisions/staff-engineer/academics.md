# Staff engineer: academics

- Same patterns as fees: `@SchoolRoute(permission, module, scope?)`, `ctx.db` for reads, `ctx.transaction` with explicit `schoolId` for multi-row writes, `AuditService.recordInTransaction` for marks and publishing, shared Zod schemas in `@school/validation`, DTOs in `@school/types`.
- New permissions: `exams.manage` (admin, principal). Subjects, periods and teaching assignments reuse `school.settings.manage`.
- Area readiness moves from `BUILT_PHASE` to "has a web page" so phase-3 and phase-4 areas can ship before their whole phase; modules get a `built` flag for the same reason.
- Every new route is added to the cross-school table in `tenant-isolation.e2e-spec.ts`.
