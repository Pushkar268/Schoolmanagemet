import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { AddSupportStaffResponse, SupportStaffDto } from '@school/types';
import { addSupportStaffSchema } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { PlatformRoute } from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { findOrCreateEmailUser } from '../users/accounts.js';

/**
 * The operator's support team (ADR-009), managed by the super admin. Support
 * staff open any active school read-only. Adding and removing are audited;
 * the audit rows have no school.
 */
@Controller('platform/support-staff')
@PlatformRoute()
export class SupportStaffController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Get()
  async list(): Promise<SupportStaffDto[]> {
    const users = await this.prisma.user.findMany({
      where: { isSupportStaff: true },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
    return users.map((u) => ({ userId: u.id, name: u.name, email: u.email }));
  }

  /** Adds a person by email; a new sign-in gets a temporary password. */
  @Post()
  async add(
    @Req() request: AppRequest,
    @Body() body: unknown,
  ): Promise<AddSupportStaffResponse> {
    const parsed = addSupportStaffSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const person = await findOrCreateEmailUser(this.prisma, parsed.data);
    const user = await this.prisma.user.update({
      where: { id: person.id },
      data: { isSupportStaff: true },
      select: { id: true, name: true, email: true },
    });
    await this.audit.record(this.platformDb(request), request, {
      action: 'support_staff.added',
      entityType: 'user',
      entityId: user.id,
      after: { email: user.email, isSupportStaff: true },
    });
    return {
      userId: user.id,
      name: user.name,
      email: user.email,
      temporaryPassword: person.temporaryPassword ?? null,
    };
  }

  /**
   * Takes away support access and signs the person out everywhere. Their
   * sign-in and any school roles stay.
   */
  @Delete(':userId')
  @HttpCode(204)
  async remove(
    @Req() request: AppRequest,
    @Param('userId') userId: string,
  ): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, isSupportStaff: true },
      select: { id: true, email: true },
    });
    if (!user) throw new NotFoundException('Not on the support team');
    await this.prisma.user.update({
      where: { id: user.id },
      data: { isSupportStaff: false },
    });
    await this.prisma.session.deleteMany({ where: { userId: user.id } });
    await this.audit.record(this.platformDb(request), request, {
      action: 'support_staff.removed',
      entityType: 'user',
      entityId: user.id,
      before: { email: user.email, isSupportStaff: true },
    });
  }

  private platformDb(request: AppRequest) {
    return this.prisma.forTenant({
      userId: request.auth!.user.id,
      platformAdmin: true,
    });
  }
}
