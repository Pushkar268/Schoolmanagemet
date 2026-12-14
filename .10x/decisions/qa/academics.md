# QA: academics

- Unit: grades and totals, attendance tally and weekday (types, 9); validation (4); attendance date rules (3).
- Integration `test/academics.e2e-spec.ts` (20): setup, assignments, subject-teacher student scope, timetable and clashes (including on reassignment), attendance by class teacher and admin with date rules, principal overview, exam setup, marks entry per subject teacher, validation of marks, progress, tabulation, publish lock, family views only of own child and only published results, unpublish with reason, audit trail, student sign-in.
- Tenant isolation: all 35 new routes refuse another school's admin (403); cross-school ids give 404 or 400; RLS forced and raw SQL limited on all 9 new tables.
- Browser check of the main screens with the seeded school (screenshots in project files `academics-screens/`).
- Full suite: 279 integration, 50 API unit, 45 package unit tests pass; lint, typecheck and build pass.
