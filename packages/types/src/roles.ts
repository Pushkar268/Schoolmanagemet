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
 * What a support team member (ADR-009, ADR-010) can do inside a school, on
 * top of reading everything. The super admin ticks these per person; they
 * are stored in users.support_access.
 */
export const SUPPORT_CAPABILITIES = ['edit', 'delete', 'users'] as const;
export type SupportCapability = (typeof SUPPORT_CAPABILITIES)[number];

export const SUPPORT_CAPABILITY_LABELS: Record<SupportCapability, string> = {
  edit: 'Add and edit records',
  delete: 'Delete records',
  users: 'Add users to schools',
};

/**
 * The support team's roles inside any active school they open: `support`
 * (read everything) always, plus one per capability. Never stored in
 * memberships.
 */
export const SUPPORT_ROLE = 'support' as const;
export const SUPPORT_ROLES = [
  'support',
  'support_edit',
  'support_delete',
  'support_users',
] as const;
export type SupportRole = (typeof SUPPORT_ROLES)[number];

export const SUPPORT_ROLE_FOR: Record<SupportCapability, SupportRole> = {
  edit: 'support_edit',
  delete: 'support_delete',
  users: 'support_users',
};

export function isSupportCapability(
  value: unknown,
): value is SupportCapability {
  return (
    typeof value === 'string' &&
    (SUPPORT_CAPABILITIES as readonly string[]).includes(value)
  );
}

export function isSupportRole(value: unknown): value is SupportRole {
  return (
    typeof value === 'string' &&
    (SUPPORT_ROLES as readonly string[]).includes(value)
  );
}

/** The support roles a person acts with, from their stored capabilities. */
export function supportRolesFor(
  capabilities: readonly string[],
): SupportRole[] {
  return [
    SUPPORT_ROLE,
    ...SUPPORT_CAPABILITIES.filter((c) => capabilities.includes(c)).map(
      (c) => SUPPORT_ROLE_FOR[c],
    ),
  ];
}

/** A role a person acts with at a school: a stored school role, super admin or support. */
export type AccessRole = SchoolRole | typeof SUPER_ADMIN_ROLE | SupportRole;

export const ROLE_LABELS: Record<AccessRole, string> = {
  super_admin: 'Super admin',
  support: 'Support team',
  support_edit: 'Support: add and edit',
  support_delete: 'Support: delete',
  support_users: 'Support: add users',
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
