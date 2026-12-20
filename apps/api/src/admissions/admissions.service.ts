import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { GuardianInput } from '@school/types';
import type { AdmitInput, ApplicationInput } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { toDate, todayInIndia } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import type { TenantTransaction } from '../database/tenancy.js';
import { Prisma } from '../generated/prisma/client.js';
import { applicationTransition } from './application-state.js';
import {
  formatAdmissionNumber,
  formatApplicationNumber,
  nextCounterValue,
} from './numbering.js';
import { readSchoolSettings } from '../settings/read-settings.js';

type ParsedApplication = Omit<ApplicationInput, 'guardians'> & {
  guardians: GuardianInput[];
};

/** The parts of admissions that write several tables at once (ADR-004). */
@Injectable()
export class AdmissionsService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** Creates an application, numbering it and converting its enquiry. */
  async createApplication(
    ctx: SchoolContext,
    request: AppRequest,
    input: ParsedApplication,
  ): Promise<string> {
    await assertAdmissionsOpen(ctx);
    return ctx.transaction(async (tx) => {
      const schoolId = ctx.school.id;
      const year = await this.academicYear(tx, schoolId, input.academicYearId);
      await this.schoolClass(tx, schoolId, input.classId);

      if (input.enquiryId) {
        const converted = await tx.enquiry.updateMany({
          where: { id: input.enquiryId, schoolId, status: 'open' },
          data: { status: 'converted' },
        });
        if (converted.count === 0) {
          throw new ConflictException(
            'That enquiry is not open, or does not exist',
          );
        }
      }

      const sequence = await nextCounterValue(
        tx,
        schoolId,
        `application:${year.id}`,
      );
      const application = await tx.application.create({
        data: {
          schoolId,
          applicationNumber: formatApplicationNumber(year.startDate, sequence),
          enquiryId: input.enquiryId ?? null,
          firstName: input.firstName,
          lastName: input.lastName ?? null,
          dateOfBirth: toDate(input.dateOfBirth),
          gender: input.gender,
          classId: input.classId,
          academicYearId: year.id,
          previousSchool: input.previousSchool ?? null,
          address: input.address ?? null,
          guardians: input.guardians as unknown as Prisma.InputJsonValue,
          createdById: ctx.userId,
        },
      });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: 'application.created',
          entityType: 'application',
          entityId: application.id,
          after: {
            applicationNumber: application.applicationNumber,
            enquiryId: input.enquiryId ?? null,
            classId: input.classId,
          },
        },
        schoolId,
      );
      return application.id;
    });
  }

  /**
   * Admits an approved applicant: admission number, student, guardians
   * (shared with siblings by mobile number), enrolment, documents. All or
   * nothing.
   */
  async admit(
    ctx: SchoolContext,
    request: AppRequest,
    applicationId: string,
    input: AdmitInput,
  ): Promise<{ studentId: string; admissionNumber: string }> {
    try {
      return await ctx.transaction(async (tx) => {
        const schoolId = ctx.school.id;
        const application = await tx.application.findFirst({
          where: { id: applicationId, schoolId },
          include: { academicYear: true },
        });
        if (!application) throw new NotFoundException('No such application');
        if (!applicationTransition(application.status, 'admit')) {
          throw new ConflictException(
            application.status === 'admitted'
              ? 'This child has already been admitted'
              : 'Only approved applications can be admitted',
          );
        }
        // Claim the application first: a second admit at the same moment
        // waits on this row and then finds it already admitted.
        const claimed = await tx.application.updateMany({
          where: { id: applicationId, schoolId, status: 'approved' },
          data: { status: 'admitted' },
        });
        if (claimed.count === 0) {
          throw new ConflictException('This child has already been admitted');
        }

        const section = await tx.section.findFirst({
          where: { id: input.sectionId, schoolId },
        });
        if (!section) throw new BadRequestException('No such section');
        if (section.classId !== application.classId) {
          throw new BadRequestException(
            'Pick a section of the class the child applied for',
          );
        }
        if (section.capacity !== null) {
          const taken = await tx.enrolment.count({
            where: {
              schoolId,
              sectionId: section.id,
              academicYearId: application.academicYearId,
              student: { status: 'active' },
            },
          });
          if (taken >= section.capacity) {
            throw new ConflictException('That section is full');
          }
        }

        const sequence = await nextCounterValue(
          tx,
          schoolId,
          `admission:${application.academicYearId}`,
        );
        const { frontOffice } = await readSchoolSettings(tx, schoolId);
        const admissionNumber = formatAdmissionNumber(
          application.academicYear.startDate,
          sequence,
          frontOffice.admissionNumberPrefix,
        );
        const student = await tx.student.create({
          data: {
            schoolId,
            admissionNumber,
            firstName: application.firstName,
            lastName: application.lastName,
            dateOfBirth: application.dateOfBirth,
            gender: application.gender,
            address: application.address,
            previousSchool: application.previousSchool,
            admittedOn: toDate(input.admittedOn ?? todayInIndia()),
          },
        });

        const guardians = Array.isArray(application.guardians)
          ? (application.guardians as unknown as GuardianInput[])
          : [];
        for (const g of guardians) {
          const guardian = await this.findOrCreateGuardian(tx, schoolId, g);
          await tx.studentGuardian.create({
            data: {
              schoolId,
              studentId: student.id,
              guardianId: guardian.id,
              isPrimary: g.isPrimary,
            },
          });
        }

        await tx.enrolment.create({
          data: {
            schoolId,
            studentId: student.id,
            academicYearId: application.academicYearId,
            sectionId: section.id,
            rollNumber: input.rollNumber ?? null,
          },
        });
        await tx.document.updateMany({
          where: { schoolId, applicationId },
          data: { studentId: student.id },
        });
        await tx.application.update({
          where: { id: applicationId },
          data: { studentId: student.id },
        });
        await this.audit.recordInTransaction(
          tx,
          request,
          {
            action: 'student.admitted',
            entityType: 'student',
            entityId: student.id,
            after: {
              admissionNumber,
              applicationId,
              sectionId: section.id,
              academicYearId: application.academicYearId,
            },
          },
          schoolId,
        );
        return { studentId: student.id, admissionNumber };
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
  }

  /** Guardians are matched by mobile number within the school (siblings). */
  async findOrCreateGuardian(
    tx: TenantTransaction,
    schoolId: string,
    g: Omit<GuardianInput, 'isPrimary'>,
  ) {
    const existing = await tx.guardian.findFirst({
      where: { schoolId, phoneNumber: g.phoneNumber },
    });
    if (existing) {
      // Fill gaps, never overwrite what the school already recorded.
      if (
        (!existing.email && g.email) ||
        (!existing.occupation && g.occupation)
      ) {
        return tx.guardian.update({
          where: { id: existing.id },
          data: {
            email: existing.email ?? g.email ?? null,
            occupation: existing.occupation ?? g.occupation ?? null,
          },
        });
      }
      return existing;
    }
    return tx.guardian.create({
      data: {
        schoolId,
        name: g.name,
        relation: g.relation,
        phoneNumber: g.phoneNumber,
        email: g.email ?? null,
        occupation: g.occupation ?? null,
      },
    });
  }

  async academicYear(tx: TenantTransaction, schoolId: string, id: string) {
    const year = await tx.academicYear.findFirst({ where: { id, schoolId } });
    if (!year) throw new BadRequestException('No such academic year');
    return year;
  }

  async schoolClass(tx: TenantTransaction, schoolId: string, id: string) {
    const found = await tx.schoolClass.findFirst({ where: { id, schoolId } });
    if (!found) throw new BadRequestException('No such class');
    return found;
  }
}

/** New enquiries and applications only while the school takes admissions. */
export async function assertAdmissionsOpen(ctx: SchoolContext): Promise<void> {
  const { frontOffice } = await readSchoolSettings(ctx.db, ctx.school.id);
  if (!frontOffice.admissionsOpen) {
    throw new ConflictException(
      'Admissions are closed at this school (School settings, Front office)',
    );
  }
}
