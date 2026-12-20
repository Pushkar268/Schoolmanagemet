import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHOOL_SETTINGS } from '@school/types';
import {
  academicsSettingsSchema,
  frontOfficeSettingsSchema,
  parseSchoolSettings,
} from './settings.js';

describe('school settings', () => {
  it('uses the defaults when nothing is stored', () => {
    expect(parseSchoolSettings({})).toEqual(DEFAULT_SCHOOL_SETTINGS);
  });

  it('keeps valid stored values and drops invalid or unknown ones', () => {
    const settings = parseSchoolSettings({
      frontOffice: {
        admissionsOpen: false,
        admissionNumberPrefix: 'DPS-',
        enquiryFollowUpDays: 999,
        unknown: 'x',
      },
      academics: 'not an object',
    });
    expect(settings.frontOffice.admissionsOpen).toBe(false);
    expect(settings.frontOffice.admissionNumberPrefix).toBe('DPS-');
    expect(settings.frontOffice.enquiryFollowUpDays).toBe(3);
    expect(settings.frontOffice).not.toHaveProperty('unknown');
    expect(settings.academics).toEqual(DEFAULT_SCHOOL_SETTINGS.academics);
  });

  it('upper-cases the prefix and refuses other characters', () => {
    const base = DEFAULT_SCHOOL_SETTINGS.frontOffice;
    const ok = frontOfficeSettingsSchema.parse({
      ...base,
      admissionNumberPrefix: 'dps-',
    });
    expect(ok.admissionNumberPrefix).toBe('DPS-');
    expect(
      frontOfficeSettingsSchema.safeParse({
        ...base,
        admissionNumberPrefix: 'D/P',
      }).success,
    ).toBe(false);
  });

  it('needs the office to close after it opens', () => {
    expect(
      frontOfficeSettingsSchema.safeParse({
        ...DEFAULT_SCHOOL_SETTINGS.frontOffice,
        officeOpensAt: '17:00',
        officeClosesAt: '09:00',
      }).success,
    ).toBe(false);
  });

  it('sorts working days, drops repeats and needs at least one', () => {
    const base = DEFAULT_SCHOOL_SETTINGS.academics;
    expect(
      academicsSettingsSchema.parse({ ...base, workingDays: [5, 1, 1, 3] })
        .workingDays,
    ).toEqual([1, 3, 5]);
    expect(
      academicsSettingsSchema.safeParse({ ...base, workingDays: [7] }).success,
    ).toBe(false);
    expect(
      academicsSettingsSchema.safeParse({ ...base, workingDays: [] }).success,
    ).toBe(false);
  });
});
