# DBA: super admin and school settings

- Migration `20261220140000_school_settings`: additive table `school_settings` (school_id PK and FK cascade, three jsonb columns default `{}`, updated_by_id, updated_at). RLS enabled and forced with `tenant_isolation`; grant to `school_app`. `prisma migrate diff` against the schema is empty.
- No backfill: a missing row means defaults.
- School delete relies on `ON DELETE CASCADE` from `schools`; tried on the seeded demo school (classes, sections, fees, marks) inside a rolled-back transaction and by the integration test. The school's own audit rows go with it; the `school.deleted` row has `school_id` null and stays.
