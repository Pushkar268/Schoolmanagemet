# Status

**Feature:** profile-and-support-team
**Phase:** 6 Delivery Complete (awaiting PR review)

| Phase            | State | Notes                                                                            |
| ---------------- | ----- | -------------------------------------------------------------------------------- |
| 0 Brainstorming  | Done  | specs/2026-12-21-profile-and-support-team-design.md (asked; recommended default) |
| 1 Strategy       | Done  | decisions/cto, decisions/product-manager                                         |
| 2 Design         | Done  | ADR-009                                                                          |
| 3 Planning       | Done  | decisions/engineering-manager, decisions/senior-engineer                         |
| 4 Implementation | Done  | decisions/sde, decisions/dba                                                     |
| 5 Verification   | Done  | reviews/2026-12-21-profile-and-support-*                                         |
| 6 Delivery       | Done  | decisions/devops, decisions/sre                                                  |

## Tasks

- [x] Types, permissions, validation
- [x] Migration, Prisma, auth field
- [x] Guard, platform support-staff routes, PATCH /me
- [x] Integration tests
- [x] Web profile page and console support section
- [x] Mobile profile screen
- [x] Seed support users, README, reviews

## Earlier: super admin and school settings

Delivered (PR 12).

## Earlier: academics

Delivered (PR 8).

| Phase            | State | Notes                                                    |
| ---------------- | ----- | -------------------------------------------------------- |
| 0 Brainstorming  | Done  | specs/2026-12-14-academics-design.md (defaults chosen)   |
| 1 Strategy       | Done  | decisions/cto, decisions/product-manager                 |
| 2 Design         | Done  | ADR-007                                                  |
| 3 Planning       | Done  | decisions/engineering-manager, decisions/senior-engineer |
| 4 Implementation | Done  | decisions/sde, decisions/dba                             |
| 5 Verification   | Done  | reviews/2026-12-14-academics-*                           |
| 6 Delivery       | Done  | decisions/devops, decisions/sre                          |

## Tasks

- [x] Types, permissions, validation, grading
- [x] Schema and migration with RLS
- [x] Academics setup API
- [x] Attendance API
- [x] Timetable API
- [x] Exams, marks, results, report cards API
- [x] My views API
- [x] Integration tests
- [x] Web screens
- [x] Mobile screens
- [x] Seed, README, reviews

## Setup (local-setup-and-images)

- [x] `pnpm bootstrap` one-command setup, seed fix on fresh checkouts
- [x] Dockerfile (api, web, migrate) and `docker compose --profile app` demo stack
- [x] CI job that builds the images and signs in to the stack
- [ ] Hosting choice and staging deploy

## Earlier features

- `foundation-skeleton`: merged (PR 1).
- `admissions-and-records`: merged (PR 3).
- `fees-and-payments`: merged (PR 5).

## Before production launch

- S1 second factor for super admin, admin, principal and accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1, S3 driver for documents
- F1 webhook rate limit, F2 verified guardian links, F3 secrets key rotation
- AC1 verify a student's own number before linking their sign-in
- A1 virus scanning of uploads, A2 upload rate limit, A3 DPDP retention and export policy

## Next feature

Notices and messaging, homework, rest of mobile v1.
