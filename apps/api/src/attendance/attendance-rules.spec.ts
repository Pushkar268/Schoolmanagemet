import { attendanceDateProblem, monthRange } from './attendance-rules.js';

const year = { yearStart: '2026-04-01', yearEnd: '2027-03-31' };

describe('attendance days', () => {
  it('lets a teacher record only today', () => {
    const base = {
      ...year,
      today: '2026-12-14',
      scope: 'own_classes' as const,
    };
    expect(attendanceDateProblem({ ...base, date: '2026-12-14' })).toBeNull();
    expect(attendanceDateProblem({ ...base, date: '2026-12-13' })).toMatch(
      /only on the day/,
    );
  });

  it('lets the school correct past days of the year, never the future', () => {
    const base = { ...year, today: '2026-12-14', scope: 'school' as const };
    expect(attendanceDateProblem({ ...base, date: '2026-04-01' })).toBeNull();
    expect(attendanceDateProblem({ ...base, date: '2026-03-31' })).toMatch(
      /outside/,
    );
    expect(attendanceDateProblem({ ...base, date: '2026-12-15' })).toMatch(
      /future/,
    );
  });

  it('knows how long a month is', () => {
    expect(monthRange('2027-02')).toEqual({
      first: '2027-02-01',
      last: '2027-02-28',
    });
    expect(monthRange('2028-02').last).toBe('2028-02-29');
    expect(monthRange('2026-12').last).toBe('2026-12-31');
  });
});
