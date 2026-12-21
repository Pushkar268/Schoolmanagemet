import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { MAIL_SENDER, OTP_SENDER } from '../src/auth/auth.js';
import type { DevMailSender } from '../src/auth/mail-sender.js';
import type { DevOtpSender } from '../src/auth/otp-sender.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

export const PASSWORD = 'Password123!';
export const ORIGIN = 'http://localhost:3000';

export async function createTestApp(
  customise: (b: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
) {
  const moduleRef = await customise(
    Test.createTestingModule({ imports: [AppModule] }),
  ).compile();
  const app = moduleRef.createNestApplication({ bodyParser: false });
  configureApp(app);
  await app.init();
  return {
    app,
    otp: app.get<DevOtpSender>(OTP_SENDER),
    mail: app.get<DevMailSender>(MAIL_SENDER),
  };
}

/** Owner connection: sets up fixtures, ignores RLS only via platform_admin. */
export function ownerClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
}

/** The same restricted connection the API uses. */
export function appRoleClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.APP_DATABASE_URL! }),
  });
}

/** Signs in with email and password and returns the session cookie. */
export async function signInWithEmail(
  app: INestApplication,
  email: string,
  password = PASSWORD,
): Promise<string[]> {
  const res = await request(app.getHttpServer())
    .post('/api/auth/sign-in/email')
    .set('Origin', ORIGIN)
    .send({ email, password })
    .expect(200);
  const cookies = res.headers['set-cookie'];
  return Array.isArray(cookies) ? cookies : [cookies as unknown as string];
}

/** Unique per test run, so runs never collide with earlier data. */
export const RUN = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const slug = (base: string) => `${base}-${RUN}`;
export const email = (local: string, domain: string) =>
  `${local}@${domain}-${RUN}.test`;

let phoneCounter = 0;
/** A fresh Indian mobile number in E.164 form. */
export function phone(): string {
  phoneCounter += 1;
  const tail = `${Date.now() % 100_000_000}`.padStart(8, '0');
  const n = (Number(tail) + phoneCounter * 7919) % 100_000_000;
  return `+919${String(Math.floor(Math.random() * 10))}${String(n).padStart(8, '0')}`;
}

/** Signs a parent or student in with a one-time code; returns the cookie. */
export async function signInWithPhone(
  app: INestApplication,
  otp: DevOtpSender,
  phoneNumber: string,
): Promise<string[]> {
  await request(app.getHttpServer())
    .post('/api/auth/phone-number/send-otp')
    .set('Origin', ORIGIN)
    .send({ phoneNumber })
    .expect(200);
  const res = await request(app.getHttpServer())
    .post('/api/auth/phone-number/verify')
    .set('Origin', ORIGIN)
    .send({ phoneNumber, code: otp.lastCodes.get(phoneNumber) })
    .expect(200);
  const cookies = res.headers['set-cookie'];
  return Array.isArray(cookies) ? cookies : [cookies as unknown as string];
}
