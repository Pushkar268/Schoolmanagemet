import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { PrismaClient } from '../src/generated/prisma/client.js';
import { findOrCreateEmailUser } from '../src/users/accounts.js';
import { createSchool } from './fixtures.js';
import {
  PASSWORD,
  createTestApp,
  ownerClient,
  signInWithEmail,
  email,
  slug,
} from './helpers.js';

describe('platform admin', () => {
  let app: INestApplication;
  let owner: PrismaClient;

  beforeAll(async () => {
    owner = ownerClient();
    const admin = await findOrCreateEmailUser(owner, {
      name: 'Operator',
      email: email('operator', 'platform'),
      password: PASSWORD,
    });
    await owner.user.update({
      where: { id: admin.id },
      data: { isPlatformAdmin: true },
    });
    await createSchool(owner, slug('plat-existing'), [
      {
        key: 'admin',
        login: email('admin', slug('plat-existing')),
        role: 'school_admin',
      },
    ]);
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
    await owner.$disconnect();
  });

  it('school admins cannot use platform routes', async () => {
    const cookie = await signInWithEmail(
      app,
      email('admin', slug('plat-existing')),
    );
    await request(app.getHttpServer())
      .get('/api/platform/schools')
      .set('Cookie', cookie)
      .expect(403);
  });

  it('onboards a school with its first admin', async () => {
    const cookie = await signInWithEmail(app, email('operator', 'platform'));
    const res = await request(app.getHttpServer())
      .post('/api/platform/schools')
      .set('Cookie', cookie)
      .send({
        name: 'Green Valley School',
        slug: slug('green-valley'),
        admin: {
          name: 'GV Admin',
          email: email('admin', slug('green-valley')),
        },
      })
      .expect(201);

    const adminCookie = await signInWithEmail(
      app,
      email('admin', slug('green-valley')),
      res.body.admin.temporaryPassword,
    );
    const ctx = await request(app.getHttpServer())
      .get('/api/school/context')
      .set('Cookie', adminCookie)
      .set('x-school-slug', slug('green-valley'))
      .expect(200);
    expect(ctx.body.roles).toEqual(['school_admin']);
    expect(ctx.body.enabledModules).toEqual([
      'admissions',
      'attendance',
      'exams',
      'fees',
      'students',
      'timetable',
    ]);

    await request(app.getHttpServer())
      .post('/api/platform/schools')
      .set('Cookie', cookie)
      .send({
        name: 'Duplicate',
        slug: slug('green-valley'),
        admin: { name: 'Xavier', email: email('x', slug('green-valley')) },
      })
      .expect(409);
  });
});
