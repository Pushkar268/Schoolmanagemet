# QA and security review — support capabilities (2026-12-21)

**Verdict:** OK to merge.

- Tests: unit (types, validation) and 13 integration tests for profile and support; full `lint`, `typecheck`, `test`, `test:integration`, `build` run before the PR.
- AuthZ: capabilities map to permissions through virtual roles, checked by the existing guard; no role-name checks added. Unknown capabilities rejected (400) and blocked by a database check constraint.
- Immediacy: guard reads flags from the database per request; a removed tick stops the next request.
- Risk accepted: support with "Add users" can grant any school role, including school admin; every grant is audited with the support user as actor.
