'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatPaise,
  scopeFor,
  type InvoiceDto,
  type InvoiceStatus,
  type PaymentDto,
} from '@school/types';
import { Badge } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useSchool } from '@/lib/use-school';

export const money = formatPaise;

const STATUS_TONE: Record<
  InvoiceStatus,
  'info' | 'good' | 'warn' | 'bad' | 'neutral'
> = {
  issued: 'warn',
  partially_paid: 'info',
  paid: 'good',
  cancelled: 'neutral',
};

export function InvoiceBadge({ invoice }: { invoice: InvoiceDto }) {
  if (invoice.overdue) return <Badge tone="bad">Overdue</Badge>;
  return (
    <Badge tone={STATUS_TONE[invoice.status]}>
      {INVOICE_STATUS_LABELS[invoice.status]}
    </Badge>
  );
}

/** Staff who see the whole school's fees (not parents). */
export function useFeesStaff(): boolean {
  const { roles } = useSchool();
  return scopeFor(roles, 'fees.read') === 'school';
}

export function FeesNav() {
  const { can } = useSchool();
  const links: [string, string, boolean][] = [
    ['/fees', 'Overview', true],
    ['/fees/concessions', 'Concessions', true],
    ['/fees/reports', 'Reports', true],
    ['/fees/setup', 'Fee setup', true],
    ['/fees/settings', 'Online payments', can('school.settings.manage')],
  ];
  return (
    <nav className="mb-6 flex flex-wrap gap-2 text-sm print:hidden">
      {links
        .filter(([, , show]) => show)
        .map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="rounded-full border border-line bg-surface px-3 py-1.5 hover:border-brand"
          >
            {label}
          </Link>
        ))}
    </nav>
  );
}

export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: 'bad';
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <p className="text-xs text-muted">{label}</p>
      <p
        className={`mt-1 text-xl font-semibold tabular-nums ${tone === 'bad' ? 'text-danger' : ''}`}
      >
        {value}
      </p>
    </div>
  );
}

export function InvoiceTable({
  invoices,
  selectable,
  selected,
  onToggle,
  actions,
}: {
  invoices: InvoiceDto[];
  selectable?: boolean;
  selected?: Set<string>;
  onToggle?: (id: string) => void;
  actions?: (invoice: InvoiceDto) => ReactNode;
}) {
  if (invoices.length === 0)
    return <p className="text-sm text-muted">No invoices yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            {selectable ? <th className="py-2 pr-2" /> : null}
            <th className="py-2 pr-3 font-medium">Instalment</th>
            <th className="py-2 pr-3 font-medium">Due</th>
            <th className="py-2 pr-3 text-right font-medium">Fees</th>
            <th className="py-2 pr-3 text-right font-medium">Concession</th>
            <th className="py-2 pr-3 text-right font-medium">Fine</th>
            <th className="py-2 pr-3 text-right font-medium">Paid</th>
            <th className="py-2 pr-3 text-right font-medium">Balance</th>
            <th className="py-2 pr-3 font-medium">Status</th>
            {actions ? <th className="py-2" /> : null}
          </tr>
        </thead>
        <tbody>
          {invoices.map((i) => (
            <tr key={i.id} className="border-t border-line align-top">
              {selectable ? (
                <td className="py-2 pr-2">
                  <input
                    type="checkbox"
                    aria-label={`Pay ${i.instalmentName}`}
                    disabled={i.balancePaise <= 0}
                    checked={selected?.has(i.id) ?? false}
                    onChange={() => onToggle?.(i.id)}
                  />
                </td>
              ) : null}
              <td className="py-2 pr-3">
                <span className="font-medium">{i.instalmentName}</span>
                <span className="block text-xs text-muted">
                  {i.invoiceNumber}
                </span>
                <details className="text-xs text-muted">
                  <summary className="cursor-pointer">Details</summary>
                  <ul className="mt-1">
                    {i.lines.map((l) => (
                      <li key={l.id}>
                        {l.description}: {money(l.amountPaise)}
                        {l.concessionPaise > 0
                          ? ` (less ${money(l.concessionPaise)})`
                          : ''}
                      </li>
                    ))}
                  </ul>
                </details>
              </td>
              <td className="py-2 pr-3">{formatDate(i.dueDate)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {money(i.totalPaise)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {i.concessionPaise ? `−${money(i.concessionPaise)}` : '—'}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {i.finePaise ? money(i.finePaise) : '—'}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {money(i.paidPaise)}
              </td>
              <td className="py-2 pr-3 text-right font-medium tabular-nums">
                {money(i.balancePaise)}
              </td>
              <td className="py-2 pr-3">
                <InvoiceBadge invoice={i} />
              </td>
              {actions ? (
                <td className="py-2 text-right">{actions(i)}</td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaymentList({
  payments,
  actions,
}: {
  payments: PaymentDto[];
  actions?: (p: PaymentDto) => ReactNode;
}) {
  if (payments.length === 0)
    return <p className="text-sm text-muted">No payments yet.</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {payments.map((p) => (
        <li
          key={p.id}
          className="flex flex-wrap items-start justify-between gap-3 py-3"
        >
          <div>
            <Link
              href={`/fees/receipts/${p.id}`}
              className="font-medium text-brand hover:underline"
            >
              {p.receiptNumber}
            </Link>
            <span className="ml-2 text-muted">
              {formatDate(p.receivedOn)} · {PAYMENT_METHOD_LABELS[p.method]}
              {p.reference ? ` · ${p.reference}` : ''}
            </span>
            <p className="text-xs text-muted">
              {p.allocations
                .map((a) => `${a.instalmentName} ${money(a.amountPaise)}`)
                .join(', ')}
              {p.unallocatedPaise > 0
                ? ` · ${money(p.unallocatedPaise)} not matched to an invoice`
                : ''}
            </p>
            {p.reversals.map((r) => (
              <p key={r.id} className="text-xs text-danger">
                {r.kind === 'cheque_bounced' ? 'Cheque bounced' : 'Refunded'}{' '}
                {money(r.amountPaise)} on {formatDate(r.createdAt)}: {r.reason}
              </p>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-semibold tabular-nums">
              {money(p.amountPaise)}
            </span>
            {actions?.(p)}
          </div>
        </li>
      ))}
    </ul>
  );
}
