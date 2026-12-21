'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { MeResponse } from '@school/types';
import { apiFetch } from '@/lib/api';

/**
 * The signed-in person, shared by every component on the page: the header
 * icon updates as soon as the profile page saves a new photo or name.
 */
let current: MeResponse | null = null;
let loading = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function setMe(me: MeResponse | null): void {
  current = me;
  emit();
}

/** Changes part of the signed-in person's details, for everyone showing them. */
export function patchMe(user: Partial<MeResponse['user']>): void {
  if (!current) return;
  setMe({ ...current, user: { ...current.user, ...user } });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMe(): MeResponse | null {
  const me = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  useEffect(() => {
    if (current || loading) return;
    loading = true;
    apiFetch<MeResponse>('/me')
      .then(setMe)
      .catch(() => undefined)
      .finally(() => {
        loading = false;
      });
  }, []);
  return me;
}
