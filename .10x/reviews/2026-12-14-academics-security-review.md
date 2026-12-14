# Security review: academics (2026-12-14)

Scope: new API routes, scope helpers, migration, family views.

- Tenant isolation: both layers tested for every new route and table. Composite foreign keys stop cross-school links.
- Authorization: permissions, not roles; teacher reach and family ownership checked server-side; families get 404 for other students.
- Integrity: marks and attendance are validated against enrolment; published results locked; changes audited.
- Findings: AC1 (student sign-in number is not verified by the student before linking) — low, same model as guardian links; track with F2.
