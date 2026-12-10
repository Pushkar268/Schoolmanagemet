/**
 * Development data: one platform admin and a demo school with one person in
 * every role. Safe to run more than once. Never run against production.
 *
 *   pnpm db:seed
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { MODULES, type SchoolRole } from '@school/types';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { createScopedClient } from '../src/database/tenancy.js';
import {
  findOrCreateEmailUser,
  findOrCreatePhoneUser,
} from '../src/users/accounts.js';

export const DEV_PASSWORD = 'Password123!';
export const DEMO_SCHOOL_SLUG = 'demo';

const staff: { role: SchoolRole; name: string; email: string }[] = [
  { role: 'school_admin', name: 'Anita Rao', email: 'admin@demo.school' },
  { role: 'principal', name: 'Dr. Meera Iyer', email: 'principal@demo.school' },
  {
    role: 'front_office',
    name: 'Rahul Verma',
    email: 'frontoffice@demo.school',
  },
  { role: 'back_office', name: 'Sunita Shah', email: 'accounts@demo.school' },
  { role: 'teacher', name: 'Vikram Singh', email: 'teacher@demo.school' },
];

const families: { role: SchoolRole; name: string; phoneNumber: string }[] = [
  { role: 'parent', name: 'Priya Nair', phoneNumber: '+919800000001' },
  { role: 'student', name: 'Arjun Nair', phoneNumber: '+919800000002' },
];

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed a production database');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });

  try {
    const platformAdmin = await findOrCreateEmailUser(prisma, {
      name: 'Platform Admin',
      email: 'platform@school.dev',
      password: DEV_PASSWORD,
    });
    await prisma.user.update({
      where: { id: platformAdmin.id },
      data: { isPlatformAdmin: true },
    });

    const school = await prisma.school.upsert({
      where: { slug: DEMO_SCHOOL_SLUG },
      update: {},
      create: { slug: DEMO_SCHOOL_SLUG, name: 'Demo Public School' },
    });
    const db = createScopedClient(prisma, {
      schoolId: school.id,
      platformAdmin: true,
    });

    for (const m of MODULES.filter((m) => m.phase <= 1)) {
      await db.schoolModule.upsert({
        where: {
          schoolId_moduleKey: { schoolId: school.id, moduleKey: m.key },
        },
        update: {},
        create: { schoolId: school.id, moduleKey: m.key },
      });
    }

    const people = [
      ...(await Promise.all(
        staff.map(async (s) => ({
          role: s.role,
          user: await findOrCreateEmailUser(prisma, {
            ...s,
            password: DEV_PASSWORD,
          }),
        })),
      )),
      ...(await Promise.all(
        families.map(async (f) => ({
          role: f.role,
          user: await findOrCreatePhoneUser(prisma, f),
        })),
      )),
    ];

    for (const { role, user } of people) {
      await db.membership.upsert({
        where: {
          schoolId_userId_role: { schoolId: school.id, userId: user.id, role },
        },
        update: {},
        create: { schoolId: school.id, userId: user.id, role },
      });
    }

    console.log(`Seeded school "${school.name}" (slug: ${school.slug}).`);
    console.log(`Staff and platform admin password: ${DEV_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();
