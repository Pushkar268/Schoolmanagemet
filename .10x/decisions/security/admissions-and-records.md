# admissions-and-records (Security)

Threat model and outcome:

| Threat                                               | Control                                                                                                                            |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Staff of school A read or change school B's children | `@SchoolRoute` membership check, scoped client, RLS on all 11 tables, composite FKs; tested per route and per table                |
| Teacher reads the whole school                       | `students.read` scope `own_classes`: only this year's sections where they are class teacher; single-record reads 404 outside scope |
| Front office approves its own applications           | `admissions.approve` only for principal and school admin                                                                           |
| Uploaded HTML/JS served back as a page               | Type from magic bytes (PDF/JPEG/PNG only), stored type is the detected one, `Content-Disposition: attachment`, `nosniff` (helmet)  |
| Path traversal through storage keys or names         | Keys are generated (`schools/<uuid>/<uuid>`) and checked by pattern and resolved path; file names are metadata only                |
| Large uploads exhaust memory                         | 5 MB limit, one file per request, multer refuses beyond it (413); multipart is parsed only after auth and permission guards        |
| Admission records altered silently                   | Every write audited; audit table append-only for the API role                                                                      |

Open items:

- A1 virus scanning of uploads before the S3 driver goes live.
- A2 per-user rate limit on uploads (with S3 shared rate-limit storage).
- A3 DPDP: guardian mobile numbers and children's dates of birth are personal data; a retention and export policy is needed before the pilot. No Aadhaar numbers are stored.
