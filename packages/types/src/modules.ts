/**
 * Modules a school can have switched on, so the product can be sold in plans.
 * `built` modules are switched on for new schools.
 */
export const MODULES = [
  { key: 'admissions', built: true, label: 'Admissions', phase: 1 },
  { key: 'students', built: true, label: 'Student records', phase: 1 },
  { key: 'fees', built: true, label: 'Fees and payments', phase: 2 },
  { key: 'attendance', built: true, label: 'Attendance', phase: 3 },
  { key: 'timetable', built: true, label: 'Timetable', phase: 3 },
  { key: 'communication', built: false, label: 'Communication', phase: 3 },
  {
    key: 'homework',
    built: false,
    label: 'Homework and lesson plans',
    phase: 4,
  },
  { key: 'exams', built: true, label: 'Exams and report cards', phase: 4 },
  { key: 'front_office', built: false, label: 'Front office extras', phase: 5 },
  { key: 'hr', built: false, label: 'HR and payroll', phase: 5 },
  { key: 'transport', built: false, label: 'Transport', phase: 5 },
  { key: 'library', built: false, label: 'Library and inventory', phase: 5 },
] as const;

/** Modules ready to use, switched on for new schools. */
export const BUILT_MODULES = MODULES.filter((m) => m.built).map((m) => m.key);

export type ModuleKey = (typeof MODULES)[number]['key'];
