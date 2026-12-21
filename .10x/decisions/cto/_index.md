# CTO decisions

- Build, not buy: multi-school SaaS for Indian schools (web for staff, mobile for families). See the [architecture plan](https://claude.ai/artifact/MFecYo8e4D95h8Lx8BzqNf).
- Stack: TypeScript everywhere; NestJS, Next.js, Expo, PostgreSQL, Prisma, Better Auth. Hosting target AWS Mumbai (ap-south-1) for DPDP Act data residency.
- Fees settle directly to each school's Razorpay account; the platform never holds school money.

Active features: `foundation-skeleton`, `admissions-and-records`, `fees-and-payments`, `academics`, `super-admin-and-school-settings`, `profile-and-support-team`
