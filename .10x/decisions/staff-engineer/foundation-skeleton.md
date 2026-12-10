# foundation-skeleton (Staff engineer)

- Cross-cutting: global SessionGuard (opt out with `@Public()`), `SchoolAccessGuard`, `AuditService`, config validated with Zod at startup (`src/config.ts`).
- Errors: Nest HTTP exceptions; validation failures return 400 with Zod issues.
- Tests: unit tests beside code (`*.spec.ts`), integration tests in `apps/api/test` against real PostgreSQL, unique data per run (no database wipes).
- Vendor scaffolds kept where useful (Next.js and Expo `AGENTS.md`); NestJS Observe telemetry removed (not in plan, third-party data flow).
