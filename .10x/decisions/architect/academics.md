# Architect: academics

ADR-007.

- New API modules: `academics` (subjects, periods, teaching assignments, teacher's classes), `attendance`, `timetable`, `exams` (exams, papers, marks, results, report cards), `my` (student and parent views). Each module keeps controllers thin and puts rules in pure functions with unit tests (`grading.ts`, `attendance-rules.ts`).
- Scope helper `common/teaching.ts`: `teacherSectionIds(ctx)`, `assertSectionAccess`, `assertSubjectTeacher`. Shared by students (scope widened) and the new modules.
- `common/family.ts`: `myStudentIds(ctx)` for students (linked user) and parents (guardian mobile); fees' `childrenOf` delegates to it.
- Failure modes: no current year (screens say so, writes 400), clashing timetable (409), editing published exam (409), marks over maximum (400).
