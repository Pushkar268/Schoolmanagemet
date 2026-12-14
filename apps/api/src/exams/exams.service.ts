import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  gradeFor,
  hasPermission,
  percentOf,
  summariseScores,
  type ExamDto,
  type ExamPaperDto,
  type ExamStatus,
  type MarkRowDto,
  type ReportCardDto,
  type ResultsDto,
} from '@school/types';
import {
  AttendanceService,
  sectionRoster,
} from '../attendance/attendance.service.js';
import { fromDate } from '../common/http.js';
import type { SchoolContext } from '../common/request-context.js';
import type { TeacherReach } from '../common/teaching.js';
import type { ScopedClient } from '../database/tenancy.js';
import type { Prisma } from '../generated/prisma/client.js';
import { studentName } from '../fees/mappers.js';

type Decimalish = { toNumber(): number } | null;
export const markValue = (m: Decimalish): number | null =>
  m === null ? null : m.toNumber();

export const EXAM_INCLUDE = {
  academicYear: { select: { name: true } },
} as const satisfies Prisma.ExamInclude;

type ExamRow = Prisma.ExamGetPayload<{ include: typeof EXAM_INCLUDE }>;

export function toExamDto(
  e: ExamRow,
  progress: { entered: number; expected: number },
): ExamDto {
  return {
    id: e.id,
    academicYearId: e.academicYearId,
    academicYearName: e.academicYear.name,
    name: e.name,
    startsOn: e.startsOn ? fromDate(e.startsOn) : null,
    endsOn: e.endsOn ? fromDate(e.endsOn) : null,
    status: e.status as ExamStatus,
    publishedAt: e.publishedAt?.toISOString() ?? null,
    progress,
  };
}

/** Exams, papers, marks and the reports built from them (ADR-007). */
@Injectable()
export class ExamsService {
  constructor(
    @Inject(AttendanceService) private readonly attendance: AttendanceService,
  ) {}

