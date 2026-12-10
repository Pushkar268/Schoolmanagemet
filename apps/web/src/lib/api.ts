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

async function errorFrom(res: Response): Promise<ApiError> {
  let message = res.statusText;
  try {
    const body = (await res.json()) as { message?: unknown };
    if (typeof body.message === 'string') message = body.message;
    else if (Array.isArray(body.message)) {
      // Validation issues from the API: show the first one.
      const first = body.message[0] as { message?: string } | undefined;
      if (first?.message) message = first.message;
    }
  } catch {
    // keep the status text
  }
  return new ApiError(res.status, message);
}

/** Sends JSON with the current school and returns the JSON answer. */
export async function schoolFetch<T>(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET',
  body?: unknown,
): Promise<T> {
  const school = getSelectedSchool();
  const res = await fetch(`/api/school${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(school ? { [SCHOOL_HEADER]: school } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw await errorFrom(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Uploads one file as multipart form data. */
export async function schoolUpload<T>(
  path: string,
  file: File,
  fields: Record<string, string>,
): Promise<T> {
  const school = getSelectedSchool();
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('file', file);
  const res = await fetch(`/api/school${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: school ? { [SCHOOL_HEADER]: school } : {},
    body: form,
  });
  if (!res.ok) throw await errorFrom(res);
  return (await res.json()) as T;
}

/** Downloads a file through the API (it needs the school header). */
export async function schoolDownload(path: string, fileName: string) {
  const school = getSelectedSchool();
  const res = await fetch(`/api/school${path}`, {
    credentials: 'include',
    headers: school ? { [SCHOOL_HEADER]: school } : {},
  });
  if (!res.ok) throw await errorFrom(res);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : 'Something went wrong. Try again.';
}
