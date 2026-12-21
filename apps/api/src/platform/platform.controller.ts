import {
  BadRequestException,
  Body,
  ConflictException,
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
import { BUILT_MODULES, type PlatformSchoolDto } from '@school/types';
import {
  createSchoolSchema,
  deletePlatformSchoolSchema,
  updatePlatformSchoolSchema,
} from '@school/validation';
import { parseId } from '../common/http.js';
import { AuditService } from '../audit/audit.service.js';
import { PlatformReadRoute, PlatformRoute } from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { findOrCreateEmailUser } from '../users/accounts.js';

/**
 * Super admin (us, the developers and SaaS operator) routes: creating,
 * renaming, suspending and deleting schools. Every change is audited.
 */
@Controller('platform')
@PlatformRoute()
export class PlatformController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** Also open to the support team (ADR-009): they open schools to help. */
  @Get('schools')
  @PlatformReadRoute()
  async listSchools(@Req() request: AppRequest): Promise<PlatformSchoolDto[]> {
    const schools = await this.prisma.school.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        slug: true,
        name: true,
        status: true,
        createdAt: true,
      },
    });
    // memberships is a tenant table: counting across schools is platform work.
    const counts = await this.prisma
      .forTenant({ userId: request.auth!.user.id, platformAdmin: true })
      .membership.groupBy({ by: ['schoolId'], _count: { _all: true } });
    const bySchool = new Map(counts.map((c) => [c.schoolId, c._count._all]));
    return schools.map((s) => ({
      ...s,
      createdAt: s.createdAt.toISOString(),
      memberCount: bySchool.get(s.id) ?? 0,
    }));
  }

  /** Renames a school, or suspends or reactivates it. */
  @Patch('schools/:id')
  async updateSchool(
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ) {
    const parsed = updatePlatformSchoolSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const id = parseId(rawId);
    const before = await this.prisma.school.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('No such school');
    const school = await this.prisma.school.update({
      where: { id },
      data: parsed.data,
      select: { id: true, slug: true, name: true, status: true },
    });
    const db = this.prisma.forTenant({
      schoolId: id,
      userId: request.auth!.user.id,
      platformAdmin: true,
    });
    await this.audit.record(db, request, {
      action: 'school.updated',
      entityType: 'school',
      entityId: id,
      before: { name: before.name, status: before.status },
      after: { name: school.name, status: school.status },
    });
    return school;
  }

  /**
   * Deletes a school and everything in it, permanently. The school's
   * address must be typed back. The audit entry has no school, so it
   * outlives the school.
   */
  @Delete('schools/:id')
  @HttpCode(204)
  async deleteSchool(
    @Req() request: AppRequest,
    @Param('id') rawId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const parsed = deletePlatformSchoolSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const id = parseId(rawId);
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException('No such school');
    if (parsed.data.confirmSlug !== school.slug) {
      throw new BadRequestException(
        'Type the school address exactly to confirm',
      );
    }
    const db = this.prisma.forTenant({
      userId: request.auth!.user.id,
      platformAdmin: true,
    });
    await this.prisma.school.delete({ where: { id } });
    await this.audit.record(db, request, {
      action: 'school.deleted',
      entityType: 'school',
      entityId: id,
      before: { slug: school.slug, name: school.name, status: school.status },
    });
  }

  /** Creates a school, switches on the phase 1 modules and adds its first admin. */
  @Post('schools')
  async createSchool(@Req() request: AppRequest, @Body() body: unknown) {
    const parsed = createSchoolSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    const input = parsed.data;

    const taken = await this.prisma.school.findUnique({
      where: { slug: input.slug },
    });
    if (taken) throw new ConflictException('That school address is taken');

    const school = await this.prisma.school.create({
      data: { slug: input.slug, name: input.name },
    });
    const admin = await findOrCreateEmailUser(this.prisma, input.admin);

    const db = this.prisma.forTenant({
      schoolId: school.id,
      userId: request.auth!.user.id,
      platformAdmin: true,
    });
    await db.membership.create({
      data: { schoolId: school.id, userId: admin.id, role: 'school_admin' },
    });
    await db.schoolModule.createMany({
      data: BUILT_MODULES.map((key) => ({
        schoolId: school.id,
        moduleKey: key,
      })),
    });
    await this.audit.record(db, request, {
      action: 'school.created',
      entityType: 'school',
      entityId: school.id,
      after: { slug: school.slug, name: school.name, adminUserId: admin.id },
    });

    return {
      school: { id: school.id, slug: school.slug, name: school.name },
      admin: {
        userId: admin.id,
        temporaryPassword: admin.temporaryPassword ?? null,
      },
    };
  }
}
