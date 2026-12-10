# ADR-005: Student documents behind a FileStorage interface, streamed through the API

**Status:** Accepted
**Date:** 2026-12-10
**Feature:** admissions-and-records
**Author:** 10x-Team (Architect + Security + DevOps)

## Context

Admissions need birth certificates, transfer certificates, photos and ID proofs. The plan targets S3 in ap-south-1, but no cloud environment exists yet, and tests must run in CI without one.

## Decision

- A `FileStorage` interface (`put`, `get`, `delete`) with a local-disk driver (`STORAGE_DIR`, default `./storage` outside `src/`). An S3 driver is added with the staging environment.
- Keys are `schools/<schoolId>/<uuid>`; the original file name is only metadata. Uploads are multipart, at most 5 MB, PDF/JPEG/PNG, checked by magic bytes as well as content type.
- Downloads stream through the API after the same permission and scope checks as the student record, with `Content-Disposition: attachment` and `nosniff`. No public or pre-signed links in this phase.
- The `documents` row points at either an application or a student; admission moves an application's documents to the new student.

## Alternatives Considered

| Alternative                   | Pros                         | Cons                                               | Why Not                             |
| ----------------------------- | ---------------------------- | -------------------------------------------------- | ----------------------------------- |
| Files in PostgreSQL (`bytea`) | One backup, RLS on the bytes | Bloats the database and backups                    | Documents outgrow the database fast |
| S3 now with pre-signed URLs   | Final design                 | No AWS account or staging yet; links can be shared | Comes with staging                  |

## Consequences

### Positive

- Works locally and in CI; swapping to S3 touches one driver.

### Negative

- Local disk is not shared between API instances; only for development and tests until the S3 driver lands.

### Risks

- Production started with the local driver. Mitigation: config refuses the local driver when `NODE_ENV=production` unless `ALLOW_LOCAL_STORAGE=true`.
