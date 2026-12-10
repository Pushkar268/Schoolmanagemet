# Web app

Next.js 16 (App Router) app for school staff, with a parent/student web view. See the [root README](../../README.md) for setup.

- `/login`: staff sign in with email and password; parents and students with mobile number and code.
- `/schools`: school picker (skipped when the person belongs to one school).
- `/dashboard`: areas the person's roles can open.
- `/api/*` is forwarded to the API by `next.config.ts`, so cookies stay first-party.
