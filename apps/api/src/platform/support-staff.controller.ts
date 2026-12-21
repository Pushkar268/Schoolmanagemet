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
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  isSupportCapability,
  type AddSupportStaffResponse,
  type SupportStaffDto,
} from '@school/types';
import {
  addSupportStaffSchema,
  updateSupportStaffSchema,
} from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { PlatformRoute } from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { findOrCreateEmailUser } from '../users/accounts.js';

/**
 * The operator's support team (ADR-009), managed by the super admin. Support
 * staff open any active school, read everything, and do what the super admin
 * ticked for them (ADR-010). Every change is audited; the audit rows have no
 * school.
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
      select: { id: true, name: true, email: true, supportAccess: true },
      orderBy: { name: 'asc' },
    });
    return users.map(toDto);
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
      data: { isSupportStaff: true, supportAccess: parsed.data.capabilities },
      select: { id: true, name: true, email: true, supportAccess: true },
    });
    await this.audit.record(this.platformDb(request), request, {
      action: 'support_staff.added',
      entityType: 'user',
      entityId: user.id,
      after: {
        email: user.email,
        isSupportStaff: true,
        capabilities: user.supportAccess,
      },
    });
    return {
      ...toDto(user),
      temporaryPassword: person.temporaryPassword ?? null,
    };
  }

  /** Changes what a support team member may do besides reading (ADR-010). */
  @Patch(':userId')
  async update(
    @Req() request: AppRequest,
    @Param('userId') userId: string,
    @Body() body: unknown,
  ): Promise<SupportStaffDto> {
    const parsed = updateSupportStaffSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const before = await this.prisma.user.findFirst({
      where: { id: userId, isSupportStaff: true },
      select: { id: true, supportAccess: true },
    });
    if (!before) throw new NotFoundException('Not on the support team');
    const user = await this.prisma.user.update({
      where: { id: before.id },
      data: { supportAccess: parsed.data.capabilities },
      select: { id: true, name: true, email: true, supportAccess: true },
    });
    await this.audit.record(this.platformDb(request), request, {
      action: 'support_staff.access_changed',
      entityType: 'user',
      entityId: user.id,
      before: { capabilities: before.supportAccess },
      after: { capabilities: user.supportAccess },
    });
    return toDto(user);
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
      data: { isSupportStaff: false, supportAccess: [] },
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

function toDto(user: {
  id: string;
  name: string;
  email: string;
  supportAccess: string[];
}): SupportStaffDto {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    capabilities: user.supportAccess.filter(isSupportCapability),
  };
}
