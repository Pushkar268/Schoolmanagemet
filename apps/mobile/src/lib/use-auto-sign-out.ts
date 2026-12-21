import { SESSION_POLICY } from '@school/types';
import { router, usePathname } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { authClient } from './auth-client';
import { setSelectedSchool } from './school';

const LAST_ACTIVE = 'schoolapp_last_active';
const PUBLIC = ['/', '/sign-in'];

/**
 * Signs the person out (ADR-011) after 2 minutes without a tap, and when the
 * phone is locked or the app is in the background for 30 seconds. The last
 * tap is kept in secure storage, so an app reopened later signs out at once.
 * Returns the handler for any touch on the screen.
 */
export function useAutoSignOut(): () => void {
  const pathname = usePathname();
  const signedIn = !PUBLIC.includes(pathname);
  const lastActive = useRef(0);
  const lastSaved = useRef(0);
  const awayAt = useRef<number | null>(null);
  const signingOut = useRef(false);

  const signOut = useCallback(async (reason: 'idle' | 'away') => {
    if (signingOut.current) return;
    signingOut.current = true;
    await SecureStore.deleteItemAsync(LAST_ACTIVE).catch(() => undefined);
    await setSelectedSchool(null).catch(() => undefined);
    await authClient.signOut().catch(() => undefined);
    router.replace({ pathname: '/sign-in', params: { reason } });
    signingOut.current = false;
  }, []);

  const markActive = useCallback(() => {
    const t = Date.now();
    lastActive.current = t;
    // Saved at most every 15 seconds, for the next cold start.
    if (t - lastSaved.current > 15_000) {
      lastSaved.current = t;
      void SecureStore.setItemAsync(LAST_ACTIVE, String(t)).catch(
        () => undefined,
      );
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    lastActive.current = Date.now();

    // Reopened after a while: the stored last tap decides.
    void SecureStore.getItemAsync(LAST_ACTIVE).then((stored) => {
      if (cancelled) return;
      const t = Number(stored);
      if (t > 0 && Date.now() - t > SESSION_POLICY.IDLE_SIGN_OUT_MS) {
        void signOut('idle');
      } else {
        lastSaved.current = 0;
        markActive();
      }
    });

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        const away = awayAt.current;
        awayAt.current = null;
        if (away && Date.now() - away > SESSION_POLICY.AWAY_SIGN_OUT_MS) {
          void signOut('away');
        } else if (
          Date.now() - lastActive.current >
          SESSION_POLICY.IDLE_SIGN_OUT_MS
        ) {
          void signOut('idle');
        }
      } else if (awayAt.current === null) {
        // 'background' when the phone locks or another app opens.
        awayAt.current = Date.now();
      }
    });

    const timer = setInterval(() => {
      if (
        AppState.currentState === 'active' &&
        Date.now() - lastActive.current > SESSION_POLICY.IDLE_SIGN_OUT_MS
      ) {
        void signOut('idle');
      }
    }, 5_000);

    return () => {
      cancelled = true;
      sub.remove();
      clearInterval(timer);
    };
  }, [signedIn, signOut, markActive]);

  return markActive;
}
