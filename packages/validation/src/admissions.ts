import { z } from 'zod';
import {
  DOCUMENT_TYPES,
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  GENDERS,
  GUARDIAN_RELATIONS,
  STUDENT_STATUSES,
} from '@school/types';
import { phoneNumberSchema } from './phone.js';

const name = z.string().trim().min(1, 'Required').max(100);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullish();
const id = z.uuid();

/** A calendar date as YYYY-MM-DD. */
export const dateSchema = z.iso.date('Use the format YYYY-MM-DD');

const optionalEmail = z
  .union([z.literal(''), z.email('Enter a valid email address')])
  .transform((v) => (v === '' ? null : v))
  .nullish();

// --- School setup -----------------------------------------------------------

export const academicYearSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, 'Use the form 2026-27'),
    startDate: dateSchema,
    endDate: dateSchema,
    isCurrent: z.boolean().default(false),
  })
  .refine((v) => v.startDate < v.endDate, {
    message: 'The year must end after it starts',
    path: ['endDate'],
  });
export type AcademicYearInput = z.infer<typeof academicYearSchema>;

export const classSchema = z.object({
  name: z.string().trim().min(1).max(40),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});
export type ClassInput = z.infer<typeof classSchema>;

export const sectionSchema = z.object({
  classId: id,
  name: z.string().trim().min(1).max(20),
  capacity: z.number().int().min(1).max(500).nullish(),
  classTeacherUserId: z.string().min(1).nullish(),
});
export type SectionInput = z.infer<typeof sectionSchema>;

export const updateSectionSchema = sectionSchema
  .omit({ classId: true })
  .partial();

// --- Enquiries --------------------------------------------------------------

export const enquirySchema = z.object({
  childName: name,
  classId: id.nullish(),
  guardianName: name,
  phoneNumber: phoneNumberSchema,
  email: optionalEmail,
  source: z.enum(ENQUIRY_SOURCES).default('walk_in'),
  notes: optionalText(2000),
  followUpOn: dateSchema.nullish(),
});
export type EnquiryInput = z.input<typeof enquirySchema>;

export const updateEnquirySchema = enquirySchema.partial().extend({
  status: z.enum(ENQUIRY_STATUSES).exclude(['converted']).optional(),
});

// --- Applications -----------------------------------------------------------

export const guardianSchema = z.object({
  name,
  relation: z.enum(GUARDIAN_RELATIONS),
  phoneNumber: phoneNumberSchema,
  email: optionalEmail,
  occupation: optionalText(100),
  isPrimary: z.boolean().default(false),
});
export type GuardianFormInput = z.input<typeof guardianSchema>;

const guardiansSchema = z
  .array(guardianSchema)
  .min(1, 'Add at least one parent or guardian')
  .max(3)
  .transform((list) => {
    // Exactly one primary contact: the one marked, or else the first.
    const primary = Math.max(
      0,
      list.findIndex((g) => g.isPrimary),
    );
    return list.map((g, i) => ({ ...g, isPrimary: i === primary }));
  })
  .refine(
    (list) => new Set(list.map((g) => g.phoneNumber)).size === list.length,
    { message: 'Each guardian needs a different mobile number' },
  );

const applicantFields = {
  firstName: name,
  lastName: optionalText(100),
  dateOfBirth: dateSchema,
  gender: z.enum(GENDERS),
  classId: id,
  academicYearId: id,
  previousSchool: optionalText(200),
  address: optionalText(500),
  guardians: guardiansSchema,
};

export const applicationSchema = z.object({
  ...applicantFields,
  enquiryId: id.nullish(),
});
export type ApplicationInput = z.input<typeof applicationSchema>;

export const updateApplicationSchema = z
  .object({
    ...applicantFields,
    assessmentOn: dateSchema.nullish(),
    assessmentNotes: optionalText(2000),
  })
  .partial();
export type UpdateApplicationInput = z.input<typeof updateApplicationSchema>;

export const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  remarks: optionalText(1000),
});
export type DecisionInput = z.input<typeof decisionSchema>;

export const admitSchema = z.object({
  sectionId: id,
  rollNumber: z.number().int().min(1).max(999).nullish(),
  admittedOn: dateSchema.optional(),
});
export type AdmitInput = z.input<typeof admitSchema>;

export const withdrawSchema = z.object({
  remarks: optionalText(1000),
});

// --- Students ---------------------------------------------------------------

export const studentListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  sectionId: id.optional(),
  classId: id.optional(),
  status: z.enum(STUDENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export const updateStudentSchema = z
  .object({
    firstName: name,
    lastName: optionalText(100),
    dateOfBirth: dateSchema,
    gender: z.enum(GENDERS),
    bloodGroup: z
      .enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])
      .nullish(),
    address: optionalText(500),
    previousSchool: optionalText(200),
    status: z.enum(STUDENT_STATUSES),
  })
  .partial();
export type UpdateStudentInput = z.input<typeof updateStudentSchema>;

export const addGuardianSchema = guardianSchema;
export const updateGuardianSchema = guardianSchema.partial();

export const enrolmentSchema = z.object({
  sectionId: id,
  rollNumber: z.number().int().min(1).max(999).nullish(),
});

// --- Documents --------------------------------------------------------------

export const documentUploadSchema = z.object({
  type: z.enum(DOCUMENT_TYPES),
});
