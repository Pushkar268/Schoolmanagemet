'use client';

import { Avatar, ProfileLink } from '@/components/avatar';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  SUPPORT_CAPABILITIES,
  SUPPORT_CAPABILITY_LABELS,
  type AddSupportStaffResponse,
  type MeResponse,
  type PlatformSchoolDto,
  type SupportCapability,
  type SupportStaffDto,
} from '@school/types';
import { appName } from '@school/ui';
import { addSupportStaffSchema, createSchoolSchema } from '@school/validation';
import { LoginBackdrop } from '@/components/login-backdrop';
import { SchoolUsers } from '@/components/school-users';
import { Badge, Button, Card, ErrorText, Field } from '@/components/ui';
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

  const stats = useMemo(() => {
    if (!schools) return null;
    const suspended = schools.filter((s) => s.status === 'suspended').length;
    return {
      total: schools.length,
      active: schools.length - suspended,
      suspended,
      people: schools.reduce((sum, s) => sum + s.memberCount, 0),
    };
  }, [schools]);

  const name = me?.user.name.trim() ?? '';

  return (
    <div className="flex flex-1 flex-col bg-[radial-gradient(circle,#dbe3ee_1px,transparent_1px)] [background-size:22px_22px]">
      <section className="relative isolate overflow-hidden pb-28 text-white">
        <LoginBackdrop />
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
              <Icon name="shield" className="h-5 w-5" />
            </span>
            <div>
              <p className="leading-tight font-semibold">{appName}</p>
              <p className="text-xs text-blue-100">
                {me && !isAdmin ? 'Support console' : 'Super admin console'}
              </p>
            </div>
          </div>
          <div className="flex items-center rounded-full bg-white p-0.5 shadow-lg shadow-blue-950/20">
            <ProfileLink />
          </div>
        </header>
        <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:pt-10">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-50 ring-1 ring-white/20 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            {me
              ? isAdmin
                ? 'Full access to every school'
                : 'Access to every active school'
              : 'Loading…'}
          </span>
          <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            {name ? `Welcome back, ${name}` : 'Welcome back'}
          </h1>
          <p className="mt-2 max-w-xl text-blue-100">
            {me && !isAdmin
              ? 'Open any active school to help its staff, parents and students.'
              : 'Create schools, open any of them with full access, and manage who is on the support team.'}
          </p>
        </div>
      </section>

      <main className="relative mx-auto -mt-20 flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pb-12">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatTile
            icon="school"
            tone="bg-blue-50 text-brand"
            label="Schools"
            value={stats?.total}
          />
          <StatTile
            icon="check"
            tone="bg-emerald-50 text-emerald-700"
            label="Active"
            value={stats?.active}
          />
          <StatTile
            icon="pause"
            tone="bg-amber-50 text-amber-700"
            label="Suspended"
            value={stats?.suspended}
          />
          <StatTile
            icon="users"
            tone="bg-violet-50 text-violet-700"
            label="People"
            value={stats?.people}
          />
        </div>

        <ErrorText>{error}</ErrorText>

        {created ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm sm:flex-row sm:items-start">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Icon name="check" className="h-5 w-5" />
            </span>
            <div className="flex-1">
              <p className="font-semibold text-emerald-900">
                {created.school.name} is ready.
              </p>
              <p className="mt-1 text-sm text-emerald-900/80">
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
            </div>
          </div>
        ) : null}

        <div
          className={`grid items-start gap-6 ${isAdmin ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}
        >
          <Card className="shadow-md shadow-slate-900/5">
            <PanelTitle
              icon="school"
              title="Schools"
              subtitle={
                schools
                  ? `${schools.length} ${schools.length === 1 ? 'school' : 'schools'} on the platform`
                  : 'Every school on the platform'
              }
            />
            {me && !schools && !error ? (
              <p className="text-sm text-muted">Loading schools…</p>
            ) : null}
            {schools ? (
              <SchoolList
                schools={schools}
                onOpen={open}
                onChanged={load}
                canManage={isAdmin}
                canAddUsers={canAddUsers}
              />
            ) : null}
          </Card>
          {isAdmin ? (
            <div className="lg:sticky lg:top-6">
              <CreateSchool
                onCreated={(c) => {
                  setCreated(c);
                  load();
                }}
              />
            </div>
          ) : null}
        </div>

        {isAdmin ? <SupportTeam /> : null}
      </main>
    </div>
  );
}

const ICONS: Record<string, ReactNode> = {
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" />,
  school: <path d="M3 21h18M5 21V10l7-5 7 5v11M10 21v-5h4v5M12 10.5v.01" />,
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l2.5 2.5L16 9.5" />
    </>
  ),
  pause: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </>
  ),
  users: (
    <path d="M16 20v-1a4 4 0 00-4-4H6a4 4 0 00-4 4v1M9 11a4 4 0 100-8 4 4 0 000 8zM22 20v-1a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </>
  ),
  headset: (
    <path d="M4 14v-2a8 8 0 0116 0v2M4 14h3v6H5a1 1 0 01-1-1zM20 14h-3v6h2a1 1 0 001-1zM17 20c0 1-2 2-5 2" />
  ),
};

function Icon({ name, className = '' }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {ICONS[name]}
    </svg>
  );
}

function StatTile({
  icon,
  tone,
  label,
  value,
}: {
  icon: string;
  tone: string;
  label: string;
  value: number | undefined;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/60 bg-white/95 p-4 shadow-lg shadow-blue-950/10 backdrop-blur sm:p-5">
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tone}`}
      >
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-2xl leading-none font-semibold tabular-nums">
          {value ?? '–'}
        </p>
        <p className="mt-1 truncate text-xs text-muted sm:text-sm">{label}</p>
      </div>
    </div>
  );
}

