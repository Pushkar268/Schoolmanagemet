import { z } from 'zod';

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
