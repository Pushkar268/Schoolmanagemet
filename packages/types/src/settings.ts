import type { ModuleKey } from './modules.js';

/**
 * Each school's own policy, in three sections (ADR-008). A setting applies
 * only to the school it belongs to. Missing values mean the default below.
 */
export const SETTINGS_SECTIONS = [
  'frontOffice',
  'administration',
  'academics',
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

export const SETTINGS_SECTION_LABELS: Record<SettingsSection, string> = {
  frontOffice: 'Front office',
  administration: 'Administration',
  academics: 'Academics',
};

export interface FrontOfficeSettings {
  /** Off: new enquiries and applications are refused. */
  admissionsOpen: boolean;
  /** Put before every new admission number: "DPS-" gives DPS-2026-0001. */
  admissionNumberPrefix: string;
  enquiryFollowUpDays: number;
  /** HH:MM, 24-hour. */
  officeOpensAt: string;
  officeClosesAt: string;
}

export const BOARDS = [
  'cbse',
  'icse',
  'state',
  'ib',
  'cambridge',
  'other',
] as const;
export type Board = (typeof BOARDS)[number];

export const BOARD_LABELS: Record<Board, string> = {
  cbse: 'CBSE',
  icse: 'ICSE / ISC',
  state: 'State board',
  ib: 'IB',
  cambridge: 'Cambridge',
  other: 'Other',
};

export interface AdministrationSettings {
  address: string;
  phone: string;
  email: string;
  board: Board;
  affiliationNumber: string;
}

/** Days of the week as Date.getUTCDay() numbers: 0 is Sunday, 1 is Monday. */
export const DAYS_OF_WEEK = [1, 2, 3, 4, 5, 6, 0] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export const DAY_OF_WEEK_LABELS: Record<DayOfWeek, string> = {
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
  0: 'Sunday',
};

/** The day of the week of a YYYY-MM-DD date. */
export function dayOfWeek(date: string): DayOfWeek {
  return new Date(`${date}T00:00:00Z`).getUTCDay() as DayOfWeek;
}

export interface AcademicsSettings {
  /** Days the school works; attendance cannot be recorded on other days. */
  workingDays: DayOfWeek[];
  minAttendancePercent: number;
  defaultPassPercent: number;
}

export interface SchoolSettings {
  frontOffice: FrontOfficeSettings;
  administration: AdministrationSettings;
  academics: AcademicsSettings;
}

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  frontOffice: {
    admissionsOpen: true,
    admissionNumberPrefix: '',
    enquiryFollowUpDays: 3,
    officeOpensAt: '08:00',
    officeClosesAt: '16:00',
  },
  administration: {
    address: '',
    phone: '',
    email: '',
    board: 'cbse',
    affiliationNumber: '',
  },
  academics: {
    workingDays: [1, 2, 3, 4, 5, 6],
    minAttendancePercent: 75,
    defaultPassPercent: 33,
  },
};

export interface SchoolModuleState {
  key: ModuleKey;
  label: string;
  enabled: boolean;
}

/** GET /school/settings */
export interface SchoolSettingsResponse {
  school: { id: string; slug: string; name: string };
  settings: SchoolSettings;
  modules: SchoolModuleState[];
  updatedAt: string | null;
}

// --- Super admin console ------------------------------------------------------

export const SCHOOL_STATUSES = ['active', 'suspended'] as const;
export type SchoolStatus = (typeof SCHOOL_STATUSES)[number];

export interface PlatformSchoolDto {
  id: string;
  slug: string;
  name: string;
  status: SchoolStatus;
  createdAt: string;
  memberCount: number;
}