function PanelTitle({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand/10 text-brand">
          <Icon name={icon} className="h-[18px] w-[18px]" />
        </span>
        <div>
          <h2 className="leading-tight font-semibold">{title}</h2>
          {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
        </div>
      </div>
      {action}
    </div>
  );
}

function SchoolList({
  schools,
  ...rowProps
}: {
  schools: PlatformSchoolDto[];
  onOpen: (slug: string, path?: string) => void;
  onChanged: () => void;
  canManage: boolean;
  canAddUsers: boolean;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q
    ? schools.filter(
        (s) =>
          s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q),
      )
    : schools;

  if (schools.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line px-6 py-10 text-center">
        <p className="font-medium">No schools yet</p>
        <p className="mt-1 text-sm text-muted">
          Schools you create appear here.
        </p>
      </div>
    );
  }

  return (
    <>
      {schools.length > 3 ? (
        <label className="relative mb-3 block">
          <span className="sr-only">Find a school</span>
          <Icon
            name="search"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a school by name or address"
            className="h-11 w-full rounded-lg border border-line bg-canvas pr-3 pl-9 text-base outline-none focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/20"
          />
        </label>
      ) : null}
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">
          No school matches “{query}”.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((s) => (
            <SchoolRow key={s.id} school={s} {...rowProps} />
          ))}
        </ul>
      )}
    </>
  );
}

const SCHOOL_TILE_TONES = [
  'from-blue-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-400 to-orange-500',
  'from-fuchsia-500 to-purple-600',
  'from-sky-400 to-cyan-600',
  'from-rose-400 to-pink-600',
];

function schoolTone(slug: string): string {
  let hash = 0;
  for (const ch of slug) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SCHOOL_TILE_TONES[hash % SCHOOL_TILE_TONES.length]!;
}

function schoolInitials(name: string): string {
  const words = name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z0-9]/.test(w) && !/^(of|the|and)$/i.test(w));
  return (
    words
      .slice(0, 2)
      .map((w) => w[0])
      .join('') || '?'
  ).toUpperCase();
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
    <Card className="shadow-md shadow-slate-900/5">
      <PanelTitle
        icon="plus"
        title="Create a school"
        subtitle="Its first admin gets a sign-in"
      />
      <form onSubmit={submit} className="grid gap-4">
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
        <div className="flex flex-col gap-2">
          <Button type="submit" disabled={busy} className="w-full">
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
    <li
      className={`flex flex-col gap-3 rounded-xl border p-4 transition-colors ${suspended ? 'border-amber-200 bg-amber-50/40' : 'border-line hover:border-brand/30 hover:bg-blue-50/30'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-sm font-semibold text-white shadow-sm ${schoolTone(school.slug)} ${suspended ? 'grayscale' : ''}`}
          >
            {schoolInitials(school.name)}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              {school.name}
              {suspended ? (
                <Badge tone="warn">Suspended</Badge>
              ) : (
                <Badge tone="good">Active</Badge>
              )}
            </p>
            <p className="text-sm text-muted">
              {school.slug} · {school.memberCount} people · since{' '}
              {formatDate(school.createdAt.slice(0, 10))}
            </p>
          </div>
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
    <Card className="shadow-md shadow-slate-900/5">
      <PanelTitle
        icon="headset"
        title="Support team"
        subtitle="Support staff can open any active school and see everything. Tick what else each person may do; changes apply on their next click."
      />
      <form
        onSubmit={add}
        className="grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-[1fr_1fr_auto]"
      >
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
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={person.name} image={null} />
                <div className="min-w-0">
                  <p className="font-medium">{person.name}</p>
                  <p className="truncate text-sm text-muted">{person.email}</p>
                </div>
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
