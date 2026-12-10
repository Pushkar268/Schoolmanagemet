# Status

**Feature:** foundation-skeleton
**Phase:** 6 Delivery (pull request open for review; no deployment in this step)

| Phase            | State   | Notes                                                                  |
| ---------------- | ------- | ---------------------------------------------------------------------- |
| 0 Brainstorming  | Done    | Architecture plan approved by Pushkar Singh                            |
| 1 Strategy       | Done    | decisions/cto, decisions/product-manager                               |
| 2 Design         | Done    | ADR-001, ADR-002, ADR-003                                              |
| 3 Planning       | Done    | decisions/engineering-manager, decisions/senior-engineer               |
| 4 Implementation | Done    | decisions/sde, decisions/dba                                           |
| 5 Verification   | Done    | reviews/2026-12-10-qa-report.md, reviews/2026-12-10-security-review.md |
| 6 Delivery       | CI only | decisions/devops, decisions/sre; staging not in this step              |

## Before production launch

- S1 second factor for admin/principal/accounts (needs SMS gateway)
- S2 invite links instead of temporary passwords
- S3 shared rate-limit storage
- Staging environment on AWS ap-south-1

## Next feature

`admissions` (phase 1): enquiry -> application -> documents -> approval -> admission number.
