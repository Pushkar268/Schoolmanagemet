import {
  AllocationError,
  financialYear,
  formatInvoiceNumber,
  formatReceiptNumber,
  invoiceStatusFor,
  isPastGrace,
  planAllocation,
  planReversal,
  priceInvoice,
} from './pricing.js';

const tuition = {
  feeHeadId: 'tuition',
  description: 'Tuition',
  amountPaise: 500000,
};
const transport = {
  feeHeadId: 'transport',
  description: 'Transport',
  amountPaise: 150000,
};

describe('priceInvoice', () => {
  it('prices lines without concessions', () => {
    const p = priceInvoice([tuition, transport], []);
    expect(p.totalPaise).toBe(650000);
    expect(p.concessionPaise).toBe(0);
  });

  it('applies a percentage to one head only', () => {
    const p = priceInvoice(
      [tuition, transport],
      [{ feeHeadId: 'tuition', kind: 'percent', value: 10 }],
    );
    expect(p.lines.map((l) => l.concessionPaise)).toEqual([50000, 0]);
  });

  it('rounds a percentage down to the paisa', () => {
    const p = priceInvoice(
      [{ feeHeadId: 'x', description: 'X', amountPaise: 999 }],
      [{ feeHeadId: null, kind: 'percent', value: 33 }],
    );
    expect(p.concessionPaise).toBe(329);
  });

  it('spreads a fixed concession for all heads in line order', () => {
    const p = priceInvoice(
      [tuition, transport],
      [{ feeHeadId: null, kind: 'fixed', value: 550000 }],
    );
    expect(p.lines.map((l) => l.concessionPaise)).toEqual([500000, 50000]);
  });

  it('never discounts a line below zero, however concessions stack', () => {
    const p = priceInvoice(
      [tuition, transport],
      [
        { feeHeadId: 'tuition', kind: 'percent', value: 60 },
        { feeHeadId: 'tuition', kind: 'percent', value: 60 },
        { feeHeadId: 'tuition', kind: 'fixed', value: 999999 },
      ],
    );
    expect(p.lines[0]!.concessionPaise).toBe(500000);
    expect(p.lines[1]!.concessionPaise).toBe(0);
  });
});

describe('invoiceStatusFor', () => {
  const base = { totalPaise: 1000, concessionPaise: 0, finePaise: 0 };
  it('follows what is paid', () => {
    expect(invoiceStatusFor({ ...base, paidPaise: 0 })).toBe('issued');
    expect(invoiceStatusFor({ ...base, paidPaise: 1 })).toBe('partially_paid');
    expect(invoiceStatusFor({ ...base, paidPaise: 1000 })).toBe('paid');
  });
  it('treats a fully waived invoice as paid', () => {
    expect(
      invoiceStatusFor({ ...base, concessionPaise: 1000, paidPaise: 0 }),
    ).toBe('paid');
  });
  it('reopens a paid invoice when a fine is added', () => {
    expect(invoiceStatusFor({ ...base, finePaise: 100, paidPaise: 1000 })).toBe(
      'partially_paid',
    );
  });
});

describe('planAllocation', () => {
  const invoices = [
    { id: 'a', balancePaise: 1000 },
    { id: 'b', balancePaise: 0 },
    { id: 'c', balancePaise: 500 },
  ];
  it('fills invoices in order and skips paid ones', () => {
    expect(planAllocation(invoices, 1200)).toEqual([
      { invoiceId: 'a', amountPaise: 1000 },
      { invoiceId: 'c', amountPaise: 200 },
    ]);
  });
  it('refuses more than is owed', () => {
    expect(() => planAllocation(invoices, 1501)).toThrow(AllocationError);
    expect(() => planAllocation(invoices, 0)).toThrow(AllocationError);
  });
});

describe('planReversal', () => {
  const allocations = [
    {
      id: '1',
      invoiceId: 'a',
      amountPaise: 1000,
      reversedPaise: 0,
      sortOrder: 0,
    },
    {
      id: '2',
      invoiceId: 'c',
      amountPaise: 500,
      reversedPaise: 100,
      sortOrder: 1,
    },
  ];
  it('takes money back from the newest allocation first', () => {
    expect(planReversal(allocations, 600)).toEqual([
      { allocationId: '2', invoiceId: 'c', amountPaise: 400 },
      { allocationId: '1', invoiceId: 'a', amountPaise: 200 },
    ]);
  });
  it('refuses more than is left', () => {
    expect(() => planReversal(allocations, 1401)).toThrow(AllocationError);
  });
});

describe('dates and numbers', () => {
  it('fines only after the grace days', () => {
    expect(isPastGrace('2026-04-10', 5, '2026-04-15')).toBe(false);
    expect(isPastGrace('2026-04-10', 5, '2026-04-16')).toBe(true);
    expect(isPastGrace('2026-04-30', 0, '2026-05-01')).toBe(true);
  });
  it('uses the Indian financial year', () => {
    expect(financialYear('2026-04-01')).toBe('2026-27');
    expect(financialYear('2027-03-31')).toBe('2026-27');
    expect(financialYear('2099-12-31')).toBe('2099-00');
  });
  it('formats receipt and invoice numbers', () => {
    expect(formatReceiptNumber('2026-27', 42)).toBe('RCT/2026-27/000042');
    expect(formatInvoiceNumber('2026-27', 7)).toBe('INV/2026-27/00007');
  });
});
