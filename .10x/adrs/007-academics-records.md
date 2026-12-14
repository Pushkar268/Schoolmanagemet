# ADR-007: Academic records hang off teaching assignments

**Status:** Accepted
**Date:** 2026-12-14
**Feature:** academics
**Author:** 10x-Team (Architect + Staff Engineer + DBA)

## Context

Attendance, timetable and marks all need to know who may act for which students. Until now a teacher's reach was "sections where I am class teacher" (ADR-004). Subject teachers need marks entry for their subjects, and the timetable must not put one teacher in two rooms at once. Students and parents need their own views without seeing classmates.

## Decision

- A `teaching_assignments` row (year, section, subject, teacher) is the single source of "who teaches what". Teacher scope (`own_classes`) becomes: class teacher of the section, or holds a teaching assignment there in the current year. Marks entry needs the assignment for that exact subject; daily attendance needs the class teacher.
- Timetable slots copy the teacher from the assignment and keep it in step when the assignment changes, in one transaction. A partial unique index on (year, teacher, weekday, period) makes clashes impossible, not just unlikely.
- Attendance is a register per section per day plus entries, so "not taken yet" is a missing row and the principal's overview is one indexed query by date.
- Marks are `numeric(6,2)` with a CHECK (null when absent). Exams have a draft/published state; publishing locks marks and is what students and parents see. Every marks save and every publish or unpublish is audited (rule 4).
- Students get an optional `user_id` linking their sign-in; parents keep the guardian-mobile link from fees. A shared `family` helper answers "which students are mine" for both.
- New modules `attendance`, `timetable` and `exams` are switched on for existing schools by the migration and for new schools by default.

## Alternatives Considered

| Alternative                                         | Pros                     | Cons                                                         | Why Not                                     |
| --------------------------------------------------- | ------------------------ | ------------------------------------------------------------ | ------------------------------------------- |
| Derive "who teaches" from timetable slots           | One table fewer          | A teacher with no slots yet cannot enter marks; slots churn   | Assignments change rarely, slots often       |
| One row per student per day for attendance         | Simple                   | "Was attendance taken?" needs a count per section            | Register row answers it directly             |
| Store marks as integers in half-marks               | No decimals              | Every reader must divide; easy to get wrong                   | numeric(6,2) is exact and readable           |
| Clash check only in application code                | No partial index         | Two admins editing at once can double-book a teacher          | The database is the safer referee            |

## Consequences

### Positive

- One rule for teacher reach across students, attendance and marks.
- Clashes and cross-school links are refused by PostgreSQL itself.

### Negative

- Changing a teacher's assignment rewrites that section's timetable slots; a clash there fails the whole change (409), which the admin must resolve first.
- Subject teachers now see student profiles of sections they teach, including guardian numbers.

### Risks

- A school with no current academic year sees empty screens; every screen says so.

## Dependencies

- ADR-002 (RLS), ADR-003 (permissions), ADR-004 (enrolments).
- Constrains later homework (per assignment) and substitutions (per slot).
