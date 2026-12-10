import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import { BUILT_PHASE, MODULES } from '@school/types';
import { createSchoolSchema } from '@school/validation';
import { AuditService } from '../audit/audit.service.js';
import { PlatformRoute } from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { PrismaService } from '../database/prisma.service.js';
import { findOrCreateEmailUser } from '../users/accounts.js';

/** Our own (SaaS operator) routes: onboarding schools. Every change is audited. */
@Controller('platform')
@PlatformRoute()
export class PlatformController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  @Get('schools')
  async listSchools() {
    return this.prisma.school.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        slug: true,
        name: true,
        status: true,
        createdAt: true,
      },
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
      data: MODULES.filter((m) => m.phase <= BUILT_PHASE).map((m) => ({
        schoolId: school.id,
        moduleKey: m.key,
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
