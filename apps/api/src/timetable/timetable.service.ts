import { Injectable } from '@nestjs/common';
import type { TimetableDto, TimetableSlotDto, Weekday } from '@school/types';
import { PERIOD_ORDER, toPeriodDto } from '../academics/mappers.js';
import { currentYear } from '../common/teaching.js';
import type { ScopedClient } from '../database/tenancy.js';
import type { Prisma } from '../generated/prisma/client.js';

const SLOT_INCLUDE = {
  subject: { select: { id: true, name: true } },
  teacher: { select: { id: true, name: true } },
  section: {
    select: { id: true, name: true, schoolClass: { select: { name: true } } },
  },
} as const satisfies Prisma.TimetableSlotInclude;

type SlotRow = Prisma.TimetableSlotGetPayload<{
  include: typeof SLOT_INCLUDE;
}>;

function toSlotDto(s: SlotRow, withSection: boolean): TimetableSlotDto {
  return {
    id: s.id,
    dayOfWeek: s.dayOfWeek as Weekday,
    periodId: s.periodId,
    subject: s.subject,
    teacher: s.teacher ? { userId: s.teacher.id, name: s.teacher.name } : null,
    ...(withSection
      ? {
          section: {
            id: s.section.id,
            name: s.section.name,
            className: s.section.schoolClass.name,
          },
        }
      : {}),
  };
}

/** Builds section and teacher timetables for the current academic year. */
@Injectable()
export class TimetableService {
  async forSection(
    db: ScopedClient,
    section: { id: string; name: string; schoolClass: { name: string } },
  ): Promise<TimetableDto> {
    return this.build(db, { sectionId: section.id }, false, {
      section: {
        id: section.id,
        name: section.name,
        className: section.schoolClass.name,
      },
    });
  }

  async forTeacher(
    db: ScopedClient,
    teacher: { id: string; name: string },
  ): Promise<TimetableDto> {
    return this.build(db, { teacherUserId: teacher.id }, true, {
      teacher: { userId: teacher.id, name: teacher.name },
    });
  }

  private async build(
    db: ScopedClient,
    where: Prisma.TimetableSlotWhereInput,
    withSection: boolean,
    extra: Partial<TimetableDto>,
  ): Promise<TimetableDto> {
    const year = await currentYear(db);
    const periods = await db.period.findMany({ orderBy: [...PERIOD_ORDER] });
    const slots = year
      ? await db.timetableSlot.findMany({
          where: { ...where, academicYearId: year.id },
          include: SLOT_INCLUDE,
          orderBy: [{ dayOfWeek: 'asc' }],
        })
      : [];
    return {
      academicYear: year ? { id: year.id, name: year.name } : null,
      periods: periods.map(toPeriodDto),
      slots: slots.map((s) => toSlotDto(s, withSection)),
      ...extra,
    };
  }
}
