# DevOps: super admin and school settings

- One additive migration; the `migrate` image applies it. No new environment variables.
- First super admin on a real database: `pnpm --filter api super-admin:create <email> "<name>"` with `DATABASE_URL` set (or run it in the api container).
- Rollback: the code tolerates the table being empty; dropping the table needs the code reverted first.
