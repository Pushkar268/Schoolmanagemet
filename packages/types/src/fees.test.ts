import { describe, expect, it } from 'vitest';
import { formatPaise, rupeesToPaise } from './fees.js';
import { hasPermission } from './permissions.js';

describe('money', () => {
  it('formats paise as rupees with Indian grouping', () => {
    expect(formatPaise(0)).toBe('₹0.00');
    expect(formatPaise(5)).toBe('₹0.05');
    expect(formatPaise(123456)).toBe('₹1,234.56');
    expect(formatPaise(123456789)).toBe('₹12,34,567.89');
    expect(formatPaise(-2500)).toBe('-₹25.00');
  });

  it('reads rupee amounts typed by people', () => {
    expect(rupeesToPaise('1234.5')).toBe(123450);
    expect(rupeesToPaise('12,500')).toBe(1250000);
    expect(rupeesToPaise(' 0.05 ')).toBe(5);
    expect(rupeesToPaise('1.234')).toBeNull();
    expect(rupeesToPaise('-5')).toBeNull();
    expect(rupeesToPaise('abc')).toBeNull();
  });
});

describe('fee permissions', () => {
  it('lets parents pay but not collect, refund or set structures', () => {
    expect(hasPermission(['parent'], 'fees.pay')).toBe(true);
    expect(hasPermission(['parent'], 'fees.refund')).toBe(false);
    expect(hasPermission(['parent'], 'fees.structure.manage')).toBe(false);
  });

  it('keeps refunds with accounts, away from front office', () => {
    expect(hasPermission(['back_office'], 'fees.refund')).toBe(true);
    expect(hasPermission(['front_office'], 'fees.refund')).toBe(false);
    expect(hasPermission(['front_office'], 'fees.collect')).toBe(true);
  });
});
