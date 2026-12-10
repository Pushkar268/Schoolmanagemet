# foundation-skeleton (DBA)

Tables: `schools`, `users`, `sessions`, `accounts`, `verifications` (platform-wide); `memberships`, `school_modules`, `audit_logs` (tenant, RLS forced).

- Indexes: `memberships (school_id, role)`, `memberships (user_id)`, unique `(school_id, user_id, role)`; `audit_logs (school_id, created_at)`; `school_modules` PK `(school_id, module_key)`.
- Policy helpers: `app_current_school_id()`, `app_current_user_id()`, `app_is_platform_admin()` read transaction-local settings.
- `school_app` grants: DML on all tables, default privileges for future tables, no UPDATE/DELETE on `audit_logs`, nothing on `_prisma_migrations`.
- Integration tests never wipe the database; each run makes uniquely named data. `prisma migrate reset` is never run by tooling.
- Next: CI check that every table with `school_id` has RLS forced (security S8).
