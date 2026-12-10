import { describe, expect, it } from 'vitest';
import {
  addMemberSchema,
  phoneNumberSchema,
  schoolSlugSchema,
} from './index.js';

describe('phoneNumberSchema', () => {
  it('accepts a 10-digit number and adds +91', () => {
    expect(phoneNumberSchema.parse('98765 43210')).toBe('+919876543210');
  });
  it('accepts E.164', () => {
    expect(phoneNumberSchema.parse('+919876543210')).toBe('+919876543210');
  });
  it('rejects numbers that cannot be Indian mobiles', () => {
    expect(phoneNumberSchema.safeParse('12345').success).toBe(false);
    expect(phoneNumberSchema.safeParse('5876543210').success).toBe(false);
  });
});

describe('schoolSlugSchema', () => {
  it('lowercases and accepts hyphens', () => {
    expect(schoolSlugSchema.parse('DPS-Noida')).toBe('dps-noida');
  });
  it('rejects leading hyphens and spaces', () => {
    expect(schoolSlugSchema.safeParse('-dps').success).toBe(false);
    expect(schoolSlugSchema.safeParse('dps noida').success).toBe(false);
  });
});

describe('addMemberSchema', () => {
  it('needs exactly one of email or phone', () => {
    expect(
      addMemberSchema.safeParse({ name: 'Asha', role: 'teacher' }).success,
    ).toBe(false);
    expect(
      addMemberSchema.safeParse({
        name: 'Asha',
        role: 'teacher',
        email: 'a@b.in',
      }).success,
    ).toBe(true);
    expect(
      addMemberSchema.safeParse({
        name: 'Ravi',
        role: 'parent',
        email: 'a@b.in',
        phoneNumber: '9876543210',
      }).success,
    ).toBe(false);
  });
});
