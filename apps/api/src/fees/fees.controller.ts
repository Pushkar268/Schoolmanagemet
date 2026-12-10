import {
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  CONCESSION_STATUSES,
  PAYMENT_METHODS,
  type CollectionsReportDto,
  type ConcessionDto,
  type DuesByClassDto,
  type DuesReportDto,
  type DuesRowDto,
  type FeesSummaryDto,
  type InvoiceDto,
  type Paged,
  type PaymentDto,
  type PaymentMethod,
  type StudentLedgerDto,
} from '@school/types';
import {
  applyLateFinesSchema,
  cancelInvoiceSchema,
  collectionsQuerySchema,
  concessionDecisionSchema,
  concessionSchema,
  counterPaymentSchema,
  duesQuerySchema,
  invoiceListQuerySchema,
  reversalSchema,
} from '@school/validation';
import { z } from 'zod';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import {
  fromDate,
  parseId,
  parseInput,
  toDate,
  todayInIndia,
} from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import type { Prisma } from '../generated/prisma/client.js';
import { FeesService } from './fees.service.js';
import {
  CONCESSION_INCLUDE,
  CURRENT_ENROLMENT,
  INVOICE_INCLUDE,
  PAYMENT_INCLUDE,
  currentClass,
  studentName,
  toConcessionDto,
  toInvoiceDto,
  toPaymentDto,
  toReversalDto,
  userNames,
} from './mappers.js';
import { balancePaise, payablePaise } from './pricing.js';

