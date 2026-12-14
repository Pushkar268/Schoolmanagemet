import { ForbiddenException } from '@nestjs/common';
import { studentScopeWhere } from './scope.js';

describe('studentScopeWhere', () => {
  it('does not narrow school-wide roles', () => {
    expect(
      studentScopeWhere(
        { roles: ['front_office'], userId: 'u1' },
        'students.read',
      ),
    ).toEqual({});
    expect(
      studentScopeWhere(
        { roles: ['teacher', 'principal'], userId: 'u1' },
        'students.read',
      ),
    ).toEqual({});
  });

  it("limits teachers to this year's sections they teach", () => {
    expect(
      studentScopeWhere({ roles: ['teacher'], userId: 'u1' }, 'students.read'),
    ).toEqual({
      enrolments: {
        some: {
          academicYear: { isCurrent: true },
          section: {
            OR: [
              { classTeacherUserId: 'u1' },
              {
                assignments: {
                  some: {
                    teacherUserId: 'u1',
                    academicYear: { isCurrent: true },
                  },
                },
              },
            ],
          },
        },
      },
    });
  });

  it('refuses roles without the permission', () => {
    expect(() =>
      studentScopeWhere({ roles: ['parent'], userId: 'u1' }, 'students.read'),
    ).toThrow(ForbiddenException);
  });
});
