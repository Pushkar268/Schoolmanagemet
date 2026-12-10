# admissions-and-records (QA)

- Unit (no database): state machine, numbering, date helpers, scope rules, file type detection and names, local storage key safety, validation schemas, `scopeFor`.
- Integration (`apps/api/test/admissions.e2e-spec.ts`): enquiry -> application -> documents -> approval -> admission; double admission; wrong section; full section; concurrent admissions get distinct numbers; siblings share guardians; search by name, number and guardian mobile; guardians add/primary/unlink/last-one; section move; document verify; role refusals; teacher scope; module switched off; audit entries.
- Isolation (`tenant-isolation.e2e-spec.ts`): every `/api/school/*` route refuses another school's staff (a test fails when a new route is not listed); B's records return 404 to A's staff; B's class, year, enquiry, application cannot be used from A; RLS forced on each new table; raw SQL sees only the set school; composite foreign keys refuse cross-school links.
- Browser: full flow clicked through with Playwright as front office, principal, teacher and admin on the production build; no console errors.

See `.10x/reviews/2026-12-10-admissions-qa-report.md`.