  /**
   * Papers of some exams with, per section of the paper's class, how many
   * students have marks. With a teacher's reach, only their sections.
   */
  async papersWithProgress(
    ctx: SchoolContext,
    exams: { id: string; academicYearId: string; status: string }[],
    reach: TeacherReach | null,
  ): Promise<Map<string, ExamPaperDto[]>> {
    const result = new Map<string, ExamPaperDto[]>(
      exams.map((e) => [e.id, []]),
    );
    if (exams.length === 0) return result;
    const papers = await ctx.db.examPaper.findMany({
      where: { examId: { in: exams.map((e) => e.id) } },
      include: {
        subject: { select: { name: true, sortOrder: true } },
        schoolClass: {
          select: {
            name: true,
            sortOrder: true,
            sections: {
              select: { id: true, name: true },
              orderBy: { name: 'asc' },
            },
          },
        },
      },
    });
    const yearIds = [...new Set(exams.map((e) => e.academicYearId))];
    const [enrolments, marks, assignments] = await Promise.all([
      ctx.db.enrolment.findMany({
        where: {
          academicYearId: { in: yearIds },
          student: { status: 'active' },
          section: {
            classId: { in: [...new Set(papers.map((p) => p.classId))] },
          },
        },
        select: { studentId: true, sectionId: true, academicYearId: true },
      }),
      ctx.db.mark.findMany({
        where: { paperId: { in: papers.map((p) => p.id) } },
        select: { paperId: true, studentId: true },
      }),
      ctx.db.teachingAssignment.findMany({
        where: { academicYearId: { in: yearIds } },
        select: {
          academicYearId: true,
          sectionId: true,
          subjectId: true,
          teacher: { select: { id: true, name: true } },
        },
      }),
    ]);
    const sectionOf = new Map<string, string>();
    const enrolled = new Map<string, number>();
    for (const e of enrolments) {
      sectionOf.set(`${e.academicYearId}:${e.studentId}`, e.sectionId);
      const k = `${e.academicYearId}:${e.sectionId}`;
      enrolled.set(k, (enrolled.get(k) ?? 0) + 1);
    }
    const examById = new Map(exams.map((e) => [e.id, e]));
    const entered = new Map<string, number>();
    const paperYear = new Map(
      papers.map((p) => [p.id, examById.get(p.examId)!.academicYearId]),
    );
    for (const m of marks) {
      const section = sectionOf.get(
        `${paperYear.get(m.paperId)}:${m.studentId}`,
      );
      if (!section) continue;
      const k = `${m.paperId}:${section}`;
      entered.set(k, (entered.get(k) ?? 0) + 1);
    }
    const teacherOf = new Map(
      assignments.map((a) => [
        `${a.academicYearId}:${a.sectionId}:${a.subjectId}`,
        { userId: a.teacher.id, name: a.teacher.name },
      ]),
    );
    const canEnterAny = hasPermission(ctx.roles, 'marks.enter');

    papers.sort(
      (a, b) =>
        a.schoolClass.sortOrder - b.schoolClass.sortOrder ||
        a.schoolClass.name.localeCompare(b.schoolClass.name) ||
        a.subject.sortOrder - b.subject.sortOrder ||
        a.subject.name.localeCompare(b.subject.name),
    );
    for (const p of papers) {
      const exam = examById.get(p.examId)!;
      const sections = p.schoolClass.sections
        .filter(
          (s) =>
            !reach || reach.classTeacherOf.has(s.id) || reach.teaches.has(s.id),
        )
        .map((s) => ({
          sectionId: s.id,
          sectionName: s.name,
          entered: entered.get(`${p.id}:${s.id}`) ?? 0,
          enrolled: enrolled.get(`${exam.academicYearId}:${s.id}`) ?? 0,
          teacher:
            teacherOf.get(`${exam.academicYearId}:${s.id}:${p.subjectId}`) ??
            null,
          canEnter:
            exam.status === 'draft' &&
            canEnterAny &&
            (!reach || (reach.teaches.get(s.id)?.has(p.subjectId) ?? false)),
        }));
      if (reach && sections.length === 0) continue;
      result.get(p.examId)!.push({
        id: p.id,
        examId: p.examId,
        classId: p.classId,
        className: p.schoolClass.name,
        subjectId: p.subjectId,
        subjectName: p.subject.name,
        maxMarks: p.maxMarks,
        passMarks: p.passMarks,
        heldOn: p.heldOn ? fromDate(p.heldOn) : null,
        sections,
      });
    }
    return result;
  }

  /** The marks of one section in one paper, in roll-number order. */
  async markRows(
    db: ScopedClient,
    paperId: string,
    sectionId: string,
    academicYearId: string,
  ): Promise<MarkRowDto[]> {
    const roster = await sectionRoster(db, sectionId, academicYearId);
    const marks = await db.mark.findMany({
      where: { paperId, studentId: { in: roster.map((r) => r.studentId) } },
    });
    const byStudent = new Map(marks.map((m) => [m.studentId, m]));
    return roster.map((r) => {
      const m = byStudent.get(r.studentId);
      return {
        ...r,
        marks: m ? markValue(m.marks) : null,
        absent: m?.absent ?? false,
      };
    });
  }

