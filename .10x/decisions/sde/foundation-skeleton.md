# foundation-skeleton (SDE)

Built:

- Root: pnpm workspace, Turborepo, Prettier, Docker Compose (PostgreSQL with `school_app` role, Redis), CI workflow.
- `packages/types`: roles, permissions, role bundles and scopes, modules, home-screen areas, API response types.
- `packages/validation`: phone (Indian mobile -> E.164), OTP, email sign-in, school slug, create school, add member.
- `packages/ui`: colours, spacing, radius, app name.
- `apps/api`: config, PrismaService (restricted role), tenancy extension, Better Auth (email/password, phone OTP, bearer, expo), SessionGuard, SchoolAccessGuard, PlatformAdminGuard, AuditService, routes `/health`, `/me`, `/school/{context,members,audit-logs}`, `/platform/schools`, seed, unit + integration tests.
- `apps/web`: login (staff / parent-student tabs), school picker, role-aware dashboard, `/api` rewrite.
- `apps/mobile`: sign-in (phone first, staff email), school picker, home; SecureStore sessions.

Deviations from plan:

- Coordinator's note said six roles; built all seven school roles from the plan (school admin included) plus platform admin.
- Removed NestJS Observe telemetry that the Nest CLI adds by default.
- `expo install` could not reach Expo's servers from the build environment; package versions were taken from Expo's own `bundledNativeModules.json`, and ESLint for mobile was configured by hand.

Tech debt:

- No browser tests for web; no device test for mobile.
- Template dependencies left in mobile `package.json` (e.g. `expo-glass-effect`, `@expo/ui`) to avoid breaking Expo Router; prune when the mobile app takes shape.
