# Staff engineer standards

- New module = folder under `apps/api/src/<module>` with module, controller, and `@SchoolRoute('<permission>')` on every handler.
- New school-owned table: `school_id` column, index starting with `school_id`, RLS enabled + forced + policy in the migration, model added to `TENANT_MODELS`.
- Validate request bodies with schemas from `@school/validation`, shared with the apps.
- Every write to money, marks, admissions or roles calls `AuditService.record`.
- Use `@Inject(Token)` in constructors (esbuild/tsx have no decorator metadata).
- Amounts in integer paise (from phase 2).

Active features: `foundation-skeleton`, `admissions-and-records`, `fees-and-payments`, `academics`, `super-admin-and-school-settings`, `profile-and-support-team`
