import type { AccessRole } from './roles.js';

/**
 * Every action is guarded by a named permission, never by a role name.
 * Roles are bundles of permissions (see ROLE_PERMISSIONS), so a school can
 * later get custom roles such as "transport in-charge" without code changes.
 *
 * Add a permission here when a module needs one, then grant it to roles.
 */
export const PERMISSIONS = [
  // School setup and users
  'school.read',
  'school.settings.read',
  'school.settings.manage',
  'school.policy.manage',
  'school.modules.manage',
  'users.read',
  'users.manage',
  'audit.read',
  // Admissions (phase 1)
  'admissions.read',
  'admissions.manage',
  'admissions.approve',
  // Student records (phase 1)
  'students.read',
  'students.manage',
  // Fees (phase 2)
  'fees.read',
  'fees.structure.manage',
  'fees.collect',
  'fees.concession.approve',
  'fees.refund',
  'fees.pay',
  // Daily school life (phase 3)
  'attendance.read',
  'attendance.mark',
  'timetable.read',
  'timetable.manage',
  'notices.read',
  'notices.publish',
  // Academics (phase 4)
  'homework.read',
  'homework.manage',
  'marks.read',
  'marks.enter',
  'marks.publish',
  'exams.manage',
  // Staff (phase 5)
  'staff.read',
  'staff.manage',
  // Deleting any record. Only the super admin holds it (ADR-008).
  'records.delete',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/**
 * How far a permission reaches for a role. The API enforces the scope on
 * top of the permission: a teacher with marks.enter can only enter marks for
 * their own classes, a parent with fees.read only sees their own children.
 */
export type AccessScope = 'school' | 'own_classes' | 'self' | 'own_children';

export const ROLE_SCOPE: Record<AccessRole, AccessScope> = {
  super_admin: 'school',
  support: 'school',
  support_edit: 'school',
  support_delete: 'school',
  support_users: 'school',
  school_admin: 'school',
  principal: 'school',
  front_office: 'school',
  back_office: 'school',
  teacher: 'own_classes',
  student: 'self',
  parent: 'own_children',
};

const ALL: readonly Permission[] = PERMISSIONS;

/** Permissions only the super admin holds. */
export const SUPER_ADMIN_ONLY: readonly Permission[] = ['records.delete'];

/** Everything a school can hold: all permissions except super-admin-only ones. */
const ALL_SCHOOL: readonly Permission[] = PERMISSIONS.filter(
  (p) => !SUPER_ADMIN_ONLY.includes(p),
);

const READ_ALL: readonly Permission[] = PERMISSIONS.filter((p) =>
  p.endsWith('.read'),
);

export const ROLE_PERMISSIONS: Record<AccessRole, readonly Permission[]> = {
  super_admin: ALL,
  // The support team (ADR-009, ADR-010). Everyone on it reads everything;
  // the super admin ticks what else each person may do.
  support: READ_ALL,
  support_edit: ALL_SCHOOL.filter((p) => p !== 'users.manage'),
  support_delete: ['records.delete'],
  support_users: ['users.read', 'users.manage'],
  school_admin: ALL_SCHOOL,
  principal: [
    ...READ_ALL,
    'school.policy.manage',
    'admissions.approve',
    'fees.concession.approve',
    'marks.publish',
    'exams.manage',
    'notices.publish',
  ],
  front_office: [
    'school.read',
    'school.settings.read',
    'users.read',
    'admissions.read',
    'admissions.manage',
    'students.read',
    'students.manage',
    'fees.read',
    'fees.collect',
    'notices.read',
  ],
  back_office: [
    'school.read',
    'school.settings.read',
    'users.read',
    'students.read',
    'fees.read',
    'fees.structure.manage',
    'fees.collect',
    'fees.concession.approve',
    'fees.refund',
    'staff.read',
    'staff.manage',
    'notices.read',
  ],
  teacher: [
    'school.read',
    'school.settings.read',
    'students.read',
    'attendance.read',
    'attendance.mark',
    'timetable.read',
    'notices.read',
    'homework.read',
    'homework.manage',
    'marks.read',
    'marks.enter',
  ],
  student: [
    'school.read',
    'attendance.read',
    'timetable.read',
    'notices.read',
    'homework.read',
    'marks.read',
  ],
  parent: [
    'school.read',
    'fees.read',
    'fees.pay',
    'attendance.read',
    'timetable.read',
    'notices.read',
    'homework.read',
    'marks.read',
  ],
};

/** All permissions granted by a set of roles, without duplicates. */
export function permissionsForRoles(
  roles: readonly AccessRole[],
): Permission[] {
  const granted = new Set<Permission>();
  for (const role of roles) {
    for (const permission of ROLE_PERMISSIONS[role]) granted.add(permission);
  }
  return PERMISSIONS.filter((p) => granted.has(p));
}

export function hasPermission(
  roles: readonly AccessRole[],
  permission: Permission,
): boolean {
  return roles.some((role) => ROLE_PERMISSIONS[role].includes(permission));
}

const SCOPE_BREADTH: readonly AccessScope[] = [
  'school',
  'own_classes',
  'own_children',
  'self',
];

/**
 * The widest scope any of the person's roles gives them for a permission, or
 * null when none of their roles grants it. A principal who is also a parent
 * reads students school-wide; a teacher reads only their own classes.
 */
export function scopeFor(
  roles: readonly AccessRole[],
  permission: Permission,
): AccessScope | null {
  const scopes = roles
    .filter((role) => ROLE_PERMISSIONS[role].includes(permission))
    .map((role) => ROLE_SCOPE[role]);
  return SCOPE_BREADTH.find((s) => scopes.includes(s)) ?? null;
}
