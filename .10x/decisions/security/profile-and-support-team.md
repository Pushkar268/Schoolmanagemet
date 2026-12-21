# Security — profile-and-support-team

- Support role holds only `*.read`; writes and deletes 403 through the existing guard. One-school client, no RLS bypass. Suspended schools closed to support.
- Flags cannot be set through auth endpoints (`input: false`). Support-team routes super-admin only (403 for school staff, tested).
- Password change verifies the current password (Better Auth) and revokes other sessions. Review: `reviews/2026-12-21-profile-and-support-security-review.md`.
