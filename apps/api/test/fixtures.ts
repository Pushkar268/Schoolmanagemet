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
  await db.schoolModule.create({
    data: { schoolId: school.id, moduleKey: 'admissions' },
  });
  return { id: school.id, slug, users };
}
