import { expo } from '@better-auth/expo';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { bearer, phoneNumber } from 'better-auth/plugins';
import { phoneNumberSchema } from '@school/validation';
import type { AppConfig } from '../config.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { OtpSender } from './otp-sender.js';

/**
 * Sign-in, built on Better Auth and mounted at /api/auth.
 *
 * - Staff sign in with email and password.
 * - Parents and students sign in with their mobile number and a one-time code.
 * - Nobody can sign themselves up: schools add people (see SchoolController),
 *   and a one-time code is only sent to numbers a school has registered.
 * - The web app uses secure cookies; the mobile app keeps its session token
 *   in the device's secure storage (expo plugin) and sends it as a bearer
 *   token.
 */
export function createAuth(
  config: AppConfig,
  prisma: PrismaClient,
  otpSender: OtpSender,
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
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh once a day of use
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
