import { describe, expect, it } from 'vitest';
import {
  academicYearSchema,
  applicationSchema,
  enquirySchema,
  updateEnquirySchema,
} from './index.js';

const YEAR = '00000000-0000-4000-8000-000000000001';
const CLASS = '00000000-0000-4000-8000-000000000002';

const application = {
  firstName: 'Aarav',
  dateOfBirth: '2020-04-01',
  gender: 'male',
  classId: CLASS,
  academicYearId: YEAR,
  guardians: [
    { name: 'Rohit Sharma', relation: 'father', phoneNumber: '9876543210' },
    {
      name: 'Neha Sharma',
      relation: 'mother',
      phoneNumber: '9876543211',
      isPrimary: true,
    },
  ],
};

describe('applicationSchema', () => {
  it('normalises numbers and keeps exactly one primary guardian', () => {
    const parsed = applicationSchema.parse(application);
    expect(parsed.guardians.map((g) => g.phoneNumber)).toEqual([
      '+919876543210',
      '+919876543211',
    ]);
    expect(parsed.guardians.map((g) => g.isPrimary)).toEqual([false, true]);
  });

  it('makes the first guardian primary when none is marked', () => {
    const parsed = applicationSchema.parse({
      ...application,
      guardians: [application.guardians[0]],
    });
    expect(parsed.guardians[0]?.isPrimary).toBe(true);
  });

  it('needs a guardian, a real date and distinct numbers', () => {
    expect(
      applicationSchema.safeParse({ ...application, guardians: [] }).success,
    ).toBe(false);
    expect(
      applicationSchema.safeParse({ ...application, dateOfBirth: '01/04/2020' })
        .success,
    ).toBe(false);
    expect(
      applicationSchema.safeParse({
        ...application,
        guardians: [application.guardians[0], application.guardians[0]],
      }).success,
    ).toBe(false);
  });

  it('turns empty optional text into null', () => {
    const parsed = applicationSchema.parse({ ...application, address: ' ' });
    expect(parsed.address).toBeNull();
  });
});

describe('enquirySchema', () => {
  it('defaults the source to walk-in', () => {
    const parsed = enquirySchema.parse({
      childName: 'Kiara',
      guardianName: 'Asha',
      phoneNumber: '+919812345678',
    });
    expect(parsed.source).toBe('walk_in');
  });

  it('does not let a person mark an enquiry converted by hand', () => {
    expect(updateEnquirySchema.safeParse({ status: 'converted' }).success).toBe(
      false,
    );
    expect(updateEnquirySchema.safeParse({ status: 'closed' }).success).toBe(
      true,
    );
  });
});

describe('academicYearSchema', () => {
  it('needs the end after the start', () => {
    expect(
      academicYearSchema.safeParse({
        name: '2026-27',
        startDate: '2027-03-31',
        endDate: '2026-04-01',
      }).success,
    ).toBe(false);
  });
});
