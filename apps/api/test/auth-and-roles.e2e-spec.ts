import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { DevOtpSender } from '../src/auth/otp-sender.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { createSchool, type SchoolFixture } from './fixtures.js';
import {
  ORIGIN,
  PASSWORD,
  createTestApp,
  ownerClient,
  signInWithEmail,
  email,
  slug,
  phone,
} from './helpers.js';

describe('sign-in and roles', () => {
  let app: INestApplication;
  let otp: DevOtpSender;
  let owner: PrismaClient;
  let school: SchoolFixture;
  const PARENT_PHONE = phone();

  beforeAll(async () => {
    owner = ownerClient();
    school = await createSchool(owner, slug('roles'), [
      {
        key: 'admin',
        login: email('admin', slug('roles')),
        role: 'school_admin',
      },
      {
        key: 'principal',
        login: email('principal', slug('roles')),
        role: 'principal',
      },
      {
        key: 'front',
        login: email('front', slug('roles')),
        role: 'front_office',
      },
      {
        key: 'accounts',
        login: email('accounts', slug('roles')),
        role: 'back_office',
      },
      {
        key: 'teacher',
        login: email('teacher', slug('roles')),
        role: 'teacher',
      },
      { key: 'parent', login: PARENT_PHONE, role: 'parent' },
    ]);
    ({ app, otp } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  const server = () => app.getHttpServer();

  it('health needs no sign-in, everything else does', async () => {
    await request(server()).get('/api/health').expect(200);
    await request(server()).get('/api/me').expect(401);
    await request(server())
      .get('/api/school/context')
      .set('x-school-slug', school.slug)
      .expect(401);
  });

  it('rejects a wrong password', async () => {
    await request(server())
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({
        email: email('teacher', slug('roles')),
        password: 'wrong-password',
      })
      .expect(401);
  });

  it('does not let anyone sign themselves up', async () => {
    const res = await request(server())
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        email: email('new', slug('roles')),
        password: PASSWORD,
        name: 'New',
      });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(
      await owner.user.findUnique({
        where: { email: email('new', slug('roles')) },
      }),
    ).toBeNull();
  });

  it('does not let people promote themselves or take over a number', async () => {
    const cookie = await signInWithEmail(app, email('teacher', slug('roles')));
    for (const body of [
      { isPlatformAdmin: true },
      { phoneNumber: phone() },
      { phoneNumberVerified: true },
      { email: email('other', slug('roles')) },
    ]) {
      await request(server())
        .post('/api/auth/update-user')
        .set('Origin', ORIGIN)
        .set('Cookie', cookie)
        .send(body)
        .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    }
    const user = await owner.user.findUnique({
      where: { id: school.users.teacher },
    });
    expect(user).toMatchObject({ isPlatformAdmin: false, phoneNumber: null });
  });

  it.each([
    [email('admin', slug('roles')), 'users.manage', true],
    [email('principal', slug('roles')), 'admissions.approve', true],
    [email('principal', slug('roles')), 'fees.collect', false],
    [email('front', slug('roles')), 'admissions.manage', true],
    [email('accounts', slug('roles')), 'fees.refund', true],
    [email('teacher', slug('roles')), 'marks.enter', true],
    [email('teacher', slug('roles')), 'users.manage', false],
  ])('%s has %s: %s', async (email, permission, expected) => {
    const cookie = await signInWithEmail(app, email);
    const res = await request(server())
      .get('/api/school/context')
      .set('Cookie', cookie)
      .set('x-school-slug', school.slug)
      .expect(200);
    expect(res.body.permissions.includes(permission)).toBe(expected);
  });

  it('only people with users.manage can add members, and it is audited', async () => {
    const teacher = await signInWithEmail(app, email('teacher', slug('roles')));
    await request(server())
      .post('/api/school/members')
      .set('Cookie', teacher)
      .set('x-school-slug', school.slug)
      .send({
        name: 'New Teacher',
        email: email('new.teacher', slug('roles')),
        role: 'teacher',
      })
      .expect(403);

    const admin = await signInWithEmail(app, email('admin', slug('roles')));
    const res = await request(server())
      .post('/api/school/members')
      .set('Cookie', admin)
      .set('x-school-slug', school.slug)
      .send({
        name: 'New Teacher',
        email: email('new.teacher', slug('roles')),
        role: 'teacher',
      })
      .expect(201);
    expect(res.body.temporaryPassword).toEqual(expect.any(String));

    // The new teacher can sign in with the temporary password.
    await signInWithEmail(
      app,
      email('new.teacher', slug('roles')),
      res.body.temporaryPassword,
    );

    const logs = await request(server())
      .get('/api/school/audit-logs')
      .set('Cookie', admin)
      .set('x-school-slug', school.slug)
      .expect(200);
    expect(logs.body[0]).toMatchObject({
      action: 'membership.created',
      actorUserId: school.users.admin,
      entityType: 'membership',
    });
  });

  it('refuses invalid member input', async () => {
    const admin = await signInWithEmail(app, email('admin', slug('roles')));
    for (const body of [
      { name: 'No contact', role: 'teacher' },
      {
        name: 'Parent by email',
        email: email('p', slug('roles')),
        role: 'parent',
      },
      { name: 'Bad role', email: email('b', slug('roles')), role: 'owner' },
    ]) {
      await request(server())
        .post('/api/school/members')
        .set('Cookie', admin)
        .set('x-school-slug', school.slug)
        .send(body)
        .expect(400);
    }
  });

  describe('mobile number sign-in', () => {
    it('signs a registered parent in with a one-time code', async () => {
      await request(server())
        .post('/api/auth/phone-number/send-otp')
        .set('Origin', ORIGIN)
        .send({ phoneNumber: PARENT_PHONE })
        .expect(200);
      const code = otp.lastCodes.get(PARENT_PHONE);
      expect(code).toMatch(/^\d{6}$/);

      const res = await request(server())
        .post('/api/auth/phone-number/verify')
        .set('Origin', ORIGIN)
        .send({ phoneNumber: PARENT_PHONE, code })
        .expect(200);

      // The mobile app sends the session token as a bearer token.
      const token = res.body.token as string;
      const ctx = await request(server())
        .get('/api/school/context')
        .set('Authorization', `Bearer ${token}`)
        .set('x-school-slug', school.slug)
        .expect(200);
      expect(ctx.body.roles).toEqual(['parent']);
      expect(ctx.body.permissions).not.toContain('fees.collect');
    });

    it('does not text numbers no school has registered', async () => {
      const stranger = phone();
      await request(server())
        .post('/api/auth/phone-number/send-otp')
        .set('Origin', ORIGIN)
        .send({ phoneNumber: stranger })
        .expect(200);
      expect(otp.lastCodes.has(stranger)).toBe(false);
      await request(server())
        .post('/api/auth/phone-number/verify')
        .set('Origin', ORIGIN)
        .send({ phoneNumber: stranger, code: '123456' })
        .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
      expect(
        await owner.user.findUnique({ where: { phoneNumber: stranger } }),
      ).toBeNull();
    });
  });
});
