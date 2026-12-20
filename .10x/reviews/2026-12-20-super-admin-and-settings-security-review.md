# Security review: super admin and school settings

**Date:** 2026-12-20 · **Verdict:** no blocking findings

| Area                      | Finding                                                                                                                            | Status                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Privilege source          | Super admin only from `users.is_platform_admin`; no API grants it; `roleSchema` uses `SCHOOL_ROLES`, so add-member cannot grant it | OK                                 |
| Blast radius              | Super admin's school client is created without the RLS platform bypass; test proves a cross-school delete returns 404              | OK                                 |
| Deletes                   | One permission guards every `@Delete` route; web hides buttons, API enforces                                                       | OK                                 |
| Destructive school delete | Super admin only, typed slug, audited outside the school                                                                           | Accepted risk: permanent by design |
| Settings input            | zod on write, lenient parse on read; prefix limited to `[A-Z0-9-]{0,8}`                                                            | OK                                 |
| Rename via settings       | Uses the unscoped client on `schools` with the id from the guard, not from the body                                                | OK                                 |
| Suspended schools         | Staff locked out; super admin can still enter to fix                                                                               | OK                                 |

Follow-ups: S1 second factor for super admins first; consider a short "undo" window (soft delete) for schools.
