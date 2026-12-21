# Password reset, profile photo, sign out in profile — design

**Date:** 2026-12-21 · ADR-012

- Sign-in page: "Forgot password?" -> email -> one-hour link -> choose new password (twice) -> signed out everywhere.
- Locally the link is printed in the API log; production needs an email provider (not yet connected).
- Operators: `pnpm --filter api password:reset <email>`; in Docker: `docker compose --profile app run --rm migrate pnpm --filter api password:reset <email>`.
- Header everywhere: photo or initials icon -> My profile. Sign out only on My profile.
- My profile (web): upload, change or remove a photo (cropped to 256 px). Mobile shows the photo and has Sign out; uploading is on the web for now.
