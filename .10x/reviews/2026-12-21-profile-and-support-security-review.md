# Security review — profile and support team (2026-12-21)

**Verdict:** OK to merge.

- **AuthZ:** support gets `READ_ALL` through the same permission guard; no new code path writes for them. Platform routes default to super admin; `PlatformReadRoute` is opt-in per handler and used once.
- **Tenancy:** support's school client is bound to one school without the RLS bypass. `GET /platform/schools` counts memberships with the bypass in fixed code, returning counts only.
- **Privilege escalation:** `isSupportStaff` and `isPlatformAdmin` have `input: false`; `PATCH /me` accepts only `name` (zod object strips other keys).
- **Passwords:** handled by Better Auth (current password verified, scrypt rehash, other sessions revoked). Temporary passwords are shown once and never stored in plain text.
- **Open items:** P1 force a change after a temporary password; S1 second factor should cover support staff.
