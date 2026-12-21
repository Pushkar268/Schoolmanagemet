# ADR-011: One active sign-in per person; sign out on idle and on lock

**Status:** Accepted
**Date:** 2026-12-21
**Feature:** session-security
**Author:** 10x-Team (Architect + Security)

## Context

The user asked: once the system is locked the user is signed out; multiple sign-ins are not allowed for any user; an idle timeout of 2 minutes by default.

## Decision

- **One active sign-in:** a Better Auth `databaseHooks.session.create.after` hook deletes every other session of the person whenever a session is created (email/password and one-time code alike, every role). The newest sign-in wins; the older device gets 401 on its next request and the apps send it to sign-in.
- **Idle:** web and mobile sign out after `SESSION_POLICY.IDLE_SIGN_OUT_MS` (2 minutes) without a click, key, tap or scroll. The last activity is stored (web `localStorage`, shared by tabs; mobile secure storage) so an app reopened later signs out at once.
- **Lock:** browsers cannot see an OS lock, but locking hides every tab. The web app signs out when no tab of it has been visible for `AWAY_SIGN_OUT_MS` (30 seconds). The mobile app signs out when it returns from the background (phone locked or another app) after 30 seconds.
- **Server backstop:** sessions expire 30 minutes after the last request (`expiresIn` 30 min, refreshed every 5 min), for a closed browser or lost phone.
- Values live in `@school/types` `SESSION_POLICY` so web, mobile and API share them.

## Alternatives Considered

| Alternative                                 | Pros                     | Cons                                                    | Why Not                                                     |
| ------------------------------------------- | ------------------------ | ------------------------------------------------------- | ----------------------------------------------------------- |
| Refuse a second sign-in while one is active | Old device keeps working | A lost or locked-out device blocks the owner            | Newest-wins is the usual choice and lets people recover     |
| Server-only 2-minute session expiry         | Enforced by the API      | Signs people out while typing a long form (no requests) | Client sees keystrokes; server keeps a longer backstop      |
| Sign out the moment a tab is hidden         | Closest to "on lock"     | Switching tabs or a quick glance elsewhere signs out    | 30 seconds of nothing visible is a fair stand-in for a lock |

## Consequences

- Positive: one place to change the numbers; every role covered.
- Negative: a teacher using phone and laptop together is signed out on one of them. Parents sharing one login on two phones will keep signing each other out.
- Risk: the 2-minute idle is short for long forms without typing (reading a report). Mitigation: any scroll or pointer move counts as activity. Making it a per-school setting is a follow-up.

## Dependencies

ADR-003 (auth), ADR-009 (profile, password change).
