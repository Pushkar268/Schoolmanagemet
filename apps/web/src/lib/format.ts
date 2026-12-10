import type { ApplicationStatus } from '@school/types';

export function fullName(p: { firstName: string; lastName: string | null }) {
  return [p.firstName, p.lastName].filter(Boolean).join(' ');
}

/** 2026-04-01 -> 1 Apr 2026 */
export function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: value.length === 10 ? 'UTC' : 'Asia/Kolkata',
  });
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const STATUS_TONE: Record<
  ApplicationStatus,
  'info' | 'good' | 'warn' | 'bad' | 'neutral'
> = {
  submitted: 'warn',
  approved: 'info',
  admitted: 'good',
  rejected: 'bad',
  withdrawn: 'neutral',
};

/** Words for enum values like walk_in or birth_certificate. */
export function humanize(value: string): string {
  const s = value.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
