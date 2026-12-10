import { z } from 'zod';
/** Indian mobile number in E.164 form, e.g. +919876543210. */
export declare const phoneNumberSchema: z.ZodPipe<
  z.ZodPipe<
    z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>,
    z.ZodTransform<string, string>
  >,
  z.ZodString
>;
export declare const otpSchema: z.ZodString;
export declare const emailSignInSchema: z.ZodObject<
  {
    email: z.ZodEmail;
    password: z.ZodString;
  },
  z.core.$strip
>;
export type EmailSignInInput = z.infer<typeof emailSignInSchema>;
export declare const phoneSignInSchema: z.ZodObject<
  {
    phoneNumber: z.ZodPipe<
      z.ZodPipe<
        z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>,
        z.ZodTransform<string, string>
      >,
      z.ZodString
    >;
  },
  z.core.$strip
>;
export declare const verifyOtpSchema: z.ZodObject<
  {
    phoneNumber: z.ZodPipe<
      z.ZodPipe<
        z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>,
        z.ZodTransform<string, string>
      >,
      z.ZodString
    >;
    code: z.ZodString;
  },
  z.core.$strip
>;
/** School slugs double as subdomains (dps-noida.ourapp.in). */
export declare const schoolSlugSchema: z.ZodString;
export declare const createSchoolSchema: z.ZodObject<
  {
    name: z.ZodString;
    slug: z.ZodString;
    admin: z.ZodObject<
      {
        name: z.ZodString;
        email: z.ZodEmail;
      },
      z.core.$strip
    >;
  },
  z.core.$strip
>;
export type CreateSchoolInput = z.infer<typeof createSchoolSchema>;
export declare const roleSchema: z.ZodEnum<{
  [x: string]: any;
}>;
/** Grant a role at the current school to an existing person. */
export declare const addMemberSchema: z.ZodObject<
  {
    name: z.ZodString;
    email: z.ZodOptional<z.ZodEmail>;
    phoneNumber: z.ZodOptional<
      z.ZodPipe<
        z.ZodPipe<
          z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>,
          z.ZodTransform<string, string>
        >,
        z.ZodString
      >
    >;
    role: z.ZodEnum<{
      [x: string]: any;
    }>;
  },
  z.core.$strip
>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
//# sourceMappingURL=index.d.ts.map
