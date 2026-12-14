import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Put,
  Req,
} from '@nestjs/common';
import type { TimetableDto } from '@school/types';
import { timetableSlotSchema } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput } from '../common/http.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { currentYear, staffScope } from '../common/teaching.js';
import { TimetableService } from './timetable.service.js';

/**
 * Class and teacher timetables for the current academic year (ADR-007).
 * Staff read any section's week; the school admin edits it one cell at a
 * time. Students and parents read theirs through /school/my.
 */
@Controller('school/timetable')
export class TimetableController {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(TimetableService) private readonly timetables: TimetableService,
  ) {}

  @Get('sections/:id')
  @SchoolRoute('timetable.read', 'timetable')
  async section(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<TimetableDto> {
    staffScope(ctx, 'timetable.read');
    const section = await this.findSection(ctx, parseId(rawId));
    return this.timetables.forSection(ctx.db, section);
  }

  /** The signed-in teacher's week. */
  @Get('mine')
  @SchoolRoute('timetable.read', 'timetable')
  async mine(@CurrentSchool() ctx: SchoolContext): Promise<TimetableDto> {
    staffScope(ctx, 'timetable.read');
    const me = await ctx.db.user.findUniqueOrThrow({
      where: { id: ctx.userId },
      select: { id: true, name: true },
    });
    return this.timetables.forTeacher(ctx.db, me);
  }

  @Get('teachers/:userId')
  @SchoolRoute('timetable.read', 'timetable', 'school')
  async teacher(
    @CurrentSchool() ctx: SchoolContext,
    @Param('userId') userId: string,
  ): Promise<TimetableDto> {
    const membership = await ctx.db.membership.findFirst({
      where: { userId, role: 'teacher' },
      select: { user: { select: { id: true, name: true } } },
    });
    if (!membership) throw new NotFoundException('No such teacher');
    return this.timetables.forTeacher(ctx.db, membership.user);
  }

  /**
   * Sets one cell of a section's week to a subject, or clears it. The
   * teacher comes from the section's teaching assignment for the subject.
   */
  @Put('sections/:id/slots')
  @SchoolRoute('timetable.manage', 'timetable')
  async setSlot(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<TimetableDto> {
    const section = await this.findSection(ctx, parseId(rawId));
    const input = parseInput(timetableSlotSchema, body);
    const year = await currentYear(ctx.db);
    if (!year) {
      throw new BadRequestException(
        'Set the current academic year in School setup first',
      );
    }
    const period = await ctx.db.period.findFirst({
      where: { id: input.periodId },
    });
    if (!period) throw new BadRequestException('No such period');
    if (period.isBreak) {
      throw new BadRequestException('Nothing is taught in a break');
    }
    const key = {
      academicYearId: year.id,
      sectionId: section.id,
      dayOfWeek: input.dayOfWeek,
      periodId: input.periodId,
    };

    if (input.subjectId === null) {
      await ctx.db.timetableSlot.deleteMany({ where: key });
    } else {
      const subject = await ctx.db.subject.findFirst({
        where: { id: input.subjectId, active: true },
        select: { id: true },
      });
      if (!subject) throw new BadRequestException('No such subject');
      const assignment = await ctx.db.teachingAssignment.findFirst({
        where: {
          academicYearId: year.id,
          sectionId: section.id,
          subjectId: subject.id,
        },
        select: { teacherUserId: true },
      });
      const data = {
        subjectId: subject.id,
        teacherUserId: assignment?.teacherUserId ?? null,
        room: input.room ?? null,
      };
      try {
        await ctx.db.timetableSlot.upsert({
          where: {
            academicYearId_sectionId_dayOfWeek_periodId: key,
          },
          create: { schoolId: ctx.school.id, ...key, ...data },
          update: data,
        });
      } catch (e) {
        if (isUniqueViolation(e)) {
          throw new ConflictException(
            "This subject's teacher already has another class in that period",
          );
        }
        throw e;
      }
    }
    await this.audit.record(ctx.db, request, {
      action: input.subjectId ? 'timetable.slot_set' : 'timetable.slot_cleared',
      entityType: 'timetable_slot',
      entityId: null,
      after: { ...key, subjectId: input.subjectId },
    });
    return this.timetables.forSection(ctx.db, section);
  }

  private async findSection(ctx: SchoolContext, id: string) {
    const section = await ctx.db.section.findFirst({
      where: { id },
      select: { id: true, name: true, schoolClass: { select: { name: true } } },
    });
    if (!section) throw new NotFoundException('No such section');
    return section;
  }
}
