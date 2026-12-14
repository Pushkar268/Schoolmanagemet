# Academics: subjects, teachers, attendance, timetable, exams and report cards

**Date:** 2026-12-14
**Feature slug:** `academics`
**Covers:** the attendance and timetable half of plan phase 3 and the exams half of plan phase 4. Notices, homework and the rest of mobile are later.

## Who uses it

| Person                 | What they do                                                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| School admin           | Subjects, bell schedule (periods), which teacher teaches which subject in which section, the timetable, exams and their papers |
| Principal              | Sees which sections have not taken attendance today, exam progress and results; publishes (and unpublishes) exam results      |
| Class teacher          | Takes daily attendance for their section; sees results and report cards of their section                                      |
| Subject teacher        | Enters marks for the sections and subjects they teach; sees their week's timetable                                             |
| Student and parent     | See attendance by month, the class timetable and published results and report cards, on web and mobile                        |
| Front office           | Gives a student their own sign-in (mobile number)                                                                              |

## Building blocks

- **Subject:** Mathematics, English. Per school.
- **Teaching assignment:** one teacher for one subject in one section for one academic year. This is what "subject teacher" means everywhere else.
- **Period:** a named slot in the school day (Period 1, 08:00 to 08:40, or a break). One bell schedule per school.
- **Timetable slot:** section, weekday (Monday to Saturday), period, subject. The teacher is copied from the teaching assignment, and a database constraint stops one teacher being in two places in the same period.
- **Attendance register:** one per section per day, with one entry per enrolled student: present, absent, late, half day or on leave.
- **Exam:** "Term 1" in an academic year, draft or published. **Paper:** one subject for one class, with maximum and pass marks. **Mark:** one student's marks in one paper, or absent.

## Rules we chose

- Daily attendance is taken by the section's class teacher, once per day, and can be corrected the same day. School admins can take or correct any past day in the year. Nobody records the future.
- A register must list every student enrolled in the section this year; it cannot include anyone else.
- Marks are entered by the teacher assigned to that section and subject (or a school admin), only while the exam is a draft. Marks are between 0 and the paper's maximum, in steps of 0.5, or "absent".
- Publishing an exam locks its marks and shows results to students and parents. The principal can unpublish with a reason to correct a mistake; both are audited, and every marks save is audited with before and after.
- Grades use the CBSE nine-point scale (A1 91-100 down to E below 33) on the percentage. A per-school scale is later.
- The report card lists every published exam of the year, per subject marks and grade, totals, percentage, overall grade and the year's attendance. No class rank.
- Students and parents only see their own record: a parent's children are found by guardian mobile number (as for fees); a student is linked to their sign-in by the front office.
- Teachers who teach a section (not only its class teacher) can now read its students, as ADR-004 planned for this phase.

## Screens

- Web: `/academics` (subjects, periods, teachers per section), `/timetable` (section grid, edit for admins; "my week" for teachers; class timetable for students and parents), `/attendance` (take attendance, principal's day overview, month view for students and parents), `/exams` (exams, papers, progress, publish), marks entry, results sheet per section, printable report card.
- Mobile v1 for this feature: attendance (teachers take it; students and parents see the month), timetable and results.

## Out of scope

Substitutions, teacher leave, period-wise (subject) attendance, SMS to parents on absence (needs messaging), custom grade scales, co-scholastic grades, class rank, homework, notices, PDF report cards (the web page prints).

## Testing

Unit: grade scale, report card arithmetic, attendance date rules. Integration: every flow per role, every new route refuses another school's admin (rule 5), teacher scope (cannot mark another section or enter another subject's marks), parents and students only see their own child and only published results, RLS on every new table.