  /** A section's tabulation sheet for one exam. */
  async results(
    db: ScopedClient,
    exam: { id: string; name: string; status: string; academicYearId: string },
    section: {
      id: string;
      name: string;
      classId: string;
      schoolClass: { name: string };
    },
  ): Promise<ResultsDto> {
    const papers = await db.examPaper.findMany({
      where: { examId: exam.id, classId: section.classId },
      include: { subject: { select: { name: true, sortOrder: true } } },
    });
    papers.sort(
      (a, b) =>
        a.subject.sortOrder - b.subject.sortOrder ||
        a.subject.name.localeCompare(b.subject.name),
    );
    const roster = await sectionRoster(db, section.id, exam.academicYearId);
    const marks = await db.mark.findMany({
      where: {
        paperId: { in: papers.map((p) => p.id) },
        studentId: { in: roster.map((r) => r.studentId) },
      },
    });
    const byKey = new Map(marks.map((m) => [`${m.paperId}:${m.studentId}`, m]));
    return {
      exam: {
        id: exam.id,
        name: exam.name,
        status: exam.status as ExamStatus,
      },
      section: {
        id: section.id,
        name: section.name,
        className: section.schoolClass.name,
      },
      subjects: papers.map((p) => ({
        paperId: p.id,
        subjectName: p.subject.name,
        maxMarks: p.maxMarks,
        passMarks: p.passMarks,
      })),
      students: roster.map((r) => {
        const scores = papers.map((p) => {
          const m = byKey.get(`${p.id}:${r.studentId}`);
          return {
            maxMarks: p.maxMarks,
            passMarks: p.passMarks,
            marks: m ? markValue(m.marks) : null,
            absent: m?.absent ?? false,
          };
        });
        return {
          studentId: r.studentId,
          name: r.name,
          admissionNumber: r.admissionNumber,
          rollNumber: r.rollNumber,
          marks: scores.map((s) => ({
            marks: s.marks,
            absent: s.absent,
            grade:
              s.absent || s.marks !== null
                ? gradeFor(percentOf(s.absent ? 0 : s.marks!, s.maxMarks))
                : null,
          })),
          summary: summariseScores(scores),
        };
      }),
    };
  }

  /**
   * A student's report card for an academic year (the current one by
   * default): every exam, or only published ones for students and parents.
   */
  async reportCard(
    db: ScopedClient,
    school: { name: string },
    studentId: string,
    options: { includeDrafts: boolean; academicYearId?: string },
  ): Promise<ReportCardDto> {
    const year = await db.academicYear.findFirst({
      where: options.academicYearId
        ? { id: options.academicYearId }
        : { isCurrent: true },
    });
    if (!year) throw new NotFoundException('No such academic year');
    const student = await db.student.findFirst({
      where: { id: studentId },
      include: {
        enrolments: {
          where: { academicYearId: year.id },
          include: {
            section: {
              select: {
                name: true,
                classId: true,
                schoolClass: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    if (!student) throw new NotFoundException('No such student');
    const enrolment = student.enrolments[0] ?? null;

    const exams = enrolment
      ? await db.exam.findMany({
          where: {
            academicYearId: year.id,
            ...(options.includeDrafts ? {} : { status: 'published' }),
          },
          include: {
            papers: {
              where: { classId: enrolment.section.classId },
              include: {
                subject: { select: { name: true, sortOrder: true } },
                marks: { where: { studentId } },
              },
            },
          },
          orderBy: [{ startsOn: 'asc' }, { createdAt: 'asc' }],
        })
      : [];

    return {
      school: { name: school.name },
      academicYear: { id: year.id, name: year.name },
      student: {
        id: student.id,
        name: studentName(student),
        admissionNumber: student.admissionNumber,
        dateOfBirth: fromDate(student.dateOfBirth),
        className: enrolment
          ? `${enrolment.section.schoolClass.name} ${enrolment.section.name}`
          : null,
        rollNumber: enrolment?.rollNumber ?? null,
      },
      exams: exams
        .filter((e) => e.papers.length > 0)
        .map((e) => {
          const papers = [...e.papers].sort(
            (a, b) =>
              a.subject.sortOrder - b.subject.sortOrder ||
              a.subject.name.localeCompare(b.subject.name),
          );
          const subjects = papers.map((p) => {
            const m = p.marks[0];
            const marks = m ? markValue(m.marks) : null;
            const absent = m?.absent ?? false;
            return {
              subjectName: p.subject.name,
              maxMarks: p.maxMarks,
              passMarks: p.passMarks,
              marks,
              absent,
              grade:
                absent || marks !== null
                  ? gradeFor(percentOf(absent ? 0 : marks!, p.maxMarks))
                  : null,
            };
          });
          return {
            id: e.id,
            name: e.name,
            published: e.status === 'published',
            subjects,
            summary: summariseScores(subjects),
          };
        }),
      attendance: await this.attendance.yearTally(db, studentId, year),
    };
  }
}
