# SDE — profile-and-support-team

Built as planned (ADR-009):

- `packages/types`: `SUPPORT_ROLE` / `support` access role (READ_ALL, scope school), `MeResponse.user.isSupportStaff|hasPassword`, `SupportStaffDto`.
- `packages/validation`: `updateProfileSchema`, `changePasswordSchema`, `addSupportStaffSchema`.
- API: migration `20261221090000_support_staff`; Better Auth field `isSupportStaff` (`input: false`); `SchoolAccessGuard` adds `support` for active schools; `PlatformReadRoute()` on `GET /platform/schools`; `SupportStaffController` (list/add/remove, audited, removal deletes sessions); `PATCH /me`.
- Web: `/profile`, "My profile" in every header, read-only Support console, Support team section for the super admin.
- Mobile: `profile` screen, linked from Home and Choose a school.
- Console Users panel (`components/school-users.tsx`) per school: list people, add with a role through the existing `/school/members` route.
- Seed: `support1@school.dev`, `support2@school.dev`.

Deviations: none. Tech debt: no forced password change after a temporary password; support staff have no school list in the mobile app (they use the web console); name changes are not audited (not a protected area).
