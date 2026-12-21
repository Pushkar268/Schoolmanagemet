'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  SUPPORT_CAPABILITIES,
  SUPPORT_CAPABILITY_LABELS,
  type AddSupportStaffResponse,
  type MeResponse,
  type PlatformSchoolDto,
  type SupportCapability,
  type SupportStaffDto,
} from '@school/types';
import { addSupportStaffSchema, createSchoolSchema } from '@school/validation';
import { SchoolUsers } from '@/components/school-users';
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
 * access, suspend or reactivate, delete, and manage the support team. The
 * support team (ADR-009, ADR-010) sees the schools list and Open, and the
 * Users panel when allowed to add users.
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
        if (!data.user.isPlatformAdmin && !data.user.isSupportStaff) {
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

  const isAdmin = Boolean(me?.user.isPlatformAdmin);
  // Support staff with the "add users" tick (ADR-010) get the Users panel too.
  const canAddUsers =
    isAdmin || Boolean(me?.user.supportCapabilities.includes('users'));

  function open(slug: string, path = '/dashboard') {
    setSelectedSchool(slug);
    router.push(path);
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <p className="font-semibold">
              {me && !isAdmin ? 'Support console' : 'Super admin console'}
            </p>
            <p className="text-sm text-muted">
              {me
                ? `${me.user.name} · ${isAdmin ? 'full access to every school' : 'access to every active school'}`
                : ' '}
            </p>
          </div>
          <div className="flex items-center gap-1 text-sm">
            <Link
              href="/profile"
              className="rounded-lg px-3 py-2 text-brand hover:bg-brand/5"
            >
              My profile
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
        <ErrorText>{error}</ErrorText>
        {isAdmin ? (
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
                    canManage={isAdmin}
                    canAddUsers={canAddUsers}
                  />
                ))}
              </ul>
            )}
          </Card>
        ) : null}
        {isAdmin ? <SupportTeam /> : null}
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
  canManage,
  canAddUsers,
}: {
  school: PlatformSchoolDto;
  onOpen: (slug: string, path?: string) => void;
  onChanged: () => void;
  /** Super admin only; the support team just opens schools. */
  canManage: boolean;
  /** Super admin, or support staff allowed to add users. */
  canAddUsers: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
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
          <Button
            variant="outline"
            disabled={!canManage && suspended}
            onClick={() => onOpen(school.slug)}
          >
            Open
          </Button>
          {canAddUsers ? (
            <Button
              variant={showUsers ? 'primary' : 'outline'}
              disabled={!canManage && suspended}
              onClick={() => setShowUsers(!showUsers)}
            >
              Users
            </Button>
          ) : null}
          {canManage ? (
            <>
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
            </>
          ) : null}
        </div>
      </div>
      {showUsers && canAddUsers ? (
        <SchoolUsers schoolSlug={school.slug} />
      ) : null}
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

/** The support team (ADR-009): add by email, remove access. Super admin only. */
function SupportTeam() {
  const [staff, setStaff] = useState<SupportStaffDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<AddSupportStaffResponse | null>(null);

  const load = useCallback(() => {
    apiFetch<SupportStaffDto[]>('/platform/support-staff')
      .then(setStaff)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);
  useEffect(load, [load]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setAdded(null);
    const form = e.currentTarget;
    const data = new FormData(form);
    const parsed = addSupportStaffSchema.safeParse({
      name: data.get('name'),
      email: data.get('email'),
      capabilities: data.getAll('capabilities'),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<AddSupportStaffResponse>(
        '/platform/support-staff',
        { method: 'POST', body: JSON.stringify(parsed.data) },
      );
      setAdded(res);
      form.reset();
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(person: SupportStaffDto) {
    setError(null);
    setBusy(true);
    try {
      await apiFetch(`/platform/support-staff/${person.userId}`, {
        method: 'DELETE',
      });
      if (added?.userId === person.userId) setAdded(null);
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle>Support team</SectionTitle>
      <p className="mb-4 text-sm text-muted">
        Support staff can open any active school and see everything. Tick what
        else each person may do; changes apply on their next click.
      </p>
      <form onSubmit={add} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Name" name="name" required />
        <Field label="Email" name="email" type="email" required />
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm sm:col-span-3">
          <legend className="mb-1 font-medium">Access</legend>
          <span className="text-muted">Read everything (always)</span>
          {SUPPORT_CAPABILITIES.map((c) => (
            <label key={c} className="flex items-center gap-2">
              <input type="checkbox" name="capabilities" value={c} />
              {SUPPORT_CAPABILITY_LABELS[c]}
            </label>
          ))}
        </fieldset>
        <div className="flex items-end sm:col-start-3 sm:row-start-1">
          <Button type="submit" disabled={busy}>
            Add to support team
          </Button>
        </div>
      </form>
      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>
      {added ? (
        <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm">
          {added.name} is on the support team.{' '}
          {added.temporaryPassword ? (
            <>
              Temporary password{' '}
              <code className="rounded bg-white px-1">
                {added.temporaryPassword}
              </code>{' '}
              (shown once; they can change it on My profile).
            </>
          ) : (
            'They sign in with their existing password.'
          )}
        </p>
      ) : null}
      {staff === null ? (
        <p className="mt-4 text-sm text-muted">Loading…</p>
      ) : staff.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Nobody on the team yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {staff.map((person) => (
            <li
              key={person.userId}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="font-medium">{person.name}</p>
                <p className="text-sm text-muted">{person.email}</p>
              </div>
              <AccessTicks person={person} onSaved={load} />
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => remove(person)}
              >
                Remove access
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** One support team member's ticks; each change saves at once (ADR-010). */
function AccessTicks({
  person,
  onSaved,
}: {
  person: SupportStaffDto;
  onSaved: () => void;
}) {
  const [capabilities, setCapabilities] = useState<SupportCapability[]>(
    person.capabilities,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function toggle(c: SupportCapability, on: boolean) {
    const next = on
      ? [...capabilities, c]
      : capabilities.filter((x) => x !== c);
    const previous = capabilities;
    setCapabilities(next);
    setError(null);
    setSaved(false);
    setBusy(true);
    try {
      const res = await apiFetch<SupportStaffDto>(
        `/platform/support-staff/${person.userId}`,
        { method: 'PATCH', body: JSON.stringify({ capabilities: next }) },
      );
      setCapabilities(res.capabilities);
      setSaved(true);
      onSaved();
    } catch (err) {
      setCapabilities(previous);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <span className="text-muted">Read</span>
        {SUPPORT_CAPABILITIES.map((c) => (
          <label key={c} className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={capabilities.includes(c)}
              disabled={busy}
              onChange={(e) => toggle(c, e.target.checked)}
            />
            {SUPPORT_CAPABILITY_LABELS[c]}
          </label>
        ))}
      </div>
      {saved ? <span className="text-xs text-green-700">Saved.</span> : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
