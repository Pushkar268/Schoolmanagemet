/**
 * Sign-in rules for every role (ADR-011).
 *
 * - One active sign-in per person: signing in anywhere ends every other
 *   session of that person.
 * - The web and mobile apps sign out after IDLE_SIGN_OUT_MS (2 minutes by
 *   default) without a click, tap, key or scroll, and when the device is
 *   locked or the app is away for longer than AWAY_SIGN_OUT_MS. A browser
 *   cannot see the lock itself: no visible tab of the app stands in for it
 *   (locking the screen hides every tab).
 * - The API ends a session after SESSION_IDLE_SECONDS without any request,
 *   a backstop for a closed browser or a lost phone.
 */
export const SESSION_POLICY = {
  AWAY_SIGN_OUT_MS: 30_000,
  IDLE_SIGN_OUT_MS: 2 * 60_000,
  SESSION_IDLE_SECONDS: 30 * 60,
  /** How often an active session's expiry is pushed forward. */
  SESSION_REFRESH_SECONDS: 5 * 60,
} as const;
