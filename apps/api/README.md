# API

NestJS modular monolith on PostgreSQL. See the [root README](../../README.md) for setup.

| Folder         | What it holds                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/auth`     | Better Auth setup (email + password, mobile OTP, bearer tokens for mobile), the global session guard       |
| `src/database` | Prisma client on the restricted `school_app` role, and the tenant-scoping extension                        |
| `src/school`   | School resolution (subdomain or `x-school-slug`), membership and permission checks, `/api/school/*` routes |
| `src/platform` | Routes for us, the SaaS operator: onboarding schools                                                       |
| `src/audit`    | Append-only audit log                                                                                      |
| `prisma/`      | Schema, migrations (with Row-Level Security policies), development seed                                    |
| `test/`        | Integration tests against a real PostgreSQL, including cross-school attacks                                |

## Scripts

```bash
pnpm dev               # start with reload on http://localhost:4000
pnpm test              # unit tests
pnpm test:integration  # integration tests (needs PostgreSQL, uses the school_test database)
pnpm db:migrate        # create/apply a migration in development
pnpm db:seed           # demo school with one person per role
```

## Routes

| Route                             | Who                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                 | Anyone                                                                                                  |
| `/api/auth/*`                     | Better Auth: `sign-in/email`, `phone-number/send-otp`, `phone-number/verify`, `sign-out`, `get-session` |
| `GET /api/me`                     | Signed in: the person and their schools and roles                                                       |
| `GET /api/school/context`         | Member of the school: roles, permissions, enabled modules                                               |
| `GET /api/school/members`         | `users.read`                                                                                            |
| `POST /api/school/members`        | `users.manage` (audited)                                                                                |
| `GET /api/school/audit-logs`      | `audit.read`                                                                                            |
| `GET, POST /api/platform/schools` | Platform admins                                                                                         |
