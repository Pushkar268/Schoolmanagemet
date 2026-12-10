import type {
  ConcessionDto,
  InvoiceDto,
  PaymentDto,
  ReversalDto,
} from '@school/types';
import { fromDate, todayInIndia } from '../common/http.js';
import type { Prisma } from '../generated/prisma/client.js';
import { balancePaise, payablePaise } from './pricing.js';

/** The student's class this year, "Class 1 A". */
export const CURRENT_ENROLMENT = {
  where: { academicYear: { isCurrent: true } },
  take: 1,
  select: {
    section: {
      select: {
        id: true,
        name: true,
        schoolClass: { select: { id: true, name: true, sortOrder: true } },
      },
    },
  },
} as const;

export function currentClass(
  enrolments: { section: { name: string; schoolClass: { name: string } } }[],
): string | null {
  const e = enrolments[0];
  return e ? `${e.section.schoolClass.name} ${e.section.name}` : null;
}

export const studentName = (s: {
  firstName: string;
  lastName: string | null;
}) => [s.firstName, s.lastName].filter(Boolean).join(' ');

export const INVOICE_INCLUDE = {
  lines: { orderBy: { sortOrder: 'asc' } },
  instalment: { select: { name: true } },
  student: {
    select: { firstName: true, lastName: true, admissionNumber: true },
  },
} as const satisfies Prisma.InvoiceInclude;

type InvoiceRow = Prisma.InvoiceGetPayload<{ include: typeof INVOICE_INCLUDE }>;

export function toInvoiceDto(
  i: InvoiceRow,
  today = todayInIndia(),
): InvoiceDto {
  const dueDate = fromDate(i.dueDate);
  const balance = i.status === 'cancelled' ? 0 : balancePaise(i);
  return {
    id: i.id,
    invoiceNumber: i.invoiceNumber,
    studentId: i.studentId,
    studentName: studentName(i.student),
    admissionNumber: i.student.admissionNumber,
    instalmentName: i.instalment.name,
    dueDate,
    status: i.status,
    totalPaise: i.totalPaise,
    concessionPaise: i.concessionPaise,
    finePaise: i.finePaise,
    paidPaise: i.paidPaise,
    balancePaise: balance,
    overdue: balance > 0 && dueDate < today,
    lines: i.lines.map((l) => ({
      id: l.id,
      description: l.description,
      kind: l.kind,
      amountPaise: l.amountPaise,
      concessionPaise: l.concessionPaise,
    })),
  };
}

export { payablePaise };

export const PAYMENT_INCLUDE = {
  student: {
    select: {
      firstName: true,
      lastName: true,
      admissionNumber: true,
      enrolments: CURRENT_ENROLMENT,
    },
  },
  allocations: {
    orderBy: { sortOrder: 'asc' },
    include: {
      invoice: {
        select: { invoiceNumber: true, instalment: { select: { name: true } } },
      },
    },
  },
  reversals: { orderBy: { createdAt: 'asc' } },
} as const satisfies Prisma.PaymentInclude;

type PaymentRow = Prisma.PaymentGetPayload<{ include: typeof PAYMENT_INCLUDE }>;

export function toReversalDto(
  r: PaymentRow['reversals'][number],
  names: Map<string, string>,
): ReversalDto {
  return {
    id: r.id,
    kind: r.kind,
    amountPaise: r.amountPaise,
    reason: r.reason,
    createdAt: r.createdAt.toISOString(),
    byName: names.get(r.createdById) ?? null,
  };
}

export function toPaymentDto(
  p: PaymentRow,
  names: Map<string, string>,
): PaymentDto {
  const allocated = p.allocations.reduce((s, a) => s + a.amountPaise, 0);
  const allocatedReversed = p.allocations.reduce(
    (s, a) => s + a.reversedPaise,
    0,
  );
  // Reversals take unallocated money first (see FeesService.reverse).
  const unallocatedReversed = p.reversedPaise - allocatedReversed;
  return {
    id: p.id,
    receiptNumber: p.receiptNumber,
    studentId: p.studentId,
    studentName: studentName(p.student),
    admissionNumber: p.student.admissionNumber,
    currentClass: currentClass(p.student.enrolments),
    amountPaise: p.amountPaise,
    reversedPaise: p.reversedPaise,
    unallocatedPaise: p.amountPaise - allocated - unallocatedReversed,
    method: p.method,
    reference: p.reference,
    bankName: p.bankName,
    instrumentDate: fromDate(p.instrumentDate),
    receivedOn: fromDate(p.receivedOn),
    remarks: p.remarks,
    collectedByName: p.collectedById
      ? (names.get(p.collectedById) ?? null)
      : null,
    allocations: p.allocations.map((a) => ({
      invoiceId: a.invoiceId,
      invoiceNumber: a.invoice.invoiceNumber,
      instalmentName: a.invoice.instalment.name,
      amountPaise: a.amountPaise - a.reversedPaise,
    })),
    reversals: p.reversals.map((r) => toReversalDto(r, names)),
    createdAt: p.createdAt.toISOString(),
  };
}

export const CONCESSION_INCLUDE = {
  student: {
    select: { firstName: true, lastName: true, admissionNumber: true },
  },
  academicYear: { select: { name: true } },
  feeHead: { select: { name: true } },
} as const satisfies Prisma.FeeConcessionInclude;

type ConcessionRow = Prisma.FeeConcessionGetPayload<{
  include: typeof CONCESSION_INCLUDE;
}>;

export function toConcessionDto(
  c: ConcessionRow,
  names: Map<string, string>,
): ConcessionDto {
  return {
    id: c.id,
    studentId: c.studentId,
    studentName: studentName(c.student),
    admissionNumber: c.student.admissionNumber,
    academicYearName: c.academicYear.name,
    feeHeadId: c.feeHeadId,
    feeHeadName: c.feeHead?.name ?? null,
    category: c.category,
    kind: c.kind,
    value: c.value,
    reason: c.reason,
    status: c.status,
    requestedByName: names.get(c.requestedById) ?? null,
    decidedByName: c.decidedById ? (names.get(c.decidedById) ?? null) : null,
    decisionRemarks: c.decisionRemarks,
    createdAt: c.createdAt.toISOString(),
  };
}

/** Names of the staff who appear on payments and concessions. */
export async function userNames(
  db: {
    user: {
      findMany: (args: {
        where: { id: { in: string[] } };
        select: { id: true; name: true };
      }) => Promise<{ id: string; name: string }[]>;
    };
  },
  ids: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((i): i is string => !!i))];
  if (unique.length === 0) return new Map();
  const users = await db.user.findMany({
    where: { id: { in: unique } },
    select: { id: true, name: true },
  });
  return new Map(users.map((u) => [u.id, u.name]));
}
