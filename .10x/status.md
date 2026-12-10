# Status

**Feature:** fees-and-payments
**Phase:** 6 Delivery Complete (awaiting PR review)

| Phase            | State | Notes                                                           |
| ---------------- | ----- | --------------------------------------------------------------- |
| 0 Brainstorming  | Done  | specs/2026-12-10-fees-and-payments-design.md (phase 2 approved) |
| 1 Strategy       | Done  | decisions/cto, decisions/product-manager                        |
| 2 Design         | Done  | ADR-006                                                         |
| 3 Planning       | Done  | decisions/engineering-manager, decisions/senior-engineer        |
| 4 Implementation | Done  | decisions/sde, decisions/dba                                    |
| 5 Verification   | Done  | reviews/2026-12-10-fees-qa-report.md, -fees-security-review.md  |
| 6 Delivery       | Done  | decisions/devops, decisions/sre                                 |

## Tasks

- [x] Types, permission, validation, pricing
- [x] Schema and migration with RLS
- [x] Setup API
- [x] Collection API and reports
- [x] Gateway, settings, parent routes, webhook
- [x] Integration tests
- [x] Web screens
- [x] Seed, README, reviews

## Earlier features

- `foundation-skeleton`: merged (PR 1).
- `admissions-and-records`: merged (PR 3).

## Before production launch

- S1 second factor for admin/principal/accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1, S3 driver for documents
- F1 webhook rate limit, F2 verified guardian links, F3 secrets key rotation
- A1 virus scanning of uploads, A2 upload rate limit, A3 DPDP retention and export policy

## Next feature

`daily-school-life` (phase 3): attendance, timetable, notices, mobile v1.
