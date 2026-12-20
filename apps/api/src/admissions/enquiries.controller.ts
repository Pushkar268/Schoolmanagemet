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
import { ENQUIRY_STATUSES, type EnquiryDto } from '@school/types';
import { enquirySchema, updateEnquirySchema } from '@school/validation';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput, toDate, todayInIndia } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { assertAdmissionsOpen } from './admissions.service.js';
import { ENQUIRY_INCLUDE, toEnquiryDto } from './mappers.js';

const listQuery = z.object({
  status: z.enum(ENQUIRY_STATUSES).optional(),
  /** Only open enquiries whose follow-up is due today or earlier. */
  due: z.literal('true').optional(),
});

/** Walk-in, phone and website enquiries, before any application. */
@Controller('school/admissions/enquiries')
export class EnquiriesController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get()
  @SchoolRoute('admissions.read', 'admissions')
  async list(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<EnquiryDto[]> {
    const q = parseInput(listQuery, query);
    const rows = await ctx.db.enquiry.findMany({
      where: q.due
        ? { status: 'open', followUpOn: { lte: toDate(todayInIndia()) } }
        : { status: q.status },
      include: ENQUIRY_INCLUDE,
      orderBy: q.due ? { followUpOn: 'asc' } : { createdAt: 'desc' },
      take: 500,
    });
    return rows.map(toEnquiryDto);
  }

  @Post()
  @SchoolRoute('admissions.manage', 'admissions')
  async create(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<EnquiryDto> {
    const input = parseInput(enquirySchema, body);
    await assertAdmissionsOpen(ctx);
    await this.assertClass(ctx, input.classId);
    const created = await ctx.db.enquiry.create({
      data: {
        schoolId: ctx.school.id,
        childName: input.childName,
        classId: input.classId ?? null,
        guardianName: input.guardianName,
        phoneNumber: input.phoneNumber,
        email: input.email ?? null,
        source: input.source,
        notes: input.notes ?? null,
        followUpOn: toDate(input.followUpOn),
        createdById: ctx.userId,
      },
      include: ENQUIRY_INCLUDE,
    });
    await this.audit.record(ctx.db, request, {
      action: 'enquiry.created',
      entityType: 'enquiry',
      entityId: created.id,
      after: { childName: input.childName, source: input.source },
    });
    return toEnquiryDto(created);
  }

  @Patch(':id')
  @SchoolRoute('admissions.manage', 'admissions')
  async update(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<EnquiryDto> {
    const id = parseId(rawId);
    const input = parseInput(updateEnquirySchema, body);
    const before = await ctx.db.enquiry.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such enquiry');
    if (before.status === 'converted') {
      throw new ConflictException(
        'This enquiry became an application; change the application instead',
      );
    }
    await this.assertClass(ctx, input.classId);
    const updated = await ctx.db.enquiry.update({
      where: { id },
      data: {
        ...input,
        followUpOn:
          input.followUpOn === undefined ? undefined : toDate(input.followUpOn),
      },
      include: ENQUIRY_INCLUDE,
    });
    await this.audit.record(ctx.db, request, {
      action: 'enquiry.updated',
      entityType: 'enquiry',
      entityId: id,
      before: { status: before.status },
      after: { ...input },
    });
    return toEnquiryDto(updated);
  }

  private async assertClass(
    ctx: SchoolContext,
    classId: string | null | undefined,
  ): Promise<void> {
    if (!classId) return;
    const found = await ctx.db.schoolClass.findFirst({
      where: { id: classId },
      select: { id: true },
    });
    if (!found) throw new BadRequestException('No such class');
  }
}
