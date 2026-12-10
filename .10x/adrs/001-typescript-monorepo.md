# ADR-001: One TypeScript monorepo for API, web and mobile

**Status:** Accepted
**Date:** 2026-12-10
**Feature:** foundation-skeleton
**Author:** 10x-Team (Architect + Staff Engineer)

## Context

A small team must build a web app for staff, a mobile app for parents, students and teachers, and one API. Forms and rules (phone numbers, roles, permissions) must behave identically everywhere.

## Decision

One pnpm workspace with Turborepo. Apps: NestJS 12 API (ESM), Next.js 16 web, Expo SDK 58 mobile. Shared packages compiled with `tsc` to `dist`: `@school/types` (roles, permissions, API response types), `@school/validation` (Zod schemas), `@school/ui` (design tokens). `node-linker=hoisted` for Expo/Metro compatibility.

## Alternatives Considered

| Alternative                      | Pros                     | Cons                                        | Why Not                                      |
| -------------------------------- | ------------------------ | ------------------------------------------- | -------------------------------------------- |
| Separate repos per app           | Independent releases     | Shared types drift, three CI setups         | Small team, shared rules matter more         |
| Nx                               | Strong generators, graph | Heavier, more config to learn               | Turborepo is enough for 3 apps               |
| Shared packages as raw TS source | No build step            | Node ESM API cannot import `.ts` at runtime | Compiled `dist` works for all three runtimes |

## Consequences

### Positive

- A change to a permission or schema is type-checked across all apps in one CI run.

### Negative

- Shared packages must be built before apps (`turbo` handles `^build`).

### Risks

- Expo and Next.js release breaking changes often. Mitigation: versions pinned by lockfile; each app keeps its vendor `AGENTS.md` pointing at versioned docs.

## Dependencies

- Constrains every later module to TypeScript.
