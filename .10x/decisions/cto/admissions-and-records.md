# admissions-and-records (CTO)

- Build, not buy: admissions and student records are the core data every later module (fees, attendance, marks) hangs off. No vendor to integrate.
- Phase 1 is the first thing a pilot school can use; keep it web-only and staff-only.
- File storage: own `FileStorage` interface, local disk now, S3 in ap-south-1 when staging exists (data residency, DPDP Act 2023).
