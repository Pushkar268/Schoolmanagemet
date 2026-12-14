import { Injectable } from '@nestjs/common';
import {
  tallyAttendance,
  type AttendanceStatus,
  type StudentAttendanceDto,
} from '@school/types';
import { fromDate } from '../common/http.js';
import type { CurrentYear } from '../common/teaching.js';
import type { ScopedClient } from '../database/tenancy.js';
import { studentName } from '../fees/mappers.js';
import { monthRange } from './attendance-rules.js';

/** Students enrolled in a section this year, in roll-number order. */
export async function sectionRoster(
  db: ScopedClient,
  sectionId: string,
  academicYearId: string,
) {
  const enrolments = await db.enrolment.findMany({
    where: { sectionId, academicYearId, student: { status: 'active' } },
    include: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
        },
      },
    },
  });
  return enrolments
    .map((e) => ({
      studentId: e.student.id,
      name: studentName(e.student),
      admissionNumber: e.student.admissionNumber,
      rollNumber: e.rollNumber,
    }))
    .sort(
      (a, b) =>
        (a.rollNumber ?? Number.MAX_SAFE_INTEGER) -
          (b.rollNumber ?? Number.MAX_SAFE_INTEGER) ||
        a.name.localeCompare(b.name),
    );
}

@Injectable()
export class AttendanceService {
  /** A student's days in a month, with the month's and the year's tallies. */
  async studentAttendance(
    db: ScopedClient,
    studentId: string,
    month: string,
    year: CurrentYear,
  ): Promise<StudentAttendanceDto> {
    const { first, last } = monthRange(month);
    const entries = await db.attendanceEntry.findMany({
      where: {
        studentId,
        register: {
          date: { gte: year.startDate, lte: year.endDate },
        },
      },
      select: {
        status: true,
        remark: true,
        register: { select: { date: true } },
      },
      orderBy: { register: { date: 'asc' } },
    });
    const days = entries
      .map((e) => ({
        date: fromDate(e.register.date),
        status: e.status as AttendanceStatus,
        remark: e.remark,
      }))
      .filter((d) => d.date >= first && d.date <= last);
    return {
      studentId,
      month,
      days,
      monthTally: tallyAttendance(days.map((d) => d.status)),
      yearTally: tallyAttendance(entries.map((e) => e.status)),
    };
  }

  /** The year's tally for one student (report cards). */
  async yearTally(
    db: ScopedClient,
    studentId: string,
    year: CurrentYear | { startDate: Date; endDate: Date },
  ) {
    const entries = await db.attendanceEntry.findMany({
      where: {
        studentId,
        register: { date: { gte: year.startDate, lte: year.endDate } },
      },
      select: { status: true },
    });
    return tallyAttendance(entries.map((e) => e.status));
  }
}
