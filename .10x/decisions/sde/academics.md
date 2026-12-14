# SDE: academics

Built (ADR-007):

- `packages/types/src/academics.ts`: statuses, weekdays, CBSE grade scale, `tallyAttendance`, `summariseScores`, DTOs. Permission `exams.manage` (admin, principal). Area readiness now `isAreaReady()` (built phase or has a web page); modules carry `built`, `BUILT_MODULES` switched on for new schools.
- `packages/validation/src/academics.ts`: subjects, periods, assignments, timetable slots, attendance, exams, papers, marks (half-mark steps), unpublish reason, student sign-in.
- API: `academics/` (subjects, periods, assignments, my-classes; one Nest module for all academics controllers), `attendance/` (register per section per day, date rules, principal overview), `timetable/`, `exams/` (exams, papers, marks, publish/unpublish, results, staff report cards), `my/` (student and parent views), `students/student-sign-in.controller.ts`.
- Shared helpers: `common/teaching.ts` (current year, teacher reach, section access), `common/family.ts` (my students; fees' `childrenOf` delegates to it), `common/prisma-errors.ts`. `studentScopeWhere` widened to subject teachers.
- Web: `/academics`, `/timetable`, `/attendance`, `/exams`, `/exams/[id]`, marks entry, results, `/report-cards/[id]`, sign-in card on the student page.
- Mobile: `attendance` (teacher takes it; families see the month), `timetable`, `results`; home cards open them.
- Seed: subjects, bell schedule, Class 1 A week, Arjun's own sign-in, draft Term 1.

Deviations: none from the spec. Timetable edits are audited too (not required).

Tech debt:

- Results and report cards are computed in TypeScript per request; fine for a section, revisit for a whole-school export.
- Teacher reach is recomputed per request (two small queries).
- Web uses `window.prompt`/`confirm` for unpublish and publish warnings.
