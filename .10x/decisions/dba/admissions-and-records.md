# admissions-and-records (DBA)

Migration `20261210135948_admissions_and_records`:

- 11 tables, all with `school_id`, an index or unique key starting with `school_id`, RLS enabled + forced + `tenant_isolation` policy, grants to `school_app`.
- Relations between tenant tables use composite foreign keys `(school_id, x_id) -> (school_id, id)`, so even the owner role cannot link rows across schools. Tested.
- Partial unique index: one current academic year per school.
- Check constraint: a document belongs to an application or a student.
- `school_counters` (school_id, key) for gap-free numbers via `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`.
- Date-only values are `DATE` columns.
- `ON DELETE RESTRICT` between tenant tables: classes, sections and years in use cannot be deleted (there is no delete endpoint yet).

Prisma `migrate dev` reports no drift after the hand-written SQL.
