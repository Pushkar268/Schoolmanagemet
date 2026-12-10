# admissions-and-records (DevOps)

- CI unchanged: the new migration runs in the integration job; uploads use a temp `STORAGE_DIR`.
- New env: `STORAGE_DIR` (default `./storage`, git-ignored), `ALLOW_LOCAL_STORAGE` (production refuses the local driver unless `true`).
- Rollout: `prisma migrate deploy` is additive (new tables only), so rollback is redeploying the previous API; the tables can stay.