/** Midnight in India of a YYYY-MM-DD day, as an instant. */
function startOfIndianDay(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00+05:30`));
}
function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const concessionListQuery = z.object({
  status: z.enum(CONCESSION_STATUSES).optional(),
  studentId: z.uuid().optional(),
});

/**
 * Collecting fees: invoices, a student's ledger, concessions, counter
 * payments and receipts, refunds, and the reports accounts staff use.
 * School-wide staff only; parents use my-fees.
 */
@Controller('school/fees')
export class FeesController {
  constructor(@Inject(FeesService) private readonly fees: FeesService) {}

  @Get('summary')
  @SchoolRoute('fees.read', 'fees', 'school')
  async summary(@CurrentSchool() ctx: SchoolContext): Promise<FeesSummaryDto> {
    const today = todayInIndia();
    const monthStart = `${today.slice(0, 8)}01`;
    const open = {
      status: { in: ['issued', 'partially_paid'] },
    } satisfies Prisma.InvoiceWhereInput;
    const overdueWhere = { ...open, dueDate: { lt: toDate(today) } };
    const sums = {
      totalPaise: true,
      concessionPaise: true,
      finePaise: true,
      paidPaise: true,
    } as const;
    const [
      todayIn,
      monthIn,
      todayOut,
      monthOut,
      outstanding,
      overdue,
      overdueStudents,
      waiting,
    ] = await Promise.all([
      ctx.db.payment.aggregate({
        where: { receivedOn: toDate(today) },
        _sum: { amountPaise: true },
      }),
      ctx.db.payment.aggregate({
        where: { receivedOn: { gte: toDate(monthStart) } },
        _sum: { amountPaise: true },
      }),
      ctx.db.paymentReversal.aggregate({
        where: { createdAt: { gte: startOfIndianDay(today) } },
        _sum: { amountPaise: true },
      }),
      ctx.db.paymentReversal.aggregate({
        where: { createdAt: { gte: startOfIndianDay(monthStart) } },
        _sum: { amountPaise: true },
      }),
      ctx.db.invoice.aggregate({ where: open, _sum: sums }),
      ctx.db.invoice.aggregate({ where: overdueWhere, _sum: sums }),
      ctx.db.invoice.groupBy({ by: ['studentId'], where: overdueWhere }),
      ctx.db.feeConcession.count({ where: { status: 'requested' } }),
    ]);
    const balance = (s: typeof outstanding._sum) =>
      (s.totalPaise ?? 0) -
      (s.concessionPaise ?? 0) +
      (s.finePaise ?? 0) -
      (s.paidPaise ?? 0);
    return {
      collectedTodayPaise:
        (todayIn._sum.amountPaise ?? 0) - (todayOut._sum.amountPaise ?? 0),
      collectedThisMonthPaise:
        (monthIn._sum.amountPaise ?? 0) - (monthOut._sum.amountPaise ?? 0),
      outstandingPaise: balance(outstanding._sum),
      overduePaise: balance(overdue._sum),
      overdueStudents: overdueStudents.length,
      concessionsWaiting: waiting,
    };
  }

  @Get('invoices')
  @SchoolRoute('fees.read', 'fees', 'school')
  async invoices(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<Paged<InvoiceDto>> {
    const q = parseInput(invoiceListQuerySchema, query);
    const where: Prisma.InvoiceWhereInput = {
      studentId: q.studentId,
      ...(q.status === 'open'
        ? { status: { in: ['issued', 'partially_paid'] } }
        : q.status
          ? { status: q.status }
          : {}),
      ...(q.classId
        ? { instalment: { structure: { classId: q.classId } } }
        : {}),
    };
    const [total, rows] = await Promise.all([
      ctx.db.invoice.count({ where }),
      ctx.db.invoice.findMany({
        where,
        include: INVOICE_INCLUDE,
        orderBy: [{ dueDate: 'asc' }, { invoiceNumber: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    const today = todayInIndia();
    return { total, items: rows.map((r) => toInvoiceDto(r, today)) };
  }

  @Get('invoices/:id')
  @SchoolRoute('fees.read', 'fees', 'school')
  async invoice(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<InvoiceDto> {
    const row = await ctx.db.invoice.findFirst({
      where: { id: parseId(rawId) },
      include: INVOICE_INCLUDE,
    });
    if (!row) throw new NotFoundException('No such invoice');
    return toInvoiceDto(row);
  }

  @Post('invoices/:id/cancel')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async cancel(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<InvoiceDto> {
    const id = parseId(rawId);
    const input = parseInput(cancelInvoiceSchema, body);
    await this.fees.cancelInvoice(ctx, request, id, input.reason);
    return this.invoice(ctx, id);
  }

  @Post('late-fines')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async lateFines(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ) {
    const input = parseInput(applyLateFinesSchema, body);
    return this.fees.applyLateFines(ctx, request, input.asOf ?? todayInIndia());
  }

  /** Everything about one student's fees, for the collection counter. */
  @Get('students/:id/ledger')
  @SchoolRoute('fees.read', 'fees', 'school')
  async ledger(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<StudentLedgerDto> {
    const id = parseId(rawId);
    const student = await ctx.db.student.findFirst({
      where: { id },
      include: {
        enrolments: CURRENT_ENROLMENT,
        guardians: {
          orderBy: { isPrimary: 'desc' },
          include: { guardian: { select: { name: true, phoneNumber: true } } },
        },
      },
    });
    if (!student) throw new NotFoundException('No such student');
    const [invoices, payments, concessions] = await Promise.all([
      ctx.db.invoice.findMany({
        where: { studentId: id },
        include: INVOICE_INCLUDE,
        orderBy: [{ dueDate: 'asc' }, { invoiceNumber: 'asc' }],
      }),
      ctx.db.payment.findMany({
        where: { studentId: id },
        include: PAYMENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      ctx.db.feeConcession.findMany({
        where: { studentId: id },
        include: CONCESSION_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const names = await userNames(ctx.db, [
      ...payments.flatMap((p) => [
        p.collectedById,
        ...p.reversals.map((r) => r.createdById),
      ]),
      ...concessions.flatMap((c) => [c.requestedById, c.decidedById]),
    ]);
    const today = todayInIndia();
    const invoiceDtos = invoices.map((i) => toInvoiceDto(i, today));
    const live = invoiceDtos.filter((i) => i.status !== 'cancelled');
    return {
      student: {
        id: student.id,
        name: studentName(student),
        admissionNumber: student.admissionNumber,
        currentClass: currentClass(student.enrolments),
        guardians: student.guardians.map((g) => ({
          name: g.guardian.name,
          phoneNumber: g.guardian.phoneNumber,
        })),
      },
      invoices: invoiceDtos,
      payments: payments.map((p) => toPaymentDto(p, names)),
      concessions: concessions.map((c) => toConcessionDto(c, names)),
      totals: {
        payablePaise: live.reduce((s, i) => s + payablePaise(i), 0),
        paidPaise: live.reduce((s, i) => s + i.paidPaise, 0),
        balancePaise: live.reduce((s, i) => s + i.balancePaise, 0),
        overduePaise: live
          .filter((i) => i.overdue)
          .reduce((s, i) => s + i.balancePaise, 0),
      },
    };
  }

  // --- Concessions ----------------------------------------------------------

  @Get('concessions')
  @SchoolRoute('fees.read', 'fees', 'school')
  async concessions(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<ConcessionDto[]> {
    const q = parseInput(concessionListQuery, query);
    const rows = await ctx.db.feeConcession.findMany({
      where: { status: q.status, studentId: q.studentId },
      include: CONCESSION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const names = await userNames(
      ctx.db,
      rows.flatMap((c) => [c.requestedById, c.decidedById]),
    );
    return rows.map((c) => toConcessionDto(c, names));
  }

  @Post('concessions')
  @SchoolRoute('fees.collect', 'fees', 'school')
  async requestConcession(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<ConcessionDto> {
    const input = parseInput(concessionSchema, body);
    const id = await this.fees.requestConcession(ctx, request, input);
    return this.concession(ctx, id);
  }

  @Post('concessions/:id/decision')
  @SchoolRoute('fees.concession.approve', 'fees', 'school')
  async decide(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ConcessionDto & { repricedInvoices: number }> {
    const id = parseId(rawId);
    const input = parseInput(concessionDecisionSchema, body);
    const { repriced } = await this.fees.decideConcession(
      ctx,
      request,
      id,
      input.decision,
      input.remarks ?? null,
    );
    return { ...(await this.concession(ctx, id)), repricedInvoices: repriced };
  }

  private async concession(
    ctx: SchoolContext,
    id: string,
  ): Promise<ConcessionDto> {
    const row = await ctx.db.feeConcession.findFirstOrThrow({
      where: { id },
      include: CONCESSION_INCLUDE,
    });
    const names = await userNames(ctx.db, [row.requestedById, row.decidedById]);
    return toConcessionDto(row, names);
  }

  // --- Payments -------------------------------------------------------------

  @Post('payments')
  @SchoolRoute('fees.collect', 'fees', 'school')
  async collect(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<PaymentDto> {
    const input = parseInput(counterPaymentSchema, body);
    const id = await this.fees.recordCounterPayment(ctx, request, input);
    return this.payment(ctx, id);
  }

  /** A payment with its receipt details. */
  @Get('payments/:id')
  @SchoolRoute('fees.read', 'fees', 'school')
  async payment(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<PaymentDto> {
    const row = await ctx.db.payment.findFirst({
      where: { id: parseId(rawId) },
      include: PAYMENT_INCLUDE,
    });
    if (!row) throw new NotFoundException('No such payment');
    const names = await userNames(ctx.db, [
      row.collectedById,
      ...row.reversals.map((r) => r.createdById),
    ]);
    return toPaymentDto(row, names);
  }

  @Post('payments/:id/reversals')
  @SchoolRoute('fees.refund', 'fees', 'school')
  async reverse(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<PaymentDto> {
    const id = parseId(rawId);
    const input = parseInput(reversalSchema, body);
    await this.fees.reverse(ctx, request, id, input);
    return this.payment(ctx, id);
  }

  // --- Reports --------------------------------------------------------------

  /** What is owed, by class and section and by student. */
  @Get('reports/dues')
  @SchoolRoute('fees.read', 'fees', 'school')
  async dues(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<DuesReportDto> {
    const q = parseInput(duesQuerySchema, query);
    const asOf = q.asOf ?? todayInIndia();
    const placement: Prisma.EnrolmentWhereInput = {
      academicYear: { isCurrent: true },
      ...(q.sectionId ? { sectionId: q.sectionId } : {}),
      ...(q.classId ? { section: { classId: q.classId } } : {}),
    };
    const invoices = await ctx.db.invoice.findMany({
      where: {
        status: { in: ['issued', 'partially_paid'] },
        ...(q.classId || q.sectionId
          ? { student: { enrolments: { some: placement } } }
          : {}),
      },
      select: {
        studentId: true,
        dueDate: true,
        totalPaise: true,
        concessionPaise: true,
        finePaise: true,
        paidPaise: true,
        student: {
          select: {
            firstName: true,
            lastName: true,
            admissionNumber: true,
            enrolments: CURRENT_ENROLMENT,
            guardians: {
              orderBy: { isPrimary: 'desc' },
              take: 1,
              select: { guardian: { select: { phoneNumber: true } } },
            },
          },
        },
      },
      orderBy: { dueDate: 'asc' },
    });

    const students = new Map<string, DuesRowDto & { sortKey: string }>();
    const classes = new Map<
      string,
      DuesByClassDto & { sortOrder: number; ids: Set<string> }
    >();
    for (const inv of invoices) {
      const due = fromDate(inv.dueDate);
      const balance = balancePaise(inv);
      const overdue = due < asOf ? balance : 0;
      const enrolment = inv.student.enrolments[0];
      let row = students.get(inv.studentId);
      if (!row) {
        row = {
          studentId: inv.studentId,
          studentName: studentName(inv.student),
          admissionNumber: inv.student.admissionNumber,
          currentClass: currentClass(inv.student.enrolments),
          guardianPhone: inv.student.guardians[0]?.guardian.phoneNumber ?? null,
          payablePaise: 0,
          paidPaise: 0,
          balancePaise: 0,
          overduePaise: 0,
          oldestDueDate: null,
          sortKey: `${String(enrolment?.section.schoolClass.sortOrder ?? 9999).padStart(4, '0')} ${enrolment?.section.name ?? ''} ${studentName(inv.student)}`,
        };
        students.set(inv.studentId, row);
      }
      row.payablePaise += payablePaise(inv);
      row.paidPaise += inv.paidPaise;
      row.balancePaise += balance;
      row.overduePaise += overdue;
      if (overdue > 0 && (!row.oldestDueDate || due < row.oldestDueDate))
        row.oldestDueDate = due;
    }
    const rows = [...students.values()]
      .filter((r) => !q.overdueOnly || r.overduePaise > 0)
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    for (const r of rows) {
      const inv = invoices.find((i) => i.studentId === r.studentId)!;
      const e = inv.student.enrolments[0];
      const key = e ? e.section.id : 'none';
      let c = classes.get(key);
      if (!c) {
        c = {
          className: e?.section.schoolClass.name ?? 'Not placed this year',
          sectionName: e?.section.name ?? '',
          sortOrder: e?.section.schoolClass.sortOrder ?? 9999,
          students: 0,
          payablePaise: 0,
          paidPaise: 0,
          balancePaise: 0,
          overduePaise: 0,
          ids: new Set(),
        };
        classes.set(key, c);
      }
      c.ids.add(r.studentId);
      c.students = c.ids.size;
      c.payablePaise += r.payablePaise;
      c.paidPaise += r.paidPaise;
      c.balancePaise += r.balancePaise;
      c.overduePaise += r.overduePaise;
    }
    const sum = (
      k: 'payablePaise' | 'paidPaise' | 'balancePaise' | 'overduePaise',
    ) => rows.reduce((s, r) => s + r[k], 0);
    return {
      byClass: [...classes.values()]
        .sort(
          (a, b) =>
            a.sortOrder - b.sortOrder ||
            a.sectionName.localeCompare(b.sectionName),
        )
        .map(({ sortOrder: _s, ids: _i, ...c }) => c),
      students: rows.map(({ sortKey: _k, ...r }) => r),
      totals: {
        payablePaise: sum('payablePaise'),
        paidPaise: sum('paidPaise'),
        balancePaise: sum('balancePaise'),
        overduePaise: sum('overduePaise'),
      },
    };
  }

  /** Money in and out over some days: the day book. */
  @Get('reports/collections')
  @SchoolRoute('fees.read', 'fees', 'school')
  async collections(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<CollectionsReportDto> {
    const q = parseInput(collectionsQuerySchema, query);
    const [payments, reversals] = await Promise.all([
      ctx.db.payment.findMany({
        where: { receivedOn: { gte: toDate(q.from), lte: toDate(q.to) } },
        include: PAYMENT_INCLUDE,
        orderBy: [{ receivedOn: 'asc' }, { receiptNumber: 'asc' }],
      }),
      ctx.db.paymentReversal.findMany({
        where: {
          createdAt: {
            gte: startOfIndianDay(q.from),
            lt: startOfIndianDay(addDays(q.to, 1)),
          },
        },
        include: {
          payment: {
            select: {
              receiptNumber: true,
              student: { select: { firstName: true, lastName: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const names = await userNames(ctx.db, [
      ...payments.flatMap((p) => [
        p.collectedById,
        ...p.reversals.map((r) => r.createdById),
      ]),
      ...reversals.map((r) => r.createdById),
    ]);
    const dtos = payments.map((p) => toPaymentDto(p, names));
    const byMethod = new Map<
      PaymentMethod,
      { count: number; amountPaise: number }
    >();
    const byCollector = new Map<
      string,
      { count: number; amountPaise: number }
    >();
    for (const p of dtos) {
      const m = byMethod.get(p.method) ?? { count: 0, amountPaise: 0 };
      m.count += 1;
      m.amountPaise += p.amountPaise;
      byMethod.set(p.method, m);
      const who =
        p.collectedByName ?? (p.method === 'online' ? 'Online' : 'Unknown');
      const c = byCollector.get(who) ?? { count: 0, amountPaise: 0 };
      c.count += 1;
      c.amountPaise += p.amountPaise;
      byCollector.set(who, c);
    }
    const received = dtos.reduce((s, p) => s + p.amountPaise, 0);
    const reversed = reversals.reduce((s, r) => s + r.amountPaise, 0);
    return {
      from: q.from,
      to: q.to,
      payments: dtos,
      byMethod: PAYMENT_METHODS.filter((m) => byMethod.has(m)).map(
        (method) => ({
          method,
          ...byMethod.get(method)!,
        }),
      ),
      byCollector: [...byCollector.entries()]
        .map(([name, v]) => ({ name, ...v }))
        .sort((a, b) => b.amountPaise - a.amountPaise),
      reversals: reversals.map((r) => ({
        ...toReversalDto(r, names),
        receiptNumber: r.payment.receiptNumber,
        studentName: studentName(r.payment.student),
      })),
      totals: {
        receivedPaise: received,
        reversedPaise: reversed,
        netPaise: received - reversed,
      },
    };
  }
}
