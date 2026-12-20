import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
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
import {
  hasPermission,
  type ExamDetailDto,
  type ExamDto,
  type MarksSheetDto,
  type ReportCardDto,
  type ResultsDto,
} from '@school/types';
import {
  examPaperSchema,
  examSchema,
  saveMarksSchema,
  unpublishSchema,
  updateExamPaperSchema,
  updateExamSchema,
} from '@school/validation';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput, toDate } from '../common/http.js';
import { isUniqueViolation } from '../common/prisma-errors.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { studentScopeWhere } from '../common/scope.js';
import {
  NOT_YOUR_CLASS,
  assertSectionReach,
  staffScope,
  teacherReach,
} from '../common/teaching.js';
import { sectionRoster } from '../attendance/attendance.service.js';
import {
  EXAM_INCLUDE,
  ExamsService,
  markValue,
  toExamDto,
} from './exams.service.js';

const yearQuery = z.object({ academicYearId: z.uuid().optional() });
const LOCKED = 'Results are published; unpublish the exam to change it';

/**
 * Exams, papers, marks entry, publishing, results and report cards
 * (ADR-007). Subject teachers enter marks for what they teach while the exam
 * is a draft; the principal publishes; publishing locks the marks.
 */
@Controller('school/exams')
export class ExamsController {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ExamsService) private readonly exams: ExamsService,
  ) {}

  @Get()
  @SchoolRoute('marks.read', 'exams')
  async list(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<ExamDto[]> {
    const { academicYearId } = parseInput(yearQuery, query);
    const reach =
      staffScope(ctx, 'marks.read') === 'school'
        ? null
        : await teacherReach(ctx.db, ctx.userId);
    const rows = await ctx.db.exam.findMany({
      where: academicYearId
        ? { academicYearId }
        : { academicYear: { isCurrent: true } },
      include: EXAM_INCLUDE,
      orderBy: [{ startsOn: 'asc' }, { createdAt: 'asc' }],
    });
    const papers = await this.exams.papersWithProgress(ctx, rows, reach);
    return rows.map((e) => toExamDto(e, progressOf(papers.get(e.id) ?? [])));
  }

  @Post()
  @SchoolRoute('exams.manage', 'exams')
  async create(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<ExamDto> {
    const input = parseInput(examSchema, body);
    const year = await ctx.db.academicYear.findFirst({
      where: { id: input.academicYearId },
      select: { id: true },
    });
    if (!year) throw new BadRequestException('No such academic year');
    try {
      const exam = await ctx.db.exam.create({
        data: {
          schoolId: ctx.school.id,
          academicYearId: year.id,
          name: input.name,
          startsOn: toDate(input.startsOn),
          endsOn: toDate(input.endsOn),
        },
        include: EXAM_INCLUDE,
      });
      await this.audit.record(ctx.db, request, {
        action: 'exam.created',
        entityType: 'exam',
        entityId: exam.id,
        after: input,
      });
      return toExamDto(exam, { entered: 0, expected: 0 });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That exam already exists this year');
      }
      throw e;
    }
  }

  @Get(':id')
  @SchoolRoute('marks.read', 'exams')
  async detail(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<ExamDetailDto> {
    const exam = await this.findExam(ctx, parseId(rawId));
    const reach =
      staffScope(ctx, 'marks.read') === 'school'
        ? null
        : await teacherReach(ctx.db, ctx.userId);
    const papers =
      (await this.exams.papersWithProgress(ctx, [exam], reach)).get(exam.id) ??
      [];
    return { ...toExamDto(exam, progressOf(papers)), papers };
  }

  @Patch(':id')
  @SchoolRoute('exams.manage', 'exams')
  async update(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ExamDto> {
    const exam = await this.findExam(ctx, parseId(rawId));
    if (exam.status !== 'draft') throw new ConflictException(LOCKED);
    const input = parseInput(updateExamSchema, body);
    const startsOn =
      input.startsOn !== undefined ? input.startsOn : exam.startsOn;
    const endsOn = input.endsOn !== undefined ? input.endsOn : exam.endsOn;
    const asText = (d: string | Date | null) =>
      d instanceof Date ? d.toISOString().slice(0, 10) : d;
    if (startsOn && endsOn && asText(endsOn)! < asText(startsOn)!) {
      throw new BadRequestException(
        'The exam must end on or after its first day',
      );
    }
    try {
      const updated = await ctx.db.exam.update({
        where: { id: exam.id },
        data: {
          name: input.name,
          ...(input.startsOn !== undefined
            ? { startsOn: toDate(input.startsOn) }
            : {}),
          ...(input.endsOn !== undefined
            ? { endsOn: toDate(input.endsOn) }
            : {}),
        },
        include: EXAM_INCLUDE,
      });
      await this.audit.record(ctx.db, request, {
        action: 'exam.updated',
        entityType: 'exam',
        entityId: exam.id,
        before: { name: exam.name },
        after: input,
      });
      return toExamDto(updated, { entered: 0, expected: 0 });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException('That exam already exists this year');
      }
      throw e;
    }
  }

  @Post(':id/papers')
  @SchoolRoute('exams.manage', 'exams')
  async addPaper(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<{ id: string }> {
    const exam = await this.findExam(ctx, parseId(rawId));
    if (exam.status !== 'draft') throw new ConflictException(LOCKED);
    const input = parseInput(examPaperSchema, body);
    const [klass, subject] = await Promise.all([
      ctx.db.schoolClass.findFirst({
        where: { id: input.classId },
        select: { id: true },
      }),
      ctx.db.subject.findFirst({
        where: { id: input.subjectId, active: true },
        select: { id: true },
      }),
    ]);
    if (!klass) throw new BadRequestException('No such class');
    if (!subject) throw new BadRequestException('No such subject');
    try {
      const paper = await ctx.db.examPaper.create({
        data: {
          schoolId: ctx.school.id,
          examId: exam.id,
          classId: klass.id,
          subjectId: subject.id,
          maxMarks: input.maxMarks,
          passMarks: input.passMarks,
          heldOn: toDate(input.heldOn),
        },
      });
      await this.audit.record(ctx.db, request, {
        action: 'exam_paper.created',
        entityType: 'exam_paper',
        entityId: paper.id,
        after: { examId: exam.id, ...input },
      });
      return { id: paper.id };
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw new ConflictException(
          'This class already has a paper in that subject',
        );
      }
      throw e;
    }
  }

  @Patch('papers/:id')
  @SchoolRoute('exams.manage', 'exams')
  async updatePaper(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<{ id: string }> {
    const paper = await this.findPaper(ctx, parseId(rawId));
    if (paper.exam.status !== 'draft') throw new ConflictException(LOCKED);
    const input = parseInput(updateExamPaperSchema, body);
    const maxMarks = input.maxMarks ?? paper.maxMarks;
    const passMarks = input.passMarks ?? paper.passMarks;
    if (passMarks > maxMarks) {
      throw new BadRequestException('Pass marks cannot be above the maximum');
    }
    if (input.maxMarks !== undefined && input.maxMarks < paper.maxMarks) {
      const over = await ctx.db.mark.count({
        where: { paperId: paper.id, marks: { gt: input.maxMarks } },
      });
      if (over > 0) {
        throw new ConflictException(
          `${over} students already have more than ${input.maxMarks} marks`,
        );
      }
    }
    await ctx.db.examPaper.update({
      where: { id: paper.id },
      data: {
        maxMarks,
        passMarks,
        ...(input.heldOn !== undefined ? { heldOn: toDate(input.heldOn) } : {}),
      },
    });
    await this.audit.record(ctx.db, request, {
      action: 'exam_paper.updated',
      entityType: 'exam_paper',
      entityId: paper.id,
      before: { maxMarks: paper.maxMarks, passMarks: paper.passMarks },
      after: input,
    });
    return { id: paper.id };
  }

  @Delete('papers/:id')
  @HttpCode(204)
  @SchoolRoute('records.delete', 'exams')
  async deletePaper(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ): Promise<void> {
    const paper = await this.findPaper(ctx, parseId(rawId));
    if (paper.exam.status !== 'draft') throw new ConflictException(LOCKED);
    const marks = await ctx.db.mark.count({ where: { paperId: paper.id } });
    if (marks > 0) {
      throw new ConflictException(
        'Marks have been entered for this paper; it cannot be removed',
      );
    }
    await ctx.db.examPaper.delete({ where: { id: paper.id } });
    await this.audit.record(ctx.db, request, {
      action: 'exam_paper.deleted',
      entityType: 'exam_paper',
      entityId: paper.id,
      before: {
        examId: paper.examId,
        classId: paper.classId,
        subjectId: paper.subjectId,
      },
    });
  }

  @Get('papers/:id/sections/:sectionId/marks')
  @SchoolRoute('marks.read', 'exams')
  async marksSheet(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
    @Param('sectionId') rawSectionId: string,
  ): Promise<MarksSheetDto> {
    const paper = await this.findPaper(ctx, parseId(rawId));
    const section = await this.findSectionOfClass(
      ctx,
      parseId(rawSectionId),
      paper.classId,
    );
    const reach = await assertSectionReach(ctx, 'marks.read', section.id);
    const rows = await this.exams.markRows(
      ctx.db,
      paper.id,
      section.id,
      paper.exam.academicYearId,
    );
    return {
      exam: {
        id: paper.exam.id,
        name: paper.exam.name,
        status: paper.exam.status,
      },
      paper: {
        id: paper.id,
        subjectName: paper.subject.name,
        className: paper.schoolClass.name,
        maxMarks: paper.maxMarks,
        passMarks: paper.passMarks,
      },
      section: { id: section.id, name: section.name },
      canEnter:
        paper.exam.status === 'draft' &&
        hasPermission(ctx.roles, 'marks.enter') &&
        (reach === null ||
          (reach.teaches.get(section.id)?.has(paper.subjectId) ?? false)),
      rows,
    };
  }

  /**
   * Saves marks for some or all students of a section. A student with no
   * marks and not absent is cleared. Audited with what changed.
   */
  @Put('papers/:id/sections/:sectionId/marks')
  @SchoolRoute('marks.enter', 'exams')
  async saveMarks(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Param('sectionId') rawSectionId: string,
    @Body() body: unknown,
  ): Promise<{ saved: number; changed: number }> {
    const paper = await this.findPaper(ctx, parseId(rawId));
    const section = await this.findSectionOfClass(
      ctx,
      parseId(rawSectionId),
      paper.classId,
    );
    const reach = await assertSectionReach(ctx, 'marks.enter', section.id);
    if (reach && !reach.teaches.get(section.id)?.has(paper.subjectId)) {
      throw new ForbiddenException(
        'Only the teacher of this subject in this section enters its marks',
      );
    }
    if (paper.exam.status !== 'draft') throw new ConflictException(LOCKED);
    const input = parseInput(saveMarksSchema, body);
    const roster = await sectionRoster(
      ctx.db,
      section.id,
      paper.exam.academicYearId,
    );
    const enrolled = new Set(roster.map((r) => r.studentId));
    const ids = input.entries.map((e) => e.studentId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A student is listed twice');
    }
    if (ids.some((id) => !enrolled.has(id))) {
      throw new BadRequestException(
        'Someone in the list is not enrolled in this section',
      );
    }
    const over = input.entries.find(
      (e) => e.marks !== null && e.marks > paper.maxMarks,
    );
    if (over) {
      throw new BadRequestException(
        `Marks cannot be above the maximum of ${paper.maxMarks}`,
      );
    }

    return ctx.transaction(async (tx) => {
      const existing = await tx.mark.findMany({
        where: { paperId: paper.id, studentId: { in: ids } },
      });
      const byStudent = new Map(existing.map((m) => [m.studentId, m]));
      const before: Record<string, { marks: number | null; absent: boolean }> =
        {};
      const after: Record<string, { marks: number | null; absent: boolean }> =
        {};
      for (const e of input.entries) {
        const old = byStudent.get(e.studentId);
        const oldValue = old
          ? { marks: markValue(old.marks), absent: old.absent }
          : null;
        const clear = e.marks === null && !e.absent;
        const newValue = clear ? null : { marks: e.marks, absent: e.absent };
        if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue;
        if (oldValue) before[e.studentId] = oldValue;
        after[e.studentId] = newValue ?? { marks: null, absent: false };
        if (clear) {
          await tx.mark.delete({ where: { id: old!.id } });
        } else if (old) {
          await tx.mark.update({
            where: { id: old.id },
            data: {
              marks: e.marks,
              absent: e.absent,
              enteredById: ctx.userId,
            },
          });
        } else {
          await tx.mark.create({
            data: {
              schoolId: ctx.school.id,
              paperId: paper.id,
              studentId: e.studentId,
              marks: e.marks,
              absent: e.absent,
              enteredById: ctx.userId,
            },
          });
        }
      }
      const changed = Object.keys(after).length;
      if (changed > 0) {
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: 'marks.saved',
            entityType: 'exam_paper',
            entityId: paper.id,
            before: { sectionId: section.id, marks: before },
            after: { sectionId: section.id, marks: after },
          },
          ctx.school.id,
        );
      }
      return { saved: input.entries.length, changed };
    });
  }

  @Post(':id/publish')
  @SchoolRoute('marks.publish', 'exams')
  async publish(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
  ): Promise<ExamDto> {
    const exam = await this.findExam(ctx, parseId(rawId));
    if (exam.status === 'published') {
      throw new ConflictException('These results are already published');
    }
    const papers = await ctx.db.examPaper.count({ where: { examId: exam.id } });
    if (papers === 0) {
      throw new BadRequestException('Add papers and marks before publishing');
    }
    return this.setStatus(ctx, request, exam.id, 'published', {});
  }

  @Post(':id/unpublish')
  @SchoolRoute('marks.publish', 'exams')
  async unpublish(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<ExamDto> {
    const exam = await this.findExam(ctx, parseId(rawId));
    const { reason } = parseInput(unpublishSchema, body);
    if (exam.status !== 'published') {
      throw new ConflictException('These results are not published');
    }
    return this.setStatus(ctx, request, exam.id, 'draft', { reason });
  }

  @Get(':id/results/:sectionId')
  @SchoolRoute('marks.read', 'exams')
  async results(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
    @Param('sectionId') rawSectionId: string,
  ): Promise<ResultsDto> {
    const exam = await this.findExam(ctx, parseId(rawId));
    const section = await ctx.db.section.findFirst({
      where: { id: parseId(rawSectionId) },
      include: { schoolClass: { select: { name: true } } },
    });
    if (!section) throw new NotFoundException('No such section');
    await assertSectionReach(ctx, 'marks.read', section.id);
    return this.exams.results(ctx.db, exam, section);
  }

  /** Staff view of a report card, draft exams included and marked so. */
  @Get('report-cards/:studentId')
  @SchoolRoute('marks.read', 'exams')
  async reportCard(
    @CurrentSchool() ctx: SchoolContext,
    @Param('studentId') rawId: string,
    @Query() query: unknown,
  ): Promise<ReportCardDto> {
    const id = parseId(rawId);
    staffScope(ctx, 'marks.read');
    const { academicYearId } = parseInput(yearQuery, query);
    const visible = await ctx.db.student.findFirst({
      where: { AND: [{ id }, studentScopeWhere(ctx, 'marks.read')] },
      select: { id: true },
    });
    if (!visible) {
      const exists = await ctx.db.student.count({ where: { id } });
      if (exists) throw new ForbiddenException(NOT_YOUR_CLASS);
      throw new NotFoundException('No such student');
    }
    return this.exams.reportCard(ctx.db, ctx.school, id, {
      includeDrafts: true,
      academicYearId,
    });
  }

  private async setStatus(
    ctx: SchoolContext,
    request: AppRequest,
    examId: string,
    status: 'draft' | 'published',
    extra: { reason?: string },
  ): Promise<ExamDto> {
    const updated = await ctx.transaction(async (tx) => {
      const row = await tx.exam.update({
        where: { id: examId },
        data:
          status === 'published'
            ? {
                status,
                publishedAt: new Date(),
                publishedById: ctx.userId,
              }
            : { status, publishedAt: null, publishedById: null },
        include: EXAM_INCLUDE,
      });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action:
            status === 'published' ? 'exam.published' : 'exam.unpublished',
          entityType: 'exam',
          entityId: examId,
          after: { status, ...extra },
        },
        ctx.school.id,
      );
      return row;
    });
    const papers =
      (await this.exams.papersWithProgress(ctx, [updated], null)).get(
        updated.id,
      ) ?? [];
    return toExamDto(updated, progressOf(papers));
  }

  private async findExam(ctx: SchoolContext, id: string) {
    const exam = await ctx.db.exam.findFirst({
      where: { id },
      include: EXAM_INCLUDE,
    });
    if (!exam) throw new NotFoundException('No such exam');
    return exam;
  }

  private async findPaper(ctx: SchoolContext, id: string) {
    const paper = await ctx.db.examPaper.findFirst({
      where: { id },
      include: {
        exam: {
          select: { id: true, name: true, status: true, academicYearId: true },
        },
        subject: { select: { name: true } },
        schoolClass: { select: { name: true } },
      },
    });
    if (!paper) throw new NotFoundException('No such paper');
    return paper;
  }

  private async findSectionOfClass(
    ctx: SchoolContext,
    sectionId: string,
    classId: string,
  ) {
    const section = await ctx.db.section.findFirst({
      where: { id: sectionId, classId },
      select: { id: true, name: true },
    });
    if (!section) throw new NotFoundException('No such section in this class');
    return section;
  }
}

function progressOf(
  papers: { sections: { entered: number; enrolled: number }[] }[],
) {
  let entered = 0;
  let expected = 0;
  for (const p of papers) {
    for (const s of p.sections) {
      entered += s.entered;
      expected += s.enrolled;
    }
  }
  return { entered, expected };
}
