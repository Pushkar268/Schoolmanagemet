# QA report: academics (2026-12-14)

**Verdict:** ready for review.

| Check                               | Result                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`, `typecheck`, `build`   | pass                                                                                                                      |
| Unit tests (packages and API)       | 95 pass                                                                                                                   |
| Integration tests                   | 279 pass (20 new academics, 35 new cross-school routes, 9 new RLS tables x 2)                                             |
| Browser walk-through on seeded data | teacher attendance, week, marks entry; principal overview and publish; admin timetable; parent report card and attendance |

Edge cases covered: incomplete or foreign registers, past and future days, half marks, marks over maximum, absent with marks, duplicate papers, teacher clashes on slot and on reassignment, editing after publish, other children.

Not covered: mobile screens were typechecked and linted but not run on a device.
