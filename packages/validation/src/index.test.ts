import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  updateProfileSchema,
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

describe('profile schemas', () => {
  it('checks the new password is typed twice and differs', () => {
    const ok = {
      currentPassword: 'old-password',
      newPassword: 'new-password',
      confirmPassword: 'new-password',
    };
    expect(changePasswordSchema.safeParse(ok).success).toBe(true);
    expect(
      changePasswordSchema.safeParse({ ...ok, confirmPassword: 'other-one' })
        .success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        ...ok,
        newPassword: 'old-password',
        confirmPassword: 'old-password',
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        ...ok,
        newPassword: 'short',
        confirmPassword: 'short',
      }).success,
    ).toBe(false);
  });

  it('trims the name and needs two characters', () => {
    expect(updateProfileSchema.parse({ name: '  Asha  ' }).name).toBe('Asha');
    expect(updateProfileSchema.safeParse({ name: 'A' }).success).toBe(false);
  });
});
