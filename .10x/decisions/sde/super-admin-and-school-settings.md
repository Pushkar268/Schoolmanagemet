# SDE: super admin and school settings

Built (ADR-008):

- `@school/types`: `AccessRole`, `super_admin`, permissions `school.settings.read`, `school.policy.manage`, `records.delete`; `school_admin` = all but super-admin-only; settings types and defaults; `settings` area at `/settings`.
- `@school/validation`: section schemas, `parseSchoolSettings` (defaults per key, never throws), platform update/delete schemas.
- API: `SchoolAccessGuard` adds `super_admin` for platform admins (suspended schools too). Six `@Delete` routes need `records.delete`. `SettingsController` (`GET /school/settings`, `PUT /school/settings/:section`, `PUT /school/modules`), all audited. Enforcement: admissions open (enquiry and application create), admission prefix (admit), working days (attendance). Platform: list with member counts, `PATCH` and `DELETE /platform/schools/:id`. CLI `super-admin:create`.
- Web: `/platform` console, `/settings` with three tabs, super admins routed to the console, delete buttons only with `records.delete`.
- Mobile: `isStaff` takes `AccessRole[]` (type only).

Deviations: working days include Sunday as an option (0) so a school can work Sundays; test fixtures mark all seven days so tests that use "today" pass on Sundays.

Tech debt: enquiry follow-up days, office hours, minimum attendance and default pass percent are stored and shown but not yet used by other screens. Mobile has no settings screen.
