import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { FeeHeadDto, FeeStructureDto } from '@school/types';
import {
  feeHeadSchema,
  feeInstalmentSchema,
  feeStructureItemSchema,
  feeStructureSchema,
  updateFeeHeadSchema,
  updateFeeStructureItemSchema,
  updateFeeStructureSchema,
} from '@school/validation';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { fromDate, parseId, parseInput, toDate } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { Prisma } from '../generated/prisma/client.js';
import { FeesService } from './fees.service.js';

const STRUCTURE_INCLUDE = {
  academicYear: { select: { name: true } },
  schoolClass: { select: { name: true, sortOrder: true } },
  instalments: { orderBy: [{ dueDate: 'asc' }, { name: 'asc' }] },
  items: {
    include: { feeHead: { select: { name: true } } },
    orderBy: { createdAt: 'asc' },
  },
} as const satisfies Prisma.FeeStructureInclude;

type StructureRow = Prisma.FeeStructureGetPayload<{
  include: typeof STRUCTURE_INCLUDE;
}>;

function toStructureDto(
  s: StructureRow,
  invoiceCount: number,
): FeeStructureDto {
  return {
    id: s.id,
    name: s.name,
    academicYearId: s.academicYearId,
    academicYearName: s.academicYear.name,
    classId: s.classId,
    className: s.schoolClass.name,
    lateFinePaise: s.lateFinePaise,
    lateFineGraceDays: s.lateFineGraceDays,
    instalments: s.instalments.map((i) => ({
      id: i.id,
      name: i.name,
      dueDate: fromDate(i.dueDate),
    })),
    items: s.items.map((i) => ({
      id: i.id,
      instalmentId: i.instalmentId,
      feeHeadId: i.feeHeadId,
      feeHeadName: i.feeHead.name,
      amountPaise: i.amountPaise,
      newAdmissionsOnly: i.newAdmissionsOnly,
    })),
    annualPaise: s.items
      .filter((i) => !i.newAdmissionsOnly)
      .reduce((sum, i) => sum + i.amountPaise, 0),
    invoiceCount,
  };
}

const toHeadDto = (h: {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
}): FeeHeadDto => ({
  id: h.id,
  name: h.name,
  description: h.description,
  active: h.active,
});

function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
  );
}

const structureListQuery = z.object({ academicYearId: z.uuid().optional() });

/**
 * Fee heads and structures: what each class pays in a year and when. Staff
 * who read fees can see them; accounts changes them.
 */
