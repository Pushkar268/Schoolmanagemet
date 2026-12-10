/**
 * Development data: one platform admin and a demo school with one person in
 * every role. Safe to run more than once. Never run against production.
 *
 *   pnpm db:seed
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { BUILT_PHASE, MODULES, type SchoolRole } from '@school/types';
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

    for (const m of MODULES.filter((m) => m.phase <= BUILT_PHASE)) {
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

    await seedAdmissionsSetup(db, school.id, people);
    await seedFees(db, school.id, people);

    console.log(`Seeded school "${school.name}" (slug: ${school.slug}).`);
    console.log(`Staff and platform admin password: ${DEV_PASSWORD}`);
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * The current academic year, Classes 1 to 5 with sections A and B, the
 * teacher as class teacher of Class 1 A, and two open enquiries, so the
 * admissions screens have something to work with.
 */
async function seedAdmissionsSetup(
  db: ReturnType<typeof createScopedClient>,
  schoolId: string,
  people: { role: SchoolRole; user: { id: string } }[],
) {
  const teacherId = people.find((p) => p.role === 'teacher')?.user.id ?? null;
  const frontOfficeId =
    people.find((p) => p.role === 'front_office')?.user.id ?? 'seed';

  const year = await db.academicYear.upsert({
    where: { schoolId_name: { schoolId, name: '2026-27' } },
    update: {},
    create: {
      schoolId,
      name: '2026-27',
      startDate: new Date('2026-04-01T00:00:00Z'),
      endDate: new Date('2027-03-31T00:00:00Z'),
      isCurrent: true,
    },
  });

  for (let n = 1; n <= 5; n += 1) {
    const cls = await db.schoolClass.upsert({
      where: { schoolId_name: { schoolId, name: `Class ${n}` } },
      update: {},
      create: { schoolId, name: `Class ${n}`, sortOrder: n },
    });
    for (const name of ['A', 'B']) {
      await db.section.upsert({
        where: {
          schoolId_classId_name: { schoolId, classId: cls.id, name },
        },
        update: {},
        create: {
          schoolId,
          classId: cls.id,
          name,
          capacity: 40,
          classTeacherUserId: n === 1 && name === 'A' ? teacherId : null,
        },
      });
    }
  }

  if ((await db.enquiry.count()) === 0) {
    const classOne = await db.schoolClass.findFirstOrThrow({
      where: { name: 'Class 1' },
    });
    await db.enquiry.createMany({
      data: [
        {
          schoolId,
          childName: 'Ishaan Gupta',
          classId: classOne.id,
          guardianName: 'Pooja Gupta',
          phoneNumber: '+919800000011',
          source: 'walk_in',
          followUpOn: new Date(),
          createdById: frontOfficeId,
        },
        {
          schoolId,
          childName: 'Sara Khan',
          guardianName: 'Imran Khan',
          phoneNumber: '+919800000012',
          source: 'website',
          notes: 'Asked about transport',
          createdById: frontOfficeId,
        },
      ],
    });
  }
  console.log(`Seeded academic year ${year.name}, Classes 1-5 and enquiries.`);
}

/**
 * Fees for Class 1 (ADR-006): heads, a structure with two terms, Arjun Nair
 * in Class 1 A with Priya Nair as his mother, and the test gateway switched
 * on, so "Raise invoices" and online payment can be tried at once.
 */
async function seedFees(
  db: ReturnType<typeof createScopedClient>,
  schoolId: string,
  people: { role: SchoolRole; user: { id: string } }[],
) {
  const adminId = people.find((p) => p.role === 'school_admin')!.user.id;
  const year = await db.academicYear.findFirstOrThrow({
    where: { name: '2026-27' },
  });
  const classOne = await db.schoolClass.findFirstOrThrow({
    where: { name: 'Class 1' },
  });
  const sectionA = await db.section.findFirstOrThrow({
    where: { classId: classOne.id, name: 'A' },
  });

  const heads: Record<string, string> = {};
  for (const name of ['Tuition', 'Transport', 'Exam', 'Admission']) {
    const head = await db.feeHead.upsert({
      where: { schoolId_name: { schoolId, name } },
      update: {},
      create: { schoolId, name },
    });
    heads[name] = head.id;
  }

  if ((await db.feeStructure.count()) === 0) {
    const structure = await db.feeStructure.create({
      data: {
        schoolId,
        name: 'Class 1, 2026-27',
        academicYearId: year.id,
        classId: classOne.id,
        lateFinePaise: 10000,
        lateFineGraceDays: 7,
      },
    });
    const terms = [
      ['Term 1', '2026-04-15'],
      ['Term 2', '2026-10-15'],
      ['Term 3', '2027-01-15'],
    ] as const;
    for (const [name, due] of terms) {
      const instalment = await db.feeInstalment.create({
        data: {
          schoolId,
          structureId: structure.id,
          name,
          dueDate: new Date(`${due}T00:00:00Z`),
        },
      });
      const items: [string, number, boolean][] = [
        ['Tuition', 1500000, false],
        ['Transport', 450000, false],
      ];
      if (name === 'Term 1') items.push(['Admission', 2500000, true]);
      if (name !== 'Term 1') items.push(['Exam', 100000, false]);
      for (const [head, amountPaise, newAdmissionsOnly] of items) {
        await db.feeStructureItem.create({
          data: {
            schoolId,
            structureId: structure.id,
            instalmentId: instalment.id,
            feeHeadId: heads[head]!,
            amountPaise,
            newAdmissionsOnly,
          },
        });
      }
    }
  }

  if (
    (await db.student.count({ where: { admissionNumber: '2026-0001' } })) === 0
  ) {
    const student = await db.student.create({
      data: {
        schoolId,
        admissionNumber: '2026-0001',
        firstName: 'Arjun',
        lastName: 'Nair',
        dateOfBirth: new Date('2019-08-21T00:00:00Z'),
        gender: 'male',
        admittedOn: new Date('2026-04-01T00:00:00Z'),
      },
    });
    const guardian = await db.guardian.upsert({
      where: {
        schoolId_phoneNumber: { schoolId, phoneNumber: '+919800000001' },
      },
      update: {},
      create: {
        schoolId,
        name: 'Priya Nair',
        relation: 'mother',
        phoneNumber: '+919800000001',
      },
    });
    await db.studentGuardian.create({
      data: {
        schoolId,
        studentId: student.id,
        guardianId: guardian.id,
        isPrimary: true,
      },
    });
    await db.enrolment.create({
      data: {
        schoolId,
        studentId: student.id,
        academicYearId: year.id,
        sectionId: sectionA.id,
        rollNumber: 1,
      },
    });
    await db.schoolCounter.upsert({
      where: { schoolId_key: { schoolId, key: `admission:${year.id}` } },
      update: {},
      create: { schoolId, key: `admission:${year.id}`, value: 1 },
    });
  }

  await db.paymentGatewaySetting.upsert({
    where: { schoolId },
    update: {},
    create: { schoolId, provider: 'test', enabled: true, updatedById: adminId },
  });
  console.log(
    'Seeded fee heads, the Class 1 fee structure and the test gateway.',
  );
}

await main();
