'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  rupeesToPaise,
  type AcademicYearDto,
  type ClassDto,
  type FeeHeadDto,
  type FeeStructureDto,
} from '@school/types';
import { feeHeadSchema, feeStructureSchema } from '@school/validation';
import { FeesNav, money, useFeesStaff } from '@/components/fees';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { useSchool } from '@/lib/use-school';

function Heads({
  heads,
  canEdit,
  onChange,
}: {
  heads: FeeHeadDto[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = feeHeadSchema.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    try {
      await schoolFetch('/fees/setup/heads', 'POST', parsed.data);
      form.reset();
      setError(null);
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function toggle(h: FeeHeadDto) {
    try {
      await schoolFetch(`/fees/setup/heads/${h.id}`, 'PATCH', {
        active: !h.active,
      });
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card>
      <SectionTitle>Fee heads</SectionTitle>
      <p className="mb-3 text-sm text-muted">
        The kinds of charge: tuition, transport, exam, admission.
      </p>
      <ul className="mb-4 flex flex-wrap gap-2">
        {heads.map((h) => (
          <li
            key={h.id}
            className="flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm"
          >
            {h.name}
            {!h.active ? <Badge>Not in use</Badge> : null}
            {canEdit ? (
              <button
                type="button"
                className="text-xs text-brand hover:underline"
                onClick={() => toggle(h)}
              >
                {h.active ? 'Retire' : 'Use again'}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Field
              label="New fee head"
              name="name"
              placeholder="Transport"
              required
            />
          </div>
          <Button type="submit" variant="outline">
            Add
          </Button>
        </form>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

function NewStructure({
  onCreated,
}: {
  onCreated: (s: FeeStructureDto) => void;
}) {
  const [years, setYears] = useState<AcademicYearDto[]>([]);
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    schoolFetch<AcademicYearDto[]>('/setup/academic-years')
      .then(setYears)
      .catch(() => setYears([]));
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch(() => setClasses([]));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const klass = classes.find((c) => c.id === data.classId);
    const year = years.find((y) => y.id === data.academicYearId);
    const parsed = feeStructureSchema.safeParse({
      name: data.name || `${klass?.name ?? ''} ${year?.name ?? ''}`.trim(),
      academicYearId: data.academicYearId,
      classId: data.classId,
      lateFinePaise: data.lateFine ? (rupeesToPaise(data.lateFine) ?? -1) : 0,
      lateFineGraceDays: Number(data.graceDays || 0),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    try {
      onCreated(
        await schoolFetch<FeeStructureDto>(
          '/fees/setup/structures',
          'POST',
          parsed.data,
        ),
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <SelectField
        label="Academic year"
        name="academicYearId"
        defaultValue={years.find((y) => y.isCurrent)?.id}
        key={years.length}
      >
        {years.map((y) => (
          <option key={y.id} value={y.id}>
            {y.name}
          </option>
        ))}
      </SelectField>
      <SelectField label="Class" name="classId">
        {classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </SelectField>
      <Field
        label="Name (optional)"
        name="name"
        placeholder="Class 1 fees 2026-27"
      />
      <Field
        label="Late fine per instalment (₹)"
        name="lateFine"
        inputMode="decimal"
        placeholder="0"
      />
      <Field
        label="Days of grace before the fine"
        name="graceDays"
        type="number"
        min={0}
        placeholder="0"
      />
      <div className="flex items-end gap-3">
        <Button type="submit">Create structure</Button>
      </div>
      <div className="sm:col-span-3">
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function FeeSetup() {
  const { can } = useSchool();
  const router = useRouter();
  const staff = useFeesStaff();
  const canEdit = can('fees.structure.manage');
  const [heads, setHeads] = useState<FeeHeadDto[]>([]);
  const [structures, setStructures] = useState<FeeStructureDto[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lateFineResult, setLateFineResult] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<FeeHeadDto[]>('/fees/setup/heads')
      .then(setHeads)
      .catch((e: unknown) => setError(errorMessage(e)));
    schoolFetch<FeeStructureDto[]>('/fees/setup/structures')
      .then(setStructures)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);
  useEffect(() => {
    if (staff) load();
  }, [staff, load]);

  if (!staff) return <NotAllowed />;

  async function applyFines() {
    try {
      const r = await schoolFetch<{ fined: number; finePaise: number }>(
        '/fees/late-fines',
        'POST',
        {},
      );
      setLateFineResult(
        r.fined === 0
          ? 'No invoices are past their grace days without a fine.'
          : `Added ${money(r.finePaise)} in late fines to ${r.fined} invoices.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Fee setup</h1>
      <FeesNav />
      <ErrorText>{error}</ErrorText>
      <Heads heads={heads} canEdit={canEdit} onChange={load} />
      <Card>
        <SectionTitle
          action={
            canEdit ? (
              <Button variant="outline" onClick={() => setAdding((a) => !a)}>
                {adding ? 'Close' : 'New structure'}
              </Button>
            ) : null
          }
        >
          Fee structures
        </SectionTitle>
        <p className="mb-3 text-sm text-muted">
          What each class pays in a year, and when.
        </p>
        {adding ? (
          <div className="mb-6">
            <NewStructure
              onCreated={(s) => router.push(`/fees/setup/${s.id}`)}
            />
          </div>
        ) : null}
        {structures && structures.length === 0 ? (
          <p className="text-sm text-muted">No fee structures yet.</p>
        ) : null}
        {structures && structures.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">Structure</th>
                <th className="py-2 pr-3 font-medium">Year</th>
                <th className="py-2 pr-3 font-medium">Instalments</th>
                <th className="py-2 pr-3 text-right font-medium">
                  Per student
                </th>
                <th className="py-2 text-right font-medium">Invoices</th>
              </tr>
            </thead>
            <tbody>
              {structures.map((s) => (
                <tr key={s.id} className="border-t border-line">
                  <td className="py-2 pr-3">
                    <Link
                      href={`/fees/setup/${s.id}`}
                      className="font-medium text-brand hover:underline"
                    >
                      {s.name}
                    </Link>
                    <span className="block text-xs text-muted">
                      {s.className}
                    </span>
                  </td>
                  <td className="py-2 pr-3">{s.academicYearName}</td>
                  <td className="py-2 pr-3">
                    {s.instalments.map((i) => i.name).join(', ') || '—'}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {money(s.annualPaise)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {s.invoiceCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Card>
      {canEdit ? (
        <Card>
          <SectionTitle>Late fines</SectionTitle>
          <p className="mb-3 text-sm text-muted">
            Adds each structure&apos;s late fine once to every unpaid instalment
            past its grace days.
          </p>
          <Button variant="outline" onClick={applyFines}>
            Apply late fines now
          </Button>
          {lateFineResult ? (
            <p className="mt-3 text-sm">{lateFineResult}</p>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

export default function FeeSetupPage() {
  return (
    <SchoolShell>
      <FeeSetup />
    </SchoolShell>
  );
}
