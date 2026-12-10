'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CONCESSION_CATEGORIES,
  CONCESSION_CATEGORY_LABELS,
  COUNTER_METHODS,
  PAYMENT_METHOD_LABELS,
  rupeesToPaise,
  type AcademicYearDto,
  type ConcessionDto,
  type FeeHeadDto,
  type PaymentDto,
  type StudentLedgerDto,
} from '@school/types';
import {
  concessionSchema,
  counterPaymentSchema,
  reversalSchema,
} from '@school/validation';
import {
  FeesNav,
  InvoiceTable,
  PaymentList,
  Stat,
  money,
  useFeesStaff,
} from '@/components/fees';
import { NotAllowed } from '@/components/school-shell';
import {
  Badge,
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
  TextAreaField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { useSchool } from '@/lib/use-school';

const firstIssue = (issues: { message: string }[]) =>
  issues[0]?.message ?? 'Check the form';

function CollectForm({
  ledger,
  onDone,
}: {
  ledger: StudentLedgerDto;
  onDone: (payment: PaymentDto) => void;
}) {
  const [method, setMethod] = useState<string>('cash');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const due = ledger.totals.balancePaise;
  const needsRef = method !== 'cash';
  const needsBank = method === 'cheque' || method === 'demand_draft';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const amountPaise = rupeesToPaise(data.amount ?? '');
    if (amountPaise === null) {
      setError('Enter the amount in rupees, like 2500 or 2500.50');
      return;
    }
    const parsed = counterPaymentSchema.safeParse({
      studentId: ledger.student.id,
      amountPaise,
      method,
      reference: data.reference || null,
      bankName: data.bankName || null,
      instrumentDate: data.instrumentDate || null,
      receivedOn: data.receivedOn || undefined,
      remarks: data.remarks || null,
    });
    if (!parsed.success) {
      setError(firstIssue(parsed.error.issues));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onDone(
        await schoolFetch<PaymentDto>('/fees/payments', 'POST', parsed.data),
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (due <= 0) return <p className="text-sm text-muted">Nothing is due.</p>;
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <Field
        label="Amount (₹)"
        name="amount"
        inputMode="decimal"
        defaultValue={(due / 100).toFixed(2)}
        hint={`Due: ${money(due)}. Oldest instalments are paid first.`}
        required
      />
      <SelectField
        label="Paid by"
        value={method}
        onChange={(e) => setMethod(e.target.value)}
      >
        {COUNTER_METHODS.map((m) => (
          <option key={m} value={m}>
            {PAYMENT_METHOD_LABELS[m]}
          </option>
        ))}
      </SelectField>
      <Field label="Received on" name="receivedOn" type="date" />
      {needsRef ? (
        <Field
          label={
            needsBank ? 'Cheque or DD number' : 'Transaction reference (UTR)'
          }
          name="reference"
          required
        />
      ) : null}
      {needsBank ? (
        <>
          <Field label="Bank" name="bankName" required />
          <Field label="Cheque date" name="instrumentDate" type="date" />
        </>
      ) : null}
      <div className="sm:col-span-3">
        <Field label="Remarks" name="remarks" />
      </div>
      <div className="flex items-center gap-3 sm:col-span-3">
        <Button type="submit" disabled={busy}>
          Record payment and print receipt
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function ConcessionForm({
  studentId,
  onDone,
}: {
  studentId: string;
  onDone: () => void;
}) {
  const [years, setYears] = useState<AcademicYearDto[]>([]);
  const [heads, setHeads] = useState<FeeHeadDto[]>([]);
  const [kind, setKind] = useState('percent');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    schoolFetch<AcademicYearDto[]>('/setup/academic-years')
      .then(setYears)
      .catch(() => setYears([]));
    schoolFetch<FeeHeadDto[]>('/fees/setup/heads')
      .then(setHeads)
      .catch(() => setHeads([]));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const value =
      kind === 'percent'
        ? Number(data.value)
        : (rupeesToPaise(data.value ?? '') ?? NaN);
    const parsed = concessionSchema.safeParse({
      studentId,
      academicYearId: data.academicYearId,
      feeHeadId: data.feeHeadId || null,
      category: data.category,
      kind,
      value: Number.isFinite(value) ? value : 0,
      reason: data.reason,
    });
    if (!parsed.success) {
      setError(firstIssue(parsed.error.issues));
      return;
    }
    try {
      await schoolFetch('/fees/concessions', 'POST', parsed.data);
      onDone();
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
      <SelectField label="Kind" name="category">
        {CONCESSION_CATEGORIES.map((c) => (
          <option key={c} value={c}>
            {CONCESSION_CATEGORY_LABELS[c]}
          </option>
        ))}
      </SelectField>
      <SelectField label="On" name="feeHeadId">
        <option value="">All fee heads</option>
        {heads
          .filter((h) => h.active)
          .map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
      </SelectField>
      <SelectField
        label="As"
        value={kind}
        onChange={(e) => setKind(e.target.value)}
      >
        <option value="percent">A percentage</option>
        <option value="fixed">A fixed amount per instalment</option>
      </SelectField>
      <Field
        label={kind === 'percent' ? 'Percent' : 'Amount (₹)'}
        name="value"
        inputMode="decimal"
        required
      />
      <div className="sm:col-span-3">
        <TextAreaField label="Reason" name="reason" required />
      </div>
      <div className="flex items-center gap-3 sm:col-span-3">
        <Button type="submit">Ask for approval</Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

function ReverseForm({
  payment,
  onDone,
  onCancel,
}: {
  payment: PaymentDto;
  onDone: () => void;
  onCancel: () => void;
}) {
  const canBounce =
    payment.method === 'cheque' || payment.method === 'demand_draft';
  const [kind, setKind] = useState(canBounce ? 'cheque_bounced' : 'refund');
  const [error, setError] = useState<string | null>(null);
  const left = payment.amountPaise - payment.reversedPaise;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string
    >;
    const parsed = reversalSchema.safeParse({
      kind,
      amountPaise:
        kind === 'refund'
          ? (rupeesToPaise(data.amount ?? '') ?? undefined)
          : undefined,
      reason: data.reason,
    });
    if (!parsed.success) {
      setError(firstIssue(parsed.error.issues));
      return;
    }
    try {
      await schoolFetch(
        `/fees/payments/${payment.id}/reversals`,
        'POST',
        parsed.data,
      );
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-2 grid w-full gap-3 rounded-xl bg-canvas p-3 sm:grid-cols-3"
    >
      <SelectField
        label="What happened"
        value={kind}
        onChange={(e) => setKind(e.target.value)}
      >
        <option value="refund">Refund to the family</option>
        {canBounce ? (
          <option value="cheque_bounced">Cheque bounced</option>
        ) : null}
      </SelectField>
      {kind === 'refund' ? (
        <Field
          label="Amount (₹)"
          name="amount"
          inputMode="decimal"
          defaultValue={(left / 100).toFixed(2)}
          hint={
            payment.method === 'online'
              ? 'Also issue the refund in the Razorpay dashboard.'
              : undefined
          }
        />
      ) : null}
      <Field label="Reason" name="reason" required />
      <div className="flex items-center gap-2 sm:col-span-3">
        <Button type="submit" variant="danger">
          Record {kind === 'refund' ? 'refund' : 'bounced cheque'}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    </form>
  );
}

const CONCESSION_TONE = {
  requested: 'warn',
  approved: 'good',
  rejected: 'neutral',
} as const;

function ConcessionList({ concessions }: { concessions: ConcessionDto[] }) {
  if (concessions.length === 0)
    return <p className="text-sm text-muted">No concessions.</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {concessions.map((c) => (
        <li key={c.id} className="py-2">
          <Badge tone={CONCESSION_TONE[c.status]}>{c.status}</Badge>{' '}
          <span className="font-medium">
            {CONCESSION_CATEGORY_LABELS[c.category]}:{' '}
            {c.kind === 'percent'
              ? `${c.value}%`
              : `${money(c.value)} per instalment`}{' '}
            on {c.feeHeadName ?? 'all heads'}
          </span>
          <span className="text-muted">
            {' '}
            · {c.academicYearName} · {c.reason}
            {c.decidedByName ? ` · decided by ${c.decidedByName}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function LedgerView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { can } = useSchool();
  const staff = useFeesStaff();
  const [ledger, setLedger] = useState<StudentLedgerDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<'collect' | 'concession' | null>(
    'collect',
  );
  const [reversing, setReversing] = useState<string | null>(null);

  const load = useCallback(() => {
    schoolFetch<StudentLedgerDto>(`/fees/students/${id}/ledger`)
      .then(setLedger)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [id]);
  useEffect(() => {
    if (staff) load();
  }, [staff, load]);

  if (!staff) return <NotAllowed />;
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!ledger) return <p className="text-muted">Loading…</p>;
  const { student, totals } = ledger;

  async function cancelInvoice(invoiceId: string) {
    const reason = window.prompt('Why cancel this invoice?');
    if (!reason) return;
    try {
      await schoolFetch(`/fees/invoices/${invoiceId}/cancel`, 'POST', {
        reason,
      });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">{student.name}</h1>
        <p className="text-sm text-muted">
          {student.admissionNumber} ·{' '}
          {student.currentClass ?? 'No class this year'} ·{' '}
          {student.guardians
            .map((g) => `${g.name} ${g.phoneNumber}`)
            .join(', ') || 'No guardians'}{' '}
          ·{' '}
          <Link
            href={`/students/${student.id}`}
            className="text-brand hover:underline"
          >
            Student record
          </Link>
        </p>
      </div>
      <FeesNav />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Fees for the year" value={money(totals.payablePaise)} />
        <Stat label="Paid" value={money(totals.paidPaise)} />
        <Stat label="Balance" value={money(totals.balancePaise)} />
        <Stat label="Overdue" value={money(totals.overduePaise)} tone="bad" />
      </div>

      {can('fees.collect') ? (
        <Card>
          <div className="mb-4 flex gap-2">
            <Button
              variant={panel === 'collect' ? 'primary' : 'outline'}
              onClick={() => setPanel(panel === 'collect' ? null : 'collect')}
            >
              Collect payment
            </Button>
            <Button
              variant={panel === 'concession' ? 'primary' : 'outline'}
              onClick={() =>
                setPanel(panel === 'concession' ? null : 'concession')
              }
            >
              Ask for a concession
            </Button>
          </div>
          {panel === 'collect' ? (
            <CollectForm
              ledger={ledger}
              onDone={(p) => router.push(`/fees/receipts/${p.id}`)}
            />
          ) : null}
          {panel === 'concession' ? (
            <ConcessionForm
              studentId={student.id}
              onDone={() => {
                setPanel(null);
                load();
              }}
            />
          ) : null}
        </Card>
      ) : null}

      <Card>
        <SectionTitle>Invoices</SectionTitle>
        <InvoiceTable
          invoices={ledger.invoices}
          actions={
            can('fees.structure.manage')
              ? (i) =>
                  i.status !== 'cancelled' && i.paidPaise === 0 ? (
                    <Button
                      variant="ghost"
                      className="h-8"
                      onClick={() => cancelInvoice(i.id)}
                    >
                      Cancel
                    </Button>
                  ) : null
              : undefined
          }
        />
      </Card>

      <Card>
        <SectionTitle>Payments</SectionTitle>
        <PaymentList
          payments={ledger.payments}
          actions={
            can('fees.refund')
              ? (p) =>
                  p.reversedPaise < p.amountPaise ? (
                    reversing === p.id ? (
                      <ReverseForm
                        payment={p}
                        onCancel={() => setReversing(null)}
                        onDone={() => {
                          setReversing(null);
                          load();
                        }}
                      />
                    ) : (
                      <Button
                        variant="ghost"
                        className="h-8"
                        onClick={() => setReversing(p.id)}
                      >
                        Refund or bounce
                      </Button>
                    )
                  ) : null
              : undefined
          }
        />
      </Card>

      <Card>
        <SectionTitle>Concessions</SectionTitle>
        <ConcessionList concessions={ledger.concessions} />
        <p className="mt-2 text-xs text-muted">
          Approved concessions lower invoices that are still open.
        </p>
      </Card>
    </div>
  );
}
