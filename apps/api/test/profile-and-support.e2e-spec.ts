import type { INestApplication } from '@nestjs/common';
import type { MeResponse, SupportStaffDto } from '@school/types';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { createSchool, createSuperAdmin } from './fixtures.js';
import {
  ORIGIN,
  PASSWORD,
  createTestApp,
  email,
  ownerClient,
  phone,
  signInWithEmail,
  signInWithPhone,
  slug,
} from './helpers.js';
import type { DevMailSender } from '../src/auth/mail-sender.js';
import type { DevOtpSender } from '../src/auth/otp-sender.js';

/** ADR-009: everyone's profile and password change; the support team. */
describe('profile and support team', () => {
  let app: INestApplication;
  let otp: DevOtpSender;
  let mail: DevMailSender;
  let owner: PrismaClient;
  const S = slug('prof');
  const O = slug('prof-other');
  const parentPhone = phone();
  const cookies: Record<string, string[]> = {};
  const server = () => app.getHttpServer();

  const as = (who: string, schoolSlug = S) => {
    const agent =
      (method: 'get' | 'post' | 'patch' | 'put' | 'delete') => (path: string) =>
        request(server())
          [method](`/api${path}`)
          .set('Origin', ORIGIN)
          .set('Cookie', cookies[who]!)
          .set('x-school-slug', schoolSlug);
    return {
      get: agent('get'),
      post: agent('post'),
      patch: agent('patch'),
      put: agent('put'),
      delete: agent('delete'),
    };
  };

  beforeAll(async () => {
    owner = ownerClient();
    await createSchool(owner, S, [
      { key: 'admin', login: email('admin', S), role: 'school_admin' },
      { key: 'teacher', login: email('teacher', S), role: 'teacher' },
      { key: 'parent', login: parentPhone, role: 'parent' },
    ]);
    await createSchool(owner, O, [
      { key: 'otherAdmin', login: email('admin', O), role: 'school_admin' },
    ]);
    await createSuperAdmin(owner, email('super', S));
    ({ app, otp, mail } = await createTestApp());
    for (const key of ['admin', 'teacher', 'super']) {
      cookies[key] = await signInWithEmail(app, email(key, S));
    }
    cookies.otherAdmin = await signInWithEmail(app, email('admin', O));
    cookies.parent = await signInWithPhone(app, otp, parentPhone);
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  describe('profile', () => {
    it('shows the person, their roles and whether they have a password', async () => {
      const res = await as('teacher').get('/me').expect(200);
      const me = res.body as MeResponse;
      expect(me.user.email).toBe(email('teacher', S));
      expect(me.user.hasPassword).toBe(true);
      expect(me.user.isSupportStaff).toBe(false);
      expect(me.memberships[0]!.roles).toEqual(['teacher']);

      const parent = (await as('parent').get('/me').expect(200))
        .body as MeResponse;
      expect(parent.user.hasPassword).toBe(false);
      expect(parent.user.phoneNumber).toBe(parentPhone);
    });

    it('lets a person change their own name, validated', async () => {
      await as('teacher').patch('/me').send({ name: 'A' }).expect(400);
      const res = await as('teacher')
        .patch('/me')
        .send({ name: '  Meera Iyer  ' })
        .expect(200);
      expect(res.body).toEqual({ name: 'Meera Iyer', image: null });
      const me = (await as('teacher').get('/me').expect(200))
        .body as MeResponse;
      expect(me.user.name).toBe('Meera Iyer');
    });

    it('needs a sign-in', async () => {
      await request(server()).get('/api/me').expect(401);
      await request(server())
        .patch('/api/me')
        .send({ name: 'Nobody' })
        .expect(401);
    });

    it('changes the password only with the current one', async () => {
      const login = email('admin', S);
      await as('admin')
        .post('/auth/change-password')
        .send({ currentPassword: 'wrong-password', newPassword: 'N3w-pass!' })
        .expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));

      const res = await as('admin')
        .post('/auth/change-password')
        .send({
          currentPassword: PASSWORD,
          newPassword: 'N3w-pass!',
          revokeOtherSessions: true,
        })
        .expect(200);
      const fresh = res.headers['set-cookie'];
      if (fresh) cookies.admin = Array.isArray(fresh) ? fresh : [fresh];

      await request(server())
        .post('/api/auth/sign-in/email')
        .set('Origin', ORIGIN)
        .send({ email: login, password: PASSWORD })
        .expect(401);
      const before = cookies.admin;
      cookies.admin = await signInWithEmail(app, login, 'N3w-pass!');
      await request(server()).get('/api/me').set('Cookie', before).expect(401);
    });
  });

  describe('profile photo', () => {
    it('is saved, shown on /me and removed', async () => {
      const png = 'data:image/png;base64,iVBORw0KGgo=';
      await as('teacher')
        .patch('/me')
        .send({ image: 'javascript:alert(1)' })
        .expect(400);
      const res = await as('teacher')
        .patch('/me')
        .send({ image: png })
        .expect(200);
      expect(res.body.image).toBe(png);
      let me = (await as('teacher').get('/me').expect(200)).body as MeResponse;
      expect(me.user.image).toBe(png);
      await as('teacher').patch('/me').send({ image: null }).expect(200);
      me = (await as('teacher').get('/me').expect(200)).body as MeResponse;
      expect(me.user.image).toBeNull();
    });
  });

  describe('forgot password', () => {
    const login = () => email('reset', S);

    beforeAll(async () => {
      await createSchool(owner, slug('prof-reset'), [
        { key: 'reset', login: login(), role: 'teacher' },
      ]);
    });

    it('answers the same for unknown addresses and sends nothing', async () => {
      const unknown = email('nobody', S);
      await request(server())
        .post('/api/auth/request-password-reset')
        .set('Origin', ORIGIN)
        .send({ email: unknown, redirectTo: '/reset-password' })
        .expect(200);
      expect(mail.lastResetLinks.has(unknown)).toBe(false);
    });

    it('resets with the emailed link and signs out other sessions', async () => {
      const old = await signInWithEmail(app, login());
      await request(server())
        .post('/api/auth/request-password-reset')
        .set('Origin', ORIGIN)
        .send({ email: login(), redirectTo: '/reset-password' })
        .expect(200);
      const link = mail.lastResetLinks.get(login());
      expect(link).toBeDefined();
      const token = new URL(link!).pathname.split('/').pop()!;

      // The link sends the browser to the web page with the token.
      const follow = await request(server())
        .get(new URL(link!).pathname + new URL(link!).search)
        .expect(302);
      expect(follow.headers.location).toContain(
        `/reset-password?token=${token}`,
      );

      await request(server())
        .post('/api/auth/reset-password')
        .set('Origin', ORIGIN)
        .send({ token, newPassword: 'Reset-pass-1' })
        .expect(200);
      await request(server()).get('/api/me').set('Cookie', old).expect(401);
      await signInWithEmail(app, login(), 'Reset-pass-1');
      // A link works once.
      await request(server())
        .post('/api/auth/reset-password')
        .set('Origin', ORIGIN)
        .send({ token, newPassword: 'Another-pass-2' })
        .expect(400);
    });
  });

  describe('one sign-in per person (ADR-011)', () => {
    it('a new staff sign-in ends the earlier one', async () => {
      const first = cookies.teacher!;
      await request(server()).get('/api/me').set('Cookie', first).expect(200);
      cookies.teacher = await signInWithEmail(app, email('teacher', S));
      await request(server()).get('/api/me').set('Cookie', first).expect(401);
      await as('teacher').get('/me').expect(200);
    });

    it('a new one-time-code sign-in ends the earlier one', async () => {
      const first = cookies.parent!;
      cookies.parent = await signInWithPhone(app, otp, parentPhone);
      await request(server()).get('/api/me').set('Cookie', first).expect(401);
      await as('parent').get('/me').expect(200);
    });

    it('a session ends after the idle limit without use', async () => {
      const user = await owner.user.findUniqueOrThrow({
        where: { email: email('teacher', S) },
      });
      await owner.session.updateMany({
        where: { userId: user.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await as('teacher').get('/me').expect(401);
      cookies.teacher = await signInWithEmail(app, email('teacher', S));
    });
  });

  describe('support team', () => {
    const supportLogin = email('support', S);
    let supportPassword = '';

    it('cannot be managed by school staff', async () => {
      for (const who of ['admin', 'otherAdmin', 'teacher', 'parent']) {
        await as(who).get('/platform/support-staff').expect(403);
        await as(who)
          .post('/platform/support-staff')
          .send({ name: 'Sneaky', email: email('sneaky', S) })
          .expect(403);
        await as(who).delete('/platform/support-staff/anyone').expect(403);
        await as(who)
          .patch('/platform/support-staff/anyone')
          .send({ capabilities: ['edit'] })
          .expect(403);
      }
    });

    it('is added by the super admin, with a temporary password, and audited', async () => {
      await as('super')
        .post('/platform/support-staff')
        .send({ name: 'S', email: 'not-an-email' })
        .expect(400);
      const res = await as('super')
        .post('/platform/support-staff')
        .send({ name: 'Sunita Rao', email: supportLogin })
        .expect(201);
      expect(res.body.email).toBe(supportLogin);
      expect(res.body.capabilities).toEqual([]);
      expect(typeof res.body.temporaryPassword).toBe('string');

      const list = (
        await as('super').get('/platform/support-staff').expect(200)
      ).body as SupportStaffDto[];
      expect(list.map((s) => s.email)).toContain(supportLogin);

      const audit = await owner.auditLog.findFirst({
        where: { action: 'support_staff.added', entityId: res.body.userId },
      });
      expect(audit).not.toBeNull();

      supportPassword = res.body.temporaryPassword as string;
      cookies.support = await signInWithEmail(
        app,
        supportLogin,
        supportPassword,
      );
      const me = (await as('support').get('/me').expect(200))
        .body as MeResponse;
      expect(me.user.isSupportStaff).toBe(true);
    });

    it('opens any active school read-only', async () => {
      const ctx = await as('support').get('/school/context').expect(200);
      expect(ctx.body.roles).toEqual(['support']);
      expect(
        (ctx.body.permissions as string[]).every((p) => p.endsWith('.read')),
      ).toBe(true);
      await as('support', O).get('/school/students').expect(200);
      await as('support').get('/school/settings').expect(200);
      await as('support').get('/school/admissions/enquiries').expect(200);
    });

    it('cannot change anything in a school', async () => {
      await as('support')
        .put('/school/settings/academics')
        .send({
          workingDays: [1, 2, 3, 4, 5],
          minAttendancePercent: 75,
          defaultPassPercent: 33,
        })
        .expect(403);
      await as('support')
        .post('/school/admissions/enquiries')
        .send({})
        .expect(403);
      await as('support')
        .post('/school/members')
        .send({ name: 'New Teacher', email: email('nt', S), role: 'teacher' })
        .expect(403);
    });

    it('cannot open a suspended school', async () => {
      await owner.school.update({
        where: { slug: O },
        data: { status: 'suspended' },
      });
      await as('support', O).get('/school/context').expect(403);
      await owner.school.update({
        where: { slug: O },
        data: { status: 'active' },
      });
    });

    it('sees the schools list but cannot change schools or the team', async () => {
      await as('support').get('/platform/schools').expect(200);
      await as('support')
        .post('/platform/schools')
        .send({
          name: 'New School',
          slug: slug('support-new'),
          admin: { name: 'Admin', email: email('a', 'support-new') },
        })
        .expect(403);
      const school = await owner.school.findUniqueOrThrow({
        where: { slug: O },
      });
      await as('support')
        .patch(`/platform/schools/${school.id}`)
        .send({ status: 'suspended' })
        .expect(403);
      await as('support').get('/platform/support-staff').expect(403);
    });

    it('gets the capabilities the super admin ticks, audited (ADR-010)', async () => {
      const user = await owner.user.findUniqueOrThrow({
        where: { email: supportLogin },
      });
      const path = `/platform/support-staff/${user.id}`;
      const missing = '00000000-0000-4000-8000-000000000000';
      const settings = {
        workingDays: [0, 1, 2, 3, 4, 5, 6],
        minAttendancePercent: 75,
        defaultPassPercent: 33,
      };
      const newMember = () => ({
        name: 'Support Added',
        email: email(`sa${Math.random().toString(36).slice(2, 7)}`, S),
        role: 'teacher',
      });

      await as('super')
        .patch(path)
        .send({ capabilities: ['admin'] })
        .expect(400);
      await as('super')
        .patch('/platform/support-staff/nobody')
        .send({ capabilities: [] })
        .expect(404);
      await as('support')
        .patch(path)
        .send({ capabilities: ['edit'] })
        .expect(403);

      // Add and edit records: settings change works; adding users and deleting do not.
      let res = await as('super')
        .patch(path)
        .send({ capabilities: ['edit'] })
        .expect(200);
      expect(res.body.capabilities).toEqual(['edit']);
      await as('support')
        .put('/school/settings/academics')
        .send(settings)
        .expect(200);
      await as('support').post('/school/members').send(newMember()).expect(403);
      await as('support')
        .delete(`/school/fees/setup/instalments/${missing}`)
        .expect(403);

      // Add users only.
      await as('super')
        .patch(path)
        .send({ capabilities: ['users'] })
        .expect(200);
      await as('support').post('/school/members').send(newMember()).expect(201);
      await as('support')
        .put('/school/settings/academics')
        .send(settings)
        .expect(403);

      // Delete: passes the permission check (then the record is not found).
      await as('super')
        .patch(path)
        .send({ capabilities: ['delete'] })
        .expect(200);
      await as('support')
        .delete(`/school/fees/setup/instalments/${missing}`)
        .expect(404);

      res = await as('super')
        .patch(path)
        .send({ capabilities: ['users', 'edit', 'edit'] })
        .expect(200);
      expect(res.body.capabilities).toEqual(['edit', 'users']);
      const ctx = await as('support').get('/school/context').expect(200);
      expect(ctx.body.roles).toEqual([
        'support',
        'support_edit',
        'support_users',
      ]);

      const list = (
        await as('super').get('/platform/support-staff').expect(200)
      ).body as SupportStaffDto[];
      expect(list.find((p) => p.userId === user.id)?.capabilities).toEqual([
        'edit',
        'users',
      ]);
      const audit = await owner.auditLog.count({
        where: { action: 'support_staff.access_changed', entityId: user.id },
      });
      expect(audit).toBe(4);

      // Back to read only.
      await as('super').patch(path).send({ capabilities: [] }).expect(200);
      await as('support')
        .put('/school/settings/academics')
        .send(settings)
        .expect(403);
    });

    it('loses access when removed, and is signed out', async () => {
      const user = await owner.user.findUniqueOrThrow({
        where: { email: supportLogin },
      });
      await as('super').delete('/platform/support-staff/nobody').expect(404);
      await as('super')
        .delete(`/platform/support-staff/${user.id}`)
        .expect(204);
      await as('support').get('/me').expect(401);
      // Their sign-in still works, but support access is gone.
      cookies.support = await signInWithEmail(
        app,
        supportLogin,
        supportPassword,
      );
      await as('support').get('/school/context').expect(403);
      await as('support').get('/platform/schools').expect(403);
    });
  });

  describe('super admin console: adding users', () => {
    it('adds a person with a role to a school the super admin is not in, audited', async () => {
      const login = email('console-teacher', O);
      const res = await as('super', O)
        .post('/school/members')
        .send({ name: 'Console Teacher', email: login, role: 'teacher' })
        .expect(201);
      expect(res.body.role).toBe('teacher');
      expect(typeof res.body.temporaryPassword).toBe('string');
      const members = (await as('super', O).get('/school/members').expect(200))
        .body as { email: string | null; role: string }[];
      expect(members).toContainEqual(
        expect.objectContaining({ email: login, role: 'teacher' }),
      );
      const audit = await owner.auditLog.findFirst({
        where: {
          action: 'membership.created',
          after: { path: ['userId'], equals: res.body.userId },
        },
      });
      expect(audit).not.toBeNull();
      // A person from another school cannot add users here.
      await as('admin', O)
        .post('/school/members')
        .send({
          name: 'Intruder',
          email: email('intruder', O),
          role: 'teacher',
        })
        .expect(403);
    });
  });
});
