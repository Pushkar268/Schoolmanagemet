/**
 * Roles a person can hold inside one school. A person can hold different
 * roles at different schools (teacher at one, parent at another), so roles
 * are always granted per school through a membership.
 *
 * The platform admin (us, the SaaS operator) is not a school role: it is a
 * flag on the user and is checked separately.
 */
export const SCHOOL_ROLES = [
  'school_admin',
  'principal',
  'front_office',
  'back_office',
  'teacher',
  'student',
  'parent',
] as const;

export type SchoolRole = (typeof SCHOOL_ROLES)[number];

export const ROLE_LABELS: Record<SchoolRole, string> = {
  school_admin: 'School admin',
  principal: 'Principal',
  front_office: 'Front office',
  back_office: 'Back office (accounts)',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent',
};

/** Roles that sign in with a mobile number and a one-time code. */
export const OTP_ROLES: readonly SchoolRole[] = ['student', 'parent'];

/** Roles that will need a one-time code as a second factor (not yet enforced). */
export const SECOND_FACTOR_ROLES: readonly SchoolRole[] = [
  'school_admin',
  'principal',
  'back_office',
];

export function isSchoolRole(value: unknown): value is SchoolRole {
  return (
    typeof value === 'string' &&
    (SCHOOL_ROLES as readonly string[]).includes(value)
  );
}
