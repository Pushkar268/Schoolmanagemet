# admissions-and-records (Staff Engineer)

- Follow the `school` module pattern: one folder per module, one controller per resource, `@SchoolRoute(permission)` on every handler, `ctx.db` only, `@Inject(Token)` in constructors.
- Request bodies parsed with Zod schemas from `@school/validation`; a shared `parseBody(schema, body)` helper throws 400 with the issues.
- Response shapes live in `@school/types` (`admissions.ts`) so web (and later mobile) share them.
- Audit actions use `<entity>.<verb>` names: `enquiry.created`, `application.approved`, `student.admitted`, `document.uploaded`, ...
- Dates without times (date of birth, follow-up date) are `DATE` columns and travel as `YYYY-MM-DD` strings.
- Every new route gets a row in the cross-school test table in `test/tenant-isolation.e2e-spec.ts`.
