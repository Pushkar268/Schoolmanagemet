# Security review: admissions and student records

**Date:** 2026-12-10
**Verdict:** No blocking issues for a pilot on staging. Open items A1-A3 in `decisions/security/admissions-and-records.md` before production.

Reviewed: tenant isolation of 11 new tables (RLS, composite keys, scoped client, interactive transactions), permission and scope checks on 32 new routes, upload handling, download headers, audit coverage. All new routes are in the cross-school test list, and that test fails when a route is added without a cross-school check.
