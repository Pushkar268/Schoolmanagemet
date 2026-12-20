# Senior engineer: super admin and school settings

- Guard: load school including suspended; if not platform admin keep the old "active and member" rule. Roles = memberships + `super_admin` when platform admin.
- Settings read: `parseSettings(row)` returns full objects with defaults; `PUT` validates the section with the strict schema then upserts the jsonb column.
- Prefix applied in `formatAdmissionNumber(yearStart, seq, prefix)`; working days checked in `attendanceDateProblem` with a new `workingDays` input.
- School delete: as platform admin through the unscoped client (`schools` is not a tenant table); audit first with school_id null so the record survives the cascade.
