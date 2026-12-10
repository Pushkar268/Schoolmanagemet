# Status

**Feature:** fees-and-payments
**Phase:** 4 Implementation

| Phase            | State       | Notes                                                             |
| ---------------- | ----------- | ----------------------------------------------------------------- |
| 0 Brainstorming  | Done        | specs/2026-12-10-fees-and-payments-design.md (phase 2 approved)   |
| 1 Strategy       | Done        | decisions/cto, decisions/product-manager                          |
| 2 Design         | Done        | ADR-006                                                           |
| 3 Planning       | Done        | decisions/engineering-manager, decisions/senior-engineer          |
| 4 Implementation | In progress |                                                                   |
| 5 Verification   | Not started |                                                                   |
| 6 Delivery       | Not started |                                                                   |

## Tasks

- [ ] Types, permission, validation, pricing
- [ ] Schema and migration with RLS
- [ ] Setup API
- [ ] Collection API and reports
- [ ] Gateway, settings, parent routes, webhook
- [ ] Integration tests
- [ ] Web screens
- [ ] Seed, README, reviews

## Earlier features

- `foundation-skeleton`: merged (PR 1).
- `admissions-and-records`: merged (PR 3).

## Before production launch

- S1 second factor for admin/principal/accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1, S3 driver for documents
- A1 virus scanning of uploads, A2 upload rate limit, A3 DPDP retention and export policy

## Next feature

`daily-school-life` (phase 3): attendance, timetable, notices, mobile v1.
