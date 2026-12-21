# School Manager

A multi-school management SaaS for schools in India: admissions, fees, attendance, academics and communication, on web for staff and on mobile for parents, students and teachers.

Built so far: the **foundation** (monorepo, multi-school data separation, sign-in, roles and permissions, automated checks) and **phase 1, admissions and student records** (school setup, enquiries, applications with principal approval, admission numbers, student profiles, guardians and documents) **phase 2, fees and payments** (fee structures, concessions, invoices, counter and online payments, receipts, dues and reports) and **academics** (subjects and teachers, timetable, daily attendance, exams, marks entry, results and report cards, with student and parent views on web and mobile). The design is in the [architecture plan](https://claude.ai/artifact/MFecYo8e4D95h8Lx8BzqNf) and in [`.10x/`](.10x/) (spec, ADRs and role decisions).

## What is inside

| Path                  | What it is                                                              |
| --------------------- | ----------------------------------------------------------------------- |
| `apps/api`            | NestJS API on PostgreSQL (Prisma). Sign-in, schools, roles, audit log.  |
| `apps/web`            | Next.js web app for staff, plus a parent/student web view.              |
| `apps/mobile`         | Expo (React Native) app for parents, students and teachers.             |
| `packages/types`      | Roles, permissions, product areas and API response types.               |
| `packages/validation` | Zod schemas shared by all three apps (phone numbers, sign-in, members). |
| `packages/ui`         | Shared colours and spacing.                                             |
| `.10x/`               | Team decisions: spec, ADRs, status and reviews.                         |

## How schools are kept apart

Every school-owned row has a `school_id`, and two independent layers stop one school from seeing another's data:

1. **The API** works out the school from the subdomain (`dps-noida.example.in`) or the `x-school-slug` header, checks the person has a role there, and gives the request a database client that adds the school to every query.
2. **PostgreSQL Row-Level Security** only returns rows for the school set at the start of each transaction. The API connects as `school_app`, a role that cannot bypass these rules, so a query that forgets its filter returns nothing.

Automated tests attack both layers on every pull request.

## Roles

| Role                   | Signs in with        | Can (today, and as modules arrive)                                                                               |
| ---------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Super admin (us)       | Email + password     | Create, suspend and delete schools; open any school with every permission; the only role that can delete records |
| School admin           | Email + password     | Everything in their school except deleting, including users, roles, settings and modules                         |
| Principal              | Email + password     | Read everything; edit school settings; approve admissions, concessions, results                                  |
| Front office           | Email + password     | Admissions, student records, fee collection at the counter                                                       |
| Back office (accounts) | Email + password     | Fee structures, concessions, refunds, staff records                                                              |
| Teacher                | Email + password     | Attendance, homework, marks for their classes                                                                    |
| Student                | Mobile number + code | Their own timetable, homework, results                                                                           |
| Parent                 | Mobile number + code | Their children's fees, attendance, results                                                                       |

Roles are granted per school: the same person can be a teacher at one school and a parent at another. Each role is a bundle of permissions defined in [`packages/types/src/permissions.ts`](packages/types/src/permissions.ts). Nobody can sign themselves up; a school adds people.

## Getting started

There are two ways to run it. Both give you the demo school, "Demo Public School", with one person in every role.

### A. Develop on your computer (recommended)

You need Node.js 22.12 or newer, pnpm 10 (`corepack enable`) and Docker.

```bash
pnpm bootstrap   # env files, PostgreSQL + Redis in Docker, migrations, demo school
pnpm dev         # API on :4000, web on :3000, mobile bundler on :8081
```

`pnpm bootstrap` is safe to run again: it keeps existing `.env` files and the seed only updates the demo data. It writes `apps/api/.env` with a fresh random `BETTER_AUTH_SECRET`, `apps/web/.env`, and `apps/mobile/.env` pointing at your computer's LAN address so a phone can reach the API.

**Without Docker**, create the API's role once in your own PostgreSQL 16, copy `apps/api/.env.example` to `apps/api/.env` and point `DATABASE_URL` at it, then run `pnpm bootstrap --no-docker`:

```sql
CREATE ROLE school_app LOGIN PASSWORD 'school_app' NOSUPERUSER NOBYPASSRLS;
CREATE DATABASE school;
CREATE DATABASE school_test;
```

Useful afterwards: `pnpm db:migrate` after changing the Prisma schema, `pnpm db:seed` to top the demo data up, `pnpm db:reset` to wipe the database and seed it again.

### B. The whole app in Docker (just to try it)

Only Docker is needed, no Node.js:

```bash
pnpm stack:up     # or: docker compose --profile app up --build -d --wait
```

This builds the production images for the API and web app (`Dockerfile`), migrates, seeds, and serves the web app on http://localhost:3000. Parents' and students' sign-in codes appear in `docker compose logs api`. Stop it with `pnpm stack:down`; add `-v` to `docker compose --profile app down` to delete its data too. The stack runs the API with `NODE_ENV=development` so codes go to the log and the test payment gateway works; it is a demo, not a production deployment.

### Demo sign-ins (after `pnpm db:seed`)

Open http://localhost:3000. Staff password: `Password123!`

| Role         | Sign in                                      |
| ------------ | -------------------------------------------- |
| School admin | `admin@demo.school`                          |
| Principal    | `principal@demo.school`                      |
| Front office | `frontoffice@demo.school`                    |
| Back office  | `accounts@demo.school`                       |
| Teacher      | `teacher@demo.school`                        |
| Super admin  | `platform@school.dev`                        |
| Support team | `support1@school.dev`, `support2@school.dev` |
| Parent       | `9800000001`, code printed in the API log    |
| Student      | `9800000002`, code printed in the API log    |

The super admin lands on the console at `/platform`. To make a super admin on any database: `pnpm --filter api super-admin:create you@example.com "Your Name"` (prints a temporary password for a new sign-in).

The support team opens the same console: they can open any active school and see everything. In the console's **Support team** section the super admin adds and removes support staff and ticks what else each may do: **Add and edit records**, **Delete records**, **Add users to schools**. In the demo, `support1` is read only and `support2` can add and edit records and add users.

Sign-in rules for every role: one active sign-in per person (signing in elsewhere signs the other device out), signed out after 2 minutes without activity or 30 seconds after the screen is locked, and sessions end on the server after 30 minutes unused. The numbers are in `packages/types/src/session.ts`.

Forgot a password? Staff click **Forgot password?** on the sign-in page; locally the reset link is printed in the API log (`docker compose logs api`). From a terminal: `pnpm --filter api password:reset you@example.com`, or in the Docker stack `docker compose --profile app run --rm migrate pnpm --filter api password:reset you@example.com` (prints a temporary password).

Everyone has **My profile** (the photo or initials in the top corner) to add a photo, change their name and, for password sign-ins, their password, and to sign out. Changing the password signs out their other devices.

Each school's own policy (Front office, Administration, Academics) is at `/settings` inside the school.

In development, sign-in codes are printed to the API log. In production the API refuses to send codes until an SMS gateway is connected.

### Mobile

`pnpm dev` also starts the Expo bundler. Install Expo Go on a phone on the same Wi-Fi, scan the QR code it prints, and sign in as the parent or student. If the phone cannot reach the API, check `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` is your computer's LAN address (not `localhost`) and that port 4000 is allowed through its firewall. To run only the mobile app: `pnpm --filter mobile dev`.

## Checks

| Command                 | What it runs                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `pnpm lint`             | oxlint (API), ESLint (web, mobile), type checks for packages                          |
| `pnpm typecheck`        | TypeScript in every app and package                                                   |
| `pnpm test`             | Unit tests                                                                            |
| `pnpm test:integration` | API tests against PostgreSQL (`school_test` database), including cross-school attacks |
| `pnpm build`            | Builds the API, web app and packages                                                  |
| `pnpm format:check`     | Prettier                                                                              |

GitHub Actions runs all of these on every pull request (`.github/workflows/ci.yml`), and also builds the Docker images, starts the whole stack and signs in as the demo principal.

## Admissions and student records

| Who                                      | Does what                                                                                                                      | Where on the web   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| School admin                             | Academic years, classes, sections and class teachers                                                                           | `/setup`           |
| Front office                             | Logs enquiries, starts applications, uploads documents, records the test or interview, admits approved children into a section | `/admissions`      |
| Principal                                | Approves or rejects applications                                                                                               | `/admissions/<id>` |
| Front office, admin, accounts, principal | Find and keep student records, guardians and documents                                                                         | `/students`        |
| Teacher                                  | Sees this year's students in sections where they are class teacher                                                             | `/students`        |

Admission gives the next number for the academic year (`2026-0001`), creates the student, links guardians by mobile number (so siblings share them), places the child in the section and moves the application's documents across, all in one transaction. Uploaded files go to `STORAGE_DIR` (local disk) in development; production needs the S3 driver (ADR-005). The seed adds the 2026-27 year, Classes 1 to 5 with sections A and B, and two enquiries.

## Fees and payments

| Who                    | Does what                                                                                                    | Where on the web      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------- |
| Back office (accounts) | Fee heads, structures per class and year with instalments, raises invoices, late fines, requests concessions | `/fees/setup`         |
| Principal              | Approves or refuses concessions (never one they requested), reads reports                                    | `/fees/concessions`   |
| Front office, accounts | Collects cash, cheque, UPI, card, bank transfer or DD and prints the receipt; records refunds and bounces    | `/fees/students/<id>` |
| Accounts, principal    | Dues by class, day book of collections, CSV export                                                           | `/fees/reports`       |
| School admin           | Connects the school's own Razorpay account                                                                   | `/fees/settings`      |
| Parent                 | Sees their children's invoices and receipts and pays online                                                  | `/fees`               |

Money is stored in integer paise and never deleted: corrections are refunds or cheque bounces that reopen invoices. Invoice numbers run per academic year (`INV/2026-27/00001`) and receipt numbers per financial year (`RCT/2026-27/000001`). The design is in ADR-006.

**Online payments.** Each school uses its own Razorpay account: the admin enters the key id, key secret and webhook secret in Fees > Settings (secrets are encrypted with `PAYMENT_SECRETS_KEY` and never shown again), and sets the Razorpay webhook to `https://<api-host>/api/webhooks/razorpay/<school-slug>` for `payment.captured`, `order.paid` and `payment.failed`. Use Razorpay test keys first. Outside production a school can pick the built-in test gateway instead, which needs no keys; the seeded demo school uses it.

**Demo.** After `pnpm db:seed`, sign in as `accounts@demo.school`, open Fees > Setup and raise invoices for the "Class 1, 2026-27" structure; collect a payment for Arjun Nair as `frontoffice@demo.school`; then sign in as the parent (`9800000001`) and pay a term with the test gateway.

## Academics

| Who             | What                                                                                                    | Where                      |
| --------------- | ------------------------------------------------------------------------------------------------------- | -------------------------- |
| School admin    | Subjects, periods (bell schedule), who teaches which subject in which section, the class timetable      | `/academics`, `/timetable` |
| Class teacher   | Takes daily attendance for their section (everyone starts present); can correct it the same day         | `/attendance`, mobile      |
| Subject teacher | Their week's timetable; enters marks for the subjects and sections they teach while the exam is a draft | `/timetable`, `/exams`     |
| Principal       | Which sections have not taken attendance today; exams, papers, progress, results; publishes results     | `/attendance`, `/exams`    |
| Front office    | Gives a student their own mobile sign-in from the student's profile                                     | `/students/<id>`           |
| Student, parent | Attendance by month, class timetable, published report cards (print or save as PDF)                     | web and mobile             |

A teacher can never be timetabled in two sections in the same period (the database refuses it). Publishing an exam locks its marks; the principal can unpublish with a reason. Marks saves and publishing are audited. Grades use the CBSE nine-point scale. The design is in ADR-007.

**Demo.** After `pnpm db:seed`, `teacher@demo.school` is class teacher of Class 1 A and teaches English, Mathematics and EVS there, with a full week's timetable and a draft "Term 1" exam. Take attendance and enter marks as the teacher, publish as `principal@demo.school`, then see the report card as the parent (`9800000001`) or as Arjun himself (`9800000002`).

## Adding a module

Read [`AGENTS.md`](AGENTS.md). In short: one folder per module under `apps/api/src`, `@SchoolRoute('<permission>')` on every route, `school_id` plus a Row-Level Security policy on every new table, shared Zod schemas in `packages/validation`, and an audit entry for changes to money, marks, admissions and roles.

## Not built yet

S3 storage for documents, substitutions and teacher leave, period-wise attendance, absence SMS to parents, custom grade scales, PDF report cards, parent online application form, Excel import, promotions and transfer certificates, SMS/WhatsApp gateway, second-factor codes for admin, principal and accounts, invite emails (new staff get a temporary password shown once), staging and production hosting (the Docker images are ready; choosing a provider and domain is next), background jobs. See [`.10x/status.md`](.10x/status.md).
