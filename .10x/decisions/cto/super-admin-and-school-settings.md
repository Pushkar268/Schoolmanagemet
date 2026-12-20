# CTO: super admin and school settings

- Build, not buy: it extends our own permission model (ADR-003) and tenancy (ADR-002).
- Why now: onboarding a school today needs an API call; every school also needs its own policy (admissions window, numbering, working days) before a second school goes live.
- Risk accepted: super admin is all-powerful by design (the developers asked for it). Kept to one school at a time in the database and fully audited.
