# DBA: academics

Migration `20261214130000_academics`:

- Nine tenant tables (subjects, teaching_assignments, periods, timetable_slots, attendance_registers, attendance_entries, exams, exam_papers, marks), each with `school_id`, an index starting with `school_id`, forced RLS and the `tenant_isolation` policy; all in `TENANT_MODELS`.
- Composite `(school_id, id)` foreign keys between tenant tables, as before.
- Partial unique index `timetable_slots_teacher_clash_key (academic_year_id, teacher_user_id, day_of_week, period_id) WHERE teacher_user_id IS NOT NULL`.
- CHECKs: weekday 1-6, period HH:MM and end after start, paper marks, marks null iff absent and non-negative, exam dates.
- `students.user_id` (nullable, unique per school) links a student's own sign-in.
- Switches `attendance`, `timetable`, `exams` modules on for existing schools (platform-admin setting for the insert, reset afterwards).
- Marks are `numeric(6,2)`. Attendance per student reads through `attendance_entries (school_id, student_id)`.
