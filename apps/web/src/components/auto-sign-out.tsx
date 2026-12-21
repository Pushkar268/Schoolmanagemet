'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { SESSION_POLICY } from '@school/types';
import { setSelectedSchool } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { setMe } from '@/lib/use-me';

const LAST_ACTIVE = 'session-last-active';
const LAST_VISIBLE = 'session-last-visible';
export const SIGNED_OUT_REASON = 'signed-out-reason';
/** Pages for people who are not signed in. */
const PUBLIC_PATHS = ['/login', '/forgot-password', '/reset-password'];

const ACTIVITY = [
  'pointerdown',
  'pointermove',
  'keydown',
  'wheel',
  'scroll',
  'touchstart',
] as const;

/** Forgets the last session's activity marks; the sign-in page calls it. */
export function resetActivity(): void {
  window.localStorage.removeItem(LAST_ACTIVE);
  window.localStorage.removeItem(LAST_VISIBLE);
}

function read(key: string): number | null {
  const value = Number(window.localStorage.getItem(key));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Signs the person out (ADR-011) after 2 minutes without a click, key, tap
 * or scroll, or 30 seconds after no tab of the app is visible: locking the
 * screen hides every tab. The marks live in localStorage, so several tabs
 * count as one, and a browser reopened later is signed out at once.
 */
export function AutoSignOut() {
  const pathname = usePathname();
  const router = useRouter();
  const active = !PUBLIC_PATHS.includes(pathname);

  useEffect(() => {
    if (!active) return;
    let signingOut = false;
    let lastWrite = 0;

    const now = () => Date.now();
    const markActive = () => {
      const t = now();
      // At most one write every 5 seconds while the person is busy.
      if (t - lastWrite < 5_000) return;
      lastWrite = t;
      window.localStorage.setItem(LAST_ACTIVE, String(t));
    };
    const markVisible = () => {
      if (document.visibilityState === 'visible') {
        window.localStorage.setItem(LAST_VISIBLE, String(now()));
      }
    };

    async function signOut(reason: 'idle' | 'away') {
      if (signingOut) return;
      signingOut = true;
      resetActivity();
      window.sessionStorage.setItem(SIGNED_OUT_REASON, reason);
      setSelectedSchool(null);
      setMe(null);
      await authClient.signOut().catch(() => undefined);
      router.replace('/login');
    }

    function check() {
      const t = now();
      const lastActive = read(LAST_ACTIVE);
      const lastVisible = read(LAST_VISIBLE);
      if (lastVisible && t - lastVisible > SESSION_POLICY.AWAY_SIGN_OUT_MS) {
        void signOut('away');
      } else if (
        lastActive &&
        t - lastActive > SESSION_POLICY.IDLE_SIGN_OUT_MS
      ) {
        void signOut('idle');
      }
    }

    // Signed in again: the sign-in page's notice has done its job.
    window.sessionStorage.removeItem(SIGNED_OUT_REASON);
    // A browser reopened after a while: check the old marks first.
    check();
    if (signingOut) return;
    lastWrite = 0;
    markActive();
    markVisible();

    const onActivity = () => markActive();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        check();
        markVisible();
        markActive();
      }
    };
    for (const event of ACTIVITY) {
      window.addEventListener(event, onActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      markVisible();
      check();
    }, 5_000);

    return () => {
      for (const event of ACTIVITY) {
        window.removeEventListener(event, onActivity);
      }
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [active, router]);

  return null;
}
