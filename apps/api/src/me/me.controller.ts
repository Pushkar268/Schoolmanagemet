import { Controller, Get, Inject } from '@nestjs/common';
import { isSchoolRole, type MeResponse, type SchoolRole } from '@school/types';
import type { AuthUser } from '../auth/auth.js';
import { CurrentUser } from '../common/decorators.js';
import { PrismaService } from '../database/prisma.service.js';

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

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email.endsWith('@phone.invalid') ? null : user.email,
        phoneNumber:
          (user as AuthUser & { phoneNumber?: string | null }).phoneNumber ??
          null,
        isPlatformAdmin: Boolean(user.isPlatformAdmin),
      },
      memberships: [...bySchool.values()],
    };
  }
}
