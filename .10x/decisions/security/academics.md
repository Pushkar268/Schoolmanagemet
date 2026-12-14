# Security: academics

- Every route is `@SchoolRoute` with a permission from `permissions.ts`; teacher scope is enforced in code (class teacher for attendance, exact subject assignment for marks), families only through `/school/my` with `assertMyStudent` (404 otherwise).
- Draft results never reach students or parents; published marks are locked.
- Marks saves, publish and unpublish, attendance saves, assignments and student sign-in links are audited.
- Student sign-in refuses a number that is already a parent or staff member at the school, or that signs in another student.
- Accepted: subject teachers now read profiles (with guardian numbers) of sections they teach, as ADR-004 planned.
- Open: AC1 student sign-in relies on the front office typing the right number (no OTP confirmation of ownership); same trust as parent links (F2).
