# Profile and support team — design

**Date:** 2026-12-21 · **Feature:** `profile-and-support-team` · **Status:** defaults chosen (asked the user which support team; built the recommended reading, platform support staff)

## Ask

"Create a user profile and has access to change the password. Create some users for support team."

## Profile

- Everyone who signs in gets a **My profile** page (web `/profile`, mobile Profile screen), reachable from every header.
- Shows name, email or mobile number, and the roles held at each school (and Super admin / Support when set).
- **Edit name** (`PATCH /api/me`, `updateProfileSchema`). Email and mobile number are not editable here: they are how the school reaches the person and are changed by the school admin.
- **Change password** for people who sign in with a password (staff, super admin, support). Uses Better Auth's built-in `POST /api/auth/change-password` with the current password; other devices are signed out (`revokeOtherSessions: true`). New password: 8 to 128 characters, typed twice, must differ from the current one (`changePasswordSchema`).
- Parents and students sign in with a one-time code and have no password; their profile says so and hides the section (`/me` returns `hasPassword`).

## Support team

- **Who:** the SaaS operator's own support staff (beside the super admin, ADR-008), not a school role.
- **Stored as** a flag on the user, `users.is_support_staff` (like `is_platform_admin`).
- **Inside a school** they get the virtual access role `support` (never stored): every `*.read` permission, nothing else. They can open any **active** school to see what a user sees and help them; they cannot change or delete anything. Their database client is bound to the one school (no RLS bypass), like the super admin.
- **Console:** support staff see the console read-only: schools list and **Open**. No create, suspend or delete.
- **Managing the team:** the super admin has a **Support team** section on the console: add a person by name and email (new sign-ins get a temporary password shown once), and remove their support access. Adding and removing are audited (`support_staff.added`, `support_staff.removed`). Removing also signs them out everywhere.
- **Seeded users:** `support1@school.dev` (Sunita Rao) and `support2@school.dev` (Kabir Mehta), password `DEV_PASSWORD`, in the demo seed.

## Out of scope

Forcing a password change on first sign-in with a temporary password, password reset by email (no mail sender yet), editing email or phone, profile photos.

## Testing

Integration: profile read, name edit, password change (old password stops working, wrong current password rejected), OTP users have no password; support staff list schools, read school data, get 403 on every write, on platform changes and on support-team management; school staff get 403 on all support-team routes.

## Added during the work: adding users from the console

The user asked for "an option to add users on the super admin page". Each school row on the console has a **Users** button (super admin only) that lists the school's people and adds a person with any school role: staff by email (temporary password shown once), parents and students by mobile number. It reuses `GET|POST /api/school/members` with the school's header; the super admin already holds `users.manage` in every school, and the route already audits `membership.created`. No new API route.
