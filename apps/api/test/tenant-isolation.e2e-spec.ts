import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  createScopedClient,
  setTenantSettings,
} from '../src/database/tenancy.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createSchool,
  createStructure,
  type SchoolFixture,
  type SchoolStructure,
  createSuperAdmin,
} from './fixtures.js';
import {
  appRoleClient,
  createTestApp,
  ownerClient,
  signInWithEmail,
  email,
  slug,
} from './helpers.js';

/**
 * Design goal 1: one school can never see another school's data.
 * These tests attack both layers: the API (layer 1) and PostgreSQL
 * Row-Level Security on its own (layer 2).
 */
describe('tenant isolation', () => {
  let app: INestApplication;
  let owner: PrismaClient;
  let appRole: PrismaClient;
  let a: SchoolFixture;
  let b: SchoolFixture;
  let sa: SchoolStructure;
  let sb: SchoolStructure;
  /** Rows that belong to school B. */
  const bRows: Record<string, string> = {};

  beforeAll(async () => {
    owner = ownerClient();
    appRole = appRoleClient();
    a = await createSchool(owner, slug('iso-a'), [
      {
        key: 'adminA',
        login: email('admin', slug('iso-a')),
        role: 'school_admin',
      },
      {
        key: 'teacherA',
        login: email('teacher', slug('iso-a')),
        role: 'teacher',
      },
    ]);
    b = await createSchool(owner, slug('iso-b'), [
      {
        key: 'adminB',
        login: email('admin', slug('iso-b')),
        role: 'school_admin',
      },
    ]);
    await createSuperAdmin(owner, email('super', 'iso'));
    sa = await createStructure(owner, a.id);
    sb = await createStructure(owner, b.id);
    const dbB = createScopedClient(owner, {
      schoolId: b.id,
      platformAdmin: true,
    });
    const enquiry = await dbB.enquiry.create({
      data: {
        schoolId: b.id,
        childName: 'B child',
        guardianName: 'B parent',
        phoneNumber: '+919000000001',
        createdById: b.users.adminB!,
      },
    });
    const application = await dbB.application.create({
      data: {
        schoolId: b.id,
        applicationNumber: 'APP-B-1',
        firstName: 'B child',
        dateOfBirth: new Date('2020-01-01'),
        gender: 'female',
        classId: sb.classId,
        academicYearId: sb.yearId,
        guardians: [],
        status: 'approved',
        createdById: b.users.adminB!,
      },
    });
    const student = await dbB.student.create({
      data: {
        schoolId: b.id,
        admissionNumber: 'B-1',
        firstName: 'B student',
        dateOfBirth: new Date('2019-01-01'),
        gender: 'male',
        admittedOn: new Date('2026-04-01'),
      },
    });
    const guardian = await dbB.guardian.create({
      data: {
        schoolId: b.id,
        name: 'B guardian',
        relation: 'mother',
        phoneNumber: '+919000000002',
      },
    });
    await dbB.studentGuardian.create({
      data: { schoolId: b.id, studentId: student.id, guardianId: guardian.id },
    });
    await dbB.enrolment.create({
      data: {
        schoolId: b.id,
        studentId: student.id,
        academicYearId: sb.yearId,
        sectionId: sb.sectionA,
      },
    });
    const document = await dbB.document.create({
      data: {
        schoolId: b.id,
        studentId: student.id,
        applicationId: application.id,
        type: 'photo',
        fileName: 'b.png',
        contentType: 'image/png',
        sizeBytes: 1,
        storageKey: `schools/${b.id}/${crypto.randomUUID()}`,
        uploadedById: b.users.adminB!,
      },
    });
    await dbB.schoolCounter.create({
      data: { schoolId: b.id, key: 'admission:x', value: 1 },
    });
    // A year of fees for B's student, touching every fee table.
    const head = await dbB.feeHead.create({
      data: { schoolId: b.id, name: 'Tuition' },
    });
    const structure = await dbB.feeStructure.create({
      data: {
        schoolId: b.id,
        name: 'Class 1 fees',
        academicYearId: sb.yearId,
        classId: sb.classId,
      },
    });
    const instalment = await dbB.feeInstalment.create({
      data: {
        schoolId: b.id,
        structureId: structure.id,
        name: 'Term 1',
        dueDate: new Date('2026-04-10'),
      },
    });
    await dbB.feeStructureItem.create({
      data: {
        schoolId: b.id,
        structureId: structure.id,
        instalmentId: instalment.id,
        feeHeadId: head.id,
        amountPaise: 100000,
      },
    });
    const concession = await dbB.feeConcession.create({
      data: {
        schoolId: b.id,
        studentId: student.id,
        academicYearId: sb.yearId,
        category: 'sibling',
        kind: 'percent',
        value: 10,
        reason: 'Sibling',
        requestedById: b.users.adminB!,
      },
    });
    const invoice = await dbB.invoice.create({
      data: {
        schoolId: b.id,
        invoiceNumber: 'INV-B-1',
        studentId: student.id,
        academicYearId: sb.yearId,
        instalmentId: instalment.id,
        dueDate: new Date('2026-04-10'),
        totalPaise: 100000,
        paidPaise: 50000,
        status: 'partially_paid',
      },
    });
    await dbB.invoiceLine.create({
      data: {
        schoolId: b.id,
        invoiceId: invoice.id,
        feeHeadId: head.id,
        description: 'Tuition',
        amountPaise: 100000,
      },
    });
    const payment = await dbB.payment.create({
      data: {
        schoolId: b.id,
        receiptNumber: 'RCT-B-1',
        studentId: student.id,
        amountPaise: 50000,
        method: 'cash',
        receivedOn: new Date('2026-04-05'),
        collectedById: b.users.adminB!,
      },
    });
    await dbB.paymentAllocation.create({
      data: {
        schoolId: b.id,
        paymentId: payment.id,
        invoiceId: invoice.id,
        amountPaise: 50000,
      },
    });
    await dbB.paymentReversal.create({
      data: {
        schoolId: b.id,
        paymentId: payment.id,
        kind: 'refund',
        amountPaise: 1,
        reason: 'Test',
        createdById: b.users.adminB!,
      },
    });
    await dbB.payment.update({
      where: { id: payment.id },
      data: { reversedPaise: 1 },
    });
    await dbB.paymentAllocation.updateMany({
      where: { paymentId: payment.id },
      data: { reversedPaise: 1 },
    });
    await dbB.invoice.update({
      where: { id: invoice.id },
      data: { paidPaise: 49999 },
    });
    const order = await dbB.paymentOrder.create({
      data: {
        schoolId: b.id,
        studentId: student.id,
        provider: 'test',
        gatewayOrderId: `test_order_${crypto.randomUUID()}`,
        amountPaise: 50001,
        createdById: b.users.adminB!,
      },
    });
    await dbB.paymentOrderInvoice.create({
      data: {
        schoolId: b.id,
        orderId: order.id,
        invoiceId: invoice.id,
        amountPaise: 50001,
      },
    });
    await dbB.gatewayEvent.create({
      data: {
        schoolId: b.id,
        provider: 'razorpay',
        eventId: `evt_${crypto.randomUUID()}`,
        eventType: 'payment.failed',
      },
    });
    await dbB.paymentGatewaySetting.create({
      data: {
        schoolId: b.id,
        provider: 'test',
        enabled: true,
        updatedById: b.users.adminB!,
      },
    });
    // A term of academics for B's student, touching every academics table.
    const subject = await dbB.subject.create({
      data: { schoolId: b.id, name: 'Mathematics' },
    });
    await dbB.teachingAssignment.create({
      data: {
        schoolId: b.id,
        academicYearId: sb.yearId,
        sectionId: sb.sectionA,
        subjectId: subject.id,
        teacherUserId: b.users.adminB!,
      },
    });
    const period = await dbB.period.create({
      data: {
        schoolId: b.id,
        name: 'Period 1',
        startTime: '08:00',
        endTime: '08:40',
      },
    });
    await dbB.timetableSlot.create({
      data: {
        schoolId: b.id,
        academicYearId: sb.yearId,
        sectionId: sb.sectionA,
        dayOfWeek: 1,
        periodId: period.id,
        subjectId: subject.id,
      },
    });
    const register = await dbB.attendanceRegister.create({
      data: {
        schoolId: b.id,
        academicYearId: sb.yearId,
        sectionId: sb.sectionA,
        date: new Date('2026-04-06'),
        takenById: b.users.adminB!,
        updatedById: b.users.adminB!,
      },
    });
    await dbB.attendanceEntry.create({
      data: {
        schoolId: b.id,
        registerId: register.id,
        studentId: student.id,
        status: 'present',
      },
    });
    const exam = await dbB.exam.create({
      data: { schoolId: b.id, academicYearId: sb.yearId, name: 'Term 1' },
    });
    const paper = await dbB.examPaper.create({
      data: {
        schoolId: b.id,
        examId: exam.id,
        classId: sb.classId,
        subjectId: subject.id,
        maxMarks: 100,
        passMarks: 33,
      },
    });
    await dbB.mark.create({
      data: {
        schoolId: b.id,
        paperId: paper.id,
        studentId: student.id,
        marks: 77,
        enteredById: b.users.adminB!,
      },
    });
    Object.assign(bRows, {
      subject: subject.id,
      period: period.id,
      exam: exam.id,
      paper: paper.id,
    });
    Object.assign(bRows, {
      feeStructure: structure.id,
      concession: concession.id,
      invoice: invoice.id,
      payment: payment.id,
      order: order.id,
    });
    Object.assign(bRows, {
      enquiry: enquiry.id,
      application: application.id,
      student: student.id,
      guardian: guardian.id,
      document: document.id,
    });
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
    await appRole.$disconnect();
  });

  describe('API layer', () => {
    // Every school route must refuse a person from another school.
    const ID = '00000000-0000-4000-8000-000000000000';
    const schoolRoutes = [
      ['get', '/api/school/context'],
      ['get', '/api/school/members'],
      ['get', '/api/school/audit-logs'],
      ['post', '/api/school/members'],
      // School settings (ADR-008)
      ['get', '/api/school/settings'],
      ['put', `/api/school/settings/${ID}`],
      ['put', '/api/school/modules'],
      // School setup
      ['get', '/api/school/setup/academic-years'],
      ['post', '/api/school/setup/academic-years'],
      ['post', `/api/school/setup/academic-years/${ID}/make-current`],
      ['get', '/api/school/setup/classes'],
      ['post', '/api/school/setup/classes'],
      ['post', '/api/school/setup/sections'],
      ['patch', `/api/school/setup/sections/${ID}`],
      // Admissions
      ['get', '/api/school/admissions/summary'],
      ['get', '/api/school/admissions/enquiries'],
      ['post', '/api/school/admissions/enquiries'],
      ['patch', `/api/school/admissions/enquiries/${ID}`],
      ['get', '/api/school/admissions/applications'],
      ['post', '/api/school/admissions/applications'],
      ['get', `/api/school/admissions/applications/${ID}`],
      ['patch', `/api/school/admissions/applications/${ID}`],
      ['post', `/api/school/admissions/applications/${ID}/decision`],
      ['post', `/api/school/admissions/applications/${ID}/withdraw`],
      ['post', `/api/school/admissions/applications/${ID}/admit`],
      ['post', `/api/school/admissions/applications/${ID}/documents`],
      ['get', `/api/school/admissions/applications/${ID}/documents/${ID}/file`],
      [
        'post',
        `/api/school/admissions/applications/${ID}/documents/${ID}/verify`,
      ],
      ['delete', `/api/school/admissions/applications/${ID}/documents/${ID}`],
      // Students
      ['get', '/api/school/students'],
      ['get', `/api/school/students/${ID}`],
      ['patch', `/api/school/students/${ID}`],
      ['post', `/api/school/students/${ID}/guardians`],
      ['patch', `/api/school/students/${ID}/guardians/${ID}`],
      ['delete', `/api/school/students/${ID}/guardians/${ID}`],
      ['put', `/api/school/students/${ID}/enrolment`],
      ['post', `/api/school/students/${ID}/documents`],
      ['get', `/api/school/students/${ID}/documents/${ID}/file`],
      ['post', `/api/school/students/${ID}/documents/${ID}/verify`],
      // Fees
      ['get', '/api/school/fees/setup/heads'],
      ['post', '/api/school/fees/setup/heads'],
      ['patch', `/api/school/fees/setup/heads/${ID}`],
      ['get', '/api/school/fees/setup/structures'],
      ['post', '/api/school/fees/setup/structures'],
      ['get', `/api/school/fees/setup/structures/${ID}`],
      ['patch', `/api/school/fees/setup/structures/${ID}`],
      ['post', `/api/school/fees/setup/structures/${ID}/instalments`],
      ['delete', `/api/school/fees/setup/instalments/${ID}`],
      ['post', `/api/school/fees/setup/structures/${ID}/items`],
      ['patch', `/api/school/fees/setup/items/${ID}`],
      ['delete', `/api/school/fees/setup/items/${ID}`],
      ['post', `/api/school/fees/setup/structures/${ID}/generate-invoices`],
      ['get', '/api/school/fees/summary'],
      ['get', '/api/school/fees/invoices'],
      ['get', `/api/school/fees/invoices/${ID}`],
      ['post', `/api/school/fees/invoices/${ID}/cancel`],
      ['post', '/api/school/fees/late-fines'],
      ['get', `/api/school/fees/students/${ID}/ledger`],
      ['get', '/api/school/fees/concessions'],
      ['post', '/api/school/fees/concessions'],
      ['post', `/api/school/fees/concessions/${ID}/decision`],
      ['post', '/api/school/fees/payments'],
      ['get', `/api/school/fees/payments/${ID}`],
      ['post', `/api/school/fees/payments/${ID}/reversals`],
      ['get', '/api/school/fees/reports/dues'],
      ['get', '/api/school/fees/reports/collections'],
      ['get', '/api/school/fees/settings/gateway'],
      ['put', '/api/school/fees/settings/gateway'],
      ['get', '/api/school/my-fees'],
      ['post', '/api/school/my-fees/orders'],
      ['post', `/api/school/my-fees/orders/${ID}/confirm`],
      ['post', `/api/school/my-fees/orders/${ID}/test-complete`],
      // Academics
      ['post', `/api/school/students/${ID}/sign-in`],
      ['get', '/api/school/academics/subjects'],
      ['post', '/api/school/academics/subjects'],
      ['patch', `/api/school/academics/subjects/${ID}`],
      ['get', '/api/school/academics/periods'],
      ['post', '/api/school/academics/periods'],
      ['patch', `/api/school/academics/periods/${ID}`],
      ['delete', `/api/school/academics/periods/${ID}`],
      ['get', '/api/school/academics/assignments'],
      ['put', '/api/school/academics/assignments'],
      ['get', '/api/school/academics/my-classes'],
      ['get', `/api/school/attendance/sections/${ID}`],
      ['put', `/api/school/attendance/sections/${ID}`],
      ['get', '/api/school/attendance/overview'],
      ['get', `/api/school/timetable/sections/${ID}`],
      ['get', '/api/school/timetable/mine'],
      ['get', `/api/school/timetable/teachers/${ID}`],
      ['put', `/api/school/timetable/sections/${ID}/slots`],
      ['get', '/api/school/exams'],
      ['post', '/api/school/exams'],
      ['get', `/api/school/exams/${ID}`],
      ['patch', `/api/school/exams/${ID}`],
      ['post', `/api/school/exams/${ID}/papers`],
      ['patch', `/api/school/exams/papers/${ID}`],
      ['delete', `/api/school/exams/papers/${ID}`],
      ['get', `/api/school/exams/papers/${ID}/sections/${ID}/marks`],
      ['put', `/api/school/exams/papers/${ID}/sections/${ID}/marks`],
      ['post', `/api/school/exams/${ID}/publish`],
      ['post', `/api/school/exams/${ID}/unpublish`],
      ['get', `/api/school/exams/${ID}/results/${ID}`],
      ['get', `/api/school/exams/report-cards/${ID}`],
      ['get', '/api/school/my/students'],
      ['get', `/api/school/my/students/${ID}/attendance`],
      ['get', `/api/school/my/students/${ID}/timetable`],
      ['get', `/api/school/my/students/${ID}/report-card`],
    ] as const;

    it.each(schoolRoutes)(
      '%s %s refuses an admin of another school',
      async (method, path) => {
        const cookie = await signInWithEmail(
          app,
          email('admin', slug('iso-a')),
        );
        await request(app.getHttpServer())
          [method](path)
          .set('Cookie', cookie)
          .set('x-school-slug', b.slug)
          .send({ name: 'Someone', email: email('x', 'iso'), role: 'teacher' })
          .expect(403);
      },
    );

    it('every school route is in the table above', () => {
      // A new route without a cross-school test fails here.
      const routes = (
        app.getHttpAdapter().getInstance() as {
          router: { stack: { route?: { path: string; methods: object } }[] };
        }
      ).router.stack
        .filter((l) => l.route?.path.startsWith('/api/school'))
        .flatMap((l) =>
          Object.keys(l.route!.methods).map(
            (m) => `${m} ${l.route!.path.replace(/:[a-zA-Z]+/g, ID)}`,
          ),
        );
      const tested = new Set(schoolRoutes.map(([m, p]) => `${m} ${p}`));
      expect(routes.length).toBeGreaterThan(60);
      expect(routes.filter((r) => !tested.has(r))).toEqual([]);
    });

    it("never hands one school's records to another school's staff", async () => {
      const cookie = await signInWithEmail(app, email('admin', slug('iso-a')));
      const get = (path: string) =>
        request(app.getHttpServer())
          .get(path)
          .set('Cookie', cookie)
          .set('x-school-slug', a.slug);
      await get(
        `/api/school/admissions/applications/${bRows.application}`,
      ).expect(404);
      await get(`/api/school/students/${bRows.student}`).expect(404);
      await get(
        `/api/school/students/${bRows.student}/documents/${bRows.document}/file`,
      ).expect(404);
      await get(
        `/api/school/admissions/applications/${bRows.application}/documents/${bRows.document}/file`,
      ).expect(404);
      const students = await get('/api/school/students').expect(200);
      expect(students.body.total).toBe(0);
      const enquiries = await get('/api/school/admissions/enquiries').expect(
        200,
      );
      expect(enquiries.body).toEqual([]);

      const post = (path: string, body: object) =>
        request(app.getHttpServer())
          .post(path)
          .set('Cookie', cookie)
          .set('x-school-slug', a.slug)
          .send(body);
      // B's class and year cannot be used in A's application.
      await post('/api/school/admissions/applications', {
        firstName: 'X',
        dateOfBirth: '2020-01-01',
        gender: 'male',
        classId: sb.classId,
        academicYearId: sb.yearId,
        guardians: [
          { name: 'P', relation: 'father', phoneNumber: '+919000000003' },
        ],
      }).expect(400);
      // B's enquiry cannot be converted from A.
      await post('/api/school/admissions/applications', {
        enquiryId: bRows.enquiry,
        firstName: 'X',
        dateOfBirth: '2020-01-01',
        gender: 'male',
        classId: sa.classId,
        academicYearId: sa.yearId,
        guardians: [
          { name: 'P', relation: 'father', phoneNumber: '+919000000003' },
        ],
      }).expect(409);
      // B's application cannot be admitted or decided from A.
      await post(
        `/api/school/admissions/applications/${bRows.application}/admit`,
        { sectionId: sa.sectionA },
      ).expect(404);
      await post(
        `/api/school/admissions/applications/${bRows.application}/decision`,
        { decision: 'rejected' },
      ).expect(404);
      // B's section cannot hold A's students.
      await post('/api/school/setup/sections', {
        classId: sb.classId,
        name: 'Z',
      }).expect(400);
      const untouched = await owner.application.findUniqueOrThrow({
        where: { id: bRows.application },
      });
      expect(untouched.status).toBe('approved');
    });

    it("never lets one school's staff read or move another school's money", async () => {
      const cookie = await signInWithEmail(app, email('admin', slug('iso-a')));
      const call = (method: 'get' | 'post', path: string, body?: object) =>
        request(app.getHttpServer())
          [method](path)
          .set('Cookie', cookie)
          .set('x-school-slug', a.slug)
          .send(body);
      await call('get', `/api/school/fees/invoices/${bRows.invoice}`).expect(
        404,
      );
      await call('get', `/api/school/fees/payments/${bRows.payment}`).expect(
        404,
      );
      await call(
        'get',
        `/api/school/fees/students/${bRows.student}/ledger`,
      ).expect(404);
      await call(
        'get',
        `/api/school/fees/setup/structures/${bRows.feeStructure}`,
      ).expect(404);
      const invoices = await call('get', '/api/school/fees/invoices').expect(
        200,
      );
      expect(invoices.body.total).toBe(0);
      const dues = await call('get', '/api/school/fees/reports/dues').expect(
        200,
      );
      expect(dues.body.students).toEqual([]);
      const summary = await call('get', '/api/school/fees/summary').expect(200);
      expect(summary.body.outstandingPaise).toBe(0);

      await call('post', '/api/school/fees/payments', {
        studentId: bRows.student,
        amountPaise: 100,
        method: 'cash',
      }).expect(400);
      await call(
        'post',
        `/api/school/fees/payments/${bRows.payment}/reversals`,
        {
          kind: 'refund',
          amountPaise: 100,
          reason: 'Cross-school',
        },
      ).expect(404);
      await call('post', `/api/school/fees/invoices/${bRows.invoice}/cancel`, {
        reason: 'Cross-school',
      }).expect(404);
      await call(
        'post',
        `/api/school/fees/concessions/${bRows.concession}/decision`,
        {
          decision: 'approved',
        },
      ).expect(404);
      await call('post', '/api/school/fees/concessions', {
        studentId: bRows.student,
        academicYearId: sb.yearId,
        category: 'merit',
        kind: 'percent',
        value: 50,
        reason: 'Cross-school',
      }).expect(400);
      await call(
        'post',
        `/api/school/fees/setup/structures/${bRows.feeStructure}/generate-invoices`,
      ).expect(404);

      const untouched = await owner.invoice.findUniqueOrThrow({
        where: { id: bRows.invoice },
      });
      expect(untouched).toMatchObject({
        paidPaise: 49999,
        status: 'partially_paid',
      });
      const concession = await owner.feeConcession.findUniqueOrThrow({
        where: { id: bRows.concession },
      });
      expect(concession.status).toBe('requested');
    });

    it("never shows or changes another school's academic records", async () => {
      const cookie = await signInWithEmail(app, email('admin', slug('iso-a')));
      const call = (
        method: 'get' | 'post' | 'put' | 'patch' | 'delete',
        path: string,
        body?: object,
      ) =>
        request(app.getHttpServer())
          [method](path)
          .set('Cookie', cookie)
          .set('x-school-slug', a.slug)
          .send(body);
      await call('get', `/api/school/exams/${bRows.exam}`).expect(404);
      await call(
        'get',
        `/api/school/exams/papers/${bRows.paper}/sections/${sb.sectionA}/marks`,
      ).expect(404);
      await call(
        'put',
        `/api/school/exams/papers/${bRows.paper}/sections/${sb.sectionA}/marks`,
        { entries: [{ studentId: bRows.student, marks: 1, absent: false }] },
      ).expect(404);
      await call('post', `/api/school/exams/${bRows.exam}/publish`).expect(404);
      await call(
        'get',
        `/api/school/exams/report-cards/${bRows.student}`,
      ).expect(404);
      await call(
        'get',
        `/api/school/attendance/sections/${sb.sectionA}`,
      ).expect(404);
      await call('put', `/api/school/attendance/sections/${sb.sectionA}`, {
        date: '2026-04-06',
        entries: [{ studentId: bRows.student, status: 'absent' }],
      }).expect(404);
      await call('get', `/api/school/timetable/sections/${sb.sectionA}`).expect(
        404,
      );
      await call('patch', `/api/school/academics/subjects/${bRows.subject}`, {
        name: 'Hacked',
      }).expect(404);
      // Only a super admin deletes, and even they only reach the school
      // they opened (no RLS bypass): another school's period is not found.
      await call(
        'delete',
        `/api/school/academics/periods/${bRows.period}`,
      ).expect(403);
      const superCookie = await signInWithEmail(app, email('super', 'iso'));
      await request(app.getHttpServer())
        .delete(`/api/school/academics/periods/${bRows.period}`)
        .set('Cookie', superCookie)
        .set('x-school-slug', a.slug)
        .expect(404);
      expect(
        await owner.period.findUnique({ where: { id: bRows.period } }),
      ).not.toBeNull();
      await call('put', '/api/school/academics/assignments', {
        academicYearId: sa.yearId,
        sectionId: sa.sectionA,
        subjectId: bRows.subject,
        teacherUserId: a.users.teacherA,
      }).expect(400);
      await call('post', `/api/school/students/${bRows.student}/sign-in`, {
        phoneNumber: '+919000000077',
      }).expect(404);
      for (const path of [
        '/api/school/academics/subjects',
        '/api/school/academics/periods',
        '/api/school/academics/assignments',
        '/api/school/exams',
      ]) {
        const res = await call('get', path).expect(200);
        expect(res.body).toEqual([]);
      }
      const overview = await call(
        'get',
        '/api/school/attendance/overview',
      ).expect(200);
      expect(overview.body.totals.taken).toBe(0);

      const mark = await owner.mark.findFirstOrThrow({
        where: { paperId: bRows.paper },
      });
      expect(Number(mark.marks)).toBe(77);
      const subject = await owner.subject.findUniqueOrThrow({
        where: { id: bRows.subject },
      });
      expect(subject.name).toBe('Mathematics');
    });

    it('resolves the school from the subdomain as well', async () => {
      const cookie = await signInWithEmail(app, email('admin', slug('iso-a')));
      await request(app.getHttpServer())
        .get('/api/school/context')
        .set('Cookie', cookie)
        .set('Host', `${b.slug}.example.test`)
        .expect(403);
      const ok = await request(app.getHttpServer())
        .get('/api/school/context')
        .set('Cookie', cookie)
        .set('Host', `${a.slug}.example.test`)
        .expect(200);
      expect(ok.body.school.slug).toBe(a.slug);
    });

    it('gives the same answer for an unknown school', async () => {
      const cookie = await signInWithEmail(app, email('admin', slug('iso-a')));
      await request(app.getHttpServer())
        .get('/api/school/context')
        .set('Cookie', cookie)
        .set('x-school-slug', 'no-such-school')
        .expect(403);
    });

    it('only lists members of the requested school', async () => {
      const cookie = await signInWithEmail(app, email('admin', slug('iso-a')));
      const res = await request(app.getHttpServer())
        .get('/api/school/members')
        .set('Cookie', cookie)
        .set('x-school-slug', a.slug)
        .expect(200);
      const ids = res.body.map((m: { userId: string }) => m.userId);
      expect(ids).toContain(a.users.teacherA);
      expect(ids).not.toContain(b.users.adminB);
    });

    it('/me lists only the schools the person belongs to', async () => {
      const cookie = await signInWithEmail(
        app,
        email('teacher', slug('iso-a')),
      );
      const res = await request(app.getHttpServer())
        .get('/api/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(res.body.memberships).toHaveLength(1);
      expect(res.body.memberships[0].school.slug).toBe(a.slug);
    });
  });

  describe('database layer (Row-Level Security)', () => {
    it('returns nothing when no school is set', async () => {
      const rows = await appRole.membership.findMany();
      expect(rows).toHaveLength(0);
    });

    it('returns only the set school, even with no filter in the query', async () => {
      const rows = await appRole.$transaction(async (tx) => {
        await setTenantSettings(tx, { schoolId: a.id });
        // Raw SQL with no WHERE clause: only RLS stands in the way.
        return tx.$queryRaw<{ school_id: string }[]>`
          SELECT school_id::text FROM memberships`;
      });
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.every((r) => r.school_id === a.id)).toBe(true);
    });

    it('refuses to write a row into another school', async () => {
      await expect(
        appRole.$transaction(async (tx) => {
          await setTenantSettings(tx, { schoolId: a.id });
          await tx.$executeRaw`
            INSERT INTO memberships (id, school_id, user_id, role)
            VALUES (gen_random_uuid(), ${b.id}::uuid, ${a.users.teacherA}, 'teacher')`;
        }),
      ).rejects.toThrow(/row-level security/);
    });

    it('the scoped client refuses a create for another school', async () => {
      const db = createScopedClient(appRole, { schoolId: a.id });
      await expect(
        db.membership.create({
          data: { schoolId: b.id, userId: a.users.teacherA, role: 'teacher' },
        }),
      ).rejects.toThrow(/different school/);
    });

    const NEW_TABLES = [
      'academic_years',
      'classes',
      'sections',
      'enquiries',
      'applications',
      'students',
      'guardians',
      'student_guardians',
      'enrolments',
      'documents',
      'school_counters',
      'fee_heads',
      'fee_structures',
      'fee_instalments',
      'fee_structure_items',
      'fee_concessions',
      'invoices',
      'invoice_lines',
      'payments',
      'payment_allocations',
      'payment_reversals',
      'payment_orders',
      'payment_order_invoices',
      'gateway_events',
      'payment_gateway_settings',
      'subjects',
      'teaching_assignments',
      'periods',
      'timetable_slots',
      'attendance_registers',
      'attendance_entries',
      'exams',
      'exam_papers',
      'marks',
      'school_settings',
    ];

    it.each(NEW_TABLES)('%s has forced row-level security', async (table) => {
      const [row] = await owner.$queryRaw<
        { rls: boolean; forced: boolean; policies: bigint }[]
      >`SELECT c.relrowsecurity AS rls, c.relforcerowsecurity AS forced,
          (SELECT count(*) FROM pg_policies p WHERE p.tablename = c.relname) AS policies
        FROM pg_class c WHERE c.relname = ${table}`;
      expect(row).toMatchObject({ rls: true, forced: true });
      expect(Number(row!.policies)).toBeGreaterThan(0);
    });

    it.each(NEW_TABLES)(
      '%s only shows the school that is set, even to raw SQL',
      async (table) => {
        const rows = await appRole.$transaction(async (tx) => {
          await setTenantSettings(tx, { schoolId: a.id });
          return tx.$queryRawUnsafe<{ school_id: string }[]>(
            `SELECT school_id::text FROM "${table}"`,
          );
        });
        expect(rows.every((r) => r.school_id === a.id)).toBe(true);
        const none = await appRole.$queryRawUnsafe<unknown[]>(
          `SELECT 1 FROM "${table}"`,
        );
        expect(none).toHaveLength(0);
      },
    );

    it('refuses to write admissions rows into another school', async () => {
      await expect(
        appRole.$transaction(async (tx) => {
          await setTenantSettings(tx, { schoolId: a.id });
          await tx.$executeRaw`
            INSERT INTO enquiries (id, school_id, child_name, guardian_name,
              phone_number, created_by_id, updated_at)
            VALUES (gen_random_uuid(), ${b.id}::uuid, 'x', 'y', '+919000000009',
              'u', now())`;
        }),
      ).rejects.toThrow(/row-level security/);
    });

    it("refuses to link a row to another school's row, even as owner", async () => {
      // Composite foreign keys (school_id, id): the database itself checks.
      await expect(
        owner.$executeRaw`
          INSERT INTO sections (id, school_id, class_id, name)
          VALUES (gen_random_uuid(), ${a.id}::uuid, ${sb.classId}::uuid, 'Z')`,
      ).rejects.toThrow(/foreign key/);
      await expect(
        owner.$executeRaw`
          INSERT INTO enrolments (id, school_id, student_id, academic_year_id, section_id)
          VALUES (gen_random_uuid(), ${a.id}::uuid, ${bRows.student}::uuid,
            ${sa.yearId}::uuid, ${sa.sectionA}::uuid)`,
      ).rejects.toThrow(/foreign key/);
    });

    it('cannot change or delete audit history', async () => {
      await expect(
        appRole.$transaction(async (tx) => {
          await setTenantSettings(tx, { schoolId: a.id });
          await tx.$executeRaw`DELETE FROM audit_logs`;
        }),
      ).rejects.toThrow(/permission denied/);
    });
  });
});
