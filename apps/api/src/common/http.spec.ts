import { BadRequestException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { fromDate, parseId, parseInput, toDate, todayInIndia } from './http.js';

describe('http helpers', () => {
  it('round-trips calendar dates without shifting the day', () => {
    expect(fromDate(toDate('2026-04-01'))).toBe('2026-04-01');
    expect(toDate(null)).toBeNull();
  });

  it('answers 400 for bad input and 404 for bad ids', () => {
    expect(() => parseInput(z.object({ a: z.string() }), {})).toThrow(
      BadRequestException,
    );
    expect(() => parseId('1 OR 1=1')).toThrow(NotFoundException);
    expect(parseId('6F9619FF-8B86-D011-B42D-00CF4FC964FF')).toBe(
      '6f9619ff-8b86-d011-b42d-00cf4fc964ff',
    );
  });

  it('uses the Indian date for "today"', () => {
    // 20:00 UTC on 31 March is already 1 April in India.
    expect(todayInIndia(new Date('2026-03-31T20:00:00Z'))).toBe('2026-04-01');
  });
});
