# admissions-and-records (Senior Engineer)

- `ctx.transaction(fn)`: `prisma.$transaction(async (tx) => { await setTenantSettings(tx, ctx); return fn(tx); })`. Expose it on `SchoolContext` from the guard so handlers never touch `PrismaService`.
- Counter: raw SQL inside the transaction, `INSERT INTO school_counters ... ON CONFLICT (school_id, key) DO UPDATE SET value = school_counters.value + 1 RETURNING value`.
- Application transitions in `admissions/application-state.ts`: `submitted -> approved | rejected | withdrawn`, `approved -> admitted | withdrawn`. Anything else is 409.
- Uploads: `FileInterceptor` from `@nestjs/platform-express` with memory storage and a 5 MB limit; check magic bytes (`%PDF`, `FFD8FF`, `89504E47`).
- Teacher scope: `scopeFor(roles, 'students.read')` returns `school` or `own_classes`. For `own_classes`, add `enrolments: { some: { section: { classTeacherUserId: userId } } }` to every student query, including single-record reads (404 when out of scope).
- Web: client components using `apiFetch`, one page per screen under `/admissions`, `/students`, `/setup`; a shared `useSchool()` hook loads the context once.
