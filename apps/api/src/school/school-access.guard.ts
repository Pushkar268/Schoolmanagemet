import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  SUPER_ADMIN_ROLE,
  supportRolesFor,
  isSchoolRole,
  type AccessRole,
  permissionsForRoles,
  scopeFor,
  type AccessScope,
  type ModuleKey,
  type Permission,
} from '@school/types';
import {
  REQUIRED_MODULE,
  REQUIRED_PERMISSION,
  REQUIRED_SCOPE,
} from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { PrismaService } from '../database/prisma.service.js';
import { resolveSchoolSlug } from './resolve-school-slug.js';

/**
 * Resolves the school for the request, checks the person belongs to it and
 * holds the route's permission, and attaches a school-scoped database client.
 * Runs after SessionGuard, so request.auth is set.
 */
@Injectable()
export class SchoolAccessGuard implements CanActivate {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const user = request.auth?.user;
    if (!user) throw new UnauthorizedException('Please sign in');

    const slug = resolveSchoolSlug(request.headers, this.config.ROOT_DOMAIN);
    if (!slug) throw new NotFoundException('No school was given');

    const school = await this.prisma.school.findUnique({
      where: { slug },
      select: { id: true, slug: true, name: true, status: true },
    });
    // The super admin (ADR-008) opens every school, suspended ones too, with
    // every permission. Their database client is still bound to this one
    // school: no Row-Level Security bypass.
    const isSuperAdmin = Boolean(user.isPlatformAdmin);
    // The support team (ADR-009, ADR-010) opens every active school with the
    // capabilities the super admin gave them, through a one-school client.
    const isSupport = Boolean(user.isSupportStaff) && !isSuperAdmin;
    // The same answer for "no such school" and "not your school", so the
    // API does not reveal which schools exist.
    if (!school || (school.status !== 'active' && !isSuperAdmin)) {
      throw new ForbiddenException('You do not have access to this school');
    }

    const db = this.prisma.forTenant({ schoolId: school.id, userId: user.id });
    const memberships = await db.membership.findMany({
      where: { userId: user.id },
      select: { role: true },
    });
    const roles: AccessRole[] = memberships
      .map((m) => m.role)
      .filter(isSchoolRole);
    if (isSuperAdmin) roles.unshift(SUPER_ADMIN_ROLE);
    else if (isSupport) {
      // What else the super admin let this person do (ADR-010). Read fresh,
      // so a change applies on the next request.
      const flags = await this.prisma.user.findUnique({
        where: { id: user.id },
        select: { isSupportStaff: true, supportAccess: true },
      });
      if (flags?.isSupportStaff) {
        roles.unshift(...supportRolesFor(flags.supportAccess));
      }
    }
    if (roles.length === 0) {
      throw new ForbiddenException('You do not have access to this school');
    }

    const permissions = permissionsForRoles(roles);
    const required = this.reflector.getAllAndOverride<Permission | undefined>(
      REQUIRED_PERMISSION,
      [context.getHandler(), context.getClass()],
    );
    if (required && !permissions.includes(required)) {
      throw new ForbiddenException(
        'Your role at this school does not allow this',
      );
    }
    const scope = this.reflector.getAllAndOverride<AccessScope | undefined>(
      REQUIRED_SCOPE,
      [context.getHandler(), context.getClass()],
    );
    if (required && scope && scopeFor(roles, required) !== scope) {
      throw new ForbiddenException(
        'Your role at this school does not allow this',
      );
    }

    const module = this.reflector.getAllAndOverride<ModuleKey | undefined>(
      REQUIRED_MODULE,
      [context.getHandler(), context.getClass()],
    );
    if (module) {
      const enabled = await db.schoolModule.findFirst({
        where: { moduleKey: module, enabled: true },
        select: { moduleKey: true },
      });
      if (!enabled) {
        throw new ForbiddenException(
          'This module is not switched on for your school',
        );
      }
    }

    const tenant = { schoolId: school.id, userId: user.id };
    request.schoolContext = {
      school: { id: school.id, slug: school.slug, name: school.name },
      roles,
      permissions,
      userId: user.id,
      db,
      transaction: (fn, options) =>
        this.prisma.inTenantTransaction(tenant, fn, options),
    };
    return true;
  }
}
