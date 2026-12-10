# Handoff

## Current

From: QA + Security -> next feature team (admissions)

- Skeleton is ready for review. Follow `AGENTS.md` for every new module: `@SchoolRoute(permission)`, `ctx.db` only, RLS policy per table, cross-school test per route, audit entries for admissions changes.
- Permissions for admissions already exist: `admissions.read`, `admissions.manage` (front office, school admin), `admissions.approve` (principal, school admin).
- Open security items: `.10x/decisions/security/foundation-skeleton.md`.

## History

- SDE (API) -> SDE (web, mobile): API complete; web uses the `/api` rewrite; mobile uses SecureStore.