@Controller('school/fees/setup')
export class FeesSetupController {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FeesService) private readonly fees: FeesService,
  ) {}

  @Get('heads')
  @SchoolRoute('fees.read', 'fees', 'school')
  async heads(@CurrentSchool() ctx: SchoolContext): Promise<FeeHeadDto[]> {
    const rows = await ctx.db.feeHead.findMany({ orderBy: { name: 'asc' } });
    return rows.map(toHeadDto);
  }

  @Post('heads')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async createHead(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<FeeHeadDto> {
    const input = parseInput(feeHeadSchema, body);
    try {
      const row = await ctx.db.feeHead.create({
        data: {
          schoolId: ctx.school.id,
          name: input.name,
          description: input.description ?? null,
        },
      });
      await this.audit.record(ctx.db, request, {
        action: 'fees.head.created',
        entityType: 'fee_head',
        entityId: row.id,
        after: { name: row.name },
      });
      return toHeadDto(row);
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('A fee head with that name exists');
      throw e;
    }
  }

  @Patch('heads/:id')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async updateHead(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<FeeHeadDto> {
    const id = parseId(rawId);
    const input = parseInput(updateFeeHeadSchema, body);
    const before = await ctx.db.feeHead.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such fee head');
    try {
      await ctx.db.feeHead.updateMany({ where: { id }, data: input });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('A fee head with that name exists');
      throw e;
    }
    await this.audit.record(ctx.db, request, {
      action: 'fees.head.updated',
      entityType: 'fee_head',
      entityId: id,
      before: { name: before.name, active: before.active },
      after: input,
    });
    return toHeadDto(await ctx.db.feeHead.findFirstOrThrow({ where: { id } }));
  }

  @Get('structures')
  @SchoolRoute('fees.read', 'fees', 'school')
  async structures(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<FeeStructureDto[]> {
    const q = parseInput(structureListQuery, query);
    const rows = await ctx.db.feeStructure.findMany({
      where: { academicYearId: q.academicYearId },
      include: STRUCTURE_INCLUDE,
    });
    const counts = await this.invoiceCounts(
      ctx,
      rows.map((r) => r.id),
    );
    return rows
      .sort(
        (a, b) =>
          b.academicYear.name.localeCompare(a.academicYear.name) ||
          a.schoolClass.sortOrder - b.schoolClass.sortOrder,
      )
      .map((r) => toStructureDto(r, counts.get(r.id) ?? 0));
  }

  @Post('structures')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async createStructure(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<FeeStructureDto> {
    const input = parseInput(feeStructureSchema, body);
    const [year, klass] = await Promise.all([
      ctx.db.academicYear.findFirst({ where: { id: input.academicYearId } }),
      ctx.db.schoolClass.findFirst({ where: { id: input.classId } }),
    ]);
    if (!year) throw new BadRequestException('No such academic year');
    if (!klass) throw new BadRequestException('No such class');
    try {
      const row = await ctx.db.feeStructure.create({
        data: { schoolId: ctx.school.id, ...input },
      });
      await this.audit.record(ctx.db, request, {
        action: 'fees.structure.created',
        entityType: 'fee_structure',
        entityId: row.id,
        after: input,
      });
      return this.structure(ctx, row.id);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException(
          'This class already has a structure for that year',
        );
      }
      throw e;
    }
  }

  @Get('structures/:id')
  @SchoolRoute('fees.read', 'fees', 'school')
  async structure(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const row = await ctx.db.feeStructure.findFirst({
      where: { id },
      include: STRUCTURE_INCLUDE,
    });
    if (!row) throw new NotFoundException('No such fee structure');
    const counts = await this.invoiceCounts(ctx, [id]);
    return toStructureDto(row, counts.get(id) ?? 0);
  }

  @Patch('structures/:id')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async updateStructure(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const input = parseInput(updateFeeStructureSchema, body);
    const before = await ctx.db.feeStructure.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such fee structure');
    await ctx.db.feeStructure.updateMany({ where: { id }, data: input });
    await this.audit.record(ctx.db, request, {
      action: 'fees.structure.updated',
      entityType: 'fee_structure',
      entityId: id,
      before: {
        name: before.name,
        lateFinePaise: before.lateFinePaise,
        lateFineGraceDays: before.lateFineGraceDays,
      },
      after: input,
    });
    return this.structure(ctx, id);
  }

  @Post('structures/:id/instalments')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async addInstalment(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const input = parseInput(feeInstalmentSchema, body);
    const structure = await ctx.db.feeStructure.findFirst({ where: { id } });
    if (!structure) throw new NotFoundException('No such fee structure');
    try {
      const row = await ctx.db.feeInstalment.create({
        data: {
          schoolId: ctx.school.id,
          structureId: id,
          name: input.name,
          dueDate: toDate(input.dueDate),
        },
      });
      await this.audit.record(ctx.db, request, {
        action: 'fees.instalment.created',
        entityType: 'fee_instalment',
        entityId: row.id,
        after: { structureId: id, ...input },
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('An instalment with that name exists');
      throw e;
    }
    return this.structure(ctx, id);
  }

  /** Only before any invoice was raised for it. */
  @Delete('instalments/:id')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async deleteInstalment(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const instalment = await ctx.db.feeInstalment.findFirst({ where: { id } });
    if (!instalment) throw new NotFoundException('No such instalment');
    const invoices = await ctx.db.invoice.count({
      where: { instalmentId: id },
    });
    if (invoices > 0) {
      throw new ConflictException(
        'Invoices exist for this instalment; cancel them first',
      );
    }
    await ctx.db.feeInstalment.deleteMany({ where: { id } });
    await this.audit.record(ctx.db, request, {
      action: 'fees.instalment.deleted',
      entityType: 'fee_instalment',
      entityId: id,
      before: { name: instalment.name, dueDate: fromDate(instalment.dueDate) },
    });
    return this.structure(ctx, instalment.structureId);
  }

  @Post('structures/:id/items')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async addItem(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const input = parseInput(feeStructureItemSchema, body);
    const [instalment, head] = await Promise.all([
      ctx.db.feeInstalment.findFirst({
        where: { id: input.instalmentId, structureId: id },
      }),
      ctx.db.feeHead.findFirst({
        where: { id: input.feeHeadId, active: true },
      }),
    ]);
    if (!instalment)
      throw new BadRequestException('No such instalment in this structure');
    if (!head) throw new BadRequestException('No such fee head');
    try {
      const row = await ctx.db.feeStructureItem.create({
        data: { schoolId: ctx.school.id, structureId: id, ...input },
      });
      await this.audit.record(ctx.db, request, {
        action: 'fees.item.created',
        entityType: 'fee_structure_item',
        entityId: row.id,
        after: { structureId: id, ...input },
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException(
          'That fee head is already in this instalment',
        );
      }
      throw e;
    }
    return this.structure(ctx, id);
  }

  @Patch('items/:id')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async updateItem(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const input = parseInput(updateFeeStructureItemSchema, body);
    const before = await ctx.db.feeStructureItem.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such amount');
    await ctx.db.feeStructureItem.updateMany({ where: { id }, data: input });
    await this.audit.record(ctx.db, request, {
      action: 'fees.item.updated',
      entityType: 'fee_structure_item',
      entityId: id,
      before: {
        amountPaise: before.amountPaise,
        newAdmissionsOnly: before.newAdmissionsOnly,
      },
      after: input,
    });
    return this.structure(ctx, before.structureId);
  }

  @Delete('items/:id')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async deleteItem(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ): Promise<FeeStructureDto> {
    const id = parseId(rawId);
    const before = await ctx.db.feeStructureItem.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such amount');
    await ctx.db.feeStructureItem.deleteMany({ where: { id } });
    await this.audit.record(ctx.db, request, {
      action: 'fees.item.deleted',
      entityType: 'fee_structure_item',
      entityId: id,
      before: { feeHeadId: before.feeHeadId, amountPaise: before.amountPaise },
    });
    return this.structure(ctx, before.structureId);
  }

  /** Raises the year's invoices for every student in the class. */
  @Post('structures/:id/generate-invoices')
  @SchoolRoute('fees.structure.manage', 'fees', 'school')
  async generate(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ) {
    return this.fees.generateInvoices(ctx, request, parseId(rawId));
  }

  private async invoiceCounts(ctx: SchoolContext, structureIds: string[]) {
    if (structureIds.length === 0) return new Map<string, number>();
    const instalments = await ctx.db.feeInstalment.findMany({
      where: { structureId: { in: structureIds } },
      select: { id: true, structureId: true },
    });
    const grouped = await ctx.db.invoice.groupBy({
      by: ['instalmentId'],
      where: {
        instalmentId: { in: instalments.map((i) => i.id) },
        status: { not: 'cancelled' },
      },
      _count: { _all: true },
    });
    const byInstalment = new Map(
      grouped.map((g) => [g.instalmentId, g._count._all]),
    );
    const counts = new Map<string, number>();
    for (const i of instalments) {
      counts.set(
        i.structureId,
        (counts.get(i.structureId) ?? 0) + (byInstalment.get(i.id) ?? 0),
      );
    }
    return counts;
  }
}
