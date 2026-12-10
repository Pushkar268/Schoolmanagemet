# Mobile app

Expo (SDK 58) app for parents, students and teachers. See the [root README](../../README.md) for setup.

```bash
cp .env.example .env     # set EXPO_PUBLIC_API_URL to your computer's LAN address
pnpm dev                 # then scan the QR code with Expo Go, or press a / i
```

- Screens live in `src/app` (Expo Router): `sign-in`, `schools`, `home`.
- The session is stored with `expo-secure-store` through Better Auth's Expo client (`src/lib/auth-client.ts`).
- API calls go through `src/lib/api.ts`, which adds the session and the `x-school-slug` header.
- Read `AGENTS.md` before changing Expo APIs: Expo changes between SDK versions.
