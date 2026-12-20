# PM: super admin and school settings

Scope and rules: `specs/2026-12-20-super-admin-and-school-settings-design.md`.

User stories

- As a developer (super admin) I create a school from the web, open it, and change its policy.
- As a principal I edit my school's Front office, Administration and Academics settings.
- As a super admin I am the only one who can delete records or a whole school.

Success: a new school is onboarded and configured with no API calls; a principal's change affects only their school; school staff get 403 on every delete.

Reading chosen for the last sentence of the ask ("Delete access will not with Super user"): delete access stays only with the super admin.
