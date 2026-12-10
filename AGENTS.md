# Working in this repository

School management SaaS: pnpm + Turborepo monorepo with a NestJS API (`apps/api`), a Next.js web app (`apps/web`), an Expo mobile app (`apps/mobile`) and shared packages (`packages/*`). Each app has its own `AGENTS.md` with framework notes; the framework versions are newer than most training data, so read them.

## Rules that protect schools' data

1. Every table that holds a school's data has a `school_id uuid` column, an index starting with `school_id`, and in its migration:
   ```sql
   ALTER TABLE "x" ENABLE ROW LEVEL SECURITY;
   ALTER TABLE "x" FORCE ROW LEVEL SECURITY;
   CREATE POLICY tenant_isolation ON "x"
     USING ("school_id" = app_current_school_id() OR app_is_platform_admin())
     WITH CHECK ("school_id" = app_current_school_id() OR app_is_platform_admin());
   ```
   and its Prisma model name is added to `TENANT_MODELS` in `apps/api/src/database/tenancy.ts`.
2. School routes use `@SchoolRoute('<permission>')` and read data only through `ctx.db` from `@CurrentSchool()`. Never query school data with the unscoped `PrismaService`.
3. Guard actions with permissions from `packages/types/src/permissions.ts`, never with role names. Add new permissions there and grant them to roles.
4. Every change to money, marks, admissions or roles calls `AuditService.record`.
5. Add an integration test showing a person from another school gets 403 on each new route.
6. Money is stored in integer paise.

## Conventions

- Validate request bodies with schemas from `packages/validation`, so web and mobile share them.
- API constructors use `@Inject(Token)` for every dependency.
- Keep `.10x/` current: decisions per role, ADRs for structural changes, `status.md`.
- Checks before a pull request: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:integration && pnpm build`.
