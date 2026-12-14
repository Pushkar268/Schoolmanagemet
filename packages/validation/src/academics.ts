import { z } from 'zod';
import { ATTENDANCE_STATUSES, WEEKDAYS } from '@school/types';
import { dateSchema } from './admissions.js';
import { phoneNumberSchema } from './phone.js';

const id = z.uuid();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullish();

// --- Subjects, periods, teachers ----------------------------------------------

export const subjectSchema = z.object({
  name: z.string().trim().min(1, 'Required').max(60),
  code: optionalText(12),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});
export type SubjectInput = z.infer<typeof subjectSchema>;

export const updateSubjectSchema = subjectSchema
  .partial()
  .extend({ active: z.boolean().optional() });

/** 24-hour HH:MM. */
export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the format HH:MM (24-hour)');

export const periodSchema = z
  .object({
    name: z.string().trim().min(1, 'Required').max(30),
    startTime: timeSchema,
    endTime: timeSchema,
    sortOrder: z.number().int().min(0).max(1000).default(0),
    isBreak: z.boolean().default(false),
  })
  .refine((p) => p.endTime > p.startTime, {
    message: 'The period must end after it starts',
    path: ['endTime'],
  });
export type PeriodInput = z.infer<typeof periodSchema>;

export const updatePeriodSchema = z
  .object({
    name: z.string().trim().min(1, 'Required').max(30),
    startTime: timeSchema,
    endTime: timeSchema,
    sortOrder: z.number().int().min(0).max(1000),
    isBreak: z.boolean(),
  })
  .partial();

/** Sets (or, with a null teacher, removes) who teaches a subject in a section. */
export const teachingAssignmentSchema = z.object({
  academicYearId: id,
  sectionId: id,
  subjectId: id,
  teacherUserId: z.string().min(1).nullable(),
});
export type TeachingAssignmentInput = z.infer<typeof teachingAssignmentSchema>;

// --- Timetable ---------------------------------------------------------------

/** Sets (or, with a null subject, clears) one cell of a section's week. */
export const timetableSlotSchema = z.object({
  dayOfWeek: z
    .number()
    .int()
    .refine((d) => (WEEKDAYS as readonly number[]).includes(d), {
      message: 'Pick a day from Monday to Saturday',
    }),
  periodId: id,
  subjectId: id.nullable(),
  room: optionalText(20),
});
export type TimetableSlotInput = z.infer<typeof timetableSlotSchema>;

// --- Attendance --------------------------------------------------------------

export const attendanceQuerySchema = z.object({ date: dateSchema });

export const saveAttendanceSchema = z.object({
  date: dateSchema,
  entries: z
    .array(
      z.object({
        studentId: id,
        status: z.enum(ATTENDANCE_STATUSES),
        remark: optionalText(120),
      }),
    )
    .min(1, 'There is nobody to mark')
    .max(200),
});
export type SaveAttendanceInput = z.infer<typeof saveAttendanceSchema>;

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use the format YYYY-MM');

// --- Exams -------------------------------------------------------------------

export const examSchema = z
  .object({
    academicYearId: id,
    name: z.string().trim().min(1, 'Required').max(60),
    startsOn: dateSchema.nullish(),
    endsOn: dateSchema.nullish(),
  })
  .refine((e) => !e.startsOn || !e.endsOn || e.endsOn >= e.startsOn, {
    message: 'The exam must end on or after its first day',
    path: ['endsOn'],
  });
export type ExamInput = z.infer<typeof examSchema>;

export const updateExamSchema = z
  .object({
    name: z.string().trim().min(1, 'Required').max(60),
    startsOn: dateSchema.nullable(),
    endsOn: dateSchema.nullable(),
  })
  .partial();

const maxMarksSchema = z.number().int().min(1).max(1000);

export const examPaperSchema = z
  .object({
    classId: id,
    subjectId: id,
    maxMarks: maxMarksSchema,
    passMarks: z.number().int().min(0).max(1000),
    heldOn: dateSchema.nullish(),
  })
  .refine((p) => p.passMarks <= p.maxMarks, {
    message: 'Pass marks cannot be above the maximum',
    path: ['passMarks'],
  });
export type ExamPaperInput = z.infer<typeof examPaperSchema>;

export const updateExamPaperSchema = z
  .object({
    maxMarks: maxMarksSchema,
    passMarks: z.number().int().min(0).max(1000),
    heldOn: dateSchema.nullable(),
  })
  .partial();

/** Marks in steps of half a mark. */
export const marksValueSchema = z
  .number()
  .min(0, 'Marks cannot be negative')
  .max(1000)
  .refine((n) => Number.isInteger(n * 2), 'Use whole or half marks');

export const saveMarksSchema = z.object({
  entries: z
    .array(
      z
        .object({
          studentId: id,
          marks: marksValueSchema.nullable(),
          absent: z.boolean().default(false),
        })
        .refine((e) => !(e.absent && e.marks !== null), {
          message: 'An absent student has no marks',
          path: ['marks'],
        }),
    )
    .min(1)
    .max(200),
});
export type SaveMarksInput = z.infer<typeof saveMarksSchema>;

export const unpublishSchema = z.object({
  reason: z.string().trim().min(3, 'Say why').max(200),
});

// --- Student sign-in -----------------------------------------------------------

/** Gives a student their own sign-in by mobile number (one-time codes). */
export const studentSignInSchema = z.object({ phoneNumber: phoneNumberSchema });
