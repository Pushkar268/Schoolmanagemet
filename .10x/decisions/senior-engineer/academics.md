# Senior engineer: academics

- Attendance save: one transaction; upsert register by (section, date), delete-and-insert entries, audit `attendance.saved` with counts. Roster = current-year enrolments of active students.
- Marks save: one transaction; read existing marks for the paper and section, upsert each, audit `marks.saved` with only changed rows as before/after.
- Assignment change: transaction updating the assignment and `timetable_slots.teacher_user_id` for that section and subject; unique violation on the clash index becomes 409.
- Results: compute in TypeScript from marks and papers (sections are small, ~40 students x ~8 subjects).
- Decimal marks: Prisma `Decimal` in, `Number()` out; validation restricts to multiples of 0.5.
