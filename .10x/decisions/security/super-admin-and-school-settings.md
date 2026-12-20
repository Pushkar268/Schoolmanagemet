# Security: super admin and school settings

Review: `reviews/2026-12-20-super-admin-and-settings-security-review.md`.

- Super admin comes only from `users.is_platform_admin`, set by the CLI or seed; there is no API to grant it and `SCHOOL_ROLES` cannot hold it.
- Inside a school the super admin's client has no RLS bypass (tested).
- Deletes need `records.delete`; school delete needs the slug typed back. All changes audited.
- Follow-up S1 (second factor) now matters most for super admins.
