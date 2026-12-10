'use client';

import { GUARDIAN_RELATIONS } from '@school/types';
import type { GuardianFormInput } from '@school/validation';
import { Button, Field, SelectField } from '@/components/ui';
import { humanize } from '@/lib/format';

export type GuardianDraft = {
  name: string;
  relation: GuardianFormInput['relation'];
  phoneNumber: string;
  email: string;
  occupation: string;
  isPrimary: boolean;
};

export const emptyGuardian = (
  relation: GuardianDraft['relation'],
): GuardianDraft => ({
  name: '',
  relation,
  phoneNumber: '',
  email: '',
  occupation: '',
  isPrimary: false,
});

/** One to three parents or guardians, one of them the main contact. */
export function GuardianFields({
  value,
  onChange,
}: {
  value: GuardianDraft[];
  onChange: (next: GuardianDraft[]) => void;
}) {
  const set = (i: number, patch: Partial<GuardianDraft>) =>
    onChange(value.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  return (
    <div className="flex flex-col gap-4">
      {value.map((g, i) => (
        <fieldset key={i} className="rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium">
            Parent or guardian {i + 1}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Name"
              value={g.name}
              onChange={(e) => set(i, { name: e.target.value })}
              required
            />
            <SelectField
              label="Relation"
              value={g.relation}
              onChange={(e) =>
                set(i, {
                  relation: e.target.value as GuardianDraft['relation'],
                })
              }
            >
              {GUARDIAN_RELATIONS.map((r) => (
                <option key={r} value={r}>
                  {humanize(r)}
                </option>
              ))}
            </SelectField>
            <Field
              label="Mobile number"
              inputMode="tel"
              value={g.phoneNumber}
              onChange={(e) => set(i, { phoneNumber: e.target.value })}
              required
            />
            <Field
              label="Email (optional)"
              type="email"
              value={g.email}
              onChange={(e) => set(i, { email: e.target.value })}
            />
            <Field
              label="Occupation (optional)"
              value={g.occupation}
              onChange={(e) => set(i, { occupation: e.target.value })}
            />
            <label className="flex items-center gap-2 self-end pb-3 text-sm">
              <input
                type="radio"
                name="primary-guardian"
                checked={g.isPrimary}
                onChange={() =>
                  onChange(value.map((x, j) => ({ ...x, isPrimary: j === i })))
                }
              />
              Main contact
            </label>
          </div>
          {value.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              className="mt-2"
              onClick={() => onChange(value.filter((_, j) => j !== i))}
            >
              Remove
            </Button>
          ) : null}
        </fieldset>
      ))}
      {value.length < 3 ? (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => onChange([...value, emptyGuardian('mother')])}
        >
          Add another parent or guardian
        </Button>
      ) : null}
    </div>
  );
}
