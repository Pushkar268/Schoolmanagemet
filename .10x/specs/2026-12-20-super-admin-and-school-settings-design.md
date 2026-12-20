# Super admin and per-school settings

**Date:** 2026-12-20
**Feature slug:** `super-admin-and-school-settings`
**Asked for:** "We are the developer of this application, we will have all access to edit, update or delete. Create a user super admin with all access. There should be a page to create a school, and in the school we make changes as the school policy, applicable only to that school. Sections: Front office, Administration, Academics. The principal of the school will have edit access. Delete access only with the super user."

Defaults were chosen without a brainstorm round (the person was away); the reading we went with is listed under "Rules we chose".

## Who uses it

| Person       | What they do                                                                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Super admin  | Us, the developers. Creates schools, opens any school with every permission, edits its settings, suspends, reactivates and deletes schools, and is the only person who can delete records |
| Principal    | Edits their own school's settings (all three sections, except switching modules)                                                                                                          |
| School admin | Edits their own school's settings and switches modules, as before; can no longer delete records                                                                                           |
| Other staff  | Read the settings that affect their work                                                                                                                                                  |

## Rules we chose

- "Super admin" is the existing platform-admin flag on a user (`users.is_platform_admin`), shown everywhere as **Super admin**. It is not a school membership: a super admin can open every school, active or suspended, and gets every permission there under the role `super_admin`. Their database access is still bound to the one school they opened (Row-Level Security), so a bug in one screen cannot leak another school's data.
- A super admin is created with `pnpm --filter api super-admin:create <email> "<name>"` (creates or promotes a sign-in). The seed keeps `platform@school.dev`.
- New permission `records.delete`, held only by `super_admin`. Every API route that deletes something (fee instalments and structure items, periods, exam papers, documents, guardian links) needs it. Edits that replace rows (re-marking attendance, re-saving marks, a timetable cell) are edits, not deletes, and keep their permissions.
- New permission `school.policy.manage` to edit the settings sections; granted to principal and school admin (and super admin). New `school.settings.read` lets staff read them.
- Settings apply only to the school being edited: one row per school in `school_settings`, under the same tenant rules as every other school table.

## Settings

**Front office**

- Admissions open (on/off). Off: new enquiries and applications are refused with a clear message. _Enforced._
- Admission number prefix (up to 8 letters, digits or `-`), e.g. `DPS-` gives `DPS-2026-0001`. _Enforced on admission._
- Enquiry follow-up days (1 to 30), office opening and closing time. _Stored and shown._

**Administration**

- School profile: name (also renames the school), address, phone, email, board (CBSE, ICSE, State board, IB, Cambridge, Other), affiliation number. _Stored and shown._
- Modules switched on (admissions, fees, attendance, timetable, exams). Switching a module off closes its screens and API for that school. _Enforced_ (existing module guard). Needs `school.modules.manage` (school admin, super admin).

**Academics**

- Working days (Monday to Saturday). Attendance cannot be recorded on a day the school does not work. _Enforced._
- Minimum attendance percent (0 to 100, default 75) and default pass percent (0 to 100, default 33). _Stored and shown._

## Screens

- `/platform` (super admin console): list schools with status, create a school (name, web address, first school admin; the rest is set on its settings page), open a school, suspend or reactivate, delete (type the school address to confirm).
- `/settings` (inside a school): three tabs, Front office, Administration, Academics. Read-only for people without `school.policy.manage`.
- The school chooser sends a super admin to the console.

## Out of scope

Per-school custom roles, custom grade scales, fine-grained delete rights per module, undo for a deleted school (it is permanent; suspend is the reversible option), mobile screens for settings.

## Testing

Unit: permission matrix (only super admin deletes, principal edits policy), settings schema defaults and limits, prefixed admission numbers, working-day check. Integration: super admin can open any school and edit settings; principal can edit, teacher cannot; school admin gets 403 on a delete route, super admin succeeds; admissions closed refuses an enquiry; prefix applied; attendance refused on a non-working day; another school's admin gets 403 on every new route; non-super-admins get 403 on platform routes; RLS on `school_settings`.
