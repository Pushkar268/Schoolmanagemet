import { describe, expect, it } from 'vitest';
import {
  examPaperSchema,
  periodSchema,
  saveMarksSchema,
  timetableSlotSchema,
} from './academics.js';

const ID = '00000000-0000-4000-8000-000000000000';

describe('academics validation', () => {
  it('accepts whole and half marks only', () => {
    const entry = (marks: number | null, absent = false) =>
      saveMarksSchema.safeParse({
        entries: [{ studentId: ID, marks, absent }],
      }).success;
    expect(entry(37.5)).toBe(true);
    expect(entry(37.25)).toBe(false);
    expect(entry(-1)).toBe(false);
    expect(entry(null, true)).toBe(true);
    expect(entry(10, true)).toBe(false);
  });

  it('refuses pass marks above the maximum', () => {
    expect(
      examPaperSchema.safeParse({
        classId: ID,
        subjectId: ID,
        maxMarks: 50,
        passMarks: 60,
      }).success,
    ).toBe(false);
  });

  it('wants a period to end after it starts', () => {
    expect(
      periodSchema.safeParse({
        name: 'P1',
        startTime: '08:40',
        endTime: '08:00',
      }).success,
    ).toBe(false);
    expect(
      periodSchema.safeParse({
        name: 'P1',
        startTime: '8:00',
        endTime: '08:40',
      }).success,
    ).toBe(false);
  });

  it('only takes Monday to Saturday in the timetable', () => {
    const slot = (dayOfWeek: number) =>
      timetableSlotSchema.safeParse({ dayOfWeek, periodId: ID, subjectId: ID })
        .success;
    expect(slot(1)).toBe(true);
    expect(slot(6)).toBe(true);
    expect(slot(7)).toBe(false);
    expect(slot(0)).toBe(false);
  });
});
