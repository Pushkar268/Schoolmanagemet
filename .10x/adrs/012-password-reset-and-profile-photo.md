# ADR-012: Password reset by emailed link; profile photo as a small data URL

**Status:** Accepted
**Date:** 2026-12-21
**Feature:** password-reset-and-avatar
**Author:** 10x-Team (Architect + Security)

## Context

The user forgot the super admin's changed password and asked for a reset option on the sign-in screen, Sign out inside the profile, and the "My profile" link replaced by an icon that shows the person's photo.

## Decision

- **Reset:** Better Auth's built-in reset (`request-password-reset`, `reset-password`), one-hour single-use link, all sessions revoked on reset, same answer for unknown addresses. Delivery through a `MailSender` port: development logs the link (`docker compose logs api`); production logs only that a reset was asked for until an email provider is connected. Parents and students sign in by code and need no reset.
- **CLI reset:** `pnpm --filter api password:reset <email>` sets a temporary password and signs the account out, for operators without email.
- **Photo:** stored in `users.image` (Better Auth's column) as a JPEG/PNG/WebP data URL of at most 300 kB; the web app crops and shrinks to 256 px before upload. `PATCH /me { image }`, null removes it.
- **Header:** a round photo-or-initials link to My profile replaces the text link and Sign out on every page; Sign out lives on the profile page (web and mobile).

## Alternatives Considered

| Alternative                                  | Pros                        | Cons                                                      | Why Not                                            |
| -------------------------------------------- | --------------------------- | --------------------------------------------------------- | -------------------------------------------------- |
| Photos in document storage with a served URL | Smaller user rows, CDN-able | New route, auth on image fetches, cleanup                 | 256 px photos are ~20 kB; one column is enough now |
| Reset by one-time code to mobile             | Works without email         | Staff are added by email and often have no mobile on file | Email matches how staff sign in                    |
| Super admin resets passwords in the console  | No email needed             | Not self-service; super admin sees temp passwords         | CLI covers operators; console reset can follow     |

## Consequences

- Positive: self-service reset as soon as an email provider is wired in.
- Negative: in production, reset links are not delivered until email is configured (tracked).
- Risk: data URLs bloat `/me`. Mitigation: size cap, server-side validation of type and size.

## Dependencies

ADR-003, ADR-009, ADR-011.
