/**
 * Modules a school can have switched on, so the product can be sold in plans.
 * Each module will live in its own folder under apps/api/src/modules.
 */
export declare const MODULES: readonly [
  {
    readonly key: 'admissions';
    readonly label: 'Admissions';
    readonly phase: 1;
  },
  {
    readonly key: 'students';
    readonly label: 'Student records';
    readonly phase: 1;
  },
  {
    readonly key: 'fees';
    readonly label: 'Fees and payments';
    readonly phase: 2;
  },
  {
    readonly key: 'attendance';
    readonly label: 'Attendance';
    readonly phase: 3;
  },
  {
    readonly key: 'timetable';
    readonly label: 'Timetable';
    readonly phase: 3;
  },
  {
    readonly key: 'communication';
    readonly label: 'Communication';
    readonly phase: 3;
  },
  {
    readonly key: 'homework';
    readonly label: 'Homework and lesson plans';
    readonly phase: 4;
  },
  {
    readonly key: 'exams';
    readonly label: 'Exams and report cards';
    readonly phase: 4;
  },
  {
    readonly key: 'front_office';
    readonly label: 'Front office extras';
    readonly phase: 5;
  },
  {
    readonly key: 'hr';
    readonly label: 'HR and payroll';
    readonly phase: 5;
  },
  {
    readonly key: 'transport';
    readonly label: 'Transport';
    readonly phase: 5;
  },
  {
    readonly key: 'library';
    readonly label: 'Library and inventory';
    readonly phase: 5;
  },
];
export type ModuleKey = (typeof MODULES)[number]['key'];
//# sourceMappingURL=modules.d.ts.map
