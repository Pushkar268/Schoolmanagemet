import { z } from 'zod';
import { SCHOOL_ROLES, SUPPORT_CAPABILITIES } from '@school/types';
import { phoneNumberSchema } from './phone.js';

export { phoneNumberSchema } from './phone.js';
export * from './admissions.js';
export * from './fees.js';
export * from './academics.js';
export * from './settings.js';

export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'The code has 6 digits');

export const emailSignInSchema = z.object({
  email: z.email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type EmailSignInInput = z.infer<typeof emailSignInSchema>;

/** PATCH /api/me: what a person can change on their own profile. */
/**
 * A profile photo as a small data URL. The apps shrink the picture to 256
 * pixels before sending, so 300 kB of text is plenty.
 */
export const profileImageSchema = z
  .string()
  .max(300_000, 'Choose a smaller photo')
  .regex(
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/,
    'Choose a PNG, JPEG or WebP photo',
  );

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name').max(200).optional(),
    /** null removes the photo. */
    image: profileImageSchema.nullable().optional(),
  })
  .refine((v) => v.name !== undefined || v.image !== undefined, {
    message: 'Nothing to change',
  });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/**
 * Changing one's own password (Better Auth's change-password endpoint).
 * The confirmation is checked here, in the form, on web and mobile.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'New password must be at most 128 characters'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'The new passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'Choose a password different from your current one',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** POST /api/platform/support-staff: add someone to the support team. */
/** What a support team member may do besides reading; no duplicates. */
export const supportCapabilitiesSchema = z
  .array(z.enum(SUPPORT_CAPABILITIES))
  .max(SUPPORT_CAPABILITIES.length)
  .transform((list) => SUPPORT_CAPABILITIES.filter((c) => list.includes(c)));

/** "Forgot password?": choosing a new password with the emailed link. */
export const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'New password must be at most 128 characters'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'The new passwords do not match',
    path: ['confirmPassword'],
  });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const addSupportStaffSchema = z.object({
  name: z.string().trim().min(2).max(200),
  email: z.email('Enter a valid email address'),
  capabilities: supportCapabilitiesSchema.default([]),
});

/** PATCH /api/platform/support-staff/:userId: change what they can do. */
export const updateSupportStaffSchema = z.object({
  capabilities: supportCapabilitiesSchema,
});
export type UpdateSupportStaffInput = z.infer<typeof updateSupportStaffSchema>;
export type AddSupportStaffInput = z.infer<typeof addSupportStaffSchema>;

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
