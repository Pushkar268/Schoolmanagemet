'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { MeResponse, PlatformSchoolDto } from '@school/types';
import { createSchoolSchema } from '@school/validation';
import { SignOutButton } from '@/components/sign-out-button';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
} from '@/components/ui';
import { ApiError, apiFetch, errorMessage, setSelectedSchool } from '@/lib/api';
import { formatDate } from '@/lib/format';

interface Created {
  school: { name: string; slug: string };
  admin: { temporaryPassword: string | null };
  adminEmail: string;
}

/**
 * Super admin console (ADR-008): create schools, open any school with full
 * access, suspend or reactivate, and delete.
 */
export default function PlatformPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [schools, setSchools] = useState<PlatformSchoolDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  const load = useCallback(() => {
    apiFetch<PlatformSchoolDto[]>('/platform/schools')
      .then(setSchools)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  useEffect(() => {
    apiFetch<MeResponse>('/me')
      .then((data) => {
        if (!data.user.isPlatformAdmin) {
          router.replace('/schools');
          return;
        }
        setMe(data);
        load();
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) router.replace('/login');
        else setError('Could not load the console. Please try again.');
      });
  }, [router, load]);

  function open(slug: string, path = '/dashboard') {
    setSelectedSchool(slug);
    router.push(path);
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <p className="font-semibold">Super admin console</p>
            <p className="text-sm text-muted">
              {me ? `${me.user.name} · full access to every school` : ' '}
            </p>
          </div>
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
        <ErrorText>{error}</ErrorText>
        {me ? (
          <CreateSchool
            onCreated={(c) => {
              setCreated(c);
              load();
            }}
          />
        ) : null}
        {created ? (
          <Card className="border-green-200 bg-green-50">
            <p className="font-medium">{created.school.name} is ready.</p>
            <p className="mt-1 text-sm">
              School address: <code>{created.school.slug}</code>. First school
              admin: {created.adminEmail}
              {created.admin.temporaryPassword ? (
                <>
                  , temporary password{' '}
                  <code className="rounded bg-white px-1">
                    {created.admin.temporaryPassword}
                  </code>{' '}
                  (shown once).
                </>
              ) : (
                ' (already had a sign-in).'
              )}
            </p>
            <div className="mt-3 flex gap-2">
              <Button onClick={() => open(created.school.slug, '/settings')}>
                Set up its policy
              </Button>
              <Button variant="ghost" onClick={() => setCreated(null)}>
                Close
              </Button>
            </div>
          </Card>
        ) : null}
        {me && !schools && !error ? (
          <p className="text-muted">Loading schools…</p>
        ) : null}
        {schools ? (
          <Card>
            <SectionTitle>Schools ({schools.length})</SectionTitle>
            {schools.length === 0 ? (
              <p className="text-sm text-muted">No schools yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {schools.map((s) => (
                  <SchoolRow
                    key={s.id}
                    school={s}
                    onOpen={open}
                    onChanged={load}
                  />
                ))}
              </ul>
            )}
          </Card>
        ) : null}
      </main>
    </div>
  );
}

function CreateSchool({ onCreated }: { onCreated: (c: Created) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);

  function suggestSlug(value: string) {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const parsed = createSchoolSchema.safeParse({
      name,
      slug,
      admin: { name: data.adminName, email: data.adminEmail },
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<Omit<Created, 'adminEmail'>>(
        '/platform/schools',
        { method: 'POST', body: JSON.stringify(parsed.data) },
      );
      onCreated({ ...res, adminEmail: parsed.data.admin.email });
      form.reset();
      setName('');
      setSlug('');
      setSlugTouched(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle>Create a school</SectionTitle>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field
          label="School name"
          value={name}
          required
          onChange={(e) => {
            setName(e.target.value);
            if (!slugTouched) setSlug(suggestSlug(e.target.value));
          }}
        />
        <Field
          label="School address"
          hint="Lowercase letters, numbers and hyphens; also its web address"
          value={slug}
          required
          onChange={(e) => {
            setSlugTouched(true);
            setSlug(e.target.value);
          }}
        />
        <Field label="First school admin's name" name="adminName" required />
        <Field
          label="First school admin's email"
          name="adminEmail"
          type="email"
          required
        />
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create school'}
          </Button>
          <ErrorText>{error}</ErrorText>
        </div>
      </form>
    </Card>
  );
}

function SchoolRow({
  school,
  onOpen,
  onChanged,
}: {
  school: PlatformSchoolDto;
  onOpen: (slug: string, path?: string) => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const suspended = school.status === 'suspended';

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    setBusy(true);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">
            {school.name}{' '}
            {suspended ? <Badge tone="warn">Suspended</Badge> : null}
          </p>
          <p className="text-sm text-muted">
            {school.slug} · {school.memberCount} people · since{' '}
            {formatDate(school.createdAt.slice(0, 10))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpen(school.slug)}>
            Open
          </Button>
          <Button
            variant="outline"
            onClick={() => onOpen(school.slug, '/settings')}
          >
            Settings
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              act(() =>
                apiFetch(`/platform/schools/${school.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    status: suspended ? 'active' : 'suspended',
                  }),
                }),
              )
            }
          >
            {suspended ? 'Reactivate' : 'Suspend'}
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              setConfirming(!confirming);
              setTyped('');
            }}
          >
            Delete
          </Button>
        </div>
      </div>
      {confirming ? (
        <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm">
          <p>
            This permanently deletes <strong>{school.name}</strong> and every
            record in it: students, fees, marks, attendance and documents. It
            cannot be undone. Suspend the school instead if you may need it
            again.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-64">
              <Field
                label={`Type ${school.slug} to confirm`}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
            <Button
              variant="danger"
              disabled={busy || typed !== school.slug}
              onClick={() =>
                act(() =>
                  apiFetch(`/platform/schools/${school.id}`, {
                    method: 'DELETE',
                    body: JSON.stringify({ confirmSlug: typed }),
                  }),
                )
              }
            >
              Delete forever
            </Button>
          </div>
        </div>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </li>
  );
}
