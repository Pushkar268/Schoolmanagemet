# foundation-skeleton (Security)

Full audit: `.10x/reviews/2026-12-10-security-review.md`.

Open before production launch: S1 (HIGH) second factor for admin/principal/accounts; S2 (MEDIUM) invite links instead of temporary passwords; S3 (MEDIUM) shared rate-limit storage; S4 (MEDIUM) `users` table exposure rule.
Fixed during review: helmet headers, 32-character secret minimum, `effect` advisory override, test that users cannot self-promote or change phone/email.
