import { scopeArgs } from './tenancy.js';

const SCHOOL = '11111111-1111-1111-1111-111111111111';

describe('scopeArgs', () => {
  it('leaves platform-wide models alone', () => {
    const args = { where: { slug: 'dps' } };
    expect(scopeArgs('School', 'findMany', args, SCHOOL)).toBe(args);
  });

  it('adds the school to reads, updates and deletes', () => {
    for (const op of [
      'findMany',
      'findFirst',
      'count',
      'updateMany',
      'deleteMany',
    ]) {
      expect(
        scopeArgs('Membership', op, { where: { role: 'teacher' } }, SCHOOL),
      ).toEqual({ where: { role: 'teacher', schoolId: SCHOOL } });
    }
  });

  it('overrides a schoolId filter that names another school', () => {
    const scoped = scopeArgs(
      'Membership',
      'findMany',
      { where: { schoolId: 'other' } },
      SCHOOL,
    );
    expect(scoped?.where).toEqual({ schoolId: SCHOOL });
  });

  it('adds the school to creates', () => {
    expect(
      scopeArgs('AuditLog', 'create', { data: { action: 'x' } }, SCHOOL),
    ).toEqual({ data: { action: 'x', schoolId: SCHOOL } });
    expect(
      scopeArgs(
        'Membership',
        'createMany',
        { data: [{ role: 'teacher' }, { role: 'parent' }] },
        SCHOOL,
      ),
    ).toEqual({
      data: [
        { role: 'teacher', schoolId: SCHOOL },
        { role: 'parent', schoolId: SCHOOL },
      ],
    });
  });

  it('refuses to create a row for another school', () => {
    expect(() =>
      scopeArgs('AuditLog', 'create', { data: { schoolId: 'other' } }, SCHOOL),
    ).toThrow(/different school/);
  });

  it('does nothing without a school', () => {
    const args = { where: {} };
    expect(scopeArgs('Membership', 'findMany', args, null)).toBe(args);
  });
});
