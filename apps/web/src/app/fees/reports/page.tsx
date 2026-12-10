'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  PAYMENT_METHOD_LABELS,
  type ClassDto,
  type CollectionsReportDto,
  type DuesReportDto,
} from '@school/types';
import { FeesNav, Stat, money, useFeesStaff } from '@/components/fees';
import { NotAllowed, SchoolShell } from '@/components/school-shell';
import {
  Button,
  Card,
  ErrorText,
  Field,
  SectionTitle,
  SelectField,
} from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';

const today = () =>
  new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Cells that start like a formula are prefixed, so Excel shows them as text. */
function csvCell(v: string | number | null): string {
  let s = String(v ?? '');
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(rows: (string | number | null)[][]): string {
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Dues() {
  const [classes, setClasses] = useState<ClassDto[]>([]);
  const [placement, setPlacement] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(true);
  const [data, setData] = useState<DuesReportDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    schoolFetch<ClassDto[]>('/setup/classes')
      .then(setClasses)
      .catch(() => setClasses([]));
  }, []);
  useEffect(() => {
    const params = new URLSearchParams({ overdueOnly: String(overdueOnly) });
    if (placement.startsWith('class:'))
      params.set('classId', placement.slice(6));
    if (placement.startsWith('section:'))
      params.set('sectionId', placement.slice(8));
    schoolFetch<DuesReportDto>(`/fees/reports/dues?${params}`)
      .then(setData)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [placement, overdueOnly]);

  return (
    <Card>
      <SectionTitle
        action={
          data ? (
            <Button
              variant="outline"
              onClick={() =>
                download(
                  `dues-${today()}.csv`,
                  toCsv([
                    [
                      'Admission no.',
                      'Student',
                      'Class',
                      'Parent mobile',
                      'Payable',
                      'Paid',
                      'Balance',
                      'Overdue',
                      'Overdue since',
                    ],
                    ...data.students.map((s) => [
                      s.admissionNumber,
                      s.studentName,
                      s.currentClass,
                      s.guardianPhone,
                      s.payablePaise / 100,
                      s.paidPaise / 100,
                      s.balancePaise / 100,
                      s.overduePaise / 100,
                      s.oldestDueDate,
                    ]),
                  ]),
                )
              }
            >
              Download CSV
            </Button>
          ) : null
        }
      >
        Dues
      </SectionTitle>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-56">
          <SelectField
            label="Class"
            value={placement}
            onChange={(e) => setPlacement(e.target.value)}
          >
            <option value="">All classes</option>
            {classes.map((c) => (
              <optgroup key={c.id} label={c.name}>
                <option value={`class:${c.id}`}>All of {c.name}</option>
                {c.sections.map((s) => (
                  <option key={s.id} value={`section:${s.id}`}>
                    {c.name} {s.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </SelectField>
        </div>
        <label className="flex h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => setOverdueOnly(e.target.checked)}
          />{' '}
          Overdue only
        </label>
      </div>
      <ErrorText>{error}</ErrorText>
      {data ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Payable" value={money(data.totals.payablePaise)} />
            <Stat label="Paid" value={money(data.totals.paidPaise)} />
            <Stat label="Balance" value={money(data.totals.balancePaise)} />
            <Stat
              label="Overdue"
              value={money(data.totals.overduePaise)}
              tone="bad"
            />
          </div>
          <h3 className="mb-1 text-sm font-semibold">By class</h3>
          <table className="mb-6 w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3 font-medium">Class</th>
                <th className="py-2 pr-3 text-right font-medium">Students</th>
                <th className="py-2 pr-3 text-right font-medium">Balance</th>
                <th className="py-2 text-right font-medium">Overdue</th>
              </tr>
            </thead>
            <tbody>
              {data.byClass.map((c) => (
                <tr
                  key={`${c.className}-${c.sectionName}`}
                  className="border-t border-line"
                >
                  <td className="py-2 pr-3">
                    {c.className} {c.sectionName}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {c.students}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {money(c.balancePaise)}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {money(c.overduePaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="mb-1 text-sm font-semibold">Students</h3>
          {data.students.length === 0 ? (
            <p className="text-sm text-muted">Nobody owes anything here.</p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <tbody>
                {data.students.map((s) => (
                  <tr key={s.studentId} className="border-t border-line">
                    <td className="py-2 pr-3">
                      <Link
                        href={`/fees/students/${s.studentId}`}
                        className="font-medium text-brand hover:underline"
                      >
                        {s.studentName}
                      </Link>
                      <span className="block text-xs text-muted">
                        {s.admissionNumber} · {s.currentClass ?? '—'}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-muted">
                      {s.guardianPhone ?? '—'}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {money(s.balancePaise)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-danger">
                      {s.overduePaise ? money(s.overduePaise) : '—'}
                    </td>
                    <td className="py-2 text-right text-xs text-muted">
                      {s.oldestDueDate
                        ? `since ${formatDate(s.oldestDueDate)}`
                        : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Card>
  );
}

function Collections() {
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [data, setData] = useState<CollectionsReportDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!from || !to) return;
    schoolFetch<CollectionsReportDto>(
      `/fees/reports/collections?${new URLSearchParams({ from, to })}`,
    )
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [from, to]);

  return (
    <Card>
      <SectionTitle
        action={
          data ? (
            <Button
              variant="outline"
              onClick={() =>
                download(
                  `collections-${from}-to-${to}.csv`,
                  toCsv([
                    [
                      'Receipt',
                      'Date',
                      'Student',
                      'Admission no.',
                      'Method',
                      'Reference',
                      'Amount',
                      'Reversed',
                      'Received by',
                    ],
                    ...data.payments.map((p) => [
                      p.receiptNumber,
                      p.receivedOn,
                      p.studentName,
                      p.admissionNumber,
                      PAYMENT_METHOD_LABELS[p.method],
                      p.reference,
                      p.amountPaise / 100,
                      p.reversedPaise / 100,
                      p.collectedByName ??
                        (p.method === 'online' ? 'Online' : ''),
                    ]),
                  ]),
                )
              }
            >
              Download CSV
            </Button>
          ) : null
        }
      >
        Collections (day book)
      </SectionTitle>
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-44">
          <Field
            label="From"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div className="w-44">
          <Field
            label="To"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      {data ? (
        <>
          <div className="mb-4 grid grid-cols-3 gap-3">
            <Stat label="Received" value={money(data.totals.receivedPaise)} />
            <Stat
              label="Refunded or bounced"
              value={money(data.totals.reversedPaise)}
            />
            <Stat label="Net" value={money(data.totals.netPaise)} />
          </div>
          <div className="mb-6 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-1 text-sm font-semibold">By method</h3>
              <ul className="text-sm">
                {data.byMethod.map((m) => (
                  <li
                    key={m.method}
                    className="flex justify-between border-t border-line py-1.5"
                  >
                    <span>
                      {PAYMENT_METHOD_LABELS[m.method]}{' '}
                      <span className="text-muted">({m.count})</span>
                    </span>
                    <span className="tabular-nums">{money(m.amountPaise)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">By who received it</h3>
              <ul className="text-sm">
                {data.byCollector.map((c) => (
                  <li
                    key={c.name}
                    className="flex justify-between border-t border-line py-1.5"
                  >
                    <span>
                      {c.name} <span className="text-muted">({c.count})</span>
                    </span>
                    <span className="tabular-nums">{money(c.amountPaise)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <h3 className="mb-1 text-sm font-semibold">Receipts</h3>
          {data.payments.length === 0 ? (
            <p className="text-sm text-muted">No payments in these days.</p>
          ) : null}
          <table className="w-full text-left text-sm">
            <tbody>
              {data.payments.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="py-2 pr-3">
                    <Link
                      href={`/fees/receipts/${p.id}`}
                      className="text-brand hover:underline"
                    >
                      {p.receiptNumber}
                    </Link>
                  </td>
                  <td className="py-2 pr-3">{formatDate(p.receivedOn)}</td>
                  <td className="py-2 pr-3">{p.studentName}</td>
                  <td className="py-2 pr-3 text-muted">
                    {PAYMENT_METHOD_LABELS[p.method]}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {money(p.amountPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.reversals.length > 0 ? (
            <>
              <h3 className="mb-1 mt-6 text-sm font-semibold">
                Refunds and bounced cheques
              </h3>
              <ul className="text-sm">
                {data.reversals.map((r) => (
                  <li
                    key={r.id}
                    className="flex justify-between border-t border-line py-1.5"
                  >
                    <span>
                      {r.receiptNumber} · {r.studentName} · {r.reason}
                    </span>
                    <span className="tabular-nums text-danger">
                      −{money(r.amountPaise)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

function Reports() {
  const staff = useFeesStaff();
  if (!staff) return <NotAllowed />;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Fee reports</h1>
      <FeesNav />
      <Dues />
      <Collections />
    </div>
  );
}

export default function ReportsPage() {
  return (
    <SchoolShell>
      <Reports />
    </SchoolShell>
  );
}
