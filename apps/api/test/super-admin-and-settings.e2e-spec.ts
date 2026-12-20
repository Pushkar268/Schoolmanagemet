import type { INestApplication } from '@nestjs/common';
import { PERMISSIONS } from '@school/types';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import {
  createSchool,
  createSuperAdmin,
  type SchoolFixture,
} from './fixtures.js';
import {
  createTestApp,
  email,
  ownerClient,
  signInWithEmail,
  slug,
} from './helpers.js';

/** ADR-008: super admin, deletes reserved for it, per-school settings. */
describe('super admin and school settings', () => {
  let app: INestApplication;
  let owner: PrismaClient;
  let school: SchoolFixture;
  let other: SchoolFixture;
  const S = slug('set');
  const O = slug('set-other');
  const cookies: Record<string, string[]> = {};

  const as = (who: string, schoolSlug = S) => {
    const agent =
      (method: 'get' | 'post' | 'patch' | 'put' | 'delete') => (path: string) =>
        request(app.getHttpServer())
          [method](`/api${path}`)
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

  const academics = {
    workingDays: [0, 1, 2, 3, 4, 5, 6],
    minAttendancePercent: 80,
    defaultPassPercent: 35,
  };

  beforeAll(async () => {
    owner = ownerClient();
    school = await createSchool(owner, S, [
      { key: 'admin', login: email('admin', S), role: 'school_admin' },
      { key: 'principal', login: email('principal', S), role: 'principal' },
      { key: 'teacher', login: email('teacher', S), role: 'teacher' },
      { key: 'parent', login: email('parent', S), role: 'parent' },
    ]);
    other = await createSchool(owner, O, [
      {
        key: 'otherPrincipal',
        login: email('principal', O),
        role: 'principal',
      },
    ]);
    await createSuperAdmin(owner, email('super', S));
    ({ app } = await createTestApp());
    for (const key of ['admin', 'principal', 'teacher', 'parent', 'super']) {
      cookies[key] = await signInWithEmail(app, email(key, S));
    }
    cookies.otherPrincipal = await signInWithEmail(app, email('principal', O));
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  describe('super admin', () => {
    it('opens a school they do not belong to, with every permission', async () => {
      const res = await as('super').get('/school/context').expect(200);
      expect(res.body.roles).toEqual(['super_admin']);
      expect(res.body.permissions).toEqual([...PERMISSIONS]);
    });

    it('is the only one holding records.delete', async () => {
      const res = await as('admin').get('/school/context').expect(200);
      expect(res.body.permissions).not.toContain('records.delete');
      expect(res.body.permissions).toContain('school.policy.manage');
    });

    it('is told the school is not found for a slug that does not exist', async () => {
      await as('super', slug('nowhere')).get('/school/context').expect(403);
    });
  });

  describe('settings', () => {
    it('starts with the defaults', async () => {
      const res = await as('teacher').get('/school/settings').expect(200);
      expect(res.body.settings.frontOffice).toMatchObject({
        admissionsOpen: true,
        admissionNumberPrefix: '',
      });
      expect(res.body.settings.administration.board).toBe('cbse');
      expect(res.body.modules.length).toBeGreaterThan(0);
    });

    it('lets the principal edit, and keeps teachers and parents out', async () => {
      const saved = await as('principal')
        .put('/school/settings/academics')
        .send(academics)
        .expect(200);
      expect(saved.body.settings.academics).toEqual(academics);
      await as('teacher')
        .put('/school/settings/academics')
        .send(academics)
        .expect(403);
      await as('parent').get('/school/settings').expect(403);
    });

    it('applies only to the school being edited', async () => {
      await as('principal')
        .put('/school/settings/administration')
        .send({
          address: '1 Lake Road',
          phone: '0120 400 0000',
          email: 'office@example.test',
          board: 'icse',
          affiliationNumber: 'ICSE-42',
          schoolName: 'Lakeside School',
        })
        .expect(200);
      const mine = await as('principal').get('/school/settings').expect(200);
      expect(mine.body.school.name).toBe('Lakeside School');
      expect(mine.body.settings.administration.board).toBe('icse');
      const theirs = await as('otherPrincipal', O)
        .get('/school/settings')
        .expect(200);
      expect(theirs.body.settings.administration.board).toBe('cbse');
      expect(theirs.body.school.name).toBe(`School ${O}`);
    });

    it("refuses another school's principal", async () => {
      await as('otherPrincipal', S)
        .put('/school/settings/academics')
        .send(academics)
        .expect(403);
    });

    it('validates each section and refuses unknown sections', async () => {
      await as('principal')
        .put('/school/settings/academics')
        .send({ ...academics, workingDays: [] })
        .expect(400);
      await as('principal')
        .put('/school/settings/frontOffice')
        .send({
          admissionsOpen: true,
          admissionNumberPrefix: 'BAD PREFIX!',
          enquiryFollowUpDays: 3,
          officeOpensAt: '08:00',
          officeClosesAt: '16:00',
        })
        .expect(400);
      await as('principal')
        .put('/school/settings/payroll')
        .send({})
        .expect(404);
    });

    it('lets the super admin edit any school, and audits every change', async () => {
      await as('super')
        .put('/school/settings/academics')
        .send({ ...academics, minAttendancePercent: 70 })
        .expect(200);
      const audit = await owner.auditLog.findMany({
        where: { schoolId: school.id, action: 'school.settings.updated' },
        orderBy: { createdAt: 'desc' },
      });
      expect(audit.length).toBeGreaterThanOrEqual(3);
      expect(audit[0]).toMatchObject({
        before: { section: 'academics', value: academics },
        after: {
          section: 'academics',
          value: { ...academics, minAttendancePercent: 70 },
        },
      });
    });
  });

  describe('modules', () => {
    it('lets the school admin switch a module off, not the principal', async () => {
      await as('principal')
        .put('/school/modules')
        .send({ modules: [{ key: 'admissions', enabled: false }] })
        .expect(403);
      const off = await as('admin')
        .put('/school/modules')
        .send({ modules: [{ key: 'admissions', enabled: false }] })
        .expect(200);
      expect(
        off.body.modules.find((m: { key: string }) => m.key === 'admissions')
          .enabled,
      ).toBe(false);
      await as('admin').get('/school/admissions/enquiries').expect(403);
      await as('super')
        .put('/school/modules')
        .send({ modules: [{ key: 'admissions', enabled: true }] })
        .expect(200);
      await as('admin').get('/school/admissions/enquiries').expect(200);
    });

    it('refuses modules that are not built', async () => {
      await as('admin')
        .put('/school/modules')
        .send({ modules: [{ key: 'library', enabled: true }] })
        .expect(400);
    });
  });

  describe('platform (super admin console)', () => {
    it('lists schools with member counts for the super admin only', async () => {
      const res = await as('super').get('/platform/schools').expect(200);
      const mine = res.body.find((s: { slug: string }) => s.slug === S);
      expect(mine).toMatchObject({ status: 'active', memberCount: 4 });
      await as('principal').get('/platform/schools').expect(403);
      await as('principal')
        .patch(`/platform/schools/${school.id}`)
        .send({ status: 'suspended' })
        .expect(403);
      await as('principal')
        .delete(`/platform/schools/${school.id}`)
        .send({ confirmSlug: S })
        .expect(403);
    });

    it('suspends a school: its staff are locked out, the super admin is not', async () => {
      await as('super')
        .patch(`/platform/schools/${school.id}`)
        .send({ status: 'suspended' })
        .expect(200);
      try {
        await as('principal').get('/school/context').expect(403);
        await as('super').get('/school/context').expect(200);
      } finally {
        await as('super')
          .patch(`/platform/schools/${school.id}`)
          .send({ status: 'active' })
          .expect(200);
      }
      await as('principal').get('/school/context').expect(200);
    });

    it('deletes a school only when its address is typed back', async () => {
      const doomed = await createSchool(owner, slug('set-doomed'), [
        {
          key: 'doomedAdmin',
          login: email('admin', slug('set-doomed')),
          role: 'school_admin',
        },
      ]);
      await as('super')
        .delete(`/platform/schools/${doomed.id}`)
        .send({ confirmSlug: 'wrong' })
        .expect(400);
      await as('super')
        .delete(`/platform/schools/${doomed.id}`)
        .send({ confirmSlug: doomed.slug })
        .expect(204);
      expect(
        await owner.school.findUnique({ where: { id: doomed.id } }),
      ).toBeNull();
      const audit = await owner.auditLog.findFirst({
        where: { action: 'school.deleted', entityId: doomed.id },
      });
      expect(audit).toMatchObject({ schoolId: null });
      await as('super')
        .delete(`/platform/schools/${doomed.id}`)
        .send({ confirmSlug: doomed.slug })
        .expect(404);
    });
  });
});
