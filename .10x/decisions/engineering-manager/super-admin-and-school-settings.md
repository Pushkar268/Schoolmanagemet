# EM: super admin and school settings

1. Types: `AccessRole`, `super_admin`, new permissions and grants, settings types. Unit tests.
2. Validation: settings section schemas with defaults. Unit tests.
3. DB: `school_settings` migration with RLS, TENANT_MODELS.
4. API: guard grants super admin; delete routes on `records.delete`; settings and modules routes; enforcement (admissions open, prefix, working days); platform patch/delete; CLI script.
5. Web: `/platform` console, `/settings` page, chooser and nav, delete buttons gated.
6. Integration tests, then lint, typecheck, test, test:integration, build.
