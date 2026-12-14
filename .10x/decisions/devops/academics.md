# DevOps: academics

- One migration; deploy with `pnpm db:deploy` before the new API. No new environment variables or services.
- Rollback: the previous API ignores the new tables; the migration itself is additive (no drops).
