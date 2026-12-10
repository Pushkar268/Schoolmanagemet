import {
  SetMetadata,
  UseGuards,
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import type { AccessScope, ModuleKey, Permission } from '@school/types';
import { SchoolAccessGuard } from '../school/school-access.guard.js';
import { PlatformAdminGuard } from '../platform/platform-admin.guard.js';
import type { AppRequest } from './request-context.js';

export const IS_PUBLIC = 'isPublic';
export const REQUIRED_PERMISSION = 'requiredPermission';
export const REQUIRED_MODULE = 'requiredModule';
export const REQUIRED_SCOPE = 'requiredScope';

/** The route can be called without signing in. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * The route works on one school's data. The school comes from the
 * x-school-slug header or the subdomain, the person must belong to it, and
 * their roles there must grant the permission. With a module, the school
 * must also have that module switched on. With scope 'school', the
 * permission must come from a school-wide role: a parent's fees.read, which
 * only reaches their own children, does not open a school-wide fee report.
 */
export const SchoolRoute = (
  permission: Permission,
  module?: ModuleKey,
  scope?: Extract<AccessScope, 'school'>,
) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSION, permission),
    SetMetadata(REQUIRED_MODULE, module),
    SetMetadata(REQUIRED_SCOPE, scope),
    UseGuards(SchoolAccessGuard),
  );

/** The route is for platform admins (the SaaS operator) only. */
export const PlatformRoute = () => UseGuards(PlatformAdminGuard);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AppRequest>().auth?.user,
);

export const CurrentSchool = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AppRequest>().schoolContext,
);
