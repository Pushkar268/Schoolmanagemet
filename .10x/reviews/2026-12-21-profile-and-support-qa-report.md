# QA report — profile and support team (2026-12-21)

| Check                    | Result                                                  |
| ------------------------ | ------------------------------------------------------- |
| `pnpm lint`              | Pass (1 earlier warning in super-admin test, unrelated) |
| `pnpm typecheck`         | Pass                                                    |
| `pnpm test`              | Pass (types 27, validation 32 incl. new)                |
| `pnpm test:integration`  | Pass, 312 tests in 8 files (12 new)                     |
| `pnpm build`             | Pass                                                    |
| Seed on a fresh database | Pass, prints both support sign-ins                      |

Covered: super admin adds a user with a role to a school they are not in (audited), another school's admin and support get 403; profile read, OTP users have no password, name edit and validation, 401 without sign-in, wrong current password rejected, new password works and old fails, other device signed out; support team managed only by the super admin (403 for school admin, other school's admin, teacher, parent), add with temp password and audit, support reads two schools, 403 on writes, 403 on suspended school, schools list allowed but platform changes 403, removal signs out and closes access.

Not covered by automation: web and mobile screens (typechecked and linted only).
