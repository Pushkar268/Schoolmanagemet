import {
  Body,
  ConflictException,
  Controller,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { studentSignInSchema } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import { parseId, parseInput } from '../common/http.js';
import type { AppRequest, SchoolContext } from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { studentName } from '../fees/mappers.js';
import { findOrCreatePhoneUser } from '../users/accounts.js';

/**
 * Gives a student their own sign-in (ADR-007): a mobile-number login with the
 * student role at this school, linked to their record so they see only
 * their own attendance, timetable and results.
 */
@Controller('school/students/:id/sign-in')
export class StudentSignInController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Post()
  @SchoolRoute('students.manage', 'students', 'school')
  async link(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<{ userId: string; phoneNumber: string }> {
    const id = parseId(rawId);
    const { phoneNumber } = parseInput(studentSignInSchema, body);
    const student = await ctx.db.student.findFirst({
      where: { id },
      select: { id: true, firstName: true, lastName: true, userId: true },
    });
    if (!student) throw new NotFoundException('No such student');

    const user = await findOrCreatePhoneUser(this.prisma, {
      name: studentName(student),
      phoneNumber,
    });
    const roles = await ctx.db.membership.findMany({
      where: { userId: user.id },
      select: { role: true },
    });
    if (roles.some((r) => r.role !== 'student')) {
      throw new ConflictException(
        'That mobile number belongs to a parent or staff member here; use the student’s own number',
      );
    }
    const other = await ctx.db.student.findFirst({
      where: { userId: user.id, id: { not: id } },
      select: { id: true },
    });
    if (other) {
      throw new ConflictException(
        'That mobile number already signs in another student',
      );
    }

    await ctx.transaction(async (tx) => {
      if (!roles.length) {
        await tx.membership.create({
          data: { schoolId: ctx.school.id, userId: user.id, role: 'student' },
        });
      }
      await tx.student.update({ where: { id }, data: { userId: user.id } });
      await this.audit.recordInTransaction(
        tx,
        request,
        {
          action: 'student.sign_in_linked',
          entityType: 'student',
          entityId: id,
          before: { userId: student.userId },
          after: { userId: user.id, role: 'student' },
        },
        ctx.school.id,
      );
    });
    return { userId: user.id, phoneNumber };
  }
}
