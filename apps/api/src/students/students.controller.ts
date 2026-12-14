import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Paged, StudentDto, StudentSummaryDto } from '@school/types';
import {
  addGuardianSchema,
  enrolmentSchema,
  studentListQuerySchema,
  updateGuardianSchema,
  updateStudentSchema,
} from '@school/validation';
import { AdmissionsService } from '../admissions/admissions.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { fromDate, parseId, parseInput, toDate } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { studentScopeWhere } from '../common/scope.js';
import { DOCUMENT_SELECT, toDocumentDto } from '../documents/document-dto.js';
import { Prisma } from '../generated/prisma/client.js';

const CURRENT_ENROLMENT = {
  where: { academicYear: { isCurrent: true } },
  take: 1,
  select: {
    section: {
      select: { name: true, schoolClass: { select: { name: true } } },
    },
  },
} as const;

function currentClass(
  enrolments: { section: { name: string; schoolClass: { name: string } } }[],
): string | null {
  const e = enrolments[0];
  return e ? `${e.section.schoolClass.name} ${e.section.name}` : null;
}

/** Admitted students: profile, guardians, class placement. */
@Controller('school/students')
export class StudentsController {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(AdmissionsService) private readonly admissions: AdmissionsService,
  ) {}

  @Get()
  @SchoolRoute('students.read', 'students')
  async list(
    @CurrentSchool() ctx: SchoolContext,
    @Query() query: unknown,
  ): Promise<Paged<StudentSummaryDto>> {
    const q = parseInput(studentListQuerySchema, query);
    const placement: Prisma.EnrolmentWhereInput = {
      academicYear: { isCurrent: true },
      ...(q.sectionId ? { sectionId: q.sectionId } : {}),
      ...(q.classId ? { section: { classId: q.classId } } : {}),
    };
    const where: Prisma.StudentWhereInput = {
      AND: [
        studentScopeWhere(ctx, 'students.read'),
        q.status ? { status: q.status } : {},
        q.sectionId || q.classId ? { enrolments: { some: placement } } : {},
        q.search
          ? {
              OR: [
                { firstName: { contains: q.search, mode: 'insensitive' } },
                { lastName: { contains: q.search, mode: 'insensitive' } },
                {
                  admissionNumber: { contains: q.search, mode: 'insensitive' },
                },
                {
                  guardians: {
                    some: { guardian: { phoneNumber: { contains: q.search } } },
                  },
                },
              ],
            }
          : {},
      ],
    };
    const [total, rows] = await Promise.all([
      ctx.db.student.count({ where }),
      ctx.db.student.findMany({
        where,
        orderBy: [{ firstName: 'asc' }, { admissionNumber: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { enrolments: CURRENT_ENROLMENT },
      }),
    ]);
    return {
      total,
      items: rows.map((s) => ({
        id: s.id,
        admissionNumber: s.admissionNumber,
        firstName: s.firstName,
        lastName: s.lastName,
        status: s.status,
        currentClass: currentClass(s.enrolments),
      })),
    };
  }

  @Get(':id')
  @SchoolRoute('students.read', 'students')
  async get(
    @CurrentSchool() ctx: SchoolContext,
    @Param('id') rawId: string,
  ): Promise<StudentDto> {
    const id = parseId(rawId);
    const s = await ctx.db.student.findFirst({
      where: { AND: [{ id }, studentScopeWhere(ctx, 'students.read')] },
      include: {
        application: { select: { id: true } },
        guardians: {
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          include: { guardian: true },
        },
        enrolments: {
          orderBy: { academicYear: { startDate: 'desc' } },
          include: {
            academicYear: { select: { name: true, isCurrent: true } },
            section: {
              select: {
                name: true,
                classId: true,
                schoolClass: { select: { name: true } },
              },
            },
          },
        },
        documents: { select: DOCUMENT_SELECT, orderBy: { createdAt: 'asc' } },
        user: { select: { phoneNumber: true } },
      },
    });
    if (!s) throw new NotFoundException('No such student');

    const guardianIds = s.guardians.map((g) => g.guardianId);
    const siblings = guardianIds.length
      ? await ctx.db.student.findMany({
          where: {
            id: { not: s.id },
            guardians: { some: { guardianId: { in: guardianIds } } },
          },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            admissionNumber: true,
          },
          orderBy: { firstName: 'asc' },
        })
      : [];

    const current = s.enrolments.filter((e) => e.academicYear.isCurrent);
    return {
      id: s.id,
      admissionNumber: s.admissionNumber,
      firstName: s.firstName,
      lastName: s.lastName,
      status: s.status,
      currentClass: currentClass(current),
      dateOfBirth: fromDate(s.dateOfBirth),
      gender: s.gender,
      bloodGroup: s.bloodGroup,
      address: s.address,
      previousSchool: s.previousSchool,
      admittedOn: fromDate(s.admittedOn),
      applicationId: s.application?.id ?? null,
      guardians: s.guardians.map((link) => ({
        id: link.guardian.id,
        name: link.guardian.name,
        relation: link.guardian.relation,
        phoneNumber: link.guardian.phoneNumber,
        email: link.guardian.email,
        occupation: link.guardian.occupation,
        isPrimary: link.isPrimary,
      })),
      enrolments: s.enrolments.map((e) => ({
        id: e.id,
        academicYearId: e.academicYearId,
        academicYearName: e.academicYear.name,
        classId: e.section.classId,
        className: e.section.schoolClass.name,
        sectionId: e.sectionId,
        sectionName: e.section.name,
        rollNumber: e.rollNumber,
      })),
      documents: s.documents.map(toDocumentDto),
      siblings: siblings.map((x) => ({
        id: x.id,
        name: [x.firstName, x.lastName].filter(Boolean).join(' '),
        admissionNumber: x.admissionNumber,
      })),
      signIn: s.user ? { phoneNumber: s.user.phoneNumber } : null,
    };
  }

  @Patch(':id')
  @SchoolRoute('students.manage', 'students')
  async update(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<StudentDto> {
    const id = parseId(rawId);
    const input = parseInput(updateStudentSchema, body);
    const before = await this.findStudent(ctx, id);
    const { dateOfBirth, ...rest } = input;
    await ctx.db.student.update({
      where: { id },
      data: {
        ...rest,
        ...(dateOfBirth ? { dateOfBirth: toDate(dateOfBirth) } : {}),
      },
    });
    await this.audit.record(ctx.db, request, {
      action: 'student.updated',
      entityType: 'student',
      entityId: id,
      before: Object.fromEntries(
        Object.keys(input).map((k) => [
          k,
          JSON.parse(JSON.stringify(before[k as keyof typeof before] ?? null)),
        ]),
      ),
      after: input,
    });
    return this.get(ctx, id);
  }

  /** Links a guardian; one already known by mobile number is reused. */
  @Post(':id/guardians')
  @SchoolRoute('students.manage', 'students')
  async addGuardian(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<StudentDto> {
    const id = parseId(rawId);
    const input = parseInput(addGuardianSchema, body);
    await this.findStudent(ctx, id);
    await ctx.transaction(async (tx) => {
      const schoolId = ctx.school.id;
      const guardian = await this.admissions.findOrCreateGuardian(
        tx,
        schoolId,
        input,
      );
      const linked = await tx.studentGuardian.findFirst({
        where: { schoolId, studentId: id, guardianId: guardian.id },
      });
      if (linked)
        throw new ConflictException('Already a guardian of this student');
      if (input.isPrimary) {
        await tx.studentGuardian.updateMany({
          where: { schoolId, studentId: id },
          data: { isPrimary: false },
        });
      }
      await tx.studentGuardian.create({
        data: {
          schoolId,
          studentId: id,
          guardianId: guardian.id,
          isPrimary: input.isPrimary,
        },
      });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: 'student.guardian_linked',
          entityType: 'student',
          entityId: id,
          after: { guardianId: guardian.id, isPrimary: input.isPrimary },
        },
        schoolId,
      );
    });
    return this.get(ctx, id);
  }

  @Patch(':id/guardians/:guardianId')
  @SchoolRoute('students.manage', 'students')
  async updateGuardian(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Param('guardianId') rawGuardianId: string,
    @Body() body: unknown,
  ): Promise<StudentDto> {
    const id = parseId(rawId);
    const guardianId = parseId(rawGuardianId);
    const { isPrimary, ...details } = parseInput(updateGuardianSchema, body);
    await this.findStudent(ctx, id);
    try {
      await ctx.transaction(async (tx) => {
        const schoolId = ctx.school.id;
        const link = await tx.studentGuardian.findFirst({
          where: { schoolId, studentId: id, guardianId },
          include: { guardian: true },
        });
        if (!link)
          throw new NotFoundException('Not a guardian of this student');
        if (Object.keys(details).length > 0) {
          await tx.guardian.update({
            where: { id: guardianId },
            data: details,
          });
        }
        if (isPrimary) {
          await tx.studentGuardian.updateMany({
            where: { schoolId, studentId: id },
            data: { isPrimary: false },
          });
          await tx.studentGuardian.updateMany({
            where: { schoolId, studentId: id, guardianId },
            data: { isPrimary: true },
          });
        }
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: 'guardian.updated',
            entityType: 'guardian',
            entityId: guardianId,
            before: {
              name: link.guardian.name,
              phoneNumber: link.guardian.phoneNumber,
              email: link.guardian.email,
            },
            after: { ...details, ...(isPrimary ? { isPrimary } : {}) },
          },
          schoolId,
        );
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another guardian at this school has that mobile number',
        );
      }
      throw e;
    }
    return this.get(ctx, id);
  }

  /** Unlinks a guardian from this student; the last one cannot go. */
  @Delete(':id/guardians/:guardianId')
  @SchoolRoute('students.manage', 'students')
  async unlinkGuardian(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Param('guardianId') rawGuardianId: string,
  ): Promise<StudentDto> {
    const id = parseId(rawId);
    const guardianId = parseId(rawGuardianId);
    await this.findStudent(ctx, id);
    await ctx.transaction(async (tx) => {
      const schoolId = ctx.school.id;
      const links = await tx.studentGuardian.findMany({
        where: { schoolId, studentId: id },
      });
      const link = links.find((l) => l.guardianId === guardianId);
      if (!link) throw new NotFoundException('Not a guardian of this student');
      if (links.length === 1) {
        throw new ConflictException('A student needs at least one guardian');
      }
      await tx.studentGuardian.deleteMany({
        where: { schoolId, studentId: id, guardianId },
      });
      if (link.isPrimary) {
        const next = links.find((l) => l.guardianId !== guardianId)!;
        await tx.studentGuardian.updateMany({
          where: { schoolId, studentId: id, guardianId: next.guardianId },
          data: { isPrimary: true },
        });
      }
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: 'student.guardian_unlinked',
          entityType: 'student',
          entityId: id,
          before: { guardianId, isPrimary: link.isPrimary },
        },
        schoolId,
      );
    });
    return this.get(ctx, id);
  }

  /** Places the student in a section for the section's current year. */
  @Put(':id/enrolment')
  @SchoolRoute('students.manage', 'students')
  async setEnrolment(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<StudentDto> {
    const id = parseId(rawId);
    const input = parseInput(enrolmentSchema, body);
    await this.findStudent(ctx, id);
    const [section, year] = await Promise.all([
      ctx.db.section.findFirst({ where: { id: input.sectionId } }),
      ctx.db.academicYear.findFirst({ where: { isCurrent: true } }),
    ]);
    if (!section) throw new BadRequestException('No such section');
    if (!year) {
      throw new BadRequestException('Set a current academic year first');
    }
    const before = await ctx.db.enrolment.findFirst({
      where: { studentId: id, academicYearId: year.id },
    });
    try {
      await ctx.db.enrolment.upsert({
        where: {
          studentId_academicYearId: { studentId: id, academicYearId: year.id },
        },
        create: {
          schoolId: ctx.school.id,
          studentId: id,
          academicYearId: year.id,
          sectionId: section.id,
          rollNumber: input.rollNumber ?? null,
        },
        update: { sectionId: section.id, rollNumber: input.rollNumber ?? null },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('That roll number is already taken');
      }
      throw e;
    }
    await this.audit.record(ctx.db, request, {
      action: 'student.enrolment_set',
      entityType: 'student',
      entityId: id,
      before: before
        ? { sectionId: before.sectionId, rollNumber: before.rollNumber }
        : undefined,
      after: {
        academicYearId: year.id,
        sectionId: section.id,
        rollNumber: input.rollNumber ?? null,
      },
    });
    return this.get(ctx, id);
  }

  private async findStudent(ctx: SchoolContext, id: string) {
    const student = await ctx.db.student.findFirst({ where: { id } });
    if (!student) throw new NotFoundException('No such student');
    return student;
  }
}
