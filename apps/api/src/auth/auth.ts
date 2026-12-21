import { expo } from '@better-auth/expo';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { bearer, phoneNumber } from 'better-auth/plugins';
import { SESSION_POLICY } from '@school/types';
import { phoneNumberSchema } from '@school/validation';
import type { AppConfig } from '../config.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { MailSender } from './mail-sender.js';
import type { OtpSender } from './otp-sender.js';

/**
 * Sign-in, built on Better Auth and mounted at /api/auth.
 *
 * - Staff sign in with email and password, and can reset a forgotten
 *   password with a link sent to their email.
 * - Parents and students sign in with their mobile number and a one-time code.
 * - Nobody can sign themselves up: schools add people (see SchoolController),
 *   and a one-time code is only sent to numbers a school has registered.
 * - One active sign-in per person, for every role (ADR-011): a new session
 *   ends all of that person's other sessions. A session also ends after
 *   30 minutes without use.
 * - The web app uses secure cookies; the mobile app keeps its session token
 *   in the device's secure storage (expo plugin) and sends it as a bearer
 *   token.
 */
export function createAuth(
  config: AppConfig,
  prisma: PrismaClient,
  otpSender: OtpSender,
  mailSender: MailSender,
) {
  return betterAuth({
    appName: 'School Manager',
    baseURL: config.BETTER_AUTH_URL,
    basePath: '/api/auth',
    secret: config.BETTER_AUTH_SECRET,
    trustedOrigins: config.TRUSTED_ORIGINS,
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    telemetry: { enabled: false },
    user: {
      additionalFields: {
        isPlatformAdmin: {
          type: 'boolean',
          defaultValue: false,
          input: false,
        },
        // The operator's support team (ADR-009). Never settable by sign-in.
        isSupportStaff: {
          type: 'boolean',
          defaultValue: false,
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // "Forgot password?" on the sign-in page: a one-hour link by email.
      // The answer is the same whether or not the address has an account.
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await mailSender.sendPasswordReset(user.email, user.name, url);
      },
    },
    session: {
      // Ends after 30 minutes without a request; each use within that time
      // pushes the end forward (refreshed at most every 5 minutes).
      expiresIn: SESSION_POLICY.SESSION_IDLE_SECONDS,
      updateAge: SESSION_POLICY.SESSION_REFRESH_SECONDS,
    },
    databaseHooks: {
      session: {
        create: {
          // One active sign-in per person (ADR-011): the newest wins.
          after: async (session) => {
            await prisma.session.deleteMany({
              where: { userId: session.userId, id: { not: session.id } },
            });
          },
        },
      },
    },
    advanced: {
      useSecureCookies: config.NODE_ENV === 'production',
    },
    rateLimit: {
      enabled: config.NODE_ENV === 'production',
    },
    plugins: [
      phoneNumber({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 3,
        phoneNumberValidator: (value) =>
          phoneNumberSchema.safeParse(value).success,
        sendOTP: async ({ phoneNumber: number, code }) => {
          // Only text numbers a school has registered: no SMS bill for
          // strangers, and no way to sign yourself up.
          const known = await prisma.user.findUnique({
            where: { phoneNumber: number },
            select: { id: true },
          });
          if (known) await otpSender.send(number, code);
        },
      }),
      bearer(),
      expo(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = NonNullable<
  Awaited<ReturnType<Auth['api']['getSession']>>
>;
export type AuthUser = AuthSession['user'];

export const AUTH = Symbol('AUTH');
export const OTP_SENDER = Symbol('OTP_SENDER');
export const MAIL_SENDER = Symbol('MAIL_SENDER');
