# fees-and-payments (Staff Engineer)

- Follow admissions patterns: `@SchoolRoute(permission, 'fees')`, `ctx.db` for reads, `ctx.transaction` with explicit `schoolId` for multi-table writes, `AuditService` on every money change.
- Staff routes need school scope: `requireSchoolScope(ctx, permission)`; parents get their own `my-fees` routes with guardian-phone scope.
- Shared Zod schemas in `packages/validation/src/fees.ts`; DTOs in `packages/types/src/fees.ts`; amounts in paise, rupee formatting only in the UI.
- Raw body for the webhook: the app runs with `bodyParser: false`; the webhook route reads the raw buffer itself.
- New permission `fees.pay` for parents (rule 3 of AGENTS.md).
