import { SCHOOL_HEADER } from '@school/types';
import { authClient } from './auth-client';
import { API_URL } from './config';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the API with the stored session and, for school routes, the school. */
export async function apiFetch<T>(
  path: string,
  options: RequestInit & { school?: string | null } = {},
): Promise<T> {
  const { school, headers, ...rest } = options;
  const res = await fetch(`${API_URL}/api${path}`, {
    ...rest,
    // The session lives in secure storage, not the platform cookie jar.
    credentials: 'omit',
    headers: {
      'content-type': 'application/json',
      Cookie: await authClient.getCookie(),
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
