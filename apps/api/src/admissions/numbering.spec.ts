import { formatAdmissionNumber, formatApplicationNumber } from './numbering.js';

describe('numbering', () => {
  const start = new Date('2026-04-01T00:00:00Z');

  it('pads the sequence and uses the year the session starts', () => {
    expect(formatAdmissionNumber(start, 7)).toBe('2026-0007');
    expect(formatApplicationNumber(start, 12)).toBe('APP-2026-0012');
    expect(formatAdmissionNumber(start, 7, 'DPS-')).toBe('DPS-2026-0007');
  });

  it('keeps counting past 9999', () => {
    expect(formatAdmissionNumber(start, 10001)).toBe('2026-10001');
  });
});
