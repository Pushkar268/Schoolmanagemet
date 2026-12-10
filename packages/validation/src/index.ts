import { z } from 'zod';
import { SCHOOL_ROLES } from '@school/types';

/** Indian mobile number in E.164 form, e.g. +919876543210. */
export const phoneNumberSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .transform((v) => (/^[6-9]\d{9}$/.test(v) ? `+91${v}` : v))
  .pipe(
    z
      .string()
      .regex(/^\+91[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  );

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'The code has 6 digits');

export const emailSignInSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type EmailSignInInput = z.infer<typeof emailSignInSchema>;

export const phoneSignInSchema = z.object({
  phoneNumber: phoneNumberSchema,
});

export const verifyOtpSchema = z.object({
  phoneNumber: phoneNumberSchema,
  code: otpSchema,
});

/** School slugs double as subdomains (dps-noida.ourapp.in). */
export const schoolSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(40)
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    'Use lowercase letters, numbers and hyphens',
  );

export const createSchoolSchema = z.object({
  name: z.string().trim().min(2).max(200),
  slug: schoolSlugSchema,
  admin: z.object({
    name: z.string().trim().min(2).max(200),
    email: z.email(),
  }),
});
export type CreateSchoolInput = z.infer<typeof createSchoolSchema>;

export const roleSchema = z.enum(SCHOOL_ROLES);

/** Grant a role at the current school to an existing person. */
export const addMemberSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    email: z.email().optional(),
    phoneNumber: phoneNumberSchema.optional(),
    role: roleSchema,
  })
  .refine((v) => Boolean(v.email) !== Boolean(v.phoneNumber), {
    message: 'Give either an email or a mobile number',
  });
export type AddMemberInput = z.infer<typeof addMemberSchema>;
