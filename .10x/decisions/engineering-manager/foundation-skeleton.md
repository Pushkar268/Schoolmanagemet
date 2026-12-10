# foundation-skeleton (EM)

Tasks, in order:

1. Monorepo root, shared packages.
2. API scaffold, Prisma schema, init migration with RLS and `school_app` role.
3. Auth (Better Auth), guards, permissions, audit, platform and school routes, seed.
4. API unit + integration tests (tenant isolation, roles, OTP, platform).
5. Web app: sign-in, school picker, dashboard.
6. Mobile app: sign-in, school picker, home.
7. CI, Docker Compose, README, AGENTS.md.
8. QA + security review, PR.

Risk: framework majors newer than team experience (NestJS 12, Next 16, Expo 58, Prisma 7). Mitigation: generate apps with official CLIs, verify by running.
