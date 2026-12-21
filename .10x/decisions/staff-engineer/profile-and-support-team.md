# Staff engineer — profile-and-support-team

- Shared zod schemas `updateProfileSchema`, `changePasswordSchema`, `addSupportStaffSchema` in `packages/validation`.
- Role checks stay permission based; "is support" only changes which virtual role the guard adds. UI labels from `ROLE_LABELS`.
- `@Inject(Token)` on every constructor dependency, as everywhere.
