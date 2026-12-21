import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  hasPermission,
  permissionsForRoles,
  scopeFor,
} from './permissions.js';
import { SCHOOL_ROLES, supportRolesFor } from './roles.js';

describe('role permissions', () => {
  it('gives every role at least school.read', () => {
    for (const role of SCHOOL_ROLES) {
      expect(ROLE_PERMISSIONS[role]).toContain('school.read');
    }
  });

  it('only grants known permissions', () => {
    for (const role of SCHOOL_ROLES) {
      for (const p of ROLE_PERMISSIONS[role]) {
        expect(PERMISSIONS).toContain(p);
      }
    }
  });

  it('keeps money and marks actions away from students and parents', () => {
    for (const role of ['student', 'parent'] as const) {
      expect(hasPermission([role], 'fees.collect')).toBe(false);
      expect(hasPermission([role], 'marks.enter')).toBe(false);
      expect(hasPermission([role], 'users.manage')).toBe(false);
    }
  });

  it('lets the principal approve but not collect fees', () => {
    expect(hasPermission(['principal'], 'admissions.approve')).toBe(true);
    expect(hasPermission(['principal'], 'fees.collect')).toBe(false);
  });

  it('merges permissions of several roles without duplicates', () => {
    const merged = permissionsForRoles(['teacher', 'parent']);
    expect(new Set(merged).size).toBe(merged.length);
    expect(merged).toContain('marks.enter');
    expect(merged).toContain('fees.read');
  });
});

describe('home screen areas', async () => {
  const { areasFor } = await import('./areas.js');
  it('shows parents fees but not users', () => {
    const keys = areasFor(permissionsForRoles(['parent'])).map((a) => a.key);
    expect(keys).toContain('fees');
    expect(keys).not.toContain('users');
  });
  it('shows the school admin every area', async () => {
    const { AREAS } = await import('./areas.js');
    expect(areasFor(permissionsForRoles(['school_admin']))).toHaveLength(
      AREAS.length,
    );
  });
});

describe('scopeFor', () => {
  it('uses the widest scope among the roles that grant the permission', () => {
    expect(scopeFor(['teacher'], 'students.read')).toBe('own_classes');
    expect(scopeFor(['teacher', 'principal'], 'students.read')).toBe('school');
    expect(scopeFor(['front_office'], 'students.manage')).toBe('school');
  });

  it('ignores roles that do not grant the permission', () => {
    expect(scopeFor(['parent', 'teacher'], 'students.read')).toBe(
      'own_classes',
    );
    expect(scopeFor(['parent'], 'students.read')).toBeNull();
    expect(scopeFor([], 'students.read')).toBeNull();
  });
});

describe('super admin and school policy (ADR-008)', () => {
  it('gives the super admin every permission', () => {
    expect(permissionsForRoles(['super_admin'])).toEqual([...PERMISSIONS]);
    expect(scopeFor(['super_admin'], 'students.read')).toBe('school');
  });

  it('lets only the super admin delete records', () => {
    expect(hasPermission(['super_admin'], 'records.delete')).toBe(true);
    for (const role of SCHOOL_ROLES) {
      expect(hasPermission([role], 'records.delete')).toBe(false);
    }
  });

  it('lets the principal and school admin edit school policy, not teachers', () => {
    expect(hasPermission(['principal'], 'school.policy.manage')).toBe(true);
    expect(hasPermission(['school_admin'], 'school.policy.manage')).toBe(true);
    expect(hasPermission(['teacher'], 'school.policy.manage')).toBe(false);
    expect(hasPermission(['teacher'], 'school.settings.read')).toBe(true);
    expect(hasPermission(['parent'], 'school.settings.read')).toBe(false);
  });
});

describe('support team (ADR-009)', () => {
  it('reads every area school-wide and changes nothing', () => {
    const granted = permissionsForRoles(['support']);
    expect(granted.length).toBeGreaterThan(0);
    expect(granted.every((p) => p.endsWith('.read'))).toBe(true);
    expect(hasPermission(['support'], 'students.read')).toBe(true);
    expect(hasPermission(['support'], 'fees.read')).toBe(true);
    expect(scopeFor(['support'], 'students.read')).toBe('school');
    for (const p of [
      'students.manage',
      'fees.collect',
      'marks.enter',
      'users.manage',
      'records.delete',
    ] as const) {
      expect(hasPermission(['support'], p)).toBe(false);
    }
  });
});

describe('support capabilities (ADR-010)', () => {
  it('always reads, and adds only what was ticked', () => {
    expect(supportRolesFor([])).toEqual(['support']);
    expect(supportRolesFor(['users', 'edit', 'bogus'])).toEqual([
      'support',
      'support_edit',
      'support_users',
    ]);
  });

  it('edit adds and changes records but not users or deletes', () => {
    const roles = supportRolesFor(['edit']);
    expect(hasPermission(roles, 'students.manage')).toBe(true);
    expect(hasPermission(roles, 'marks.enter')).toBe(true);
    expect(hasPermission(roles, 'users.manage')).toBe(false);
    expect(hasPermission(roles, 'records.delete')).toBe(false);
  });

  it('delete and add users are separate ticks', () => {
    expect(hasPermission(supportRolesFor(['delete']), 'records.delete')).toBe(
      true,
    );
    expect(hasPermission(supportRolesFor(['delete']), 'students.manage')).toBe(
      false,
    );
    expect(hasPermission(supportRolesFor(['users']), 'users.manage')).toBe(
      true,
    );
    expect(hasPermission(supportRolesFor(['users']), 'fees.collect')).toBe(
      false,
    );
  });
});
