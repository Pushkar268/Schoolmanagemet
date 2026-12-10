import type { SchoolRole } from './roles.js';
/**
 * Every action is guarded by a named permission, never by a role name.
 * Roles are bundles of permissions (see ROLE_PERMISSIONS), so a school can
 * later get custom roles such as "transport in-charge" without code changes.
 *
 * Add a permission here when a module needs one, then grant it to roles.
 */
export declare const PERMISSIONS: readonly [
  'school.read',
  'school.settings.manage',
  'school.modules.manage',
  'users.read',
  'users.manage',
  'audit.read',
  'admissions.read',
  'admissions.manage',
  'admissions.approve',
  'students.read',
  'students.manage',
  'fees.read',
  'fees.structure.manage',
  'fees.collect',
  'fees.concession.approve',
  'fees.refund',
  'attendance.read',
  'attendance.mark',
  'timetable.read',
  'timetable.manage',
  'notices.read',
  'notices.publish',
  'homework.read',
  'homework.manage',
  'marks.read',
  'marks.enter',
  'marks.publish',
  'staff.read',
  'staff.manage',
];
export type Permission = (typeof PERMISSIONS)[number];
/**
 * How far a permission reaches for a role. The API enforces the scope on
 * top of the permission: a teacher with marks.enter can only enter marks for
 * their own classes, a parent with fees.read only sees their own children.
 */
export type AccessScope = 'school' | 'own_classes' | 'self' | 'own_children';
export declare const ROLE_SCOPE: Record<SchoolRole, AccessScope>;
export declare const ROLE_PERMISSIONS: Record<
  SchoolRole,
  readonly Permission[]
>;
/** All permissions granted by a set of roles, without duplicates. */
export declare function permissionsForRoles(
  roles: readonly SchoolRole[],
): Permission[];
export declare function hasPermission(
  roles: readonly SchoolRole[],
  permission: Permission,
): boolean;
//# sourceMappingURL=permissions.d.ts.map
