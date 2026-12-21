'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  OTP_ROLES,
  ROLE_LABELS,
  SCHOOL_ROLES,
  type SchoolRole,
} from '@school/types';
import { addMemberSchema } from '@school/validation';
import { Button, ErrorText, Field, SelectField } from '@/components/ui';
import { apiFetch, errorMessage } from '@/lib/api';

interface Member {
  userId: string;
  name: string;
  email: string | null;
  phoneNumber: string | null;
  role: SchoolRole;
}

interface Added {
  name: string;
  role: SchoolRole;
  alreadyMember: boolean;
  temporaryPassword: string | null;
}

/**
 * People at one school and adding someone with a role. Used by the super
 * admin console for any school (the super admin holds users.manage
 * everywhere); the API audits every new role.
 */
export function SchoolUsers({ schoolSlug }: { schoolSlug: string }) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<SchoolRole>('teacher');
  const [added, setAdded] = useState<Added | null>(null);
  const usesOtp = OTP_ROLES.includes(role);

  const load = useCallback(() => {
    apiFetch<Member[]>('/school/members', { school: schoolSlug })
      .then(setMembers)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [schoolSlug]);
  useEffect(load, [load]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setAdded(null);
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const parsed = addMemberSchema.safeParse({
      name: data.name,
      role,
      ...(usesOtp ? { phoneNumber: data.contact } : { email: data.contact }),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<Omit<Added, 'name'>>('/school/members', {
        method: 'POST',
        school: schoolSlug,
        body: JSON.stringify(parsed.data),
      });
      setAdded({ ...res, name: parsed.data.name });
      form.reset();
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-line bg-canvas p-4">
      <form
        onSubmit={add}
        className="grid gap-3 sm:grid-cols-[1fr_1fr_12rem_auto]"
      >
        <Field label="Name" name="name" required />
        <Field
          key={usesOtp ? 'phone' : 'email'}
          label={usesOtp ? 'Mobile number' : 'Email'}
          name="contact"
          type={usesOtp ? 'tel' : 'email'}
          placeholder={usesOtp ? '98XXXXXXXX' : 'name@school.in'}
          required
        />
        <SelectField
          label="Role"
          value={role}
          onChange={(e) => setRole(e.target.value as SchoolRole)}
        >
          {SCHOOL_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </SelectField>
        <div className="flex items-end">
          <Button type="submit" disabled={busy}>
            {busy ? 'Adding…' : 'Add user'}
          </Button>
        </div>
      </form>
      <ErrorText>{error}</ErrorText>
      {added ? (
        <p className="rounded-lg bg-green-50 p-3 text-sm">
          {added.alreadyMember
            ? `${added.name} already had the ${ROLE_LABELS[added.role]} role here.`
            : `${added.name} is now ${ROLE_LABELS[added.role]} at this school.`}{' '}
          {added.temporaryPassword ? (
            <>
              Temporary password{' '}
              <code className="rounded bg-white px-1">
                {added.temporaryPassword}
              </code>{' '}
              (shown once; they can change it on My profile).
            </>
          ) : OTP_ROLES.includes(added.role) ? (
            'They sign in with a one-time code sent to their mobile.'
          ) : (
            'They sign in with their existing password.'
          )}
        </p>
      ) : null}
      {members === null ? (
        <p className="text-sm text-muted">Loading people…</p>
      ) : members.length === 0 ? (
        <p className="text-sm text-muted">Nobody at this school yet.</p>
      ) : (
        <ul className="divide-y divide-line text-sm">
          {members.map((m) => (
            <li
              key={`${m.userId}-${m.role}`}
              className="flex flex-wrap justify-between gap-2 py-2"
            >
              <span>
                <span className="font-medium">{m.name}</span>{' '}
                <span className="text-muted">· {m.email ?? m.phoneNumber}</span>
              </span>
              <span className="text-muted">{ROLE_LABELS[m.role]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
