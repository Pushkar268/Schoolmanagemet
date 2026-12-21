# SRE — profile-and-support-team

- No new dependencies or jobs. Watch 4xx on `/api/auth/change-password` (spikes mean confused users or guessing; Better Auth rate limit is on in production).
- Runbook: a support account is misused -> super admin removes it in the console (signs it out at once); audit log has `support_staff.*` rows.
