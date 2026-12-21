'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  isAreaReady,
  ROLE_LABELS,
  areasFor,
  type SchoolContextResponse,
} from '@school/types';
import { SignOutButton } from '@/components/sign-out-button';
import {
  ApiError,
  apiFetch,
  getSelectedSchool,
  setSelectedSchool,
} from '@/lib/api';

/** Role-aware home: shows the areas this person's roles can open. */
export default function DashboardPage() {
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

  const areas = areasFor(ctx.permissions);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <p className="font-semibold">{ctx.school.name}</p>
            <p className="text-sm text-muted">
              {ctx.roles.map((r) => ROLE_LABELS[r]).join(', ')}
            </p>
          </div>
          <nav className="flex items-center gap-2 text-sm">
            <Link
              href={
                ctx.roles.includes('super_admin') ||
                ctx.roles.includes('support')
                  ? '/platform'
                  : '/schools'
              }
              className="rounded-lg px-3 py-2 text-brand hover:bg-brand/5"
            >
              {ctx.roles.includes('super_admin')
                ? 'Super admin console'
                : ctx.roles.includes('support')
                  ? 'Support console'
                  : 'Switch school'}
            </Link>
            <Link
              href="/profile"
              className="rounded-lg px-3 py-2 text-brand hover:bg-brand/5"
            >
              My profile
            </Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        <h1 className="mb-6 text-xl font-semibold">Your areas</h1>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {areas.map((area) => {
            const ready = isAreaReady(area);
            const body = (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">{area.label}</h2>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${ready ? 'bg-green-100 text-green-800' : 'bg-canvas text-muted'}`}
                  >
                    {ready ? 'Ready' : `Phase ${area.phase}`}
                  </span>
                </div>
                <p className="text-sm text-muted">{area.description}</p>
              </>
            );
            const box =
              'flex h-full flex-col gap-2 rounded-2xl border border-line bg-surface p-5 shadow-sm';
            return (
              <li key={area.key}>
                {ready && area.href ? (
                  <Link
                    href={area.href}
                    className={`${box} transition-colors hover:border-brand`}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className={box}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
