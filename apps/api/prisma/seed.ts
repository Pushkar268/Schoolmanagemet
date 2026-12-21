/**
 * Development data: one super admin (platform admin) and a demo school with one person in
 * every role. Safe to run more than once. Never run against production.
 *
 *   pnpm db:seed
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { BUILT_MODULES, type SchoolRole } from '@school/types';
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

const supportTeam = [
  // Read only.
  { name: 'Sunita Rao', email: 'support1@school.dev', access: [] },
  // Can also add and edit records and add users (ADR-010).
  {
    name: 'Kabir Mehta',
    email: 'support2@school.dev',
    access: ['edit', 'users'],
  },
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
      name: 'Super Admin',
      email: 'platform@school.dev',
      password: DEV_PASSWORD,
    });
    await prisma.user.update({
      where: { id: platformAdmin.id },
      data: { isPlatformAdmin: true },
    });

    // The operator's support team (ADR-009): read-only in every school.
    for (const person of supportTeam) {
      const user = await findOrCreateEmailUser(prisma, {
        name: person.name,
        email: person.email,
        password: DEV_PASSWORD,
      });
      await prisma.user.update({
        where: { id: user.id },
        data: { isSupportStaff: true, supportAccess: person.access },
      });
    }

    const school = await prisma.school.upsert({
      where: { slug: DEMO_SCHOOL_SLUG },
      update: {},
      create: { slug: DEMO_SCHOOL_SLUG, name: 'Demo Public School' },
    });
    const db = createScopedClient(prisma, {
      schoolId: school.id,
      platformAdmin: true,
    });

    for (const key of BUILT_MODULES) {
      await db.schoolModule.upsert({
        where: {
          schoolId_moduleKey: { schoolId: school.id, moduleKey: key },
        },
        update: {},
        create: { schoolId: school.id, moduleKey: key },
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
    await seedAcademics(db, school.id, people);

    console.log(`Seeded school "${school.name}" (slug: ${school.slug}).`);
    console.log(`Support team: ${supportTeam.map((p) => p.email).join(', ')}`);
    console.log(`Staff, super admin and support password: ${DEV_PASSWORD}`);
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

/**
 * Academics (ADR-007): subjects, a bell schedule, the teacher teaching three
 * subjects in Class 1 A with a full week's timetable, Arjun's own sign-in
 * linked to his record, and a draft Term 1 exam with papers for Class 1.
 */
async function seedAcademics(
  db: ReturnType<typeof createScopedClient>,
  schoolId: string,
  people: { role: SchoolRole; user: { id: string } }[],
) {
  const teacherId = people.find((p) => p.role === 'teacher')!.user.id;
  const studentUserId = people.find((p) => p.role === 'student')!.user.id;
  const year = await db.academicYear.findFirstOrThrow({
    where: { name: '2026-27' },
  });
  const classOne = await db.schoolClass.findFirstOrThrow({
    where: { name: 'Class 1' },
  });
  const sectionA = await db.section.findFirstOrThrow({
    where: { classId: classOne.id, name: 'A' },
  });

  const subjects: Record<string, string> = {};
  const names = ['English', 'Hindi', 'Mathematics', 'EVS', 'Art'];
  for (const [i, name] of names.entries()) {
    const subject = await db.subject.upsert({
      where: { schoolId_name: { schoolId, name } },
      update: {},
      create: {
        schoolId,
        name,
        code: name.slice(0, 3).toUpperCase(),
        sortOrder: i + 1,
      },
    });
    subjects[name] = subject.id;
  }

  if ((await db.period.count()) === 0) {
    const bell: [string, string, string, boolean][] = [
      ['Period 1', '08:00', '08:40', false],
      ['Period 2', '08:40', '09:20', false],
      ['Period 3', '09:20', '10:00', false],
      ['Break', '10:00', '10:20', true],
      ['Period 4', '10:20', '11:00', false],
      ['Period 5', '11:00', '11:40', false],
    ];
    for (const [i, [name, startTime, endTime, isBreak]] of bell.entries()) {
      await db.period.create({
        data: { schoolId, name, startTime, endTime, isBreak, sortOrder: i + 1 },
      });
    }
  }

  for (const name of ['Mathematics', 'English', 'EVS']) {
    await db.teachingAssignment.upsert({
      where: {
        academicYearId_sectionId_subjectId: {
          academicYearId: year.id,
          sectionId: sectionA.id,
          subjectId: subjects[name]!,
        },
      },
      update: {},
      create: {
        schoolId,
        academicYearId: year.id,
        sectionId: sectionA.id,
        subjectId: subjects[name]!,
        teacherUserId: teacherId,
      },
    });
  }

  if ((await db.timetableSlot.count()) === 0) {
    const periods = await db.period.findMany({
      where: { isBreak: false },
      orderBy: { sortOrder: 'asc' },
    });
    const taught = new Set(['Mathematics', 'English', 'EVS']);
    for (let day = 1; day <= 6; day += 1) {
      for (const [i, period] of periods.entries()) {
        const name = names[(day + i) % names.length]!;
        await db.timetableSlot.create({
          data: {
            schoolId,
            academicYearId: year.id,
            sectionId: sectionA.id,
            dayOfWeek: day,
            periodId: period.id,
            subjectId: subjects[name]!,
            teacherUserId: taught.has(name) ? teacherId : null,
          },
        });
      }
    }
  }

  await db.student.updateMany({
    where: { admissionNumber: '2026-0001', userId: null },
    data: { userId: studentUserId },
  });

  if ((await db.exam.count()) === 0) {
    const exam = await db.exam.create({
      data: { schoolId, academicYearId: year.id, name: 'Term 1' },
    });
    for (const name of ['English', 'Hindi', 'Mathematics', 'EVS']) {
      await db.examPaper.create({
        data: {
          schoolId,
          examId: exam.id,
          classId: classOne.id,
          subjectId: subjects[name]!,
          maxMarks: 100,
          passMarks: 33,
        },
      });
    }
  }
  console.log('Seeded subjects, periods, the Class 1 A timetable and Term 1.');
}

await main();
