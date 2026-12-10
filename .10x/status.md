# Status

**Feature:** admissions-and-records
**Phase:** 4 Implementation

| Phase            | State       | Notes                                                                    |
| ---------------- | ----------- | ------------------------------------------------------------------------ |
| 0 Brainstorming  | Done        | specs/2026-12-10-admissions-and-records-design.md (sequence approved)    |
| 1 Strategy       | Done        | decisions/cto, decisions/product-manager                                 |
| 2 Design         | Done        | ADR-004, ADR-005                                                         |
| 3 Planning       | Done        | decisions/engineering-manager, decisions/senior-engineer                 |
| 4 Implementation | In progress | tasks below                                                              |
| 5 Verification   | Not started |                                                                          |
| 6 Delivery       | Not started |                                                                          |

## Tasks

- [ ] Shared types, scope helper, validation schemas
- [ ] Schema, migration with RLS, `ctx.transaction`
- [ ] School setup API
- [ ] Enquiries, applications, admission API
- [ ] Students, guardians, enrolments API
- [ ] Documents API
- [ ] Integration tests
- [ ] Web screens
- [ ] Seed, README, reviews

## Earlier features

- `foundation-skeleton`: merged (PR 1).

## Before production launch

- S1 second factor for admin/principal/accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1, S3 driver for documents
