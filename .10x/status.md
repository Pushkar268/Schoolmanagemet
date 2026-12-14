# Status

**Feature:** academics
**Phase:** 3 Planning Complete

| Phase            | State   | Notes                                                    |
| ---------------- | ------- | -------------------------------------------------------- |
| 0 Brainstorming  | Done    | specs/2026-12-14-academics-design.md (defaults chosen)   |
| 1 Strategy       | Done    | decisions/cto, decisions/product-manager                 |
| 2 Design         | Done    | ADR-007                                                  |
| 3 Planning       | Done    | decisions/engineering-manager, decisions/senior-engineer |
| 4 Implementation | Pending |                                                          |
| 5 Verification   | Pending |                                                          |
| 6 Delivery       | Pending |                                                          |

## Tasks

- [ ] Types, permissions, validation, grading
- [ ] Schema and migration with RLS
- [ ] Academics setup API
- [ ] Attendance API
- [ ] Timetable API
- [ ] Exams, marks, results, report cards API
- [ ] My views API
- [ ] Integration tests
- [ ] Web screens
- [ ] Mobile screens
- [ ] Seed, README, reviews

## Earlier features

- `foundation-skeleton`: merged (PR 1).
- `admissions-and-records`: merged (PR 3).
- `fees-and-payments`: merged (PR 5).

## Before production launch

- S1 second factor for admin/principal/accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1, S3 driver for documents
- F1 webhook rate limit, F2 verified guardian links, F3 secrets key rotation
- A1 virus scanning of uploads, A2 upload rate limit, A3 DPDP retention and export policy

## Next feature

Notices and messaging, homework, rest of mobile v1.
