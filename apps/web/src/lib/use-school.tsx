'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Permission, SchoolContextResponse } from '@school/types';
import {
  ApiError,
  apiFetch,
  getSelectedSchool,
  setSelectedSchool,
} from '@/lib/api';

const SchoolCtx = createContext<SchoolContextResponse | null>(null);

/** Loads the person's view of the selected school once for a page. */
export function SchoolProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ctx, setCtx] = useState<SchoolContextResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const school = getSelectedSchool();
    if (!school) {
      router.replace('/schools');
      return;
    }
    apiFetch<SchoolContextResponse>('/school/context', { school })
      .then(setCtx)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) router.replace('/login');
        else if (e instanceof ApiError && e.status === 403) {
          setSelectedSchool(null);
          router.replace('/schools');
        } else setError('Could not load this school. Please try again.');
      });
  }, [router]);

  if (error) return <p className="m-auto text-danger">{error}</p>;
  if (!ctx) return <p className="m-auto text-muted">Loading…</p>;
  return <SchoolCtx.Provider value={ctx}>{children}</SchoolCtx.Provider>;
}

export function useSchool(): SchoolContextResponse & {
  can: (permission: Permission) => boolean;
} {
  const ctx = useContext(SchoolCtx);
  if (!ctx) throw new Error('useSchool() needs a SchoolProvider');
  return { ...ctx, can: (p) => ctx.permissions.includes(p) };
}
