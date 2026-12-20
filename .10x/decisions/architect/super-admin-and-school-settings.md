# Architect: super admin and school settings

ADR-008.

- `super_admin` virtual access role added by `SchoolAccessGuard` for platform admins; never in `memberships`. Tenant client keeps RLS to the opened school (no bypass).
- `records.delete` only for `super_admin`; all `@Delete` routes need it.
- `school_settings`: one row per school, three jsonb sections, zod schemas in `@school/validation`, defaults on read. `SchoolSettingsService` reads it where a rule applies.
- Platform: `GET/POST /platform/schools`, `PATCH /platform/schools/:id` (name, status), `DELETE /platform/schools/:id` (typed slug). Settings: `GET /school/settings`, `PUT /school/settings/:section`, `GET/PUT /school/modules`.
- Failure modes: missing row means defaults; invalid stored JSON falls back to defaults per key (zod `catch`), never a 500.
