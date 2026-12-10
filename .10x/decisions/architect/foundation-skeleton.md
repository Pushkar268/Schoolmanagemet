# foundation-skeleton (Architect)

Components:

- `apps/api`: `auth` (Better Auth + SessionGuard), `database` (PrismaService on `school_app`, tenancy extension), `school` (SchoolAccessGuard, school routes), `platform`, `audit`, `me`, `health`.
- `apps/web`: Next.js App Router; `/api/*` rewritten to the API; sign-in, school picker, role-aware dashboard.
- `apps/mobile`: Expo Router; Better Auth Expo client with SecureStore; same three screens.
- `packages/*`: shared types, validation, tokens.

Request flow for a school route: SessionGuard (session from cookie or bearer) -> SchoolAccessGuard (slug from header/subdomain -> school -> memberships under RLS -> permission check) -> handler uses `ctx.db` (scoped client).

Failure modes:

- Unknown school and foreign school both return 403 (no school enumeration).
- Database down: `/api/health` returns 503.
- No SMS gateway in production: send-otp fails loudly instead of pretending.

ADRs: 001, 002, 003.
