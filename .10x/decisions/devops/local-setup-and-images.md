# DevOps: local setup and container images

Decided 2026-12-14.

- **One command for developers:** `pnpm bootstrap` (`scripts/bootstrap.mjs`). Checks Node 22.12+, pnpm and Docker; writes the three `.env` files from their examples only if missing (fresh random `BETTER_AUTH_SECRET`, LAN address for Expo); `docker compose up -d --wait postgres redis`; installs; builds `packages/*`; `prisma migrate deploy` (non-interactive) and the seed. Idempotent. `--no-docker` uses the developer's own PostgreSQL.
- **Fix:** on a fresh checkout `pnpm db:seed` failed because the seed imports `@school/types` from `dist/`. Root `db:seed` and `db:reset` now build the shared packages first.
- **Images:** one root `Dockerfile` with targets `api`, `web` and `migrate`.
  - `api`: `pnpm --filter api deploy --prod --legacy` (the repo uses `node-linker=hoisted`, so a filtered prod install would pull every app's dependencies). Runs as `node`, health check on `/api/health`, uploads in `/data/storage`.
  - `web`: Next.js standalone output, enabled only when `NEXT_OUTPUT=standalone` so `next dev`/`next start` are unchanged. `API_URL` is a build argument because rewrites are fixed at build time.
  - `migrate`: the build stage; runs `db:deploy`, and the seed when `SEED_DEMO=true`. Runs as the database owner, separately from the API's restricted `school_app` role.
- **Demo stack:** `docker compose --profile app up --build` (`pnpm stack:up`). The API runs with `NODE_ENV=development` there so sign-in codes go to the log and the test gateway works. It is not a production configuration.
- **CI:** new `docker` job builds the images, starts the stack with `--wait`, and smoke-tests health, the login page and a principal sign-in.
- **Not decided yet (needs the owner):** hosting provider and region (status.md says AWS ap-south-1), domain, managed PostgreSQL, S3, SMS gateway, image registry. The images are provider-neutral.
- **Rollback:** all of this is additive tooling. Reverting the PR restores the previous manual steps; no schema or runtime behaviour changed.
