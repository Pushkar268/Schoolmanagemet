import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import type {
  MyStudentDto,
  ReportCardDto,
  StudentAttendanceDto,
  TimetableDto,
} from '@school/types';
import { monthSchema } from '@school/validation';
import { z } from 'zod';
import { AttendanceService } from '../attendance/attendance.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { assertMyStudent, myStudentIds } from '../common/family.js';
import { parseId, parseInput, todayInIndia } from '../common/http.js';
import type { SchoolContext } from '../common/request-context.js';
import { currentYear } from '../common/teaching.js';
import { ExamsService } from '../exams/exams.service.js';
import { studentName } from '../fees/mappers.js';
import { TimetableService } from '../timetable/timetable.service.js';

const monthQuery = z.object({ month: monthSchema.optional() });

/**
 * A student's or parent's own view (ADR-007): their record or their children,
 * and for each, attendance, the class timetable and published results.
 * Anyone else's student is "not found".
 */
@Controller('school/my')
export class MyController {
  constructor(
    @Inject(AttendanceService) private readonly attendance: AttendanceService,
    @Inject(TimetableService) private readonly timetables: TimetableService,
    @Inject(ExamsService) private readonly exams: ExamsService,
  ) {}

  @Get('students')
  @SchoolRoute('school.read')
  async students(@CurrentSchool() ctx: SchoolContext): Promise<MyStudentDto[]> {
    const ids = await myStudentIds(ctx);
    const rows = await ctx.db.student.findMany({
      where: { id: { in: ids }, status: 'active' },
      include: {
        enrolments: {
          where: { academicYear: { isCurrent: true } },
          take: 1,
          select: {
            section: {
              select: {
                id: true,
                name: true,
                schoolClass: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: { firstName: 'asc' },
    });
    return rows.map((s) => {
      const section = s.enrolments[0]?.section;
      return {
        studentId: s.id,
        name: studentName(s),
        admissionNumber: s.admissionNumber,
        className: section
          ? `${section.schoolClass.name} ${section.name}`
          : null,
        sectionId: section?.id ?? null,
      };
    });
  }

  @Get('students/:id/attendance')
  @SchoolRoute('attendance.read', 'attendance')
  async studentAttendance(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
    @Query() query: unknown,
  ): Promise<StudentAttendanceDto> {
    const id = parseId(rawId);
    await assertMyStudent(ctx, id);
    const { month = todayInIndia().slice(0, 7) } = parseInput(
      monthQuery,
      query,
    );
    const year = await currentYear(ctx.db);
    if (!year) {
      throw new BadRequestException('The school has no current academic year');
    }
    return this.attendance.studentAttendance(ctx.db, id, month, year);
  }

  @Get('students/:id/timetable')
  @SchoolRoute('timetable.read', 'timetable')
  async timetable(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<TimetableDto> {
    const id = parseId(rawId);
    await assertMyStudent(ctx, id);
    const enrolment = await ctx.db.enrolment.findFirst({
      where: { studentId: id, academicYear: { isCurrent: true } },
      select: {
        section: {
          select: {
            id: true,
            name: true,
            schoolClass: { select: { name: true } },
          },
        },
      },
    });
    if (!enrolment) {
      throw new NotFoundException('Not placed in a class this year');
    }
    return this.timetables.forSection(ctx.db, enrolment.section);
  }

  /** Published exams only: drafts stay with the school. */
  @Get('students/:id/report-card')
  @SchoolRoute('marks.read', 'exams')
  async reportCard(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<ReportCardDto> {
    const id = parseId(rawId);
    await assertMyStudent(ctx, id);
    return this.exams.reportCard(ctx.db, ctx.school, id, {
      includeDrafts: false,
    });
  }
}
