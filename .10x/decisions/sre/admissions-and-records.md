# admissions-and-records (SRE)

- Watch: 5xx rate on `/api/school/admissions/*` and `/api/school/students/*`; upload failures (storage errors are logged by Nest).
- Disk: local storage grows with uploads; only for development and a single-server pilot until S3.
- Runbook: an admission that fails leaves nothing behind (one transaction). A stuck counter is impossible by design; if numbers must restart for a new year, a new academic year starts its own sequence.
