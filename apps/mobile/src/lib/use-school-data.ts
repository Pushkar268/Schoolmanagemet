import type { SchoolContextResponse } from '@school/types';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage, schoolApi } from './api';

/** Loads a /school route; null path waits. reload() fetches again. */
export function useSchoolData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    schoolApi<T>(path)
      .then((d) => {
        if (live) {
          setData(d);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (live) setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data: path ? data : null, error, reload };
}

export const useSchoolContext = () =>
  useSchoolData<SchoolContextResponse>('/context');
