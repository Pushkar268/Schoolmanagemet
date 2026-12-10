/**
 * The arithmetic of fees (ADR-006), kept free of the database so it can be
 * tested on its own. Every amount is integer paise.
 */
import type { ConcessionKind, InvoiceStatus } from '@school/types';

export interface PriceItem {
  feeHeadId: string;
  description: string;
  amountPaise: number;
}

export interface PriceConcession {
  feeHeadId: string | null;
  kind: ConcessionKind;
  /** Percent (1-100) or paise per instalment. */
  value: number;
}

export interface PricedLine extends PriceItem {
  concessionPaise: number;
}

export interface PricedInvoice {
  lines: PricedLine[];
  totalPaise: number;
  concessionPaise: number;
}

/**
 * Lines of one invoice with approved concessions applied. Percentages go
 * first (rounded down to the paisa, so a discount is never overstated), then
 * fixed amounts. A fixed concession for one
 * head applies to that head's line; one for all heads fills lines in order.
 * No line is ever discounted below zero.
 */
export function priceInvoice(
  items: readonly PriceItem[],
  concessions: readonly PriceConcession[],
): PricedInvoice {
  const lines: PricedLine[] = items.map((i) => ({ ...i, concessionPaise: 0 }));
  const room = (l: PricedLine) => l.amountPaise - l.concessionPaise;
  const applies = (c: PriceConcession, l: PricedLine) =>
    c.feeHeadId === null || c.feeHeadId === l.feeHeadId;

  for (const c of concessions.filter((c) => c.kind === 'percent')) {
    for (const line of lines) {
      if (!applies(c, line)) continue;
      const off = Math.floor((line.amountPaise * Math.min(c.value, 100)) / 100);
      line.concessionPaise += Math.min(off, room(line));
    }
  }
  for (const c of concessions.filter((c) => c.kind === 'fixed')) {
    let left = c.value;
    for (const line of lines) {
      if (left <= 0) break;
      if (!applies(c, line)) continue;
      const off = Math.min(left, room(line));
      line.concessionPaise += off;
      left -= off;
    }
  }
  const totalPaise = lines.reduce((s, l) => s + l.amountPaise, 0);
  const concessionPaise = lines.reduce((s, l) => s + l.concessionPaise, 0);
  return { lines, totalPaise, concessionPaise };
}

export interface InvoiceAmounts {
  totalPaise: number;
  concessionPaise: number;
  finePaise: number;
  paidPaise: number;
}

export function payablePaise(i: Omit<InvoiceAmounts, 'paidPaise'>): number {
  return i.totalPaise - i.concessionPaise + i.finePaise;
}

export function balancePaise(i: InvoiceAmounts): number {
  return payablePaise(i) - i.paidPaise;
}

/** The status an open invoice should have for its amounts. */
export function invoiceStatusFor(
  i: InvoiceAmounts,
): Exclude<InvoiceStatus, 'cancelled'> {
  if (i.paidPaise >= payablePaise(i)) return 'paid';
  return i.paidPaise > 0 ? 'partially_paid' : 'issued';
}

export class AllocationError extends Error {}

/**
 * Splits a payment across invoices in the order given: each invoice gets
 * up to its balance. Refuses an amount above the total balance, so no
 * money is ever left unallocated.
 */
export function planAllocation(
  invoices: readonly { id: string; balancePaise: number }[],
  amountPaise: number,
): { invoiceId: string; amountPaise: number }[] {
  const owed = invoices.reduce((s, i) => s + Math.max(i.balancePaise, 0), 0);
  if (amountPaise <= 0) throw new AllocationError('Enter an amount above zero');
  if (amountPaise > owed) {
    throw new AllocationError(
      `That is more than the ${owed} paise due on the chosen invoices`,
    );
  }
  const plan: { invoiceId: string; amountPaise: number }[] = [];
  let left = amountPaise;
  for (const invoice of invoices) {
    if (left === 0) break;
    const take = Math.min(left, Math.max(invoice.balancePaise, 0));
    if (take > 0) plan.push({ invoiceId: invoice.id, amountPaise: take });
    left -= take;
  }
  return plan;
}

/**
 * Takes money back off a payment's allocations, newest (last) first, so a
 * part refund reopens the latest instalment rather than the oldest.
 */
export function planReversal(
  allocations: readonly {
    id: string;
    invoiceId: string;
    amountPaise: number;
    reversedPaise: number;
    sortOrder: number;
  }[],
  amountPaise: number,
): { allocationId: string; invoiceId: string; amountPaise: number }[] {
  const ordered = [...allocations].sort((a, b) => b.sortOrder - a.sortOrder);
  const available = ordered.reduce(
    (s, a) => s + a.amountPaise - a.reversedPaise,
    0,
  );
  if (amountPaise <= 0) throw new AllocationError('Enter an amount above zero');
  if (amountPaise > available) {
    throw new AllocationError(
      `Only ${available} paise of this payment can still be reversed`,
    );
  }
  const plan: {
    allocationId: string;
    invoiceId: string;
    amountPaise: number;
  }[] = [];
  let left = amountPaise;
  for (const a of ordered) {
    if (left === 0) break;
    const take = Math.min(left, a.amountPaise - a.reversedPaise);
    if (take > 0) {
      plan.push({
        allocationId: a.id,
        invoiceId: a.invoiceId,
        amountPaise: take,
      });
    }
    left -= take;
  }
  return plan;
}

/** True when an unpaid instalment is past its due date plus grace days. */
export function isPastGrace(
  dueDate: string,
  graceDays: number,
  asOf: string,
): boolean {
  const last = new Date(`${dueDate}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + graceDays);
  return asOf > last.toISOString().slice(0, 10);
}

/** Indian financial year of a date (April to March), as "2026-27". */
export function financialYear(date: string): string {
  const [y, m] = date.split('-').map(Number) as [number, number];
  const start = m >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** RCT/2026-27/000001: receipts run per financial year. */
export function formatReceiptNumber(fy: string, sequence: number): string {
  return `RCT/${fy}/${String(sequence).padStart(6, '0')}`;
}

/** INV/2026-27/00001: invoices run per academic year. */
export function formatInvoiceNumber(
  yearName: string,
  sequence: number,
): string {
  return `INV/${yearName}/${String(sequence).padStart(5, '0')}`;
}
