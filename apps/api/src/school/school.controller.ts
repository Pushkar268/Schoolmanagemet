import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import {
  OTP_ROLES,
  type SchoolContextResponse,
} from '@school/types';
import { addMemberSchema } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { CurrentSchool, SchoolRoute } from '../common/decorators.js';
import type {
  AppRequest,
  SchoolContext,
} from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import {
  findOrCreateEmailUser,
  findOrCreatePhoneUser,
} from '../users/accounts.js';

/**
 * Routes about the current school (from the subdomain or x-school-slug).
 * Feature modules (admissions, fees, ...) follow the same pattern: one folder,
 * one controller, @SchoolRoute(permission) on every handler.
 */
@Controller('school')
export class SchoolController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** The signed-in person's roles and permissions at this school. */
  @Get('context')
  @SchoolRoute('school.read')
  async context(
    @CurrentSchool() ctx: SchoolContext,
  ): Promise<SchoolContextResponse> {
    const modules = await ctx.db.schoolModule.findMany({
      where: { enabled: true },
      select: { moduleKey: true },
      orderBy: { moduleKey: 'asc' },
    });
    return {
      school: ctx.school,
      roles: ctx.roles,
      permissions: ctx.permissions,
      enabledModules: modules.map((m) => m.moduleKey),
    };
  }

  @Get('members')
  @SchoolRoute('users.read')
  async members(@CurrentSchool() ctx: SchoolContext) {
    const rows = await ctx.db.membership.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        role: true,
        user: {
          select: { id: true, name: true, email: true, phoneNumber: true },
        },
      },
    });
    return rows.map((r) => ({
      userId: r.user.id,
      name: r.user.name,
      email: r.user.email.endsWith('@phone.invalid') ? null : r.user.email,
      phoneNumber: r.user.phoneNumber,
      role: r.role,
    }));
  }

  /**
   * Gives a person a role at this school, creating their sign-in if needed.
   * Staff get a temporary password (shown once); parents and students sign
   * in with their mobile number.
   */
  @Post('members')
  @SchoolRoute('users.manage')
  async addMember(
    @CurrentSchool() ctx: SchoolContext,
    @Req() request: AppRequest,
    @Body() body: unknown,
  ) {
    const parsed = addMemberSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues);
    }
    const input = parsed.data;
    const usesOtp = OTP_ROLES.includes(input.role);
    if (usesOtp && !input.phoneNumber) {
      throw new BadRequestException(
        'Parents and students are added by mobile number',
      );
    }
    if (!usesOtp && !input.email) {
      throw new BadRequestException('Staff are added by email');
    }

    const person = input.email
      ? await findOrCreateEmailUser(this.prisma, {
          name: input.name,
          email: input.email,
        })
      : await findOrCreatePhoneUser(this.prisma, {
          name: input.name,
          phoneNumber: input.phoneNumber!,
        });

    const existing = await ctx.db.membership.findFirst({
      where: { userId: person.id, role: input.role },
    });
    if (!existing) {
      const membership = await ctx.db.membership.create({
        data: {
          schoolId: ctx.school.id,
          userId: person.id,
          role: input.role,
        },
      });
      await this.audit.record(ctx.db, request, {
        action: 'membership.created',
        entityType: 'membership',
        entityId: membership.id,
        after: { userId: person.id, role: input.role },
      });
    }

    return {
      userId: person.id,
      role: input.role,
      alreadyMember: Boolean(existing),
      temporaryPassword: person.temporaryPassword ?? null,
    };
  }

  @Get('audit-logs')
  @SchoolRoute('audit.read')
  async auditLogs(@CurrentSchool() ctx: SchoolContext) {
    return ctx.db.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
