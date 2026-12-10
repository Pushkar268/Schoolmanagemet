import { SCHOOL_HEADER } from '@school/types';

/**
 * Which school a request is for: the x-school-slug header if present (mobile
 * app, local development), otherwise the subdomain of the root domain
 * (dps-noida.example.in -> dps-noida).
 */
export function resolveSchoolSlug(
  headers: Record<string, string | string[] | undefined>,
  rootDomain: string,
): string | null {
  const header = headers[SCHOOL_HEADER];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  if (fromHeader?.trim()) return fromHeader.trim().toLowerCase();

  const rawHost = headers['x-forwarded-host'] ?? headers['host'];
  const host = (Array.isArray(rawHost) ? rawHost[0] : rawHost)
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
    .replace(/:\d+$/, '');
  if (!host) return null;
  const suffix = `.${rootDomain.toLowerCase()}`;
  if (!host.endsWith(suffix)) return null;
  const sub = host.slice(0, -suffix.length);
  if (!sub || sub.includes('.') || sub === 'www' || sub === 'api') return null;
  return sub;
}
