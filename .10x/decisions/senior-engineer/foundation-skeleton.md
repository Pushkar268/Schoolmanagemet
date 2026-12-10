# foundation-skeleton (Senior engineer)

- Better Auth handler mounted on Express before the JSON body parser (`app.setup.ts`, app created with `bodyParser: false`).
- Prisma 7: `prisma-client` generator to `src/generated/prisma` (ESM, `.js` imports), `@prisma/adapter-pg`, `prisma.config.ts`.
- Tenancy extension uses a batch `$transaction([set_config, query])` per operation, following Prisma's RLS example.
- People are provisioned in `src/users/accounts.ts` (credential account with Better Auth's `hashPassword`); phone-only people get a `@phone.invalid` placeholder email because Better Auth requires one.
- Web: Next.js rewrite keeps cookies first-party. Mobile: `@better-auth/expo` client with `expo-secure-store`.
