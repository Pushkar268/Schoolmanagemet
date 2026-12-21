# Architect — profile-and-support-team

See ADR-009. Components: user flag + migration; `support` access role in types; guard change; `PlatformRoute({ allowSupport })`; `PATCH /me`; platform support-staff controller routes; web `/profile` + console section; mobile Profile screen. Failure modes: wrong current password -> 400 from Better Auth shown inline; support write -> 403 from the existing permission check.
