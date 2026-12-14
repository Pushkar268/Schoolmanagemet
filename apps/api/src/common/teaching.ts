import { ForbiddenException } from '@nestjs/common';
import { scopeFor, type Permission } from '@school/types';
import type { ScopedClient } from '../database/tenancy.js';
import type { SchoolContext } from './request-context.js';

export interface CurrentYear {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
}

/** The school's current academic year, or null before one is set up. */
export function currentYear(db: ScopedClient): Promise<CurrentYear | null> {
  return db.academicYear.findFirst({
    where: { isCurrent: true },
    select: { id: true, name: true, startDate: true, endDate: true },
  });
}

/** Where a teacher works this year (ADR-007). */
export interface TeacherReach {
  /** Sections where they are class teacher. */
  classTeacherOf: Set<string>;
  /** Section id to the subjects they teach there this year. */
  teaches: Map<string, Set<string>>;
}

export async function teacherReach(
  db: ScopedClient,
  userId: string,
): Promise<TeacherReach> {
  const [sections, assignments] = await Promise.all([
    db.section.findMany({
      where: { classTeacherUserId: userId },
      select: { id: true },
    }),
    db.teachingAssignment.findMany({
      where: { teacherUserId: userId, academicYear: { isCurrent: true } },
      select: { sectionId: true, subjectId: true },
    }),
  ]);
  const teaches = new Map<string, Set<string>>();
  for (const a of assignments) {
    const set = teaches.get(a.sectionId) ?? new Set<string>();
    set.add(a.subjectId);
    teaches.set(a.sectionId, set);
  }
  return { classTeacherOf: new Set(sections.map((s) => s.id)), teaches };
}

export function reachesSection(reach: TeacherReach, sectionId: string) {
  return reach.classTeacherOf.has(sectionId) || reach.teaches.has(sectionId);
}

/**
 * The scope a person works in for a staff route: the whole school or, for
 * teachers, their own classes. Students and parents use their own routes.
 */
export function staffScope(
  ctx: Pick<SchoolContext, 'roles'>,
  permission: Permission,
): 'school' | 'own_classes' {
  const scope = scopeFor(ctx.roles, permission);
  if (scope === 'school' || scope === 'own_classes') return scope;
  throw new ForbiddenException('Your role at this school does not allow this');
}

export const NOT_YOUR_CLASS = 'This is not one of your classes';

/**
 * Lets school-wide staff through; a teacher only for a section they are class
 * teacher of or teach in this year. Returns the teacher's reach, or null for
 * school-wide staff.
 */
export async function assertSectionReach(
  ctx: SchoolContext,
  permission: Permission,
  sectionId: string,
): Promise<TeacherReach | null> {
  if (staffScope(ctx, permission) === 'school') return null;
  const reach = await teacherReach(ctx.db, ctx.userId);
  if (!reachesSection(reach, sectionId)) {
    throw new ForbiddenException(NOT_YOUR_CLASS);
  }
  return reach;
}
