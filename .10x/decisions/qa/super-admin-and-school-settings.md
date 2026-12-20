# QA: super admin and school settings

Report: `reviews/2026-12-20-super-admin-and-settings-qa-report.md`.

- Unit: permission matrix (super admin has all, only it deletes, principal edits policy), settings parsing and limits, prefixed admission numbers, working-day rule.
- Integration (301 pass): new spec `super-admin-and-settings.e2e-spec.ts`; delete routes 403 for school staff and work for super admin; admissions closed and prefix in admissions spec; non-working day in academics spec; isolation table covers the three new school routes and `school_settings` RLS; super admin in school A cannot delete school B's period.
- Manual: screens checked in Chromium (console, create, delete confirm, settings as principal, view-only teacher, no Remove buttons for school admin).
