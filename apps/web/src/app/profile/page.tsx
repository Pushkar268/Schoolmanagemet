'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ROLE_LABELS,
  SUPPORT_CAPABILITY_LABELS,
  type MeResponse,
} from '@school/types';
import { changePasswordSchema, updateProfileSchema } from '@school/validation';
import { Avatar } from '@/components/avatar';
import { SignOutButton } from '@/components/sign-out-button';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
} from '@/components/ui';
import { ApiError, apiFetch, errorMessage } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { patchMe, setMe, useMe } from '@/lib/use-me';

/**
 * The signed-in person's own profile (ADR-009): who they are, their roles,
 * their name, and changing their password.
 */
export default function ProfilePage() {
  const router = useRouter();
  const me = useMe();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Always fresh here, and shared with the header icon.
    apiFetch<MeResponse>('/me')
      .then(setMe)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) router.replace('/login');
        else setError('Could not load your profile. Please try again.');
      });
  }, [router]);

  const back =
    me?.user.isPlatformAdmin || me?.user.isSupportStaff
      ? { href: '/platform', label: 'Back to the console' }
      : { href: '/dashboard', label: 'Back to my school' };

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4">
          <div>
            <p className="font-semibold">My profile</p>
            {me ? (
              <Link href={back.href} className="text-sm text-brand">
                {back.label}
              </Link>
            ) : null}
          </div>
          <div className="flex items-center gap-3">
            {me ? <Avatar name={me.user.name} image={me.user.image} /> : null}
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
        <ErrorText>{error}</ErrorText>
        {!me && !error ? <p className="text-muted">Loading…</p> : null}
        {me ? (
          <>
            <PhotoCard name={me.user.name} image={me.user.image} />
            <Details me={me} />
            <NameForm
              name={me.user.name}
              onSaved={(name) => patchMe({ name })}
            />
            {me.user.hasPassword ? (
              <PasswordForm />
            ) : (
              <Card>
                <SectionTitle>Password</SectionTitle>
                <p className="text-sm text-muted">
                  You sign in with a one-time code sent to your mobile number,
                  so there is no password to change.
                </p>
              </Card>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}

function Details({ me }: { me: MeResponse }) {
  return (
    <Card>
      <SectionTitle>About you</SectionTitle>
      <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted">Name</dt>
        <dd className="font-medium">{me.user.name}</dd>
        {me.user.email ? (
          <>
            <dt className="text-muted">Email</dt>
            <dd>{me.user.email}</dd>
          </>
        ) : null}
        {me.user.phoneNumber ? (
          <>
            <dt className="text-muted">Mobile number</dt>
            <dd>{me.user.phoneNumber}</dd>
          </>
        ) : null}
        {me.user.isPlatformAdmin || me.user.isSupportStaff ? (
          <>
            <dt className="text-muted">Access</dt>
            <dd>
              {me.user.isPlatformAdmin ? (
                <Badge>Super admin</Badge>
              ) : (
                <Badge>
                  Support team · every active school:{' '}
                  {['Read everything']
                    .concat(
                      me.user.supportCapabilities.map(
                        (c) => SUPPORT_CAPABILITY_LABELS[c],
                      ),
                    )
                    .join(', ')}
                </Badge>
              )}
            </dd>
          </>
        ) : null}
        {me.memberships.length > 0 ? (
          <>
            <dt className="text-muted">Schools</dt>
            <dd>
              <ul className="flex flex-col gap-1">
                {me.memberships.map((m) => (
                  <li key={m.school.id}>
                    {m.school.name}{' '}
                    <span className="text-muted">
                      · {m.roles.map((r) => ROLE_LABELS[r]).join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            </dd>
          </>
        ) : null}
      </dl>
      <p className="mt-4 text-xs text-muted">
        To change your email or mobile number, ask your school office.
      </p>
    </Card>
  );
}

function NameForm({
  name,
  onSaved,
}: {
  name: string;
  onSaved: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const parsed = updateProfileSchema.safeParse({ name: value });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your name');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ name: string; image: string | null }>(
        '/me',
        {
          method: 'PATCH',
          body: JSON.stringify(parsed.data),
        },
      );
      setValue(res.name);
      onSaved(res.name);
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <SectionTitle>Your name</SectionTitle>
      <form onSubmit={submit} className="flex flex-col gap-4 sm:max-w-md">
        <Field
          label="Name"
          value={value}
          autoComplete="name"
          required
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
        />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy || value.trim() === name}>
            {busy ? 'Saving…' : 'Save name'}
          </Button>
          {saved ? (
            <span className="text-sm text-green-700">Saved.</span>
          ) : null}
          <ErrorText>{error}</ErrorText>
        </div>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setDone(false);
    const form = e.currentTarget;
    const parsed = changePasswordSchema.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    const { error: authError } = await authClient.changePassword({
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (authError) {
      setError(
        authError.code === 'INVALID_PASSWORD'
          ? 'Your current password is not right'
          : (authError.message ?? 'Could not change your password'),
      );
      return;
    }
    form.reset();
    setDone(true);
  }

  return (
    <Card>
      <SectionTitle>Change password</SectionTitle>
      <form onSubmit={submit} className="flex flex-col gap-4 sm:max-w-md">
        <Field
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
        <Field
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters"
          minLength={8}
          required
        />
        <Field
          label="New password again"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Changing…' : 'Change password'}
          </Button>
          <ErrorText>{error}</ErrorText>
        </div>
        {done ? (
          <p className="text-sm text-green-700">
            Password changed. You have been signed out on your other devices.
          </p>
        ) : null}
      </form>
    </Card>
  );
}

/** Shrinks a picture to a 256-pixel square JPEG data URL (centre crop). */
async function toSquareDataUrl(file: File, size = 256): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot resize pictures');
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    size,
    size,
  );
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

function PhotoCard({ name, image }: { name: string; image: string | null }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(next: string | null) {
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ name: string; image: string | null }>(
        '/me',
        { method: 'PATCH', body: JSON.stringify({ image: next }) },
      );
      patchMe({ image: res.image });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose a photo (PNG, JPEG or WebP)');
      return;
    }
    try {
      await save(await toSquareDataUrl(file));
    } catch {
      setError('Could not read that picture. Try another one.');
    }
  }

  return (
    <Card>
      <SectionTitle>Photo</SectionTitle>
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={name} image={image} size={88} />
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <label
              className={`inline-flex h-10 cursor-pointer items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand/90 ${busy ? 'pointer-events-none opacity-60' : ''}`}
            >
              {image ? 'Change photo' : 'Upload photo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  void choose(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {image ? (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => void save(null)}
              >
                Remove photo
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted">
            Shown in the top corner instead of your initials.
          </p>
          <ErrorText>{error}</ErrorText>
        </div>
      </div>
    </Card>
  );
}
