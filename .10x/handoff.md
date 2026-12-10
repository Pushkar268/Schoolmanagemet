# Handoff

From: SDE (API) -> SDE (web, mobile)

- API is complete for the skeleton: see `apps/api/README.md` for routes.
- Web must call the API through `/api/*` (Next.js rewrite) and send `x-school-slug` for school routes.
- Mobile uses `@better-auth/expo` with SecureStore; base URL from `EXPO_PUBLIC_API_URL`.
- Demo logins come from `pnpm db:seed` (password `Password123!`, parent `+919800000001`, student `+919800000002`; codes appear in the API log).
