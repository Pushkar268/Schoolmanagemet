# Staff engineer: super admin and school settings

- Permissions, never role names: the only role-name check added is in the guard that grants `super_admin`.
- `AccessRole` widens `SchoolRole` in the permission helpers; `SCHOOL_ROLES` (what can be stored or granted) is unchanged, so the add-member form cannot grant super admin.
- Settings schemas live in `@school/validation` so web (and later mobile) share them. Every write audited with before and after.
- Web: delete buttons show only with `can('records.delete')`.
