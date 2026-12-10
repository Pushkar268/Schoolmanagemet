# foundation-skeleton (DevOps)

- CI (`.github/workflows/ci.yml`): job 1 format, lint, typecheck, unit tests, build; job 2 integration tests on a PostgreSQL 16 service with the `school_app` role. Turbo and Next telemetry off.
- Local: `docker compose up -d` (PostgreSQL 16 + Redis 7).
- Not yet: staging, AWS ap-south-1 deployment, EAS builds for mobile. Deploy order when it exists: `prisma migrate deploy` as owner, then roll the API with `APP_DATABASE_URL` as `school_app`. Rollback: redeploy previous API image; migrations are additive.
