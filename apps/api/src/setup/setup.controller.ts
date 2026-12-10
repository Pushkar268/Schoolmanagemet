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
  Req,
} from '@nestjs/common';
import type { AcademicYearDto, ClassDto } from '@school/types';
import {
  academicYearSchema,
  classSchema,
  sectionSchema,
  updateSectionSchema,
} from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { fromDate, parseId, parseInput, toDate } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { Prisma } from '../generated/prisma/client.js';

type YearRow = {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
};

export function toAcademicYearDto(y: YearRow): AcademicYearDto {
  return {
    id: y.id,
    name: y.name,
    startDate: fromDate(y.startDate),
    endDate: fromDate(y.endDate),
    isCurrent: y.isCurrent,
  };
}

function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
  );
}

/**
 * School setup that admissions needs: academic years, classes and sections
 * with their class teacher. Everyone at the school can read it; the school
 * admin changes it.
 */
@Controller('school/setup')
export class SetupController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get('academic-years')
  @SchoolRoute('school.read')
  async academicYears(
    @CurrentSchool() ctx: SchoolContext,
  ): Promise<AcademicYearDto[]> {
    const rows = await ctx.db.academicYear.findMany({
      orderBy: { startDate: 'desc' },
    });
    return rows.map(toAcademicYearDto);
  }

  @Post('academic-years')
  @SchoolRoute('school.settings.manage')
  async createAcademicYear(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<AcademicYearDto> {
    const input = parseInput(academicYearSchema, body);
    try {
      const year = await ctx.transaction(async (tx) => {
        if (input.isCurrent) {
          await tx.academicYear.updateMany({
            where: { schoolId: ctx.school.id, isCurrent: true },
            data: { isCurrent: false },
          });
        }
        const created = await tx.academicYear.create({
          data: {
            schoolId: ctx.school.id,
            name: input.name,
            startDate: toDate(input.startDate),
            endDate: toDate(input.endDate),
            isCurrent: input.isCurrent,
          },
        });
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: 'academic_year.created',
            entityType: 'academic_year',
            entityId: created.id,
            after: { name: input.name, isCurrent: input.isCurrent },
          },
          ctx.school.id,
        );
        return created;
      });
      return toAcademicYearDto(year);
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That academic year already exists');
      }
      throw e;
    }
  }

  /** Makes a year the current one; only one year is current at a time. */
  @Post('academic-years/:id/make-current')
  @SchoolRoute('school.settings.manage')
  async makeCurrent(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ): Promise<AcademicYearDto> {
    const id = parseId(rawId);
    const year = await ctx.transaction(async (tx) => {
      const found = await tx.academicYear.findFirst({
        where: { id, schoolId: ctx.school.id },
      });
      if (!found) throw new NotFoundException('No such academic year');
      await tx.academicYear.updateMany({
        where: { schoolId: ctx.school.id, isCurrent: true },
        data: { isCurrent: false },
      });
      const updated = await tx.academicYear.update({
        where: { id },
        data: { isCurrent: true },
      });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: 'academic_year.made_current',
          entityType: 'academic_year',
          entityId: id,
        },
        ctx.school.id,
      );
      return updated;
    });
    return toAcademicYearDto(year);
  }

  /** Classes in order, with their sections, class teachers and head counts. */
  @Get('classes')
  @SchoolRoute('school.read')
  async classes(@CurrentSchool() ctx: SchoolContext): Promise<ClassDto[]> {
    const rows = await ctx.db.schoolClass.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        sections: {
          orderBy: { name: 'asc' },
          include: {
            classTeacher: { select: { id: true, name: true } },
            _count: {
              select: {
                enrolments: {
                  where: {
                    academicYear: { isCurrent: true },
                    student: { status: 'active' },
                  },
                },
              },
            },
          },
        },
      },
    });
    return rows.map((c) => ({
      id: c.id,
      name: c.name,
      sortOrder: c.sortOrder,
      sections: c.sections.map((s) => ({
        id: s.id,
        classId: c.id,
        name: s.name,
        capacity: s.capacity,
        classTeacher: s.classTeacher
          ? { userId: s.classTeacher.id, name: s.classTeacher.name }
          : null,
        studentCount: s._count.enrolments,
      })),
    }));
  }

  @Post('classes')
  @SchoolRoute('school.settings.manage')
  async createClass(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ) {
    const input = parseInput(classSchema, body);
    try {
      const created = await ctx.db.schoolClass.create({
        data: { schoolId: ctx.school.id, ...input },
      });
      await this.audit.record(ctx.db, request, {
        action: 'class.created',
        entityType: 'class',
        entityId: created.id,
        after: input,
      });
      return {
        id: created.id,
        name: created.name,
        sortOrder: created.sortOrder,
      };
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That class already exists');
      }
      throw e;
    }
  }

  @Post('sections')
  @SchoolRoute('school.settings.manage')
  async createSection(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ) {
    const input = parseInput(sectionSchema, body);
    const found = await ctx.db.schoolClass.findFirst({
      where: { id: input.classId },
      select: { id: true },
    });
    if (!found) throw new BadRequestException('No such class');
    await this.assertTeacher(ctx, input.classTeacherUserId);
    try {
      const created = await ctx.db.section.create({
        data: {
          schoolId: ctx.school.id,
          classId: input.classId,
          name: input.name,
          capacity: input.capacity ?? null,
          classTeacherUserId: input.classTeacherUserId ?? null,
        },
      });
      await this.audit.record(ctx.db, request, {
        action: 'section.created',
        entityType: 'section',
        entityId: created.id,
        after: input,
      });
      return { id: created.id };
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That section already exists');
      }
      throw e;
    }
  }

  @Patch('sections/:id')
  @SchoolRoute('school.settings.manage')
  async updateSection(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ) {
    const id = parseId(rawId);
    const input = parseInput(updateSectionSchema, body);
    const before = await ctx.db.section.findFirst({ where: { id } });
    if (!before) throw new NotFoundException('No such section');
    await this.assertTeacher(ctx, input.classTeacherUserId);
    try {
      await ctx.db.section.update({ where: { id }, data: input });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That section already exists');
      }
      throw e;
    }
    await this.audit.record(ctx.db, request, {
      action: 'section.updated',
      entityType: 'section',
      entityId: id,
      before: {
        name: before.name,
        capacity: before.capacity,
        classTeacherUserId: before.classTeacherUserId,
      },
      after: input,
    });
    return { id };
  }

  /** A class teacher must be a teacher at this school. */
  private async assertTeacher(
    ctx: SchoolContext,
    userId: string | null | undefined,
  ): Promise<void> {
    if (!userId) return;
    const membership = await ctx.db.membership.findFirst({
      where: { userId, role: 'teacher' },
      select: { id: true },
    });
    if (!membership) {
      throw new BadRequestException('The class teacher must be a teacher here');
    }
  }
}
