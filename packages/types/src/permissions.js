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
    'school.settings.manage',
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
    // Staff (phase 5)
    'staff.read',
    'staff.manage',
];
export const ROLE_SCOPE = {
    school_admin: 'school',
    principal: 'school',
    front_office: 'school',
    back_office: 'school',
    teacher: 'own_classes',
    student: 'self',
    parent: 'own_children',
};
const ALL = PERMISSIONS;
const READ_ALL = PERMISSIONS.filter((p) => p.endsWith('.read'));
export const ROLE_PERMISSIONS = {
    school_admin: ALL,
    principal: [
        ...READ_ALL,
        'admissions.approve',
        'fees.concession.approve',
        'marks.publish',
        'notices.publish',
    ],
    front_office: [
        'school.read',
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
        'attendance.read',
        'timetable.read',
        'notices.read',
        'homework.read',
        'marks.read',
    ],
};
/** All permissions granted by a set of roles, without duplicates. */
export function permissionsForRoles(roles) {
    const granted = new Set();
    for (const role of roles) {
        for (const permission of ROLE_PERMISSIONS[role])
            granted.add(permission);
    }
    return PERMISSIONS.filter((p) => granted.has(p));
}
export function hasPermission(roles, permission) {
    return roles.some((role) => ROLE_PERMISSIONS[role].includes(permission));
}
//# sourceMappingURL=permissions.js.map