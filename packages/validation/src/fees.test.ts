import { describe, expect, it } from 'vitest';
import {
  concessionSchema,
  counterPaymentSchema,
  gatewaySettingsSchema,
  reversalSchema,
} from './fees.js';

const ID = '00000000-0000-4000-8000-000000000000';

describe('counter payments', () => {
  it('accepts cash with no reference', () => {
    const r = counterPaymentSchema.safeParse({
      studentId: ID,
      amountPaise: 150000,
      method: 'cash',
    });
    expect(r.success).toBe(true);
  });

  it('needs a number and bank for a cheque', () => {
    const r = counterPaymentSchema.safeParse({
      studentId: ID,
      amountPaise: 150000,
      method: 'cheque',
    });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['reference', 'bankName']));
  });

  it('refuses fractions of paise, zero and online', () => {
    for (const bad of [
      { amountPaise: 10.5, method: 'cash' },
      { amountPaise: 0, method: 'cash' },
      { amountPaise: 100, method: 'online' },
    ]) {
      expect(
        counterPaymentSchema.safeParse({ studentId: ID, ...bad }).success,
      ).toBe(false);
    }
  });
});

describe('concessions', () => {
  it('caps a percentage at 100', () => {
    const base = {
      studentId: ID,
      academicYearId: ID,
      category: 'merit',
      kind: 'percent',
      reason: 'Topper',
    };
    expect(concessionSchema.safeParse({ ...base, value: 100 }).success).toBe(
      true,
    );
    expect(concessionSchema.safeParse({ ...base, value: 101 }).success).toBe(
      false,
    );
  });
});

describe('reversals', () => {
  it('needs an amount for a refund but not for a bounced cheque', () => {
    expect(
      reversalSchema.safeParse({ kind: 'refund', reason: 'Left school' })
        .success,
    ).toBe(false);
    expect(
      reversalSchema.safeParse({ kind: 'cheque_bounced', reason: 'Bounced' })
        .success,
    ).toBe(true);
  });
});

describe('gateway settings', () => {
  it('accepts Razorpay test keys and refuses anything else as a key id', () => {
    expect(
      gatewaySettingsSchema.safeParse({
        provider: 'razorpay',
        enabled: true,
        keyId: 'rzp_test_AbCdEf123456',
        keySecret: 'secret-secret',
        webhookSecret: 'whsec-secret',
      }).success,
    ).toBe(true);
    expect(
      gatewaySettingsSchema.safeParse({
        provider: 'razorpay',
        enabled: true,
        keyId: 'abc',
      }).success,
    ).toBe(false);
  });
});
