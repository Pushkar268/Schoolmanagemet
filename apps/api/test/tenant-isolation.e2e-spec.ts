import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  createScopedClient,
  setTenantSettings,
} from '../src/database/tenancy.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { createSchool, type SchoolFixture } from './fixtures.js';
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
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
    await appRole.$disconnect();
  });

  describe('API layer', () => {
    // Every school route must refuse a person from another school.
    const schoolRoutes = [
      ['get', '/api/school/context'],
      ['get', '/api/school/members'],
      ['get', '/api/school/audit-logs'],
      ['post', '/api/school/members'],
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
