import type { Permission } from './permissions.js';

/**
 * The areas of the product as they appear on each person's home screen, in
 * web and mobile. A person sees an area when their roles grant its
 * permission. `phase` is the build phase from the architecture plan; areas
 * from later phases show as "coming".
 */
export interface Area {
  key: string;
  label: string;
  description: string;
  permission: Permission;
  phase: number;
  /** Web page for the area, once it is built. */
  href?: string;
}

export const AREAS: readonly Area[] = [
  {
    key: 'settings',
    label: 'School settings',
    description: 'Front office, administration and academics policy',
    permission: 'school.settings.read',
    phase: 0,
    href: '/settings',
  },
  {
    key: 'users',
    label: 'Users and roles',
    description: 'Staff, parents and students, and what each can do',
    permission: 'users.manage',
    phase: 0,
  },
  {
    key: 'audit',
    label: 'Audit log',
    description: 'Who changed what, and when',
    permission: 'audit.read',
    phase: 0,
  },
  {
    key: 'setup',
    label: 'School setup',
    description: 'Academic years, classes, sections and class teachers',
    permission: 'school.settings.manage',
    phase: 1,
    href: '/setup',
  },
  {
    key: 'academics',
    label: 'Subjects and teachers',
    description: 'Subjects, periods and who teaches what',
    permission: 'school.settings.manage',
    phase: 3,
    href: '/academics',
  },
  {
    key: 'admissions',
    label: 'Admissions',
    description: 'Enquiries, applications and approvals',
    permission: 'admissions.read',
    phase: 1,
    href: '/admissions',
  },
  {
    key: 'students',
    label: 'Student records',
    description: 'Profiles, guardians and documents',
    permission: 'students.read',
    phase: 1,
    href: '/students',
  },
  {
    key: 'fees',
    label: 'Fees',
    description: 'Invoices, payments, receipts and dues',
    permission: 'fees.read',
    phase: 2,
    href: '/fees',
  },
  {
    key: 'attendance',
    label: 'Attendance',
    description: 'Daily attendance and leave',
    permission: 'attendance.read',
    phase: 3,
    href: '/attendance',
  },
  {
    key: 'timetable',
    label: 'Timetable',
    description: 'Class and teacher timetables',
    permission: 'timetable.read',
    phase: 3,
    href: '/timetable',
  },
  {
    key: 'notices',
    label: 'Notices and messages',
    description: 'Circulars, SMS, WhatsApp and app messages',
    permission: 'notices.read',
    phase: 3,
  },
  {
    key: 'homework',
    label: 'Homework',
    description: 'Assignments and submissions',
    permission: 'homework.read',
    phase: 4,
  },
  {
    key: 'marks',
    label: 'Exams and report cards',
    description: 'Marks, grades and report cards',
    permission: 'marks.read',
    phase: 4,
    href: '/exams',
  },
  {
    key: 'staff',
    label: 'Staff and payroll',
    description: 'Staff records, leave and salary slips',
    permission: 'staff.read',
    phase: 5,
  },
];

/** Areas a person can open with the given permissions. */
export function areasFor(permissions: readonly Permission[]): Area[] {
  return AREAS.filter((a) => permissions.includes(a.permission));
}

/**
 * The last phase that has been built in full. Areas of later phases that
 * already have a web page are ready too: use isAreaReady().
 */
export const BUILT_PHASE = 2;

export function isAreaReady(area: Area): boolean {
  return area.phase <= BUILT_PHASE || area.href !== undefined;
}
