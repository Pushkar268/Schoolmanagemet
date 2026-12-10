# admissions-and-records (Engineering Manager)

Step 3 of the sequence the person approved. One pull request against `main`, committed in reviewable chunks:

1. Shared types, permissions scope helper and Zod schemas (packages).
2. Prisma models + migration with RLS for 11 tables; `TENANT_MODELS`; `ctx.transaction`.
3. School setup API (years, classes, sections).
4. Enquiries and applications API, decisions, admission transaction.
5. Students, guardians, enrolments API with teacher scope.
6. Documents API with local storage driver.
7. Integration tests: flow, permissions, scope, cross-school 403 per route, RLS per table.
8. Web screens: setup, admissions, students.
9. Seed data for the demo school; README; QA and security reviews.

Risks: Next.js 16 API differences (read bundled docs), multipart upload with `bodyParser: false` app setup.
