import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type {
  MyClassesDto,
  PeriodDto,
  SubjectDto,
  TeachingAssignmentDto,
} from '@school/types';
import {
  periodSchema,
  subjectSchema,
  teachingAssignmentSchema,
  updatePeriodSchema,
  updateSubjectSchema,
} from '@school/validation';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput } from '../common/http.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { currentYear, teacherReach } from '../common/teaching.js';
import {
  PERIOD_ORDER,
  SUBJECT_ORDER,
  toAssignmentDto,
  toPeriodDto,
  toSubjectDto,
} from './mappers.js';

const yearQuery = z.object({ academicYearId: z.uuid().optional() });

/**
 * What the school teaches and who teaches it (ADR-007): subjects, the bell
 * schedule and teaching assignments. Everyone at the school reads subjects
 * and periods; the school admin changes them.
 */
@Controller('school/academics')
export class AcademicsController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // --- Subjects -------------------------------------------------------------

  @Get('subjects')
  @SchoolRoute('school.read')
  async subjects(@CurrentSchool() ctx: SchoolContext): Promise<SubjectDto[]> {
    const rows = await ctx.db.subject.findMany({ orderBy: [...SUBJECT_ORDER] });
    return rows.map(toSubjectDto);
  }

  @Post('subjects')
  @SchoolRoute('school.settings.manage')
  async createSubject(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<SubjectDto> {
    const input = parseInput(subjectSchema, body);
    try {
      const created = await ctx.db.subject.create({
        data: { schoolId: ctx.school.id, ...input },
      });
      await this.audit.record(ctx.db, request, {
        action: 'subject.created',
        entityType: 'subject',
        entityId: created.id,
        after: input,
      });
      return toSubjectDto(created);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That subject already exists');
      }
      throw e;
    }
  }

  @Patch('subjects/:id')
  @SchoolRoute('school.settings.manage')
  async updateSubject(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<SubjectDto> {
    const id = parseId(rawId);
    const input = parseInput(updateSubjectSchema, body);
    const before = await ctx.db.subject.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such subject');
    try {
      const updated = await ctx.db.subject.update({
        where: { id },
        data: input,
      });
      await this.audit.record(ctx.db, request, {
        action: 'subject.updated',
        entityType: 'subject',
        entityId: id,
        before: toSubjectDto(before) as object,
        after: input,
      });
      return toSubjectDto(updated);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That subject already exists');
      }
      throw e;
    }
  }

  // --- Periods (bell schedule) ------------------------------------------------

  @Get('periods')
  @SchoolRoute('school.read')
  async periods(@CurrentSchool() ctx: SchoolContext): Promise<PeriodDto[]> {
    const rows = await ctx.db.period.findMany({ orderBy: [...PERIOD_ORDER] });
    return rows.map(toPeriodDto);
  }

  @Post('periods')
  @SchoolRoute('school.settings.manage')
  async createPeriod(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<PeriodDto> {
    const input = parseInput(periodSchema, body);
    try {
      const created = await ctx.db.period.create({
        data: { schoolId: ctx.school.id, ...input },
      });
      await this.audit.record(ctx.db, request, {
        action: 'period.created',
        entityType: 'period',
        entityId: created.id,
        after: input,
      });
      return toPeriodDto(created);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('A period with that name already exists');
      }
      throw e;
    }
  }

  @Patch('periods/:id')
  @SchoolRoute('school.settings.manage')
  async updatePeriod(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<PeriodDto> {
    const id = parseId(rawId);
    const input = parseInput(updatePeriodSchema, body);
    const before = await ctx.db.period.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such period');
    const startTime = input.startTime ?? before.startTime;
    const endTime = input.endTime ?? before.endTime;
    if (endTime <= startTime) {
      throw new BadRequestException('The period must end after it starts');
    }
    if (input.isBreak && !before.isBreak) {
      const used = await ctx.db.timetableSlot.count({
        where: { periodId: id },
      });
      if (used > 0) {
        throw new ConflictException(
          'Classes are timetabled in this period; clear them before making it a break',
        );
      }
    }
    try {
      const updated = await ctx.db.period.update({
        where: { id },
        data: input,
      });
      await this.audit.record(ctx.db, request, {
        action: 'period.updated',
        entityType: 'period',
        entityId: id,
        before: toPeriodDto(before) as object,
        after: input,
      });
      return toPeriodDto(updated);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('A period with that name already exists');
      }
      throw e;
    }
  }

  @Delete('periods/:id')
  @HttpCode(204)
  @SchoolRoute('school.settings.manage')
  async deletePeriod(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ): Promise<void> {
    const id = parseId(rawId);
    const found = await ctx.db.period.findFirst({ where: { id } });
    if (!found) throw new NotFoundException('No such period');
    const used = await ctx.db.timetableSlot.count({ where: { periodId: id } });
    if (used > 0) {
      throw new ConflictException(
        'Classes are timetabled in this period; clear them first',
      );
    }
    await ctx.db.period.delete({ where: { id } });
    await this.audit.record(ctx.db, request, {
      action: 'period.deleted',
      entityType: 'period',
      entityId: id,
      before: toPeriodDto(found) as object,
    });
  }

  // --- Teaching assignments ---------------------------------------------------

  /** Who teaches what in every section of a year (the current one by default). */
  @Get('assignments')
  @SchoolRoute('school.read', undefined, 'school')
  async assignments(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<TeachingAssignmentDto[]> {
    const { academicYearId } = parseInput(yearQuery, query);
    const yearId = academicYearId ?? (await currentYear(ctx.db))?.id;
    if (!yearId) return [];
    const rows = await ctx.db.teachingAssignment.findMany({
      where: { academicYearId: yearId },
      include: { teacher: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toAssignmentDto);
  }

  /**
   * Sets who teaches a subject in a section, or with a null teacher removes
   * the assignment. The section's timetable follows the change; a teacher who
   * would be in two places at once is refused (409).
   */
  @Put('assignments')
  @SchoolRoute('school.settings.manage')
  async setAssignment(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<TeachingAssignmentDto | null> {
    const input = parseInput(teachingAssignmentSchema, body);
    const [year, section, subject] = await Promise.all([
      ctx.db.academicYear.findFirst({
        where: { id: input.academicYearId },
        select: { id: true },
      }),
      ctx.db.section.findFirst({
        where: { id: input.sectionId },
        select: { id: true },
      }),
      ctx.db.subject.findFirst({
        where: { id: input.subjectId },
        select: { id: true, active: true },
      }),
    ]);
    if (!year) throw new BadRequestException('No such academic year');
    if (!section) throw new BadRequestException('No such section');
    if (!subject) throw new BadRequestException('No such subject');
    if (input.teacherUserId) {
      if (!subject.active) {
        throw new BadRequestException('That subject is no longer taught');
      }
      const teacher = await ctx.db.membership.findFirst({
        where: { userId: input.teacherUserId, role: 'teacher' },
        select: { id: true },
      });
      if (!teacher) {
        throw new BadRequestException('Pick a teacher at this school');
      }
    }

    const key = {
      academicYearId: input.academicYearId,
      sectionId: input.sectionId,
      subjectId: input.subjectId,
    };
    try {
      return await ctx.transaction(async (tx) => {
        const before = await tx.teachingAssignment.findFirst({ where: key });
        let result: TeachingAssignmentDto | null = null;
        if (!input.teacherUserId) {
          if (before) {
            await tx.teachingAssignment.delete({ where: { id: before.id } });
          }
        } else {
          const saved = before
            ? await tx.teachingAssignment.update({
                where: { id: before.id },
                data: { teacherUserId: input.teacherUserId },
                include: { teacher: { select: { id: true, name: true } } },
              })
            : await tx.teachingAssignment.create({
                data: {
                  schoolId: ctx.school.id,
                  ...key,
                  teacherUserId: input.teacherUserId,
                },
                include: { teacher: { select: { id: true, name: true } } },
              });
          result = toAssignmentDto(saved);
        }
        await tx.timetableSlot.updateMany({
          where: key,
          data: { teacherUserId: input.teacherUserId },
        });
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: input.teacherUserId
              ? 'teaching_assignment.set'
              : 'teaching_assignment.removed',
            entityType: 'teaching_assignment',
            entityId: result?.id ?? before?.id ?? null,
            before: before
              ? { teacherUserId: before.teacherUserId }
              : undefined,
            after: { ...key, teacherUserId: input.teacherUserId },
          },
          ctx.school.id,
        );
        return result;
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException(
          'That teacher already has another class in one of these periods',
        );
      }
      throw e;
    }
  }

  /** The sections a teacher works with this year: class teacher and subjects. */
  @Get('my-classes')
  @SchoolRoute('school.read')
  async myClasses(@CurrentSchool() ctx: SchoolContext): Promise<MyClassesDto> {
    const year = await currentYear(ctx.db);
    if (!year) return { academicYear: null, sections: [] };
    const reach = await teacherReach(ctx.db, ctx.userId);
    const ids = [
      ...new Set([...reach.classTeacherOf, ...reach.teaches.keys()]),
    ];
    const [sections, subjects] = await Promise.all([
      ctx.db.section.findMany({
        where: { id: { in: ids } },
        include: {
          schoolClass: { select: { id: true, name: true, sortOrder: true } },
        },
      }),
      ctx.db.subject.findMany({
        where: {
          id: { in: [...reach.teaches.values()].flatMap((s) => [...s]) },
        },
        orderBy: [...SUBJECT_ORDER],
        select: { id: true, name: true },
      }),
    ]);
    sections.sort(
      (a, b) =>
        a.schoolClass.sortOrder - b.schoolClass.sortOrder ||
        a.schoolClass.name.localeCompare(b.schoolClass.name) ||
        a.name.localeCompare(b.name),
    );
    return {
      academicYear: { id: year.id, name: year.name },
      sections: sections.map((s) => {
        const taught = reach.teaches.get(s.id) ?? new Set<string>();
        return {
          sectionId: s.id,
          sectionName: s.name,
          classId: s.schoolClass.id,
          className: s.schoolClass.name,
          isClassTeacher: reach.classTeacherOf.has(s.id),
          subjects: subjects.filter((x) => taught.has(x.id)),
        };
      }),
    };
  }
}
