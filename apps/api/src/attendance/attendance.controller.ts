import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ATTENDANCE_STATUSES,
  hasPermission,
  type AttendanceOverviewDto,
  type AttendanceStatus,
  type SectionAttendanceDto,
} from '@school/types';
import {
  attendanceQuerySchema,
  saveAttendanceSchema,
} from '@school/validation';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { readSchoolSettings } from '../settings/read-settings.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import {
  fromDate,
  parseId,
  parseInput,
  toDate,
  todayInIndia,
} from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import {
  assertSectionReach,
  currentYear,
  staffScope,
  type CurrentYear,
} from '../common/teaching.js';
import { attendanceDateProblem } from './attendance-rules.js';
import { sectionRoster } from './attendance.service.js';

const optionalDate = z.object({ date: z.iso.date().optional() });

function emptyCounts(): Record<AttendanceStatus, number> {
  return Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0])) as Record<
    AttendanceStatus,
    number
  >;
}

/**
 * Daily attendance (ADR-007): one register per section per day. Class
 * teachers take it for their section on the day; school admins can take or
 * correct any past day of the year. The principal sees the whole school.
 */
@Controller('school/attendance')
export class AttendanceController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get('sections/:id')
  @SchoolRoute('attendance.read', 'attendance')
  async section(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
    @Query() query: unknown,
  ): Promise<SectionAttendanceDto> {
    const sectionId = parseId(rawId);
    const { date = todayInIndia() } = parseInput(optionalDate, query);
    const section = await this.findSection(ctx, sectionId);
    const reach = await assertSectionReach(ctx, 'attendance.read', sectionId);
    const year = await this.requireYear(ctx);

    const [roster, register] = await Promise.all([
      sectionRoster(ctx.db, sectionId, year.id),
      ctx.db.attendanceRegister.findFirst({
        where: { sectionId, date: toDate(date) },
        include: { entries: true },
      }),
    ]);
    const people = register
      ? await ctx.db.user.findMany({
          where: { id: { in: [register.takenById, register.updatedById] } },
          select: { id: true, name: true },
        })
      : [];
    const byStudent = new Map(register?.entries.map((e) => [e.studentId, e]));
    const canMark =
      hasPermission(ctx.roles, 'attendance.mark') &&
      (reach === null || reach.classTeacherOf.has(sectionId)) &&
      (await this.dateProblem(ctx, date, year)) === null;

    return {
      date,
      section: {
        id: section.id,
        name: section.name,
        className: section.schoolClass.name,
      },
      register: register
        ? {
            takenBy:
              people.find((p) => p.id === register.takenById)?.name ?? '',
            takenAt: register.takenAt.toISOString(),
            updatedAt: register.updatedAt.toISOString(),
          }
        : null,
      canMark,
      students: roster.map((s) => {
        const entry = byStudent.get(s.studentId);
        return {
          ...s,
          status: (entry?.status as AttendanceStatus | undefined) ?? null,
          remark: entry?.remark ?? null,
        };
      }),
    };
  }

  /** Saves the whole register for a day; every enrolled student is marked. */
  @Put('sections/:id')
  @SchoolRoute('attendance.mark', 'attendance')
  async save(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<{ date: string; counts: Record<AttendanceStatus, number> }> {
    const sectionId = parseId(rawId);
    const input = parseInput(saveAttendanceSchema, body);
    await this.findSection(ctx, sectionId);
    const reach = await assertSectionReach(ctx, 'attendance.mark', sectionId);
    if (reach && !reach.classTeacherOf.has(sectionId)) {
      throw new ForbiddenException(
        'Only the class teacher takes daily attendance for this section',
      );
    }
    const year = await this.requireYear(ctx);
    const problem = await this.dateProblem(ctx, input.date, year);
    if (problem) throw new BadRequestException(problem);

    const roster = await sectionRoster(ctx.db, sectionId, year.id);
    const expected = new Set(roster.map((r) => r.studentId));
    const given = new Set(input.entries.map((e) => e.studentId));
    if (given.size !== input.entries.length) {
      throw new BadRequestException('A student is listed twice');
    }
    if ([...given].some((id) => !expected.has(id))) {
      throw new BadRequestException(
        'Someone in the list is not enrolled in this section',
      );
    }
    const missing = roster.filter((r) => !given.has(r.studentId)).length;
    if (missing > 0) {
      throw new BadRequestException(
        `Mark every student: ${missing} not marked yet`,
      );
    }

    const counts = emptyCounts();
    for (const e of input.entries) counts[e.status] += 1;
    const date = toDate(input.date);

    await ctx.transaction(async (tx) => {
      const before = await tx.attendanceRegister.findFirst({
        where: { sectionId, date },
        include: { entries: { select: { status: true } } },
      });
      const register = await tx.attendanceRegister.upsert({
        where: { sectionId_date: { sectionId, date } },
        create: {
          schoolId: ctx.school.id,
          academicYearId: year.id,
          sectionId,
          date,
          takenById: ctx.userId,
          updatedById: ctx.userId,
        },
        update: { updatedById: ctx.userId },
      });
      await tx.attendanceEntry.deleteMany({
        where: { registerId: register.id },
      });
      await tx.attendanceEntry.createMany({
        data: input.entries.map((e) => ({
          schoolId: ctx.school.id,
          registerId: register.id,
          studentId: e.studentId,
          status: e.status,
          remark: e.remark ?? null,
        })),
      });
      let beforeCounts: Record<AttendanceStatus, number> | undefined;
      if (before) {
        beforeCounts = emptyCounts();
        for (const e of before.entries) beforeCounts[e.status] += 1;
      }
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: before ? 'attendance.corrected' : 'attendance.taken',
          entityType: 'attendance_register',
          entityId: register.id,
          before: beforeCounts ? { counts: beforeCounts } : undefined,
          after: { sectionId, date: input.date, counts },
        },
        ctx.school.id,
      );
    });
    return { date: input.date, counts };
  }

  /** Every section on one day: taken or not, and the counts (principal). */
  @Get('overview')
  @SchoolRoute('attendance.read', 'attendance', 'school')
  async overview(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<AttendanceOverviewDto> {
    const { date } = parseInput(attendanceQuerySchema, {
      date: todayInIndia(),
      ...(query as object),
    });
    const year = await currentYear(ctx.db);
    const empty: AttendanceOverviewDto = {
      date,
      sections: [],
      totals: { sections: 0, taken: 0, enrolled: 0, present: 0, absent: 0 },
    };
    if (!year) return empty;
    const [sections, registers] = await Promise.all([
      ctx.db.section.findMany({
        include: {
          schoolClass: { select: { name: true, sortOrder: true } },
          classTeacher: { select: { name: true } },
          _count: {
            select: {
              enrolments: {
                where: {
                  academicYearId: year.id,
                  student: { status: 'active' },
                },
              },
            },
          },
        },
      }),
      ctx.db.attendanceRegister.findMany({
        where: { date: toDate(date) },
        include: { entries: { select: { status: true } } },
      }),
    ]);
    const bySection = new Map(registers.map((r) => [r.sectionId, r]));
    sections.sort(
      (a, b) =>
        a.schoolClass.sortOrder - b.schoolClass.sortOrder ||
        a.schoolClass.name.localeCompare(b.schoolClass.name) ||
        a.name.localeCompare(b.name),
    );
    const rows = sections
      .filter((s) => s._count.enrolments > 0 || bySection.has(s.id))
      .map((s) => {
        const reg = bySection.get(s.id);
        let counts: Record<AttendanceStatus, number> | null = null;
        if (reg) {
          counts = emptyCounts();
          for (const e of reg.entries) counts[e.status] += 1;
        }
        return {
          sectionId: s.id,
          sectionName: s.name,
          className: s.schoolClass.name,
          classTeacher: s.classTeacher?.name ?? null,
          enrolled: s._count.enrolments,
          taken: !!reg,
          counts,
        };
      });
    return {
      date,
      sections: rows,
      totals: {
        sections: rows.length,
        taken: rows.filter((r) => r.taken).length,
        enrolled: rows.reduce((n, r) => n + r.enrolled, 0),
        present: rows.reduce(
          (n, r) => n + (r.counts ? r.counts.present + r.counts.late : 0),
          0,
        ),
        absent: rows.reduce((n, r) => n + (r.counts?.absent ?? 0), 0),
      },
    };
  }

  private async findSection(ctx: SchoolContext, id: string) {
    const section = await ctx.db.section.findFirst({
      where: { id },
      include: { schoolClass: { select: { name: true } } },
    });
    if (!section) throw new NotFoundException('No such section');
    return section;
  }

  private async requireYear(ctx: SchoolContext): Promise<CurrentYear> {
    const year = await currentYear(ctx.db);
    if (!year) {
      throw new BadRequestException(
        'Set the current academic year in School setup first',
      );
    }
    return year;
  }

  private async dateProblem(
    ctx: SchoolContext,
    date: string,
    year: CurrentYear,
  ): Promise<string | null> {
    let scope: 'school' | 'own_classes';
    try {
      scope = staffScope(ctx, 'attendance.mark');
    } catch {
      return 'Your role cannot take attendance';
    }
    return attendanceDateProblem({
      date,
      today: todayInIndia(),
      scope,
      yearStart: fromDate(year.startDate),
      yearEnd: fromDate(year.endDate),
      workingDays: (await readSchoolSettings(ctx.db, ctx.school.id)).academics
        .workingDays,
    });
  }
}
