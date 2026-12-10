import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  APPLICATION_STATUSES,
  type ApplicationDto,
  type ApplicationStatus,
  type ApplicationSummaryDto,
} from '@school/types';
import {
  admitSchema,
  applicationSchema,
  decisionSchema,
  updateApplicationSchema,
  withdrawSchema,
} from '@school/validation';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput, toDate, todayInIndia } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { Prisma } from '../generated/prisma/client.js';
import { AdmissionsService } from './admissions.service.js';
import { applicationTransition } from './application-state.js';
import {
  APPLICATION_INCLUDE,
  APPLICATION_SUMMARY_INCLUDE,
  toApplicationDto,
  toApplicationSummaryDto,
} from './mappers.js';

const listQuery = z.object({
  status: z.enum(APPLICATION_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});

/** Applications: details, test or interview, decision and admission. */
@Controller('school/admissions')
export class ApplicationsController {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AdmissionsService) private readonly admissions: AdmissionsService,
  ) {}

  /** Counts for the admissions home: what waits for whom. */
  @Get('summary')
  @SchoolRoute('admissions.read', 'admissions')
  async summary(@CurrentSchool() ctx: SchoolContext) {
    const [byStatus, openEnquiries, followUpsDue] = await Promise.all([
      ctx.db.application.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      ctx.db.enquiry.count({ where: { status: 'open' } }),
      ctx.db.enquiry.count({
        where: { status: 'open', followUpOn: { lte: toDate(todayInIndia()) } },
      }),
    ]);
    const applications = Object.fromEntries(
      APPLICATION_STATUSES.map((s) => [s, 0]),
    ) as Record<ApplicationStatus, number>;
    for (const row of byStatus) applications[row.status] = row._count._all;
    return { applications, openEnquiries, followUpsDue };
  }

  @Get('applications')
  @SchoolRoute('admissions.read', 'admissions')
  async list(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<ApplicationSummaryDto[]> {
    const q = parseInput(listQuery, query);
    const search = q.search
      ? {
          OR: [
            { firstName: { contains: q.search, mode: 'insensitive' } },
            { lastName: { contains: q.search, mode: 'insensitive' } },
            { applicationNumber: { contains: q.search, mode: 'insensitive' } },
          ] satisfies Prisma.ApplicationWhereInput[],
        }
      : {};
    const rows = await ctx.db.application.findMany({
      where: { status: q.status, ...search },
      include: APPLICATION_SUMMARY_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return rows.map(toApplicationSummaryDto);
  }

  @Post('applications')
  @SchoolRoute('admissions.manage', 'admissions')
  async create(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<ApplicationDto> {
    const input = parseInput(applicationSchema, body);
    const id = await this.admissions.createApplication(ctx, request, input);
    return this.get(ctx, id);
  }

  @Get('applications/:id')
  @SchoolRoute('admissions.read', 'admissions')
  async get(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<ApplicationDto> {
    const id = parseId(rawId);
    const row = await ctx.db.application.findFirst({
      where: { id },
      include: APPLICATION_INCLUDE,
    });
    if (!row) throw new NotFoundException('No such application');
    const decidedBy = row.decidedById
      ? await ctx.db.user.findUnique({
          where: { id: row.decidedById },
          select: { name: true },
        })
      : null;
    return toApplicationDto(row, decidedBy?.name ?? null);
  }

  /** Front office edits details and records the test or interview. */
  @Patch('applications/:id')
  @SchoolRoute('admissions.manage', 'admissions')
  async update(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ApplicationDto> {
    const id = parseId(rawId);
    const input = parseInput(updateApplicationSchema, body);
    const before = await ctx.db.application.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such application');
    if (!applicationTransition(before.status, 'edit')) {
      throw new ConflictException(
        'A decision has been made; the application can no longer change',
      );
    }
    if (input.classId) {
      const found = await ctx.db.schoolClass.findFirst({
        where: { id: input.classId },
      });
      if (!found) throw new BadRequestException('No such class');
    }
    if (input.academicYearId) {
      const found = await ctx.db.academicYear.findFirst({
        where: { id: input.academicYearId },
      });
      if (!found) throw new BadRequestException('No such academic year');
    }
    const { guardians, dateOfBirth, assessmentOn, ...rest } = input;
    const updated = await ctx.db.application.updateMany({
      where: { id, status: 'submitted' },
      data: {
        ...rest,
        ...(guardians
          ? { guardians: guardians as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dateOfBirth ? { dateOfBirth: toDate(dateOfBirth) } : {}),
        ...(assessmentOn !== undefined
          ? { assessmentOn: toDate(assessmentOn) }
          : {}),
      },
    });
    if (updated.count === 0) {
      throw new ConflictException('The application changed; reload it');
    }
    await this.audit.record(ctx.db, request, {
      action: 'application.updated',
      entityType: 'application',
      entityId: id,
      after: Object.keys(input),
    });
    return this.get(ctx, id);
  }

  /** The principal approves or rejects. */
  @Post('applications/:id/decision')
  @SchoolRoute('admissions.approve', 'admissions')
  async decide(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ApplicationDto> {
    const id = parseId(rawId);
    const input = parseInput(decisionSchema, body);
    const action = input.decision === 'approved' ? 'approve' : 'reject';
    const updated = await ctx.db.application.updateMany({
      where: { id, status: 'submitted' },
      data: {
        status: input.decision,
        decisionRemarks: input.remarks ?? null,
        decidedAt: new Date(),
        decidedById: ctx.userId,
      },
    });
    if (updated.count === 0) await this.explainRefusal(ctx, id, action);
    await this.audit.record(ctx.db, request, {
      action: `application.${input.decision}`,
      entityType: 'application',
      entityId: id,
      before: { status: 'submitted' },
      after: { status: input.decision, remarks: input.remarks ?? null },
    });
    return this.get(ctx, id);
  }

  @Post('applications/:id/withdraw')
  @SchoolRoute('admissions.manage', 'admissions')
  async withdraw(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ApplicationDto> {
    const id = parseId(rawId);
    const input = parseInput(withdrawSchema, body);
    const before = await ctx.db.application.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such application');
    const updated = await ctx.db.application.updateMany({
      where: { id, status: { in: ['submitted', 'approved'] } },
      data: { status: 'withdrawn', decisionRemarks: input.remarks ?? null },
    });
    if (updated.count === 0) await this.explainRefusal(ctx, id, 'withdraw');
    await this.audit.record(ctx.db, request, {
      action: 'application.withdrawn',
      entityType: 'application',
      entityId: id,
      before: { status: before.status },
      after: { status: 'withdrawn', remarks: input.remarks ?? null },
    });
    return this.get(ctx, id);
  }

  /** Front office admits an approved child into a section. */
  @Post('applications/:id/admit')
  @SchoolRoute('admissions.manage', 'admissions')
  async admit(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ) {
    const id = parseId(rawId);
    const input = parseInput(admitSchema, body);
    return this.admissions.admit(ctx, request, id, input);
  }

  private async explainRefusal(
    ctx: SchoolContext,
    id: string,
    action: 'approve' | 'reject' | 'withdraw',
  ): Promise<never> {
    const row = await ctx.db.application.findFirst({
      where: { id },
      select: { status: true },
    });
    if (!row) throw new NotFoundException('No such application');
    throw new ConflictException(
      `This application is ${row.status}; it cannot be ${action === 'withdraw' ? 'withdrawn' : `${action}d`} now`,
    );
  }
}
