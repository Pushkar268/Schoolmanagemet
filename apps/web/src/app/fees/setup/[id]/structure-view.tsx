'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  rupeesToPaise,
  type FeeHeadDto,
  type FeeStructureDto,
} from '@school/types';
import { feeInstalmentSchema } from '@school/validation';
import { FeesNav, money, useFeesStaff } from '@/components/fees';
import { NotAllowed } from '@/components/school-shell';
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
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

export function StructureView() {
  const { id } = useParams<{ id: string }>();
  const { can } = useSchool();
  const staff = useFeesStaff();
  const canEdit = can('fees.structure.manage');
  // Only the super admin deletes (ADR-008).
  const canDelete = can('records.delete');
  const [structure, setStructure] = useState<FeeStructureDto | null>(null);
  const [heads, setHeads] = useState<FeeHeadDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    schoolFetch<FeeStructureDto>(`/fees/setup/structures/${id}`)
      .then(setStructure)
      .catch((e: unknown) => setError(errorMessage(e)));
    schoolFetch<FeeHeadDto[]>('/fees/setup/heads')
      .then(setHeads)
      .catch(() => setHeads([]));
  }, [id]);
  useEffect(() => {
    if (staff) load();
  }, [staff, load]);

  if (!staff) return <NotAllowed />;
  if (!structure)
    return error ? (
      <ErrorText>{error}</ErrorText>
    ) : (
      <p className="text-muted">Loading…</p>
    );

  const run = async (fn: () => Promise<FeeStructureDto | void>) => {
    setError(null);
    try {
      const next = await fn();
      if (next) setStructure(next);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  async function addInstalment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = feeInstalmentSchema.safeParse(
      Object.fromEntries(new FormData(form)),
    );
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the form');
      return;
    }
    await run(() =>
      schoolFetch(
        `/fees/setup/structures/${id}/instalments`,
        'POST',
        parsed.data,
      ),
    );
    form.reset();
  }

  async function addItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const amountPaise = rupeesToPaise(data.amount ?? '');
    if (!amountPaise) {
      setError('Enter the amount in rupees');
      return;
    }
    await run(() =>
      schoolFetch(`/fees/setup/structures/${id}/items`, 'POST', {
        instalmentId: data.instalmentId,
        feeHeadId: data.feeHeadId,
        amountPaise,
        newAdmissionsOnly: data.newAdmissionsOnly === 'on',
      }),
    );
    form.reset();
  }

  async function changeAmount(itemId: string, text: string, current: number) {
    const amountPaise = rupeesToPaise(text);
    if (!amountPaise || amountPaise === current) return;
    await run(() =>
      schoolFetch(`/fees/setup/items/${itemId}`, 'PATCH', { amountPaise }),
    );
  }

  async function saveFine(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const lateFinePaise = data.lateFine ? rupeesToPaise(data.lateFine) : 0;
    if (lateFinePaise === null) {
      setError('Enter the fine in rupees');
      return;
    }
    await run(() =>
      schoolFetch(`/fees/setup/structures/${id}`, 'PATCH', {
        lateFinePaise,
        lateFineGraceDays: Number(data.graceDays || 0),
      }),
    );
  }

  async function generate() {
    setBusy(true);
    setResult(null);
    try {
      const r = await schoolFetch<{ created: number; students: number }>(
        `/fees/setup/structures/${id}/generate-invoices`,
        'POST',
      );
      setResult(
        r.created === 0
          ? `Every one of the ${r.students} students already has these invoices.`
          : `Raised ${r.created} invoices for ${r.students} students.`,
      );
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const activeHeads = heads.filter((h) => h.active);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">{structure.name}</h1>
        <p className="text-sm text-muted">
          {structure.className} · {structure.academicYearName} ·{' '}
          {money(structure.annualPaise)} per student for the year ·{' '}
          {structure.invoiceCount} invoices raised
        </p>
      </div>
      <FeesNav />
      <ErrorText>{error}</ErrorText>

      {structure.instalments.map((inst) => {
        const items = structure.items.filter((i) => i.instalmentId === inst.id);
        return (
          <Card key={inst.id}>
            <SectionTitle
              action={
                canDelete && structure.invoiceCount === 0 ? (
                  <Button
                    variant="ghost"
                    className="h-8"
                    onClick={() =>
                      run(() =>
                        schoolFetch(
                          `/fees/setup/instalments/${inst.id}`,
                          'DELETE',
                        ),
                      )
                    }
                  >
                    Remove
                  </Button>
                ) : null
              }
            >
              {inst.name}{' '}
              <span className="font-normal text-muted">
                · due {formatDate(inst.dueDate)}
              </span>
            </SectionTitle>
            {items.length === 0 ? (
              <p className="text-sm text-muted">No amounts yet.</p>
            ) : null}
            <ul className="divide-y divide-line text-sm">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2"
                >
                  <span>
                    {item.feeHeadName}{' '}
                    {item.newAdmissionsOnly ? (
                      <Badge tone="info">New admissions only</Badge>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-2">
                    {canEdit ? (
                      <>
                        <input
                          aria-label={`${item.feeHeadName} amount in rupees`}
                          className="h-9 w-32 rounded-lg border border-line px-2 text-right tabular-nums"
                          defaultValue={(item.amountPaise / 100).toFixed(2)}
                          onBlur={(e) =>
                            changeAmount(
                              item.id,
                              e.target.value,
                              item.amountPaise,
                            )
                          }
                        />
                        {canDelete ? (
                          <Button
                            variant="ghost"
                            className="h-8"
                            onClick={() =>
                              run(() =>
                                schoolFetch(
                                  `/fees/setup/items/${item.id}`,
                                  'DELETE',
                                ),
                              )
                            }
                          >
                            Remove
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <span className="tabular-nums">
                        {money(item.amountPaise)}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}

      {canEdit ? (
        <Card>
          <SectionTitle>Add to this structure</SectionTitle>
          <form
            onSubmit={addInstalment}
            className="mb-6 flex flex-wrap items-end gap-3"
          >
            <div className="w-48">
              <Field
                label="Instalment"
                name="name"
                placeholder="Term 1"
                required
              />
            </div>
            <div className="w-48">
              <Field label="Due on" name="dueDate" type="date" required />
            </div>
            <Button type="submit" variant="outline">
              Add instalment
            </Button>
          </form>
          {structure.instalments.length > 0 && activeHeads.length > 0 ? (
            <form onSubmit={addItem} className="flex flex-wrap items-end gap-3">
              <div className="w-48">
                <SelectField label="Instalment" name="instalmentId">
                  {structure.instalments.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="w-48">
                <SelectField label="Fee head" name="feeHeadId">
                  {activeHeads.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="w-36">
                <Field
                  label="Amount (₹)"
                  name="amount"
                  inputMode="decimal"
                  required
                />
              </div>
              <label className="flex h-11 items-center gap-2 text-sm">
                <input type="checkbox" name="newAdmissionsOnly" /> New
                admissions only
              </label>
              <Button type="submit" variant="outline">
                Add amount
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted">
              Add an instalment and at least one fee head to set amounts.
            </p>
          )}
        </Card>
      ) : null}

      {canEdit ? (
        <Card>
          <SectionTitle>Late fine</SectionTitle>
          <form onSubmit={saveFine} className="flex flex-wrap items-end gap-3">
            <div className="w-48">
              <Field
                label="Fine per instalment (₹)"
                name="lateFine"
                inputMode="decimal"
                defaultValue={(structure.lateFinePaise / 100).toFixed(2)}
              />
            </div>
            <div className="w-48">
              <Field
                label="Days of grace"
                name="graceDays"
                type="number"
                min={0}
                defaultValue={structure.lateFineGraceDays}
              />
            </div>
            <Button type="submit" variant="outline">
              Save
            </Button>
          </form>
        </Card>
      ) : null}

      {canEdit ? (
        <Card>
          <SectionTitle>Invoices</SectionTitle>
          <p className="mb-3 text-sm text-muted">
            Raises one invoice per instalment for every student of{' '}
            {structure.className} this year, with approved concessions applied.
            Run it again after admitting new students; nobody is billed twice.
            Invoices already raised keep their amounts if you change the
            structure later.
          </p>
          <Button
            onClick={generate}
            disabled={busy || structure.items.length === 0}
          >
            Raise invoices
          </Button>
          {result ? <p className="mt-3 text-sm">{result}</p> : null}
        </Card>
      ) : null}
    </div>
  );
}
