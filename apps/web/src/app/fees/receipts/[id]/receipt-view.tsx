'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  PAYMENT_METHOD_LABELS,
  type MyFeesDto,
  type PaymentDto,
} from '@school/types';
import { money, useFeesStaff } from '@/components/fees';
import { Button, ErrorText } from '@/components/ui';
import { errorMessage, schoolFetch } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

/** A printable receipt; the browser's print dialog also saves it as a PDF. */
export function ReceiptView() {
  const { id } = useParams<{ id: string }>();
  const { school } = useSchool();
  const staff = useFeesStaff();
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = staff
      ? schoolFetch<PaymentDto>(`/fees/payments/${id}`)
      : schoolFetch<MyFeesDto>('/my-fees').then((m) => {
          const found = m.children
            .flatMap((c) => c.payments)
            .find((p) => p.id === id);
          if (!found) throw new Error('No such receipt');
          return found;
        });
    load.then(setPayment).catch((e: unknown) => setError(errorMessage(e)));
  }, [id, staff]);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!payment) return <p className="text-muted">Loading…</p>;
  const net = payment.amountPaise - payment.reversedPaise;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex gap-2 print:hidden">
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
        <Link
          href={staff ? `/fees/students/${payment.studentId}` : '/fees'}
          className="inline-flex h-11 items-center rounded-lg px-4 text-sm text-brand hover:bg-brand/5"
        >
          Back
        </Link>
      </div>
      <article className="rounded-2xl border border-line bg-surface p-8 shadow-sm print:border-0 print:shadow-none">
        <header className="flex items-start justify-between border-b border-line pb-4">
          <div>
            <h1 className="text-lg font-semibold">{school.name}</h1>
            <p className="text-sm text-muted">Fee receipt</p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold tabular-nums">
              {payment.receiptNumber}
            </p>
            <p className="text-muted">{formatDate(payment.receivedOn)}</p>
          </div>
        </header>
        <dl className="grid grid-cols-2 gap-3 py-4 text-sm">
          <div>
            <dt className="text-xs text-muted">Student</dt>
            <dd className="font-medium">{payment.studentName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Admission no. and class</dt>
            <dd>
              {payment.admissionNumber}
              {payment.currentClass ? ` · ${payment.currentClass}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Paid by</dt>
            <dd>
              {PAYMENT_METHOD_LABELS[payment.method]}
              {payment.reference ? ` · ${payment.reference}` : ''}
              {payment.bankName ? ` · ${payment.bankName}` : ''}
              {payment.instrumentDate
                ? ` · dated ${formatDate(payment.instrumentDate)}`
                : ''}
            </dd>
          </div>
          {payment.collectedByName ? (
            <div>
              <dt className="text-xs text-muted">Received by</dt>
              <dd>{payment.collectedByName}</dd>
            </div>
          ) : null}
        </dl>
        <table className="w-full text-sm">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="py-2 text-left font-medium">Towards</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {payment.allocations.map((a) => (
              <tr key={a.invoiceId} className="border-b border-line">
                <td className="py-2">
                  {a.instalmentName}{' '}
                  <span className="text-muted">({a.invoiceNumber})</span>
                </td>
                <td className="py-2 text-right tabular-nums">
                  {money(a.amountPaise)}
                </td>
              </tr>
            ))}
            {payment.unallocatedPaise > 0 ? (
              <tr className="border-b border-line">
                <td className="py-2">Advance, not yet matched to an invoice</td>
                <td className="py-2 text-right tabular-nums">
                  {money(payment.unallocatedPaise)}
                </td>
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr>
              <td className="py-2 font-semibold">Total received</td>
              <td className="py-2 text-right font-semibold tabular-nums">
                {money(payment.amountPaise)}
              </td>
            </tr>
            {payment.reversedPaise > 0 ? (
              <>
                {payment.reversals.map((r) => (
                  <tr key={r.id} className="text-danger">
                    <td className="py-1">
                      {r.kind === 'cheque_bounced'
                        ? 'Cheque bounced'
                        : 'Refunded'}{' '}
                      on {formatDate(r.createdAt)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      −{money(r.amountPaise)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="py-2 font-semibold">Net</td>
                  <td className="py-2 text-right font-semibold tabular-nums">
                    {money(net)}
                  </td>
                </tr>
              </>
            ) : null}
          </tfoot>
        </table>
        {payment.remarks ? (
          <p className="mt-4 text-sm text-muted">{payment.remarks}</p>
        ) : null}
        <p className="mt-8 text-xs text-muted">
          This is a computer-generated receipt and needs no signature.
        </p>
      </article>
    </div>
  );
}
