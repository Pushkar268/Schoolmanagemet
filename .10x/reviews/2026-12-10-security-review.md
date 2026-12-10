# Security review: foundation-skeleton

**Date:** 2026-12-10
**Reviewer:** 10x-Team (Security Engineer)
**Scope:** `apps/api` (auth, tenancy, guards, provisioning, audit), web and mobile session handling.

## Threat model

- **Assets:** student and parent personal data (names, mobile numbers; later documents, marks, fees), staff accounts, school money records. India's DPDP Act 2023 applies.
- **Adversaries:** a user of school A trying to read school B; a parent or student trying to reach staff actions; an outsider guessing OTPs or passwords; a careless future module that forgets a filter.
- **Trust boundaries:** browser/phone -> API (all input untrusted); API -> PostgreSQL (restricted role); school slug from header/subdomain (untrusted, only selects which membership to check).

## Controls verified (with tests)

| Control                                                                                     | Evidence                             |
| ------------------------------------------------------------------------------------------- | ------------------------------------ |
| Cross-school access refused on every school route, by header and by subdomain               | `test/tenant-isolation.e2e-spec.ts`  |
| Unknown school and foreign school give the same 403 (no enumeration)                        | same                                 |
| RLS returns zero rows with no school set, and only the set school with raw SQL              | same                                 |
| RLS refuses inserting a row for another school                                              | same                                 |
| API role cannot delete or update audit rows                                                 | same                                 |
| No self sign-up (email or phone)                                                            | `test/auth-and-roles.e2e-spec.ts`    |
| OTP only sent to numbers a school registered                                                | same                                 |
| Users cannot set `isPlatformAdmin`, phone number, phone verified or email via `update-user` | same                                 |
| Permission bundles per role (staff vs families)                                             | same + `packages/types` unit tests   |
| Platform routes refuse school admins                                                        | `test/platform.e2e-spec.ts`          |
| Passwords hashed by Better Auth (scrypt); session cookies `Secure` in production            | `src/auth/auth.ts`                   |
| OTP: 6 digits, 5 minutes, 3 attempts                                                        | `src/auth/auth.ts`                   |
| Mobile session in Keychain/Keystore (expo-secure-store)                                     | `apps/mobile/src/lib/auth-client.ts` |
| Security headers (helmet), no `x-powered-by`, 1 MB body limit                               | `src/app.setup.ts`                   |
| Config validated at boot; auth secret at least 32 characters                                | `src/config.ts`                      |
| Better Auth telemetry off                                                                   | `src/auth/auth.ts`                   |

## Findings

| #   | Severity             | Finding                                                                                                                                                                                | Status                                                                                 |
| --- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| S1  | HIGH (before launch) | Second-factor OTP for school admin, principal and accounts is not enforced (plan requires it).                                                                                         | Open, tracked. Needs SMS gateway first.                                                |
| S2  | MEDIUM               | Temporary passwords for new staff are returned in the API response and never forced to change.                                                                                         | Open. Replace with invite link (email/SMS) and force reset on first sign-in.           |
| S3  | MEDIUM               | Better Auth rate limiting is in-memory and only on in production; with several API instances limits are per instance.                                                                  | Open. Switch to database or Redis storage before running more than one instance.       |
| S4  | MEDIUM               | `users` table has no RLS (it is shared across schools by design). A future module that queries `prisma.user` directly could list people from other schools.                            | Open. Rule in `AGENTS.md`; consider a view or RLS keyed on membership in a later step. |
| S5  | LOW                  | Scope rules (teacher: own classes, parent: own children) are declared in `ROLE_SCOPE` but enforced only when modules that need them arrive.                                            | By design; each module must test it.                                                   |
| S6  | LOW                  | Sign-in and sign-out are not written to the audit log.                                                                                                                                 | Open. Add with Better Auth hooks.                                                      |
| S7  | LOW                  | `pnpm audit --prod`: 2 moderate (minimatch, in Expo build tooling pulled by `@better-auth/expo`); not reachable with request input. High `effect` advisory fixed with a pnpm override. | Accepted; recheck on upgrades.                                                         |
| S8  | LOW                  | No CI check yet that every table with `school_id` has RLS forced.                                                                                                                      | Open. Add a migration lint test.                                                       |

No CRITICAL findings. Nothing blocks merging the skeleton; S1 and S2 block a production launch.
