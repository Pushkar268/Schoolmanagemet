/**
 * Modules a school can have switched on, so the product can be sold in plans.
 * Each module will live in its own folder under apps/api/src/modules.
 */
export const MODULES = [
  { key: 'admissions', label: 'Admissions', phase: 1 },
  { key: 'students', label: 'Student records', phase: 1 },
  { key: 'fees', label: 'Fees and payments', phase: 2 },
  { key: 'attendance', label: 'Attendance', phase: 3 },
  { key: 'timetable', label: 'Timetable', phase: 3 },
  { key: 'communication', label: 'Communication', phase: 3 },
  { key: 'homework', label: 'Homework and lesson plans', phase: 4 },
  { key: 'exams', label: 'Exams and report cards', phase: 4 },
  { key: 'front_office', label: 'Front office extras', phase: 5 },
  { key: 'hr', label: 'HR and payroll', phase: 5 },
  { key: 'transport', label: 'Transport', phase: 5 },
  { key: 'library', label: 'Library and inventory', phase: 5 },
] as const;

export type ModuleKey = (typeof MODULES)[number]['key'];
