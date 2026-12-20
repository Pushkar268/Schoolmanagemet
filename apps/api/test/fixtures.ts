import type { SchoolRole } from '@school/types';
import { createScopedClient } from '../src/database/tenancy.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  findOrCreateEmailUser,
  findOrCreatePhoneUser,
} from '../src/users/accounts.js';
import { PASSWORD } from './helpers.js';

export interface SchoolFixture {
  id: string;
  slug: string;
  users: Record<string, string>;
}

/**
 * Creates a school with the given people. Email people get PASSWORD;
 * entries starting with "+" are mobile numbers.
 */
export async function createSchool(
  prisma: PrismaClient,
  slug: string,
  people: { key: string; login: string; role: SchoolRole }[],
): Promise<SchoolFixture> {
  const school = await prisma.school.create({
    data: { slug, name: `School ${slug}` },
  });
  const db = createScopedClient(prisma, {
    schoolId: school.id,
    platformAdmin: true,
  });
  const users: Record<string, string> = {};
  for (const p of people) {
    const user = p.login.startsWith('+')
      ? await findOrCreatePhoneUser(prisma, {
          name: p.key,
          phoneNumber: p.login,
        })
      : await findOrCreateEmailUser(prisma, {
          name: p.key,
          email: p.login,
          password: PASSWORD,
        });
    users[p.key] = user.id;
    await db.membership.create({
      data: { schoolId: school.id, userId: user.id, role: p.role },
    });
  }
  await db.schoolModule.createMany({
    data: [
      { schoolId: school.id, moduleKey: 'admissions' },
      { schoolId: school.id, moduleKey: 'students' },
      { schoolId: school.id, moduleKey: 'fees' },
      { schoolId: school.id, moduleKey: 'attendance' },
      { schoolId: school.id, moduleKey: 'timetable' },
      { schoolId: school.id, moduleKey: 'exams' },
    ],
  });
  // Every day is a working day, so tests that use "today" pass on Sundays.
  await db.schoolSetting.create({
    data: {
      schoolId: school.id,
      academics: { workingDays: [0, 1, 2, 3, 4, 5, 6] },
    },
  });
  return { id: school.id, slug, users };
}

/**
 * A super admin (ADR-008) for the whole run: signs in with PASSWORD, opens
 * every school, and is the only person who can delete records.
 */
export async function createSuperAdmin(
  prisma: PrismaClient,
  login: string,
): Promise<string> {
  const user = await findOrCreateEmailUser(prisma, {
    name: 'Super Admin',
    email: login,
    password: PASSWORD,
  });
  await prisma.user.update({
    where: { id: user.id },
    data: { isPlatformAdmin: true },
  });
  return user.id;
}

export interface SchoolStructure {
  yearId: string;
  classId: string;
  otherClassId: string;
  sectionA: string;
  sectionB: string;
  otherSection: string;
}

/**
 * The current academic year 2026-27, "Class 1" with sections A (capacity 30,
 * class teacher if given) and B (capacity 1), and "Class 2" with section A.
 */
export async function createStructure(
  prisma: PrismaClient,
  schoolId: string,
  classTeacherUserId?: string,
): Promise<SchoolStructure> {
  const db = createScopedClient(prisma, { schoolId, platformAdmin: true });
  const year = await db.academicYear.create({
    data: {
      schoolId,
      name: '2026-27',
      startDate: new Date('2026-04-01T00:00:00Z'),
      endDate: new Date('2027-03-31T00:00:00Z'),
      isCurrent: true,
    },
  });
  const one = await db.schoolClass.create({
    data: { schoolId, name: 'Class 1', sortOrder: 1 },
  });
  const two = await db.schoolClass.create({
    data: { schoolId, name: 'Class 2', sortOrder: 2 },
  });
  const a = await db.section.create({
    data: {
      schoolId,
      classId: one.id,
      name: 'A',
      capacity: 30,
      classTeacherUserId: classTeacherUserId ?? null,
    },
  });
  const b = await db.section.create({
    data: { schoolId, classId: one.id, name: 'B', capacity: 1 },
  });
  const other = await db.section.create({
    data: { schoolId, classId: two.id, name: 'A' },
  });
  return {
    yearId: year.id,
    classId: one.id,
    otherClassId: two.id,
    sectionA: a.id,
    sectionB: b.id,
    otherSection: other.id,
  };
}
