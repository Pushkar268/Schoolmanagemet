# admissions-and-records (Architect)

Components (API):

- `src/setup`: academic years, classes, sections. `school.settings.manage` to write, `school.read` to read.
- `src/admissions`: enquiries, applications, decisions, admission. `AdmissionService.admit()` owns the transaction.
- `src/students`: student list and profile, guardians, enrolments, status.
- `src/documents`: upload, list, verify, download for applications and students; `FileStorage` driver.
- `src/common/scope.ts`: works out a person's scope for a permission (school-wide or class teacher) from `ROLE_SCOPE`.

Data flow for admission: front office -> `POST /admissions/applications/:id/admit {sectionId}` -> `ctx.transaction` -> counter -> student -> guardians -> enrolment -> documents -> application -> audit -> 201 with the student.

State machine for applications lives in one pure function (`applicationTransition`) so the controller and the tests share it.

Failure modes:

- Admitting twice: second call sees status `admitted` and gets 409.
- Section from another school or another academic year: 400 (RLS hides foreign rows, so it reads as not found).
- Storage write fails: no `documents` row is created (file first, then row; a row insert failure deletes the file).

ADRs: 004 (pipeline, transaction, counters), 005 (documents).
