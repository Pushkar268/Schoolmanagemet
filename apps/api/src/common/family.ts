import { NotFoundException } from '@nestjs/common';
import type { SchoolContext } from './request-context.js';

/**
 * The students a student or parent may see (ADR-007): a student's own record
 * when the front office has linked their sign-in, and a parent's children,
 * found by a guardian with the parent's mobile number (as for fees).
 */
export async function myStudentIds(
  ctx: Pick<SchoolContext, 'db' | 'userId' | 'roles'>,
): Promise<string[]> {
  const ids = new Set<string>();
  if (ctx.roles.includes('student')) {
    const own = await ctx.db.student.findMany({
      where: { userId: ctx.userId },
      select: { id: true },
    });
    for (const s of own) ids.add(s.id);
  }
  if (ctx.roles.includes('parent')) {
    for (const id of await childrenByGuardianPhone(ctx)) ids.add(id);
  }
  return [...ids];
}

/** Students whose guardian has the signed-in person's mobile number. */
export async function childrenByGuardianPhone(
  ctx: Pick<SchoolContext, 'db' | 'userId'>,
): Promise<string[]> {
  const user = await ctx.db.user.findUnique({
    where: { id: ctx.userId },
    select: { phoneNumber: true },
  });
  if (!user?.phoneNumber) return [];
  const links = await ctx.db.studentGuardian.findMany({
    where: { guardian: { phoneNumber: user.phoneNumber } },
    select: { studentId: true },
  });
  return [...new Set(links.map((l) => l.studentId))];
}

/** 404 unless the student is the person's own record or child. */
export async function assertMyStudent(
  ctx: Pick<SchoolContext, 'db' | 'userId' | 'roles'>,
  studentId: string,
): Promise<void> {
  const mine = await myStudentIds(ctx);
  if (!mine.includes(studentId)) throw new NotFoundException('No such student');
}
