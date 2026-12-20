import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createScopedClient } from '../src/database/tenancy.js';
import { RAZORPAY_HTTP } from '../src/fees/fees.module.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import type { DevOtpSender } from '../src/auth/otp-sender.js';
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
  email,
  ownerClient,
  phone,
  signInWithEmail,
  signInWithPhone,
  slug,
} from './helpers.js';
import { setTenantSettings } from '../src/database/tenancy.js';

const KEY_ID = 'rzp_test_FeesE2E12345';
const KEY_SECRET = 'rzp-key-secret-for-tests';
const WEBHOOK_SECRET = 'rzp-webhook-secret-for-tests';
const sign = (secret: string, data: string | Buffer) =>
  createHmac('sha256', secret).update(data).digest('hex');

/** A stand-in for api.razorpay.com: orders and their captured payments. */
class FakeRazorpay {
  orders = new Map<
    string,
    {
      amount: number;
      payments: {
        id: string;
        amount: number;
        status: string;
        method: string;
      }[];
    }
  >();
  private n = 0;
  readonly fetch = (async (url: string, init?: RequestInit) => {
    const auth = (init?.headers as Record<string, string> | undefined)
      ?.authorization;
    if (
      auth !==
      `Basic ${Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64')}`
    ) {
      return new Response('{}', { status: 401 });
    }
    const path = new URL(url).pathname;
    if (init?.method === 'POST' && path.endsWith('/orders')) {
      const body = JSON.parse(init.body as string) as { amount: number };
      this.n += 1;
      const id = `order_E2E${this.n}${Date.now()}`;
      this.orders.set(id, { amount: body.amount, payments: [] });
      return Response.json({ id, amount: body.amount, status: 'created' });
    }
    const m = /\/orders\/([^/]+)\/payments$/.exec(path);
    if (m)
      return Response.json({ items: this.orders.get(m[1]!)?.payments ?? [] });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  capture(orderId: string): string {
    const order = this.orders.get(orderId)!;
    const id = `pay_E2E${Math.random().toString(36).slice(2, 10)}`;
    order.payments.push({
      id,
      amount: order.amount,
      status: 'captured',
      method: 'upi',
    });
    return id;
  }
}

describe('fees and payments', () => {
  let app: INestApplication;
  let otp: DevOtpSender;
  let owner: PrismaClient;
  let school: SchoolFixture;
  let s: SchoolStructure;
  const razorpay = new FakeRazorpay();
  const cookies: Record<string, string[]> = {};
  const PARENT = phone();
  const S = slug('fees');
  const ids: Record<string, string> = {};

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

  const invoicesOf = (studentId: string) =>
    owner.invoice.findMany({
      where: { studentId },
      orderBy: { dueDate: 'asc' },
    });

  beforeAll(async () => {
    owner = ownerClient();
    school = await createSchool(owner, S, [
      { key: 'admin', login: email('admin', S), role: 'school_admin' },
      { key: 'principal', login: email('principal', S), role: 'principal' },
      { key: 'front', login: email('front', S), role: 'front_office' },
      { key: 'accounts', login: email('accounts', S), role: 'back_office' },
      { key: 'teacher', login: email('teacher', S), role: 'teacher' },
      { key: 'parent', login: PARENT, role: 'parent' },
    ]);
    s = await createStructure(owner, school.id);
    const db = createScopedClient(owner, {
      schoolId: school.id,
      platformAdmin: true,
    });

    // Two children in Class 1 A: Asha is new this year, Kabir joined last year.
    // The parent is Asha's guardian only.
    const guardian = await db.guardian.create({
      data: {
        schoolId: school.id,
        name: 'Meera',
        relation: 'mother',
        phoneNumber: PARENT,
      },
    });
    for (const [key, admittedOn, first] of [
      ['asha', '2026-04-02', 'Asha'],
      ['kabir', '2025-04-01', 'Kabir'],
    ] as const) {
      const st = await db.student.create({
        data: {
          schoolId: school.id,
          admissionNumber: `${key}-${S}`,
          firstName: first,
          dateOfBirth: new Date('2019-01-01'),
          gender: 'female',
          admittedOn: new Date(`${admittedOn}T00:00:00Z`),
        },
      });
      await db.enrolment.create({
        data: {
          schoolId: school.id,
          studentId: st.id,
          academicYearId: s.yearId,
          sectionId: s.sectionA,
        },
      });
      ids[key] = st.id;
    }
    await db.studentGuardian.create({
      data: {
        schoolId: school.id,
        studentId: ids.asha!,
        guardianId: guardian.id,
        isPrimary: true,
      },
    });

    ({ app, otp } = await createTestApp((b) =>
      b.overrideProvider(RAZORPAY_HTTP).useValue(razorpay.fetch),
    ));
    for (const key of ['admin', 'principal', 'front', 'accounts', 'teacher']) {
      cookies[key] = await signInWithEmail(app, email(key, S));
    }
    {
      await createSuperAdmin(owner, email('super', S));
      cookies.super = await signInWithEmail(app, email('super', S));
    }
    cookies.parent = await signInWithPhone(app, otp, PARENT);
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  describe('setting up fees', () => {
    it('lets accounts set up heads, a structure, instalments and amounts', async () => {
      for (const name of ['Tuition', 'Transport', 'Admission']) {
        const res = await as('accounts')
          .post('/fees/setup/heads')
          .send({ name })
          .expect(201);
        ids[name] = res.body.id;
      }
      await as('accounts')
        .post('/fees/setup/heads')
        .send({ name: 'Tuition' })
        .expect(409);

      const structure = await as('accounts')
        .post('/fees/setup/structures')
        .send({
          name: 'Class 1, 2026-27',
          academicYearId: s.yearId,
          classId: s.classId,
          lateFinePaise: 5000,
          lateFineGraceDays: 5,
        })
        .expect(201);
      ids.structure = structure.body.id;
      for (const [name, dueDate] of [
        ['Term 1', '2026-04-10'],
        ['Term 2', '2099-10-10'],
      ] as const) {
        const res = await as('accounts')
          .post(`/fees/setup/structures/${ids.structure}/instalments`)
          .send({ name, dueDate })
          .expect(201);
        ids[name] = res.body.instalments.find(
          (i: { name: string }) => i.name === name,
        ).id;
      }
      const item = (
        instalmentId: string,
        feeHeadId: string,
        amountPaise: number,
        newAdmissionsOnly = false,
      ) =>
        as('accounts')
          .post(`/fees/setup/structures/${ids.structure}/items`)
          .send({ instalmentId, feeHeadId, amountPaise, newAdmissionsOnly })
          .expect(201);
      await item(ids['Term 1']!, ids.Tuition!, 5000000);
      await item(ids['Term 1']!, ids.Transport!, 1000000);
      await item(ids['Term 1']!, ids.Admission!, 2000000, true);
      const last = await item(ids['Term 2']!, ids.Tuition!, 5000000);
      expect(last.body.annualPaise).toBe(11000000);
      expect(last.body.items).toHaveLength(4);
    });

    it('keeps structure changes with accounts and the admin', async () => {
      await as('front')
        .post('/fees/setup/heads')
        .send({ name: 'Exam' })
        .expect(403);
      await as('teacher').get('/fees/setup/heads').expect(403);
      await as('principal')
        .post('/fees/setup/heads')
        .send({ name: 'Exam' })
        .expect(403);
      await as('principal').get('/fees/setup/structures').expect(200);
      // Parents hold fees.read for their own children only.
      await as('parent').get('/fees/setup/structures').expect(403);
      await as('parent').get('/fees/summary').expect(403);
      await as('parent').get('/fees/reports/dues').expect(403);
    });

    it('generates a year of invoices once, with admission fees for new students only', async () => {
      const res = await as('accounts')
        .post(`/fees/setup/structures/${ids.structure}/generate-invoices`)
        .expect(201);
      expect(res.body).toEqual({ created: 4, students: 2 });
      const again = await as('accounts')
        .post(`/fees/setup/structures/${ids.structure}/generate-invoices`)
        .expect(201);
      expect(again.body.created).toBe(0);

      const asha = await invoicesOf(ids.asha!);
      const kabir = await invoicesOf(ids.kabir!);
      expect(asha.map((i) => i.totalPaise)).toEqual([8000000, 5000000]);
      expect(kabir.map((i) => i.totalPaise)).toEqual([6000000, 5000000]);
      expect(asha[0]!.invoiceNumber).toMatch(/^INV\/2026-27\/\d{5}$/);
      ids.ashaT1 = asha[0]!.id;
      ids.ashaT2 = asha[1]!.id;
      ids.kabirT1 = kabir[0]!.id;
      ids.kabirT2 = kabir[1]!.id;
    });

    it('will not delete an instalment that has invoices', async () => {
      await as('accounts')
        .delete(`/fees/setup/instalments/${ids['Term 1']}`)
        .expect(403);
      await as('super')
        .delete(`/fees/setup/instalments/${ids['Term 1']}`)
        .expect(409);
    });
  });

  describe('concessions', () => {
    it('needs someone else to approve, and re-prices open invoices', async () => {
      const req = await as('front')
        .post('/fees/concessions')
        .send({
          studentId: ids.kabir,
          academicYearId: s.yearId,
          feeHeadId: ids.Tuition,
          category: 'staff_ward',
          kind: 'percent',
          value: 50,
          reason: 'Mother teaches here',
        })
        .expect(201);
      expect(req.body.status).toBe('requested');
      await as('front')
        .post(`/fees/concessions/${req.body.id}/decision`)
        .send({ decision: 'approved' })
        .expect(403);
      const ok = await as('accounts')
        .post(`/fees/concessions/${req.body.id}/decision`)
        .send({ decision: 'approved', remarks: 'As per policy' })
        .expect(201);
      expect(ok.body.status).toBe('approved');
      expect(ok.body.repricedInvoices).toBe(2);
      const kabir = await invoicesOf(ids.kabir!);
      expect(kabir.map((i) => i.concessionPaise)).toEqual([2500000, 2500000]);
      await as('principal')
        .post(`/fees/concessions/${req.body.id}/decision`)
        .send({ decision: 'rejected' })
        .expect(409);
    });

    it('refuses a concession approved by the person who asked for it', async () => {
      const req = await as('accounts')
        .post('/fees/concessions')
        .send({
          studentId: ids.kabir,
          academicYearId: s.yearId,
          category: 'sibling',
          kind: 'fixed',
          value: 100000,
          reason: 'Sibling in Class 3',
        })
        .expect(201);
      await as('accounts')
        .post(`/fees/concessions/${req.body.id}/decision`)
        .send({ decision: 'approved' })
        .expect(403);
      await as('principal')
        .post(`/fees/concessions/${req.body.id}/decision`)
        .send({ decision: 'rejected', remarks: 'Sibling has left' })
        .expect(201);
      const list = await as('principal')
        .get('/fees/concessions?status=rejected')
        .expect(200);
      expect(list.body.map((c: { id: string }) => c.id)).toContain(req.body.id);
    });
  });

  describe('collecting at the counter', () => {
    it('records cash against the oldest invoice and numbers the receipt', async () => {
      const res = await as('front')
        .post('/fees/payments')
        .send({ studentId: ids.asha, amountPaise: 5000000, method: 'cash' })
        .expect(201);
      ids.cashPayment = res.body.id;
      expect(res.body.receiptNumber).toMatch(/^RCT\/\d{4}-\d{2}\/\d{6}$/);
      expect(res.body.allocations).toEqual([
        expect.objectContaining({
          invoiceId: ids.ashaT1,
          amountPaise: 5000000,
        }),
      ]);
      expect(res.body.collectedByName).toBe('front');
      const [t1] = await invoicesOf(ids.asha!);
      expect(t1).toMatchObject({
        paidPaise: 5000000,
        status: 'partially_paid',
      });
    });

    it('spills a payment over to the next instalment (advance payment)', async () => {
      const res = await as('front')
        .post('/fees/payments')
        .send({
          studentId: ids.asha,
          amountPaise: 4000000,
          method: 'bank_transfer',
          reference: 'UTR0001',
        })
        .expect(201);
      expect(
        res.body.allocations.map((a: { amountPaise: number }) => a.amountPaise),
      ).toEqual([3000000, 1000000]);
      const [t1, t2] = await invoicesOf(ids.asha!);
      expect(t1!.status).toBe('paid');
      expect(t2).toMatchObject({
        paidPaise: 1000000,
        status: 'partially_paid',
      });
    });

    it('refuses more than is due, bad cheques, and people without fees.collect', async () => {
      await as('front')
        .post('/fees/payments')
        .send({ studentId: ids.asha, amountPaise: 4000001, method: 'cash' })
        .expect(400);
      await as('front')
        .post('/fees/payments')
        .send({
          studentId: ids.asha,
          amountPaise: 100,
          method: 'cheque',
          reference: '123456',
        })
        .expect(400);
      await as('front')
        .post('/fees/payments')
        .send({
          studentId: ids.asha,
          amountPaise: 100,
          method: 'cash',
          receivedOn: '2099-01-01',
        })
        .expect(400);
      await as('principal')
        .post('/fees/payments')
        .send({ studentId: ids.asha, amountPaise: 100, method: 'cash' })
        .expect(403);
      await as('parent')
        .post('/fees/payments')
        .send({ studentId: ids.asha, amountPaise: 100, method: 'cash' })
        .expect(403);
    });

    it('never over-collects when two clerks take the same dues at once', async () => {
      // Kabir owes 35,000 + 25,000. Two counters each try to take the lot.
      const pay = (who: string) =>
        as(who)
          .post('/fees/payments')
          .send({ studentId: ids.kabir, amountPaise: 6000000, method: 'cash' });
      const results = await Promise.all([
        pay('front'),
        pay('accounts'),
        pay('admin'),
      ]);
      const ok = results.filter((r) => r.status === 201);
      expect(ok).toHaveLength(1);
      for (const r of results.filter((r) => r.status !== 201)) {
        expect([400, 409]).toContain(r.status);
      }
      const kabir = await invoicesOf(ids.kabir!);
      expect(kabir.every((i) => i.status === 'paid')).toBe(true);
      const payments = await owner.payment.findMany({
        where: { studentId: ids.kabir },
      });
      expect(payments.reduce((sum, p) => sum + p.amountPaise, 0)).toBe(6000000);
      ids.kabirPayment = ok[0]!.body.id;
    });

    it('lets a chosen invoice be paid first', async () => {
      // Asha: Term 1 paid; Term 2 owes 40,000.
      const res = await as('front')
        .post('/fees/payments')
        .send({
          studentId: ids.asha,
          amountPaise: 100000,
          method: 'cheque',
          reference: '000111',
          bankName: 'SBI',
          instrumentDate: '2026-12-01',
          invoiceIds: [ids.ashaT2],
        })
        .expect(201);
      ids.chequePayment = res.body.id;
      await as('front')
        .post('/fees/payments')
        .send({
          studentId: ids.asha,
          amountPaise: 100,
          method: 'cash',
          invoiceIds: [ids.ashaT1],
        })
        .expect(400);
    });
  });

  describe('refunds and bounced cheques', () => {
    it('keeps refunds with accounts', async () => {
      await as('front')
        .post(`/fees/payments/${ids.cashPayment}/reversals`)
        .send({ kind: 'refund', amountPaise: 100, reason: 'Wrong amount' })
        .expect(403);
    });

    it('reverses a bounced cheque in full and reopens the invoice', async () => {
      const before = await owner.invoice.findUniqueOrThrow({
        where: { id: ids.ashaT2 },
      });
      const res = await as('accounts')
        .post(`/fees/payments/${ids.chequePayment}/reversals`)
        .send({ kind: 'cheque_bounced', reason: 'Insufficient funds' })
        .expect(201);
      expect(res.body.reversedPaise).toBe(100000);
      expect(res.body.reversals[0]).toMatchObject({
        kind: 'cheque_bounced',
        amountPaise: 100000,
      });
      const after = await owner.invoice.findUniqueOrThrow({
        where: { id: ids.ashaT2 },
      });
      expect(after.paidPaise).toBe(before.paidPaise - 100000);
      await as('accounts')
        .post(`/fees/payments/${ids.chequePayment}/reversals`)
        .send({ kind: 'refund', amountPaise: 1, reason: 'Again' })
        .expect(409);
      await as('accounts')
        .post(`/fees/payments/${ids.cashPayment}/reversals`)
        .send({ kind: 'cheque_bounced', reason: 'Cash cannot bounce' })
        .expect(400);
    });

    it('refunds part of a payment from its newest allocation first', async () => {
      // Kabir's payment covered Term 1 (35,000) then Term 2 (25,000).
      const res = await as('accounts')
        .post(`/fees/payments/${ids.kabirPayment}/reversals`)
        .send({
          kind: 'refund',
          amountPaise: 3000000,
          reason: 'Leaving after Term 1',
        })
        .expect(201);
      expect(res.body.reversedPaise).toBe(3000000);
      const [t1, t2] = await invoicesOf(ids.kabir!);
      expect(t2).toMatchObject({ paidPaise: 0, status: 'issued' });
      expect(t1).toMatchObject({
        paidPaise: 3000000,
        status: 'partially_paid',
      });
      await as('accounts')
        .post(`/fees/payments/${ids.kabirPayment}/reversals`)
        .send({ kind: 'refund', amountPaise: 3000001, reason: 'Too much' })
        .expect(400);
    });

    it('never lets the API delete money records', async () => {
      const appRole = appRoleClient();
      await expect(
        appRole.$transaction(async (tx) => {
          await setTenantSettings(tx, { schoolId: school.id });
          await tx.$executeRaw`DELETE FROM payments WHERE id = ${ids.cashPayment}::uuid`;
        }),
      ).rejects.toThrow(/permission denied/);
      await appRole.$disconnect();
    });
  });

  describe('invoices, fines and reports', () => {
    it('cancels only invoices with nothing paid', async () => {
      await as('accounts')
        .post(`/fees/invoices/${ids.ashaT1}/cancel`)
        .send({ reason: 'Duplicate' })
        .expect(409);
      const res = await as('accounts')
        .post(`/fees/invoices/${ids.kabirT2}/cancel`)
        .send({ reason: 'Left after Term 1' })
        .expect(201);
      expect(res.body.status).toBe('cancelled');
      expect(res.body.balancePaise).toBe(0);
    });

    it('adds a late fine once to invoices past their grace days', async () => {
      const res = await as('accounts')
        .post('/fees/late-fines')
        .send({ asOf: '2026-12-10' })
        .expect(201);
      // Only Kabir's Term 1 is open and overdue.
      expect(res.body).toEqual({ fined: 1, finePaise: 5000 });
      const again = await as('accounts')
        .post('/fees/late-fines')
        .send({ asOf: '2026-12-10' })
        .expect(201);
      expect(again.body.fined).toBe(0);
      const t1 = await owner.invoice.findUniqueOrThrow({
        where: { id: ids.kabirT1 },
        include: { lines: true },
      });
      expect(t1.finePaise).toBe(5000);
      expect(t1.lines.some((l) => l.kind === 'fine')).toBe(true);
    });

    it('shows a student ledger that adds up', async () => {
      const res = await as('front')
        .get(`/fees/students/${ids.kabir}/ledger`)
        .expect(200);
      const { totals, invoices, payments } = res.body;
      // Term 1: 60,000 - 25,000 concession + 50 fine; Term 2 cancelled.
      expect(totals.payablePaise).toBe(3505000);
      expect(totals.paidPaise).toBe(3000000);
      expect(totals.balancePaise).toBe(505000);
      expect(invoices).toHaveLength(2);
      expect(payments[0].reversedPaise).toBe(3000000);
    });

    it('reports dues by class and student, and the day book', async () => {
      const dues = await as('principal').get('/fees/reports/dues').expect(200);
      const kabir = dues.body.students.find(
        (r: { studentId: string }) => r.studentId === ids.kabir,
      );
      expect(kabir).toMatchObject({
        balancePaise: 505000,
        overduePaise: 505000,
      });
      expect(dues.body.byClass[0]).toMatchObject({
        className: 'Class 1',
        sectionName: 'A',
      });
      expect(dues.body.totals.balancePaise).toBe(
        dues.body.students.reduce(
          (s: number, r: { balancePaise: number }) => s + r.balancePaise,
          0,
        ),
      );
      const overdueOnly = await as('principal')
        .get('/fees/reports/dues?overdueOnly=true')
        .expect(200);
      expect(
        overdueOnly.body.students.map(
          (r: { studentId: string }) => r.studentId,
        ),
      ).toEqual([ids.kabir]);

      const today = new Date(Date.now() + 330 * 60_000)
        .toISOString()
        .slice(0, 10);
      const book = await as('accounts')
        .get(`/fees/reports/collections?from=${today}&to=${today}`)
        .expect(200);
      expect(book.body.totals).toEqual({
        receivedPaise: 5000000 + 4000000 + 6000000 + 100000,
        reversedPaise: 100000 + 3000000,
        netPaise: 15100000 - 3100000,
      });
      expect(
        book.body.byMethod.map((m: { method: string }) => m.method),
      ).toEqual(['cash', 'cheque', 'bank_transfer']);
      const summary = await as('principal').get('/fees/summary').expect(200);
      expect(summary.body.collectedTodayPaise).toBe(12000000);
      expect(summary.body.overdueStudents).toBe(1);
    });

    it('audits every money change', async () => {
      const actions = (
        await owner.auditLog.findMany({
          where: { schoolId: school.id },
          select: { action: true },
        })
      ).map((a) => a.action);
      for (const action of [
        'fees.invoices.generated',
        'fees.concession.requested',
        'fees.concession.approved',
        'fees.concession.rejected',
        'fees.payment.recorded',
        'fees.payment.refund',
        'fees.payment.cheque_bounced',
        'fees.invoice.cancelled',
        'fees.late_fines.applied',
      ]) {
        expect(actions).toContain(action);
      }
    });
  });

  describe('paying online', () => {
    it('is off until the school connects a gateway', async () => {
      const mine = await as('parent').get('/my-fees').expect(200);
      expect(mine.body.onlinePayments.enabled).toBe(false);
      await as('parent')
        .post('/my-fees/orders')
        .send({ studentId: ids.asha, invoiceIds: [ids.ashaT2] })
        .expect(503);
    });

    it('keeps gateway settings with the admin and never returns secrets', async () => {
      await as('accounts').get('/fees/settings/gateway').expect(403);
      await as('admin')
        .put('/fees/settings/gateway')
        .send({ provider: 'razorpay', enabled: true, keyId: KEY_ID })
        .expect(400);
      const res = await as('admin')
        .put('/fees/settings/gateway')
        .send({
          provider: 'razorpay',
          enabled: true,
          keyId: KEY_ID,
          keySecret: KEY_SECRET,
          webhookSecret: WEBHOOK_SECRET,
        })
        .expect(200);
      expect(res.body).toMatchObject({
        provider: 'razorpay',
        enabled: true,
        keyId: KEY_ID,
        testMode: true,
        hasSecrets: true,
      });
      expect(JSON.stringify(res.body)).not.toContain(KEY_SECRET);
      expect(res.body.webhookUrl).toMatch(
        new RegExp(`/api/webhooks/razorpay/${S}$`),
      );
      const row = await owner.paymentGatewaySetting.findUniqueOrThrow({
        where: { schoolId: school.id },
      });
      expect(row.keySecretEncrypted).not.toContain(KEY_SECRET);
      expect(row.webhookSecretEncrypted).not.toContain(WEBHOOK_SECRET);
      // Saving again without secrets keeps them.
      await as('admin')
        .put('/fees/settings/gateway')
        .send({ provider: 'razorpay', enabled: true, keyId: KEY_ID })
        .expect(200);
      const audit = await owner.auditLog.findFirstOrThrow({
        where: { schoolId: school.id, action: 'fees.gateway.updated' },
      });
      expect(JSON.stringify(audit)).not.toContain(KEY_SECRET);
    });

    it("shows a parent only their own children's fees", async () => {
      const mine = await as('parent').get('/my-fees').expect(200);
      expect(
        mine.body.children.map((c: { studentId: string }) => c.studentId),
      ).toEqual([ids.asha]);
      expect(mine.body.children[0].balancePaise).toBe(4000000);
      expect(mine.body.onlinePayments).toEqual({
        enabled: true,
        provider: 'razorpay',
      });
      await as('parent')
        .post('/my-fees/orders')
        .send({ studentId: ids.kabir, invoiceIds: [ids.kabirT1] })
        .expect(403);
      await as('parent')
        .post('/my-fees/orders')
        .send({ studentId: ids.asha, invoiceIds: [ids.kabirT1] })
        .expect(400);
      // Staff cannot use the parent routes to pay as someone else.
      await as('front').get('/my-fees').expect(403);
    });

    const webhook = (body: object, signature: string, eventId: string) => {
      const raw = JSON.stringify(body);
      return request(app.getHttpServer())
        .post(`/api/webhooks/razorpay/${S}`)
        .set('content-type', 'application/json')
        .set('x-razorpay-signature', signature)
        .set('x-razorpay-event-id', eventId)
        .send(raw);
    };

    it('settles a Razorpay order once from its signed webhook', async () => {
      const order = await as('parent')
        .post('/my-fees/orders')
        .send({ studentId: ids.asha, invoiceIds: [ids.ashaT2] })
        .expect(201);
      expect(order.body).toMatchObject({
        provider: 'razorpay',
        amountPaise: 4000000,
        keyId: KEY_ID,
        currency: 'INR',
      });
      const gatewayOrderId = order.body.gatewayOrderId as string;
      const paymentId = razorpay.capture(gatewayOrderId);
      const event = {
        event: 'order.paid',
        payload: {
          payment: {
            entity: {
              id: paymentId,
              order_id: gatewayOrderId,
              amount: 4000000,
              status: 'captured',
              method: 'upi',
            },
          },
          order: { entity: { id: gatewayOrderId } },
        },
      };
      const raw = JSON.stringify(event);

      await webhook(event, sign('wrong-secret', raw), 'evt_bad').expect(400);
      await webhook(event, sign(WEBHOOK_SECRET, raw), 'evt_1').expect(200);
      await webhook(event, sign(WEBHOOK_SECRET, raw), 'evt_1').expect(200);
      const captured = { ...event, event: 'payment.captured' };
      await webhook(
        captured,
        sign(WEBHOOK_SECRET, JSON.stringify(captured)),
        'evt_2',
      ).expect(200);

      const payments = await owner.payment.findMany({
        where: { gatewayPaymentId: paymentId },
      });
      expect(payments).toHaveLength(1);
      expect(payments[0]).toMatchObject({
        method: 'online',
        amountPaise: 4000000,
      });
      const t2 = await owner.invoice.findUniqueOrThrow({
        where: { id: ids.ashaT2 },
      });
      expect(t2.status).toBe('paid');

      // The browser's callback afterwards finds it already paid.
      const confirm = await as('parent')
        .post(`/my-fees/orders/${order.body.orderId}/confirm`)
        .send({
          razorpay_order_id: gatewayOrderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: sign(
            KEY_SECRET,
            `${gatewayOrderId}|${paymentId}`,
          ),
        })
        .expect(201);
      expect(confirm.body).toEqual({
        status: 'paid',
        paymentId: payments[0]!.id,
      });
    });

    it('settles from the signed checkout callback when the webhook is late', async () => {
      // Re-open Asha's Term 2 by refunding part of the online payment.
      const online = await owner.payment.findFirstOrThrow({
        where: { studentId: ids.asha, method: 'online' },
      });
      await as('accounts')
        .post(`/fees/payments/${online.id}/reversals`)
        .send({ kind: 'refund', amountPaise: 100000, reason: 'Test refund' })
        .expect(201);
      const order = await as('parent')
        .post('/my-fees/orders')
        .send({ studentId: ids.asha, invoiceIds: [ids.ashaT2] })
        .expect(201);
      const gatewayOrderId = order.body.gatewayOrderId as string;
      const body = (paymentId: string, signature?: string) => ({
        razorpay_order_id: gatewayOrderId,
        razorpay_payment_id: paymentId,
        razorpay_signature:
          signature ?? sign(KEY_SECRET, `${gatewayOrderId}|${paymentId}`),
      });
      // Signed but not captured yet: nothing is recorded.
      const pending = await as('parent')
        .post(`/my-fees/orders/${order.body.orderId}/confirm`)
        .send(body('pay_notyet'))
        .expect(201);
      expect(pending.body.status).toBe('pending');
      const paymentId = razorpay.capture(gatewayOrderId);
      await as('parent')
        .post(`/my-fees/orders/${order.body.orderId}/confirm`)
        .send(body(paymentId, sign('forged', 'x')))
        .expect(400);
      const ok = await as('parent')
        .post(`/my-fees/orders/${order.body.orderId}/confirm`)
        .send(body(paymentId))
        .expect(201);
      expect(ok.body.status).toBe('paid');
      const t2 = await owner.invoice.findUniqueOrThrow({
        where: { id: ids.ashaT2 },
      });
      expect(t2.status).toBe('paid');
    });

    it('uses the test gateway in development, once per order', async () => {
      await as('admin')
        .put('/fees/settings/gateway')
        .send({ provider: 'test', enabled: true })
        .expect(200);
      // Open an invoice for Asha again: a fine on Term 1 after the fact.
      await owner.invoice.update({
        where: { id: ids.ashaT1 },
        data: { finePaise: 5000, status: 'partially_paid' },
      });
      const order = await as('parent')
        .post('/my-fees/orders')
        .send({ studentId: ids.asha, invoiceIds: [ids.ashaT1] })
        .expect(201);
      expect(order.body).toMatchObject({
        provider: 'test',
        amountPaise: 5000,
        keyId: null,
      });
      const first = await as('parent')
        .post(`/my-fees/orders/${order.body.orderId}/test-complete`)
        .expect(201);
      const second = await as('parent')
        .post(`/my-fees/orders/${order.body.orderId}/test-complete`)
        .expect(201);
      expect(second.body.paymentId).toBe(first.body.paymentId);
      const receipt = await as('front')
        .get(`/fees/payments/${first.body.paymentId}`)
        .expect(200);
      expect(receipt.body).toMatchObject({
        method: 'online',
        amountPaise: 5000,
        collectedByName: null,
      });
      const mine = await as('parent').get('/my-fees').expect(200);
      expect(mine.body.children[0].balancePaise).toBe(0);
    });
  });
});
