import { ForbiddenException } from '@nestjs/common';
import { scopeFor, type Permission } from '@school/types';
import type { Prisma } from '../generated/prisma/client.js';
import type { SchoolContext } from './request-context.js';

/**
 * The extra filter on students that a person's scope needs for a permission
 * (ADR-004). School-wide roles see every student; a teacher sees the
 * students enrolled this year in sections where they are class teacher.
 * Roles without a supported scope see nothing.
 */
export function studentScopeWhere(
  ctx: Pick<SchoolContext, 'roles' | 'userId'>,
  permission: Permission,
): Prisma.StudentWhereInput {
  const scope = scopeFor(ctx.roles, permission);
  if (scope === 'school') return {};
  if (scope === 'own_classes') {
    return {
      enrolments: {
        some: {
          academicYear: { isCurrent: true },
          section: { classTeacherUserId: ctx.userId },
        },
      },
    };
  }
  // Parents and students get their own views in phase 3.
  throw new ForbiddenException('Your role at this school does not allow this');
}
