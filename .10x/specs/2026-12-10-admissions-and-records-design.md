# Admissions and student records: design

**Date:** 2026-12-10
**Feature slug:** `admissions-and-records`
**Phase:** 1 of the build order in the architecture plan
**Approved scope:** "Admissions and student records. Enquiry to admission on web, student profiles and documents." Pushkar Singh approved building the plan in sequence; defaults below follow the architecture plan. Choices that are easy to change later are listed under "Defaults we chose".

## Who does what

| Step                                                                 | Who                                                                                                            | Permission               |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Set up academic years, classes and sections (with a class teacher)   | School admin                                                                                                   | `school.settings.manage` |
| Log an enquiry (walk-in, phone, website) and follow it up            | Front office                                                                                                   | `admissions.manage`      |
| Turn an enquiry into an application, or start one directly           | Front office                                                                                                   | `admissions.manage`      |
| Edit the application, record the test or interview, upload documents | Front office                                                                                                   | `admissions.manage`      |
| Approve or reject the application                                    | Principal (and school admin)                                                                                   | `admissions.approve`     |
| Admit an approved applicant: pick a section, get an admission number | Front office                                                                                                   | `admissions.manage`      |
| Look after student profiles, guardians and documents                 | Front office, school admin                                                                                     | `students.manage`        |
| Read student records                                                 | Front office, back office, principal, admin: whole school. Teacher: only sections where they are class teacher | `students.read` + scope  |

## Flow

```
Enquiry (open) --convert--> Application (submitted) --approve--> (approved) --admit--> Student + enrolment
            \--close                         \--reject--> (rejected)     \--withdraw
```

- **Enquiry:** child's name, class sought, parent's name and mobile, source, notes, next follow-up date. Status `open`, `converted` or `closed`.
- **Application:** the child's details (name, date of birth, gender, class applied for, academic year, previous school, address), one to three guardians, and the test or interview result. Status `submitted`, `approved`, `rejected`, `admitted` or `withdrawn`. Front office can edit while `submitted`; after a decision it is read-only.
- **Approval:** principal approves or rejects with remarks. The person who decides is recorded.
- **Admission:** in one database transaction: create the student with the next admission number, create or reuse guardians (matched by mobile number in the same school, which links siblings), enrol the student in the chosen section for the application's academic year, move the application's documents to the student, mark the application `admitted`, write the audit entry.
- **Student record:** profile, guardians (add, edit, unlink), enrolments per academic year, documents (upload, verify, download), status `active` or `left`.

## Data (all tenant tables, RLS as in ADR-002)

`academic_years`, `classes`, `sections`, `enquiries`, `applications`, `students`, `guardians`, `student_guardians`, `enrolments`, `documents`, `school_counters`.

Applications keep guardians as validated JSON until admission; only admitted children become `students` rows, so student lists never contain applicants.

## Documents

Types: birth certificate, transfer certificate, previous report card, photo, address proof, ID proof, other. PDF, JPEG or PNG, at most 5 MB. Files are stored through a `FileStorage` interface: a local-disk driver for development and tests now, an S3 driver (ap-south-1) when staging exists. Downloads stream through the API after a permission check, so links never leak. We store no Aadhaar number field.

## Web

Front office and principal screens in Next.js: admissions (enquiries, applications, application detail with approve/reject/admit), students (list with class/section filter and search, profile with guardians, enrolments and documents), and a school setup page for classes and sections. Mobile is not part of this phase (mobile v1 is phase 3).

## Defaults we chose

- Admission number: `<start year of the academic year>-<4-digit sequence>` per academic year, e.g. `2026-0001`.
- Approval and admission are two steps, so the principal decides and front office completes the paperwork.
- Guardians are matched by mobile number within one school, which links siblings.
- Teachers see only students of sections where they are class teacher (subject-teacher scope comes with the timetable in phase 3).
- Parent sign-ins are not created on admission yet; that arrives with the parent app in phase 3.

## Out of scope for this phase

Online application form for parents, admission fee (phase 2), Excel import, transfer certificates and promotions, photo cropping, SMS on status changes.

## Testing

Unit tests for state transitions, admission number formatting, scope rules and validation schemas. Integration tests for the full flow, permissions per role, the teacher scope, document upload limits, audit entries, and a cross-school 403 for every new route plus RLS checks on every new table.
