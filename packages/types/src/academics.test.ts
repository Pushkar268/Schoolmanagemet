import { describe, expect, it } from 'vitest';
import {
  gradeFor,
  percentOf,
  summariseScores,
  tallyAttendance,
  weekdayOf,
} from './academics.js';
import { hasPermission, scopeFor } from './permissions.js';

describe('grades', () => {
  it('uses the CBSE nine-point bands on the percentage', () => {
    expect(gradeFor(100)).toBe('A1');
    expect(gradeFor(91)).toBe('A1');
    expect(gradeFor(90.99)).toBe('A2');
    expect(gradeFor(33)).toBe('D');
    expect(gradeFor(32.99)).toBe('E');
    expect(gradeFor(0)).toBe('E');
    expect(gradeFor(null)).toBeNull();
  });

  it('rounds percentages to two decimals and refuses a zero maximum', () => {
    expect(percentOf(37.5, 80)).toBe(46.88);
    expect(percentOf(0, 0)).toBeNull();
  });

  it('totals papers, counts absent as zero and leaves out pending ones', () => {
    const summary = summariseScores([
      { maxMarks: 100, passMarks: 33, marks: 91, absent: false },
      { maxMarks: 50, passMarks: 17, marks: null, absent: true },
      { maxMarks: 80, passMarks: 27, marks: null, absent: false },
    ]);
    expect(summary).toEqual({
      obtained: 91,
      max: 150,
      percent: 60.67,
      grade: 'C1',
      passed: false,
      pending: 1,
    });
  });

  it('passes a student only when every entered paper is passed', () => {
    expect(
      summariseScores([
        { maxMarks: 100, passMarks: 33, marks: 33, absent: false },
        { maxMarks: 100, passMarks: 33, marks: 80.5, absent: false },
      ]).passed,
    ).toBe(true);
    expect(summariseScores([]).passed).toBe(false);
  });
});

describe('attendance', () => {
  it('counts late as present and a half day as half', () => {
    const t = tallyAttendance([
      'present',
      'late',
      'half_day',
      'absent',
      'leave',
    ]);
    expect(t.workingDays).toBe(5);
    expect(t.attendedDays).toBe(2.5);
    expect(t.percent).toBe(50);
    expect(t.counts.absent).toBe(1);
    expect(tallyAttendance([]).percent).toBeNull();
  });

  it('knows the weekday of a date, with no school on Sunday', () => {
    expect(weekdayOf('2026-12-14')).toBe(1);
    expect(weekdayOf('2026-12-19')).toBe(6);
    expect(weekdayOf('2026-12-20')).toBeNull();
  });
});

describe('academic permissions', () => {
  it('lets teachers mark attendance and enter marks for their own classes', () => {
    expect(scopeFor(['teacher'], 'attendance.mark')).toBe('own_classes');
    expect(scopeFor(['teacher'], 'marks.enter')).toBe('own_classes');
    expect(hasPermission(['teacher'], 'marks.publish')).toBe(false);
    expect(hasPermission(['teacher'], 'exams.manage')).toBe(false);
  });

  it('lets the principal run exams and publish results', () => {
    expect(hasPermission(['principal'], 'exams.manage')).toBe(true);
    expect(hasPermission(['principal'], 'marks.publish')).toBe(true);
    expect(hasPermission(['principal'], 'marks.enter')).toBe(false);
  });

  it('gives students and parents read access only', () => {
    for (const role of ['student', 'parent'] as const) {
      expect(hasPermission([role], 'attendance.read')).toBe(true);
      expect(hasPermission([role], 'attendance.mark')).toBe(false);
      expect(hasPermission([role], 'timetable.manage')).toBe(false);
    }
  });
});
