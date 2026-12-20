import { z } from 'zod';
import {
  BOARDS,
  DEFAULT_SCHOOL_SETTINGS,
  SCHOOL_STATUSES,
  type DayOfWeek,
  type SchoolSettings,
  type SettingsSection,
} from '@school/types';

const time = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time such as 08:30');

const percent = z.number().int().min(0).max(100);

export const frontOfficeSettingsSchema = z
  .object({
    admissionsOpen: z.boolean(),
    admissionNumberPrefix: z
      .string()
      .trim()
      .toUpperCase()
      .max(8, 'At most 8 characters')
      .regex(/^[A-Z0-9-]*$/, 'Use letters, numbers and hyphens'),
    enquiryFollowUpDays: z.number().int().min(1).max(30),
    officeOpensAt: time,
    officeClosesAt: time,
  })
  .refine((v) => v.officeOpensAt < v.officeClosesAt, {
    message: 'The office must close after it opens',
    path: ['officeClosesAt'],
  });

export const administrationSettingsSchema = z.object({
  address: z.string().trim().max(500),
  phone: z.string().trim().max(30),
  email: z.union([z.literal(''), z.email('Enter a valid email address')]),
  board: z.enum(BOARDS),
  affiliationNumber: z.string().trim().max(50),
});

export const academicsSettingsSchema = z.object({
  workingDays: z
    .array(z.number().int().min(0).max(6))
    .min(1, 'Pick at least one working day')
    .transform((days) =>
      ([...new Set(days)] as DayOfWeek[]).sort((a, b) => a - b),
    ),
  minAttendancePercent: percent,
  defaultPassPercent: percent,
});

export const settingsSectionSchemas = {
  frontOffice: frontOfficeSettingsSchema,
  administration: administrationSettingsSchema,
  academics: academicsSettingsSchema,
} as const satisfies Record<SettingsSection, z.ZodType>;

/** PUT /school/settings/administration also renames the school. */
export const updateAdministrationSchema = administrationSettingsSchema.extend({
  schoolName: z.string().trim().min(2).max(200).optional(),
});

/**
 * Reads stored settings, keeping each valid stored value and using the
 * default for anything missing or no longer valid. Never throws.
 */
export function parseSchoolSettings(stored: {
  frontOffice?: unknown;
  administration?: unknown;
  academics?: unknown;
}): SchoolSettings {
  return {
    frontOffice: mergeSection('frontOffice', stored.frontOffice),
    administration: mergeSection('administration', stored.administration),
    academics: mergeSection('academics', stored.academics),
  };
}

function mergeSection<S extends SettingsSection>(
  section: S,
  stored: unknown,
): SchoolSettings[S] {
  const defaults = DEFAULT_SCHOOL_SETTINGS[section];
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    return copy(defaults);
  }
  const merged: Record<string, unknown> = { ...defaults };
  for (const [key, value] of Object.entries(stored)) {
    if (!(key in defaults)) continue;
    const candidate = { ...merged, [key]: value };
    if (settingsSectionSchemas[section].safeParse(candidate).success) {
      merged[key] = value;
    }
  }
  const parsed = settingsSectionSchemas[section].safeParse(merged);
  return (parsed.success ? parsed.data : copy(defaults)) as SchoolSettings[S];
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// --- Super admin console ------------------------------------------------------

export const updatePlatformSchoolSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    status: z.enum(SCHOOL_STATUSES).optional(),
  })
  .refine((v) => v.name !== undefined || v.status !== undefined, {
    message: 'Nothing to change',
  });

/** Deleting a school needs its address typed back. */
export const deletePlatformSchoolSchema = z.object({
  confirmSlug: z.string().trim().min(1),
});

export const updateModulesSchema = z.object({
  modules: z
    .array(z.object({ key: z.string().min(1), enabled: z.boolean() }))
    .min(1),
});
