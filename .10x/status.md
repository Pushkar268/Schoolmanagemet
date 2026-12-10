# Status

**Feature:** admissions-and-records
**Phase:** 6 Delivery (pull request open for review; no deployment in this step)

| Phase            | State   | Notes                                                                 |
| ---------------- | ------- | --------------------------------------------------------------------- |
| 0 Brainstorming  | Done    | specs/2026-12-10-admissions-and-records-design.md (sequence approved) |
| 1 Strategy       | Done    | decisions/cto, decisions/product-manager                              |
| 2 Design         | Done    | ADR-004, ADR-005                                                      |
| 3 Planning       | Done    | decisions/engineering-manager, decisions/senior-engineer              |
| 4 Implementation | Done    | decisions/sde, decisions/dba                                          |
| 5 Verification   | Done    | reviews/2026-12-10-admissions-qa-report.md, -security-review.md       |
| 6 Delivery       | CI only | decisions/devops, decisions/sre; staging not in this step             |

## Tasks

- [x] Shared types, scope helper, validation schemas
- [x] Schema, migration with RLS, `ctx.transaction`
- [x] School setup API
- [x] Enquiries, applications, admission API
- [x] Students, guardians, enrolments API
- [x] Documents API
- [x] Integration tests
- [x] Web screens
- [x] Seed, README, reviews

## Earlier features

- `foundation-skeleton`: merged (PR 1).

## Before production launch

- S1 second factor for admin/principal/accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1, S3 driver for documents
- A1 virus scanning of uploads, A2 upload rate limit, A3 DPDP retention and export policy

## Next feature

`fees` (phase 2): fee structures, Razorpay, counter collection, receipts.
