# EM: academics

Order (each step leaves the build green):

1. Types, permissions, validation, grading (unit tests).
2. Schema and migration with RLS, module switch-on, student sign-in link.
3. Academics setup API (subjects, periods, assignments).
4. Attendance API. 5. Timetable API. 6. Exams, marks, results, report cards API. 7. My views API.
5. Integration tests (flows, scope, cross-school, RLS).
6. Web screens. 10. Mobile screens. 11. Seed, README, reviews, PR.

Risk: size. Mobile kept to three read-mostly screens plus teacher attendance.
