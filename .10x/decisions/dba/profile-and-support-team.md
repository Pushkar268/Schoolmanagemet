# DBA — profile-and-support-team

- One additive column `users.is_support_staff boolean not null default false`. Instant on PostgreSQL 11+ (constant default), no rewrite, safe online.
- `users` is not school data: no `school_id`, no RLS, not in `TENANT_MODELS`. Support listing is a filter on a few rows; no index needed.
