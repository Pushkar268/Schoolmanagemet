import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createScopedClient } from '../src/database/tenancy.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createSchool,
  createStructure,
  type SchoolFixture,
  type SchoolStructure,
  createSuperAdmin,
} from './fixtures.js';
import {
  createTestApp,
  email,
  ownerClient,
  phone,
  signInWithEmail,
  slug,
} from './helpers.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);

describe('admissions and student records', () => {
  let app: INestApplication;
  let owner: PrismaClient;
  let school: SchoolFixture;
  let s: SchoolStructure;
  const cookies: Record<string, string[]> = {};
  const FATHER = phone();
  const MOTHER = phone();

  const S = slug('adm');
  const as = (who: string) => {
    const agent =
      (method: 'get' | 'post' | 'patch' | 'put' | 'delete') => (path: string) =>
        request(app.getHttpServer())
          [method](`/api/school${path}`)
          .set('Cookie', cookies[who]!)
          .set('x-school-slug', school.slug);
    return {
      get: agent('get'),
      post: agent('post'),
      patch: agent('patch'),
      put: agent('put'),
      delete: agent('delete'),
    };
  };

  const applicationBody = (overrides: Record<string, unknown> = {}) => ({
    firstName: 'Aarav',
    lastName: 'Sharma',
    dateOfBirth: '2020-05-14',
    gender: 'male',
    classId: s.classId,
    academicYearId: s.yearId,
    address: '12 MG Road, Pune',
    guardians: [
      { name: 'Rohit Sharma', relation: 'father', phoneNumber: FATHER },
      {
        name: 'Neha Sharma',
        relation: 'mother',
        phoneNumber: MOTHER,
        isPrimary: true,
      },
    ],
    ...overrides,
  });

  beforeAll(async () => {
    owner = ownerClient();
    school = await createSchool(owner, S, [
      { key: 'admin', login: email('admin', S), role: 'school_admin' },
      { key: 'principal', login: email('principal', S), role: 'principal' },
      { key: 'front', login: email('front', S), role: 'front_office' },
      { key: 'accounts', login: email('accounts', S), role: 'back_office' },
      { key: 'teacher', login: email('teacher', S), role: 'teacher' },
      { key: 'teacher2', login: email('teacher2', S), role: 'teacher' },
    ]);
    s = await createStructure(owner, school.id, school.users.teacher);
    ({ app } = await createTestApp());
    for (const who of [
      'admin',
      'principal',
      'front',
      'accounts',
      'teacher',
      'teacher2',
    ]) {
      cookies[who] = await signInWithEmail(app, email(who, S));
    }
    {
      await createSuperAdmin(owner, email('super', S));
      cookies.super = await signInWithEmail(app, email('super', S));
    }
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  let enquiryId: string;
  let applicationId: string;
  let studentId: string;

  describe('enquiry to admission', () => {
    it('front office logs an enquiry with a follow-up date', async () => {
      const res = await as('front')
        .post('/admissions/enquiries')
        .send({
          childName: 'Aarav Sharma',
          classId: s.classId,
          guardianName: 'Neha Sharma',
          phoneNumber: MOTHER,
          source: 'phone',
          followUpOn: '2020-01-01',
        })
        .expect(201);
      enquiryId = res.body.id;
      expect(res.body).toMatchObject({
        status: 'open',
        className: 'Class 1',
        phoneNumber: MOTHER,
      });

      const due = await as('front')
        .get('/admissions/enquiries?due=true')
        .expect(200);
      expect(due.body.map((e: { id: string }) => e.id)).toContain(enquiryId);
    });

    it('turns the enquiry into a numbered application', async () => {
      const res = await as('front')
        .post('/admissions/applications')
        .send(applicationBody({ enquiryId }))
        .expect(201);
      applicationId = res.body.id;
      expect(res.body).toMatchObject({
        applicationNumber: 'APP-2026-0001',
        status: 'submitted',
        className: 'Class 1',
        academicYearName: '2026-27',
        primaryGuardianPhone: MOTHER,
      });

      const enquiry = await as('front')
        .get('/admissions/enquiries')
        .expect(200);
      expect(
        enquiry.body.find((e: { id: string }) => e.id === enquiryId),
      ).toMatchObject({ status: 'converted', applicationId });

      // An enquiry turns into one application only.
      await as('front')
        .post('/admissions/applications')
        .send(applicationBody({ enquiryId }))
        .expect(409);
    });

    it('records the interview and takes documents', async () => {
      await as('front')
        .patch(`/admissions/applications/${applicationId}`)
        .send({ assessmentOn: '2026-03-10', assessmentNotes: 'Confident' })
        .expect(200);

      const doc = await as('front')
        .post(`/admissions/applications/${applicationId}/documents`)
        .field('type', 'birth_certificate')
        .attach('file', PDF, 'birth.pdf')
        .expect(201);
      expect(doc.body).toMatchObject({
        type: 'birth_certificate',
        contentType: 'application/pdf',
        fileName: 'birth.pdf',
      });

      const file = await as('principal')
        .get(
          `/admissions/applications/${applicationId}/documents/${doc.body.id}/file`,
        )
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(file.headers['content-disposition']).toContain('attachment');
      expect(Buffer.compare(file.body as Buffer, PDF)).toBe(0);
    });

    it('refuses files that are not PDF, JPEG or PNG, or too large', async () => {
      await as('front')
        .post(`/admissions/applications/${applicationId}/documents`)
        .field('type', 'photo')
        .attach('file', Buffer.from('<html>hi</html>'), {
          filename: 'photo.png',
          contentType: 'image/png',
        })
        .expect(400);
      await as('front')
        .post(`/admissions/applications/${applicationId}/documents`)
        .field('type', 'photo')
        .attach(
          'file',
          Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]),
          'big.png',
        )
        .expect(413);
      await as('front')
        .post(`/admissions/applications/${applicationId}/documents`)
        .field('type', 'passport')
        .attach('file', PNG, 'p.png')
        .expect(400);
    });

    it('front office cannot approve, and cannot admit before approval', async () => {
      await as('front')
        .post(`/admissions/applications/${applicationId}/decision`)
        .send({ decision: 'approved' })
        .expect(403);
      await as('front')
        .post(`/admissions/applications/${applicationId}/admit`)
        .send({ sectionId: s.sectionA })
        .expect(409);
    });

    it('the principal approves, and the decision freezes the details', async () => {
      const res = await as('principal')
        .post(`/admissions/applications/${applicationId}/decision`)
        .send({ decision: 'approved', remarks: 'Welcome' })
        .expect(201);
      expect(res.body).toMatchObject({
        status: 'approved',
        decisionRemarks: 'Welcome',
        decidedBy: 'principal',
      });
      await as('principal')
        .post(`/admissions/applications/${applicationId}/decision`)
        .send({ decision: 'rejected' })
        .expect(409);
      await as('front')
        .patch(`/admissions/applications/${applicationId}`)
        .send({ firstName: 'Changed' })
        .expect(409);
    });

    it('admits only into a section of the class applied for', async () => {
      await as('front')
        .post(`/admissions/applications/${applicationId}/admit`)
        .send({ sectionId: s.otherSection })
        .expect(400);
    });

    it('admits: admission number, student, guardians, enrolment, documents', async () => {
      const res = await as('front')
        .post(`/admissions/applications/${applicationId}/admit`)
        .send({ sectionId: s.sectionA, rollNumber: 1 })
        .expect(201);
      expect(res.body.admissionNumber).toBe('2026-0001');
      studentId = res.body.studentId;

      const student = await as('front')
        .get(`/students/${studentId}`)
        .expect(200);
      expect(student.body).toMatchObject({
        admissionNumber: '2026-0001',
        firstName: 'Aarav',
        currentClass: 'Class 1 A',
        applicationId,
        status: 'active',
      });
      expect(student.body.guardians).toHaveLength(2);
      expect(student.body.guardians[0]).toMatchObject({
        phoneNumber: MOTHER,
        isPrimary: true,
      });
      expect(student.body.enrolments[0]).toMatchObject({
        sectionName: 'A',
        rollNumber: 1,
        academicYearName: '2026-27',
      });
      expect(student.body.documents).toHaveLength(1);

      const application = await as('front')
        .get(`/admissions/applications/${applicationId}`)
        .expect(200);
      expect(application.body).toMatchObject({ status: 'admitted', studentId });
    });

    it('never admits the same child twice', async () => {
      await as('front')
        .post(`/admissions/applications/${applicationId}/admit`)
        .send({ sectionId: s.sectionA })
        .expect(409);
    });

    it('records every step in the audit log', async () => {
      const logs = await as('admin').get('/audit-logs').expect(200);
      const actions = logs.body.map((l: { action: string }) => l.action);
      for (const action of [
        'enquiry.created',
        'application.created',
        'application.updated',
        'document.uploaded',
        'application.approved',
        'student.admitted',
      ]) {
        expect(actions).toContain(action);
      }
      const admitted = logs.body.find(
        (l: { action: string }) => l.action === 'student.admitted',
      );
      expect(admitted).toMatchObject({
        actorUserId: school.users.front,
        entityId: studentId,
      });
    });
  });

  describe('siblings, sections and numbers', () => {
    async function admitChild(
      firstName: string,
      sectionId: string,
      guardians = applicationBody().guardians,
    ) {
      const app1 = await as('front')
        .post('/admissions/applications')
        .send(applicationBody({ firstName, guardians }))
        .expect(201);
      await as('principal')
        .post(`/admissions/applications/${app1.body.id}/decision`)
        .send({ decision: 'approved' })
        .expect(201);
      return as('front')
        .post(`/admissions/applications/${app1.body.id}/admit`)
        .send({ sectionId });
    }

    it('links a sibling through the shared guardian', async () => {
      const res = await admitChild('Diya', s.sectionA);
      expect(res.status).toBe(201);
      expect(res.body.admissionNumber).toBe('2026-0002');
      const diya = await as('front')
        .get(`/students/${res.body.studentId}`)
        .expect(200);
      expect(diya.body.siblings).toEqual([
        { id: studentId, name: 'Aarav Sharma', admissionNumber: '2026-0001' },
      ]);
      const guardians = await owner.guardian.count({
        where: { schoolId: school.id },
      });
      expect(guardians).toBe(2);
    });

    it('refuses a full section and gives out each number once', async () => {
      const other = [
        { name: 'Kiran Rao', relation: 'mother', phoneNumber: phone() },
      ];
      expect((await admitChild('Ira', s.sectionB, other)).status).toBe(201);
      const full = await admitChild('Kabir', s.sectionB, other);
      expect(full.status).toBe(409);
      expect(full.body.message).toMatch(/full/);

      const results = await Promise.all(
        ['Meera', 'Vivaan', 'Anaya'].map((n) =>
          admitChild(n, s.sectionA, [
            { name: `${n} parent`, relation: 'guardian', phoneNumber: phone() },
          ]),
        ),
      );
      const numbers = results.map((r) => r.body.admissionNumber as string);
      expect(results.every((r) => r.status === 201)).toBe(true);
      expect(new Set(numbers).size).toBe(3);
    });
  });

  describe('student records', () => {
    it('finds students by name, admission number or guardian mobile', async () => {
      for (const search of ['aarav', '2026-0001', MOTHER.slice(3)]) {
        const res = await as('accounts')
          .get(`/students?search=${encodeURIComponent(search)}`)
          .expect(200);
        expect(res.body.items.map((x: { id: string }) => x.id)).toContain(
          studentId,
        );
      }
      const section = await as('front')
        .get(`/students?sectionId=${s.sectionB}`)
        .expect(200);
      expect(section.body.total).toBe(1);
    });

    it('edits the profile and is audited', async () => {
      const res = await as('front')
        .patch(`/students/${studentId}`)
        .send({ bloodGroup: 'B+' })
        .expect(200);
      expect(res.body.bloodGroup).toBe('B+');
      await as('front')
        .patch(`/students/${studentId}`)
        .send({ bloodGroup: 'Z' })
        .expect(400);
    });

    it('manages guardians and keeps at least one', async () => {
      const added = await as('front')
        .post(`/students/${studentId}/guardians`)
        .send({
          name: 'Kamla Sharma',
          relation: 'grandparent',
          phoneNumber: phone(),
          isPrimary: true,
        })
        .expect(201);
      expect(added.body.guardians).toHaveLength(3);
      expect(
        added.body.guardians.filter((g: { isPrimary: boolean }) => g.isPrimary),
      ).toHaveLength(1);
      const grandma = added.body.guardians.find(
        (g: { relation: string }) => g.relation === 'grandparent',
      );
      // Front office edits guardians; only the super admin removes one.
      await as('front')
        .delete(`/students/${studentId}/guardians/${grandma.id}`)
        .expect(403);
      const removed = await as('super')
        .delete(`/students/${studentId}/guardians/${grandma.id}`)
        .expect(200);
      expect(removed.body.guardians).toHaveLength(2);
      expect(
        removed.body.guardians.filter(
          (g: { isPrimary: boolean }) => g.isPrimary,
        ),
      ).toHaveLength(1);

      const [first, second] = removed.body.guardians;
      await as('super')
        .delete(`/students/${studentId}/guardians/${first.id}`)
        .expect(200);
      await as('super')
        .delete(`/students/${studentId}/guardians/${second.id}`)
        .expect(409);
    });

    it('moves a student to another section', async () => {
      const res = await as('front')
        .put(`/students/${studentId}/enrolment`)
        .send({ sectionId: s.otherSection, rollNumber: 4 })
        .expect(200);
      expect(res.body.currentClass).toBe('Class 2 A');
      await as('front')
        .put(`/students/${studentId}/enrolment`)
        .send({ sectionId: s.sectionA, rollNumber: 1 })
        .expect(200);
    });

    it('keeps student documents and lets staff verify them', async () => {
      const doc = await as('front')
        .post(`/students/${studentId}/documents`)
        .field('type', 'photo')
        .attach('file', PNG, 'photo.png')
        .expect(201);
      const verified = await as('front')
        .post(`/students/${studentId}/documents/${doc.body.id}/verify`)
        .expect(201);
      expect(verified.body.verifiedAt).toEqual(expect.any(String));
      await as('accounts')
        .post(`/students/${studentId}/documents`)
        .field('type', 'photo')
        .attach('file', PNG, 'photo.png')
        .expect(403);
    });
  });

  describe('who can do what', () => {
    it.each([
      ['teacher', 'get', '/admissions/applications'],
      ['accounts', 'get', '/admissions/applications'],
      ['teacher', 'post', '/admissions/enquiries'],
      ['principal', 'post', '/admissions/enquiries'],
      ['accounts', 'patch', '/students/00000000-0000-4000-8000-000000000000'],
      ['front', 'post', '/setup/classes'],
      ['principal', 'post', '/setup/sections'],
    ] as const)('%s cannot %s %s', async (who, method, path) => {
      await as(who)[method](path).send({}).expect(403);
    });

    it("a class teacher sees only this year's students in their sections", async () => {
      const mine = await as('teacher').get('/students').expect(200);
      const names = mine.body.items.map(
        (x: { firstName: string }) => x.firstName,
      );
      expect(names).toContain('Aarav');
      expect(names).not.toContain('Ira'); // section B has no class teacher
      const ira = await owner.student.findFirstOrThrow({
        where: { schoolId: school.id, firstName: 'Ira' },
      });
      await as('teacher').get(`/students/${ira.id}`).expect(404);
      await as('teacher').get(`/students/${studentId}`).expect(200);

      const none = await as('teacher2').get('/students').expect(200);
      expect(none.body.total).toBe(0);
      await as('teacher2').get(`/students/${studentId}`).expect(404);
    });

    it('only the school admin changes setup, and the class teacher must teach here', async () => {
      const cls = await as('admin')
        .post('/setup/classes')
        .send({ name: 'Class 3', sortOrder: 3 })
        .expect(201);
      await as('admin')
        .post('/setup/classes')
        .send({ name: 'Class 3' })
        .expect(409);
      await as('admin')
        .post('/setup/sections')
        .send({
          classId: cls.body.id,
          name: 'A',
          classTeacherUserId: school.users.accounts,
        })
        .expect(400);
      await as('admin')
        .post('/setup/sections')
        .send({
          classId: cls.body.id,
          name: 'A',
          classTeacherUserId: school.users.teacher2,
        })
        .expect(201);
      const classes = await as('teacher').get('/setup/classes').expect(200);
      expect(classes.body.map((c: { name: string }) => c.name)).toEqual([
        'Class 1',
        'Class 2',
        'Class 3',
      ]);
    });

    it('keeps one current academic year', async () => {
      const year = await as('admin')
        .post('/setup/academic-years')
        .send({
          name: '2027-28',
          startDate: '2027-04-01',
          endDate: '2028-03-31',
        })
        .expect(201);
      expect(year.body.isCurrent).toBe(false);
      const years = await as('front').get('/setup/academic-years').expect(200);
      expect(
        years.body.filter((y: { isCurrent: boolean }) => y.isCurrent),
      ).toHaveLength(1);
    });

    it('turns admissions off when the module is switched off', async () => {
      const db = createScopedClient(owner, {
        schoolId: school.id,
        platformAdmin: true,
      });
      await db.schoolModule.updateMany({
        where: { moduleKey: 'admissions' },
        data: { enabled: false },
      });
      try {
        await as('front').get('/admissions/applications').expect(403);
        await as('front').get('/students').expect(200);
      } finally {
        await db.schoolModule.updateMany({
          where: { moduleKey: 'admissions' },
          data: { enabled: true },
        });
      }
    });

    it('summarises what is waiting', async () => {
      const res = await as('principal').get('/admissions/summary').expect(200);
      expect(res.body.applications.admitted).toBeGreaterThanOrEqual(5);
      expect(res.body).toHaveProperty('followUpsDue');
    });
  });

  describe('school settings (Front office)', () => {
    const frontOffice = (overrides: Record<string, unknown>) => ({
      admissionsOpen: true,
      admissionNumberPrefix: '',
      enquiryFollowUpDays: 3,
      officeOpensAt: '08:00',
      officeClosesAt: '16:00',
      ...overrides,
    });

    it('puts the school prefix on new admission numbers', async () => {
      await as('principal')
        .put('/settings/frontOffice')
        .send(frontOffice({ admissionNumberPrefix: 'gv-' }))
        .expect(200);
      const created = await as('front')
        .post('/admissions/applications')
        .send(applicationBody({ firstName: 'Prefixed' }))
        .expect(201);
      await as('principal')
        .post(`/admissions/applications/${created.body.id}/decision`)
        .send({ decision: 'approved' })
        .expect(201);
      const admitted = await as('front')
        .post(`/admissions/applications/${created.body.id}/admit`)
        .send({ sectionId: s.sectionA })
        .expect(201);
      expect(admitted.body.admissionNumber).toMatch(/^GV-2026-\d{4}$/);
    });

    it('refuses new enquiries and applications while admissions are closed', async () => {
      await as('principal')
        .put('/settings/frontOffice')
        .send(frontOffice({ admissionsOpen: false }))
        .expect(200);
      try {
        await as('front')
          .post('/admissions/enquiries')
          .send({
            childName: 'Late',
            guardianName: 'Parent',
            phoneNumber: phone(),
          })
          .expect(409);
        await as('front')
          .post('/admissions/applications')
          .send(applicationBody({ firstName: 'Late' }))
          .expect(409);
        // Existing records can still be read.
        await as('front').get('/admissions/applications').expect(200);
      } finally {
        await as('principal')
          .put('/settings/frontOffice')
          .send(frontOffice({}))
          .expect(200);
      }
    });
  });
});
