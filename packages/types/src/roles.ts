/**
 * Roles a person can hold inside one school. A person can hold different
 * roles at different schools (teacher at one, parent at another), so roles
 * are always granted per school through a membership.
 *
 * The super admin (us, the developers and SaaS operator) is not a school
 * role: it is a flag on the user (users.is_platform_admin). Inside a school
 * it shows up as the access role 'super_admin', which is never stored.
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

/** The super admin's role inside any school they open. Never stored. */
export const SUPER_ADMIN_ROLE = 'super_admin' as const;

/**
 * The support team's role inside any active school they open (ADR-009).
 * Read-only. Comes from users.is_support_staff, never stored.
 */
export const SUPPORT_ROLE = 'support' as const;

/** A role a person acts with at a school: a stored school role, super admin or support. */
export type AccessRole =
  SchoolRole | typeof SUPER_ADMIN_ROLE | typeof SUPPORT_ROLE;

export const ROLE_LABELS: Record<AccessRole, string> = {
  super_admin: 'Super admin',
  support: 'Support team',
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
