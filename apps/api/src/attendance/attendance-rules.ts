/**
 * Which days attendance can be recorded for (spec 2026-12-14). Dates are
 * YYYY-MM-DD strings, which compare correctly as text.
 */
export function attendanceDateProblem(input: {
  date: string;
  today: string;
  scope: 'school' | 'own_classes';
  yearStart: string;
  yearEnd: string;
}): string | null {
  const { date, today, scope, yearStart, yearEnd } = input;
  if (date > today) return 'Attendance cannot be recorded for a future day';
  if (date < yearStart || date > yearEnd) {
    return 'That day is outside the current academic year';
  }
  if (scope === 'own_classes' && date !== today) {
    return 'Teachers can take or correct attendance only on the day itself';
  }
  return null;
}

/** First and last day of a YYYY-MM month. */
export function monthRange(month: string): { first: string; last: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    first: `${month}-01`,
    last: `${month}-${String(last).padStart(2, '0')}`,
  };
}
