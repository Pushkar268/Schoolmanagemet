'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ROLE_LABELS, type MeResponse } from '@school/types';
import { SignOutButton } from '@/components/sign-out-button';
import { Card } from '@/components/ui';
import { ApiError, apiFetch, setSelectedSchool } from '@/lib/api';

/** Picks the school to work in. People with one school go straight in. */
export default function SchoolsPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then((data) => {
        // Super admins and the support team pick a school from the console.
        if (data.user.isPlatformAdmin || data.user.isSupportStaff) {
          router.replace('/platform');
          return;
        }
        if (data.memberships.length === 1) {
          setSelectedSchool(data.memberships[0]!.school.slug);
          router.replace('/dashboard');
          return;
        }
        setMe(data);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) router.replace('/login');
        else setError('Could not load your schools. Please try again.');
      });
  }, [router]);

  function choose(slug: string) {
    setSelectedSchool(slug);
    router.push('/dashboard');
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 py-12">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Choose a school</h1>
        <div className="flex items-center gap-1 text-sm">
          <Link
            href="/profile"
            className="rounded-lg px-3 py-2 text-brand hover:bg-brand/5"
          >
            My profile
          </Link>
          <SignOutButton />
        </div>
      </header>
      {error ? <p className="text-danger">{error}</p> : null}
      {!me && !error ? <p className="text-muted">Loading…</p> : null}
      {me && me.memberships.length === 0 ? (
        <Card>
          <p className="font-medium">You are not part of any school yet.</p>
          <p className="mt-1 text-sm text-muted">
            Ask your school office to add you.
          </p>
        </Card>
      ) : null}
      <ul className="flex flex-col gap-3">
        {me?.memberships.map((m) => (
          <li key={m.school.id}>
            <button
              onClick={() => choose(m.school.slug)}
              className="w-full rounded-2xl border border-line bg-surface p-5 text-left shadow-sm transition-colors hover:border-brand"
            >
              <span className="block font-medium">{m.school.name}</span>
              <span className="text-sm text-muted">
                {m.roles.map((r) => ROLE_LABELS[r]).join(', ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
