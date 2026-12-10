import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PaymentMethod } from '@school/types';
import type {
  ConcessionInput,
  CounterPaymentInput,
  ReversalInput,
} from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { fromDate, toDate, todayInIndia } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import type { TenantTransaction } from '../database/tenancy.js';
import { nextCounterValue } from '../admissions/numbering.js';
import {
  AllocationError,
  balancePaise,
  financialYear,
  formatInvoiceNumber,
  formatReceiptNumber,
  invoiceStatusFor,
  isPastGrace,
  planAllocation,
  planReversal,
  priceInvoice,
  type PriceConcession,
} from './pricing.js';

const OPEN = ['issued', 'partially_paid'] as const;

/** Reserves `count` numbers of a per-school counter in one statement. */
async function reserveCounter(
  tx: TenantTransaction,
  schoolId: string,
  key: string,
  count: number,
): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO school_counters (school_id, key, value)
    VALUES (${schoolId}::uuid, ${key}, ${count})
    ON CONFLICT (school_id, key)
      DO UPDATE SET value = school_counters.value + ${count}
    RETURNING value`;
  const last = Number(rows[0]?.value);
  return last - count + 1;
}

/**
 * Moves money onto (positive) or off (negative) an invoice. One conditional
 * statement, so two payments at once can never take an invoice past what it
 * asks, nor a reversal below zero. Returns false when the invoice changed
 * under us.
 */
async function adjustPaid(
  tx: TenantTransaction,
  schoolId: string,
  invoiceId: string,
  deltaPaise: number,
): Promise<boolean> {
  const updated = await tx.$executeRaw`
    UPDATE invoices
    SET paid_paise = paid_paise + ${deltaPaise},
        status = (CASE
          WHEN paid_paise + ${deltaPaise} >= total_paise - concession_paise + fine_paise THEN 'paid'
          WHEN paid_paise + ${deltaPaise} > 0 THEN 'partially_paid'
          ELSE 'issued' END)::"InvoiceStatus",
        updated_at = now()
    WHERE id = ${invoiceId}::uuid
      AND school_id = ${schoolId}::uuid
      AND status <> 'cancelled'
      AND paid_paise + ${deltaPaise} >= 0
      AND paid_paise + ${deltaPaise} <= total_paise - concession_paise + fine_paise`;
  return updated === 1;
}

export interface NewPayment {
  studentId: string;
  amountPaise: number;
  method: PaymentMethod;
  reference?: string | null;
  bankName?: string | null;
  instrumentDate?: string | null;
  receivedOn: string;
  remarks?: string | null;
  gatewayPaymentId?: string | null;
  collectedById: string | null;
  /** Pay these first, in this order. */
  invoiceIds?: string[];
  /**
   * Counter payments must match what is due. Money already taken online is
   * recorded in full: whatever no invoice asks for stays unallocated.
   */
  allowUnallocated?: boolean;
}

/** The parts of fees that write several tables at once (ADR-006). */
@Injectable()
export class FeesService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // --- Invoices -------------------------------------------------------------

  /**
   * Invoices for every active student of the structure's class and year, one
   * per instalment. Running it again only adds what is missing, so newly
   * admitted students are picked up.
   */
  async generateInvoices(
    ctx: SchoolContext,
    request: AppRequest,
    structureId: string,
  ): Promise<{ created: number; students: number }> {
    return ctx.transaction(
      async (tx) => {
        const schoolId = ctx.school.id;
        const structure = await tx.feeStructure.findFirst({
          where: { id: structureId, schoolId },
          include: {
            academicYear: true,
            instalments: { orderBy: { dueDate: 'asc' } },
            items: {
              include: { feeHead: { select: { name: true } } },
              orderBy: { createdAt: 'asc' },
            },
          },
        });
        if (!structure) throw new NotFoundException('No such fee structure');
        if (structure.items.length === 0) {
          throw new BadRequestException('Add amounts to the structure first');
        }
        const enrolments = await tx.enrolment.findMany({
          where: {
            schoolId,
            academicYearId: structure.academicYearId,
            section: { classId: structure.classId },
            student: { status: 'active' },
          },
          select: { student: { select: { id: true, admittedOn: true } } },
        });
        const students = enrolments.map((e) => e.student);
        const studentIds = students.map((s) => s.id);
        const [existing, concessions] = await Promise.all([
          tx.invoice.findMany({
            where: {
              schoolId,
              studentId: { in: studentIds },
              instalmentId: { in: structure.instalments.map((i) => i.id) },
            },
            select: { studentId: true, instalmentId: true },
          }),
          tx.feeConcession.findMany({
            where: {
              schoolId,
              studentId: { in: studentIds },
              academicYearId: structure.academicYearId,
              status: 'approved',
            },
          }),
        ]);
        const have = new Set(
          existing.map((e) => `${e.studentId}:${e.instalmentId}`),
        );

        const invoices: {
          id: string;
          studentId: string;
          instalmentId: string;
          dueDate: Date;
          priced: ReturnType<typeof priceInvoice>;
        }[] = [];
        for (const student of students) {
          const isNew = student.admittedOn >= structure.academicYear.startDate;
          const mine: PriceConcession[] = concessions
            .filter((c) => c.studentId === student.id)
            .map((c) => ({
              feeHeadId: c.feeHeadId,
              kind: c.kind,
              value: c.value,
            }));
          for (const instalment of structure.instalments) {
            if (have.has(`${student.id}:${instalment.id}`)) continue;
            const items = structure.items
              .filter((i) => i.instalmentId === instalment.id)
              .filter((i) => isNew || !i.newAdmissionsOnly)
              .map((i) => ({
                feeHeadId: i.feeHeadId,
                description: i.feeHead.name,
                amountPaise: i.amountPaise,
              }));
            if (items.length === 0) continue;
            invoices.push({
              id: randomUUID(),
              studentId: student.id,
              instalmentId: instalment.id,
              dueDate: instalment.dueDate,
              priced: priceInvoice(items, mine),
            });
          }
        }

        if (invoices.length > 0) {
          const first = await reserveCounter(
            tx,
            schoolId,
            `invoice:${structure.academicYearId}`,
            invoices.length,
          );
          await tx.invoice.createMany({
            data: invoices.map((inv, n) => {
              const amounts = {
                totalPaise: inv.priced.totalPaise,
                concessionPaise: inv.priced.concessionPaise,
                finePaise: 0,
                paidPaise: 0,
              };
              return {
                id: inv.id,
                schoolId,
                invoiceNumber: formatInvoiceNumber(
                  structure.academicYear.name,
                  first + n,
                ),
                studentId: inv.studentId,
                academicYearId: structure.academicYearId,
                instalmentId: inv.instalmentId,
                dueDate: inv.dueDate,
                status: invoiceStatusFor(amounts),
                ...amounts,
              };
            }),
          });
          await tx.invoiceLine.createMany({
            data: invoices.flatMap((inv) =>
              inv.priced.lines.map((l, n) => ({
                schoolId,
                invoiceId: inv.id,
                feeHeadId: l.feeHeadId,
                kind: 'fee' as const,
                description: l.description,
                amountPaise: l.amountPaise,
                concessionPaise: l.concessionPaise,
                sortOrder: n,
              })),
            ),
          });
        }
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: 'fees.invoices.generated',
            entityType: 'fee_structure',
            entityId: structure.id,
            after: { created: invoices.length, students: students.length },
          },
          schoolId,
        );
        return { created: invoices.length, students: students.length };
      },
      { timeoutMs: 60_000 },
    );
  }

  /** Adds the structure's flat late fine to each open invoice past its grace days. */
  async applyLateFines(
    ctx: SchoolContext,
    request: AppRequest,
    asOf: string,
  ): Promise<{ fined: number; finePaise: number }> {
    return ctx.transaction(
      async (tx) => {
        const schoolId = ctx.school.id;
        const candidates = await tx.invoice.findMany({
          where: {
            schoolId,
            status: { in: [...OPEN] },
            finePaise: 0,
            dueDate: { lt: toDate(asOf) },
            instalment: { structure: { lateFinePaise: { gt: 0 } } },
          },
          include: {
            instalment: {
              select: {
                structure: {
                  select: { lateFinePaise: true, lateFineGraceDays: true },
                },
              },
            },
            lines: { select: { sortOrder: true } },
          },
        });
        let fined = 0;
        let total = 0;
        for (const inv of candidates) {
          const rule = inv.instalment.structure;
          if (!isPastGrace(fromDate(inv.dueDate), rule.lateFineGraceDays, asOf))
            continue;
          const updated = await tx.invoice.updateMany({
            where: {
              id: inv.id,
              schoolId,
              finePaise: 0,
              status: { in: [...OPEN] },
            },
            data: {
              finePaise: rule.lateFinePaise,
              status: invoiceStatusFor({
                ...inv,
                finePaise: rule.lateFinePaise,
              }),
            },
          });
          if (updated.count === 0) continue;
          await tx.invoiceLine.create({
            data: {
              schoolId,
              invoiceId: inv.id,
              kind: 'fine',
              description: 'Late fine',
              amountPaise: rule.lateFinePaise,
              sortOrder: Math.max(0, ...inv.lines.map((l) => l.sortOrder)) + 1,
            },
          });
          fined += 1;
          total += rule.lateFinePaise;
        }
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: 'fees.late_fines.applied',
            entityType: 'invoice',
            after: { asOf, fined, finePaise: total },
          },
          schoolId,
        );
        return { fined, finePaise: total };
      },
      { timeoutMs: 60_000 },
    );
  }

  // --- Concessions ----------------------------------------------------------

  async requestConcession(
    ctx: SchoolContext,
    request: AppRequest,
    input: ConcessionInput,
  ): Promise<string> {
    const [student, year, head] = await Promise.all([
      ctx.db.student.findFirst({
        where: { id: input.studentId },
        select: { id: true },
      }),
      ctx.db.academicYear.findFirst({
        where: { id: input.academicYearId },
        select: { id: true },
      }),
      input.feeHeadId
        ? ctx.db.feeHead.findFirst({
            where: { id: input.feeHeadId },
            select: { id: true },
          })
        : Promise.resolve({ id: null }),
    ]);
    if (!student) throw new BadRequestException('No such student');
    if (!year) throw new BadRequestException('No such academic year');
    if (!head) throw new BadRequestException('No such fee head');
    const row = await ctx.db.feeConcession.create({
      data: {
        schoolId: ctx.school.id,
        studentId: input.studentId,
        academicYearId: input.academicYearId,
        feeHeadId: input.feeHeadId ?? null,
        category: input.category,
        kind: input.kind,
        value: input.value,
        reason: input.reason,
        requestedById: ctx.userId,
      },
    });
    await this.audit.record(ctx.db, request, {
      action: 'fees.concession.requested',
      entityType: 'fee_concession',
      entityId: row.id,
      after: {
        studentId: row.studentId,
        feeHeadId: row.feeHeadId,
        kind: row.kind,
        value: row.value,
        category: row.category,
      },
    });
    return row.id;
  }

  /**
   * Approves or rejects. Approval re-prices the student's open invoices for
   * that year, as long as none would end up asking for less than was paid.
   */
  async decideConcession(
    ctx: SchoolContext,
    request: AppRequest,
    id: string,
    decision: 'approved' | 'rejected',
    remarks: string | null,
  ): Promise<{ repriced: number }> {
    return ctx.transaction(async (tx) => {
      const schoolId = ctx.school.id;
      const concession = await tx.feeConcession.findFirst({
        where: { id, schoolId },
      });
      if (!concession) throw new NotFoundException('No such concession');
      if (concession.requestedById === ctx.userId) {
        throw new ForbiddenException(
          'Someone else must decide a concession you asked for',
        );
      }
      const claimed = await tx.feeConcession.updateMany({
        where: { id, schoolId, status: 'requested' },
        data: {
          status: decision,
          decidedById: ctx.userId,
          decidedAt: new Date(),
          decisionRemarks: remarks,
        },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          `This concession is already ${concession.status}`,
        );
      }
      const repriced =
        decision === 'approved'
          ? await this.repriceOpenInvoices(
              tx,
              schoolId,
              concession.studentId,
              concession.academicYearId,
            )
          : 0;
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: `fees.concession.${decision}`,
          entityType: 'fee_concession',
          entityId: id,
          before: { status: 'requested' },
          after: { status: decision, remarks, repriced },
        },
        schoolId,
      );
      return { repriced };
    });
  }

  private async repriceOpenInvoices(
    tx: TenantTransaction,
    schoolId: string,
    studentId: string,
    academicYearId: string,
  ): Promise<number> {
    const [concessions, invoices] = await Promise.all([
      tx.feeConcession.findMany({
        where: { schoolId, studentId, academicYearId, status: 'approved' },
      }),
      tx.invoice.findMany({
        where: {
          schoolId,
          studentId,
          academicYearId,
          status: { in: [...OPEN] },
        },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      }),
    ]);
    const rules = concessions.map((c) => ({
      feeHeadId: c.feeHeadId,
      kind: c.kind,
      value: c.value,
    }));
    let repriced = 0;
    for (const invoice of invoices) {
      const feeLines = invoice.lines.filter(
        (l) => l.kind === 'fee' && l.feeHeadId,
      );
      const priced = priceInvoice(
        feeLines.map((l) => ({
          feeHeadId: l.feeHeadId!,
          description: l.description,
          amountPaise: l.amountPaise,
        })),
        rules,
      );
      if (priced.concessionPaise === invoice.concessionPaise) continue;
      const amounts = { ...invoice, concessionPaise: priced.concessionPaise };
      if (balancePaise(amounts) < 0) continue;
      const updated = await tx.invoice.updateMany({
        where: {
          id: invoice.id,
          schoolId,
          paidPaise: invoice.paidPaise,
          concessionPaise: invoice.concessionPaise,
        },
        data: {
          concessionPaise: priced.concessionPaise,
          status: invoiceStatusFor(amounts),
        },
      });
      if (updated.count === 0)
        throw new ConflictException('An invoice changed; try again');
      for (const [n, line] of feeLines.entries()) {
        await tx.invoiceLine.update({
          where: { id: line.id },
          data: { concessionPaise: priced.lines[n]!.concessionPaise },
        });
      }
      repriced += 1;
    }
    return repriced;
  }

  // --- Payments -------------------------------------------------------------

  async recordCounterPayment(
    ctx: SchoolContext,
    request: AppRequest,
    input: CounterPaymentInput,
  ): Promise<string> {
    if (input.receivedOn && input.receivedOn > todayInIndia()) {
      throw new BadRequestException(
        'A payment cannot be received in the future',
      );
    }
    return ctx.transaction((tx) =>
      this.recordPayment(tx, ctx.school.id, request, {
        ...input,
        receivedOn: input.receivedOn ?? todayInIndia(),
        collectedById: ctx.userId,
      }),
    );
  }

  /**
   * Creates the payment, its receipt number and its allocations, and moves
   * the money onto the invoices. Call inside a tenant transaction.
   */
  async recordPayment(
    tx: TenantTransaction,
    schoolId: string,
    request: AppRequest | null,
    p: NewPayment,
  ): Promise<string> {
    const student = await tx.student.findFirst({
      where: { id: p.studentId, schoolId },
      select: { id: true },
    });
    if (!student) throw new BadRequestException('No such student');

    const open = await tx.invoice.findMany({
      where: { schoolId, studentId: p.studentId, status: { in: [...OPEN] } },
      orderBy: [{ dueDate: 'asc' }, { invoiceNumber: 'asc' }],
    });
    const chosen = p.invoiceIds ?? [];
    if (!p.allowUnallocated && chosen.length > 0) {
      const openIds = new Set(open.map((i) => i.id));
      if (chosen.some((id) => !openIds.has(id))) {
        throw new BadRequestException('Pick open invoices of this student');
      }
    }
    // Chosen invoices first, in the order given; online money spills over
    // to the student's other open invoices, oldest first.
    const ordered = [
      ...chosen.map((id) => open.find((i) => i.id === id)).filter((i) => !!i),
      ...(p.allowUnallocated || chosen.length === 0
        ? open.filter((i) => !chosen.includes(i.id))
        : []),
    ].map((i) => ({ id: i.id, balancePaise: balancePaise(i) }));

    const owed = ordered.reduce((s, i) => s + Math.max(0, i.balancePaise), 0);
    const toAllocate = p.allowUnallocated
      ? Math.min(p.amountPaise, owed)
      : p.amountPaise;
    let plan: { invoiceId: string; amountPaise: number }[] = [];
    if (toAllocate > 0) {
      try {
        plan = planAllocation(ordered, toAllocate);
      } catch (e) {
        if (e instanceof AllocationError) {
          throw new BadRequestException(
            owed === 0
              ? 'Nothing is due on these invoices'
              : `That is more than the amount due (${owed} paise)`,
          );
        }
        throw e;
      }
    }

    const fy = financialYear(p.receivedOn);
    const sequence = await nextCounterValue(tx, schoolId, `receipt:${fy}`);
    const payment = await tx.payment.create({
      data: {
        schoolId,
        receiptNumber: formatReceiptNumber(fy, sequence),
        studentId: p.studentId,
        amountPaise: p.amountPaise,
        method: p.method,
        reference: p.reference ?? null,
        bankName: p.bankName ?? null,
        instrumentDate: toDate(p.instrumentDate ?? null),
        receivedOn: toDate(p.receivedOn),
        remarks: p.remarks ?? null,
        gatewayPaymentId: p.gatewayPaymentId ?? null,
        collectedById: p.collectedById,
      },
    });
    if (plan.length > 0) {
      await tx.paymentAllocation.createMany({
        data: plan.map((a, n) => ({
          schoolId,
          paymentId: payment.id,
          invoiceId: a.invoiceId,
          amountPaise: a.amountPaise,
          sortOrder: n,
        })),
      });
    }
    for (const a of plan) {
      if (!(await adjustPaid(tx, schoolId, a.invoiceId, a.amountPaise))) {
        throw new ConflictException(
          'Someone else recorded a payment on this invoice just now; reload and try again',
        );
      }
    }
    const unallocated = p.amountPaise - toAllocate;
    await this.audit.recordInTransaction(
      tx,
      request,
      {
        action: 'fees.payment.recorded',
        entityType: 'payment',
        entityId: payment.id,
        after: {
          receiptNumber: payment.receiptNumber,
          studentId: p.studentId,
          amountPaise: p.amountPaise,
          method: p.method,
          allocations: plan,
          unallocatedPaise: unallocated,
        },
      },
      schoolId,
    );
    return payment.id;
  }

  /**
   * A refund (part or whole) or a bounced cheque (the rest of the payment).
   * Money not matched to any invoice goes back first, then the newest
   * allocations, which reopens those invoices.
   */
  async reverse(
    ctx: SchoolContext,
    request: AppRequest,
    paymentId: string,
    input: ReversalInput,
  ): Promise<void> {
    await ctx.transaction(async (tx) => {
      const schoolId = ctx.school.id;
      const payment = await tx.payment.findFirst({
        where: { id: paymentId, schoolId },
        include: { allocations: true },
      });
      if (!payment) throw new NotFoundException('No such payment');
      if (
        input.kind === 'cheque_bounced' &&
        !['cheque', 'demand_draft'].includes(payment.method)
      ) {
        throw new BadRequestException(
          'Only a cheque or demand draft can bounce',
        );
      }
      const remaining = payment.amountPaise - payment.reversedPaise;
      if (remaining === 0)
        throw new ConflictException('This payment has already been reversed');
      const amount =
        input.kind === 'cheque_bounced' ? remaining : input.amountPaise!;
      if (amount > remaining) {
        throw new BadRequestException(
          `At most ${remaining} paise can be reversed`,
        );
      }

      const allocatedLeft = payment.allocations.reduce(
        (s, a) => s + a.amountPaise - a.reversedPaise,
        0,
      );
      const unallocatedLeft = remaining - allocatedLeft;
      const fromAllocations = amount - Math.min(amount, unallocatedLeft);
      const plan =
        fromAllocations > 0
          ? planReversal(payment.allocations, fromAllocations)
          : [];

      const claimed = await tx.payment.updateMany({
        where: {
          id: paymentId,
          schoolId,
          reversedPaise: payment.reversedPaise,
        },
        data: { reversedPaise: payment.reversedPaise + amount },
      });
      if (claimed.count === 0) {
        throw new ConflictException(
          'This payment changed just now; reload and try again',
        );
      }
      for (const step of plan) {
        await tx.paymentAllocation.update({
          where: { id: step.allocationId },
          data: { reversedPaise: { increment: step.amountPaise } },
        });
        if (
          !(await adjustPaid(tx, schoolId, step.invoiceId, -step.amountPaise))
        ) {
          throw new ConflictException(
            'An invoice changed just now; reload and try again',
          );
        }
      }
      const reversal = await tx.paymentReversal.create({
        data: {
          schoolId,
          paymentId,
          kind: input.kind,
          amountPaise: amount,
          reason: input.reason,
          createdById: ctx.userId,
        },
      });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: `fees.payment.${input.kind}`,
          entityType: 'payment',
          entityId: paymentId,
          before: { reversedPaise: payment.reversedPaise },
          after: {
            reversalId: reversal.id,
            amountPaise: amount,
            reason: input.reason,
            invoices: plan.map((s) => ({
              invoiceId: s.invoiceId,
              amountPaise: s.amountPaise,
            })),
          },
        },
        schoolId,
      );
    });
  }

  /** Cancels an invoice nothing has been paid on. */
  async cancelInvoice(
    ctx: SchoolContext,
    request: AppRequest,
    invoiceId: string,
    reason: string,
  ): Promise<void> {
    const before = await ctx.db.invoice.findFirst({ where: { id: invoiceId } });
    if (!before) throw new NotFoundException('No such invoice');
    const updated = await ctx.db.invoice.updateMany({
      where: { id: invoiceId, paidPaise: 0, status: { not: 'cancelled' } },
      data: { status: 'cancelled', cancelReason: reason },
    });
    if (updated.count === 0) {
      throw new ConflictException(
        before.status === 'cancelled'
          ? 'This invoice is already cancelled'
          : 'Money has been paid on this invoice; refund it first',
      );
    }
    await this.audit.record(ctx.db, request, {
      action: 'fees.invoice.cancelled',
      entityType: 'invoice',
      entityId: invoiceId,
      before: { status: before.status },
      after: { status: 'cancelled', reason },
    });
  }
}
