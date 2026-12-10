# ADR-004: Applications stay separate from students; admission is one tenant transaction

**Status:** Accepted
**Date:** 2026-12-10
**Feature:** admissions-and-records
**Author:** 10x-Team (Architect + Staff Engineer + DBA)

## Context

A child moves from enquiry to application to admitted student. Later modules (fees, attendance, marks) must only ever see admitted students. Admission touches several tables at once (student, guardians, enrolment, documents, application, counter, audit) and must not half-happen. The tenancy extension (ADR-002) wraps each query in its own short transaction, so it cannot group several writes.

## Decision

- `enquiries` and `applications` are their own tables. An application holds the child's details as columns and the guardians as JSON validated by `@school/validation`. A `students` row exists only after admission.
- Admission runs in one interactive transaction opened by `ctx.transaction(fn)` (added to the school context). It sets the tenant settings first, so Row-Level Security applies to every statement, and the code writes `schoolId` explicitly (RLS `WITH CHECK` refuses anything else).
- Admission numbers come from `school_counters` with `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`, so two admissions at once never get the same number. Format `<start year>-<0001>` per academic year, unique per school.
- Guardians are their own table linked through `student_guardians`, matched by mobile number within the school, so siblings share guardians.
- Class placement is an `enrolments` row per student per academic year (section, roll number), so promotions add rows instead of overwriting history.
- Teacher scope for `students.read`: only sections where the teacher is class teacher (`sections.class_teacher_user_id`).

## Alternatives Considered

| Alternative                                  | Pros                         | Cons                                                                                  | Why Not                                   |
| -------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------- |
| One `students` table with status `applicant` | No copy on admission         | Every later query must filter out applicants; rejected children stay in student lists | Leaks applicants into fees and attendance |
| Guardians as columns on students             | Simpler                      | No siblings, no shared parent login later                                             | Parents with two children are common      |
| Admission number from `MAX()+1`              | No extra table               | Races under concurrent admissions                                                     | Counter row lock is safe and cheap        |
| Separate writes without a transaction        | Uses the scoped client as is | A failure leaves a student without enrolment                                          | Admission must be all or nothing          |

## Consequences

### Positive

- Student lists, and every later module, only see admitted children.
- Admission is atomic and every write is checked by RLS.

### Negative

- Two places hold a child's details (application, student). The application is frozen after admission.
- Code inside `ctx.transaction` must set `schoolId` itself; review must check it.

### Risks

- A developer uses `ctx.transaction` for reads without school filters: RLS still restricts to the school, so the worst case is a wrong query, not a leak.

## Dependencies

- ADR-002 (tenancy and RLS), ADR-003 (permissions).
- Constrains phase 2: invoices reference `students` and `enrolments`.
