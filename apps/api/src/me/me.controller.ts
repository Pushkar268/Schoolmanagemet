import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Patch,
} from '@nestjs/common';
import {
  isSchoolRole,
  isSupportCapability,
  type MeResponse,
  type SchoolRole,
} from '@school/types';
import { updateProfileSchema } from '@school/validation';
import type { AuthUser } from '../auth/auth.js';
import { CurrentUser } from '../common/decorators.js';
import { PrismaService } from '../database/prisma.service.js';

/**
 * The signed-in person's own profile. Password changes go to Better Auth's
 * POST /api/auth/change-password, which checks the current password.
 */
@Controller('me')
export class MeController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** The signed-in person and every school where they hold a role. */
  @Get()
  async me(@CurrentUser() user: AuthUser): Promise<MeResponse> {
    // RLS lets a person read their own memberships across schools.
    const rows = await this.prisma
      .forTenant({ userId: user.id })
      .membership.findMany({
        where: { userId: user.id, school: { status: 'active' } },
        select: {
          role: true,
          school: { select: { id: true, slug: true, name: true } },
        },
        orderBy: { createdAt: 'asc' },
      });

    const bySchool = new Map<string, MeResponse['memberships'][number]>();
    for (const row of rows) {
      if (!isSchoolRole(row.role)) continue;
      const entry = bySchool.get(row.school.id) ?? {
        school: row.school,
        roles: [] as SchoolRole[],
      };
      entry.roles.push(row.role);
      bySchool.set(row.school.id, entry);
    }

    const flags = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { isSupportStaff: true, supportAccess: true, image: true },
    });
    const credential = await this.prisma.account.findFirst({
      where: { userId: user.id, providerId: 'credential' },
      select: { id: true },
    });

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email.endsWith('@phone.invalid') ? null : user.email,
        phoneNumber:
          (user as AuthUser & { phoneNumber?: string | null }).phoneNumber ??
          null,
        image: flags?.image ?? null,
        isPlatformAdmin: Boolean(user.isPlatformAdmin),
        isSupportStaff: Boolean(flags?.isSupportStaff),
        supportCapabilities: flags?.isSupportStaff
          ? flags.supportAccess.filter(isSupportCapability)
          : [],
        hasPassword: Boolean(credential),
      },
      memberships: [...bySchool.values()],
    };
  }

  /**
   * Changes the person's own name or photo. Email and mobile are the
   * school's to change.
   */
  @Patch()
  async update(
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ): Promise<{ name: string; image: string | null }> {
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues);
    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.image !== undefined
          ? { image: parsed.data.image }
          : {}),
      },
      select: { name: true, image: true },
    });
  }
}
