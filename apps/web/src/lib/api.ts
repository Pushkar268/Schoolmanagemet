'use client';

import { SCHOOL_HEADER } from '@school/types';

const SCHOOL_KEY = 'school-slug';

/** The school the person last picked (local development and multi-school people). */
export function getSelectedSchool(): string | null {
  return window.localStorage.getItem(SCHOOL_KEY);
}

export function setSelectedSchool(slug: string | null): void {
  if (slug) window.localStorage.setItem(SCHOOL_KEY, slug);
  else window.localStorage.removeItem(SCHOOL_KEY);
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the API through the same-origin /api proxy. */
export async function apiFetch<T>(
  path: string,
  options: RequestInit & { school?: string | null } = {},
): Promise<T> {
  const { school, headers, ...rest } = options;
  const res = await fetch(`/api${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...(school ? { [SCHOOL_HEADER]: school } : {}),
      ...headers,
    },
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { message?: unknown };
      if (typeof body.message === 'string') message = body.message;
    } catch {
      // keep the status text
    }
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}
