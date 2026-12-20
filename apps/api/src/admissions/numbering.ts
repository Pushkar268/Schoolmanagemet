import type { TenantTransaction } from '../database/tenancy.js';

/**
 * The next value of a per-school counter. One INSERT ... ON CONFLICT
 * statement, so two admissions at the same moment never get the same number
 * (the row is locked until the transaction ends).
 */
export async function nextCounterValue(
  tx: TenantTransaction,
  schoolId: string,
  key: string,
): Promise<number> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO school_counters (school_id, key, value)
    VALUES (${schoolId}::uuid, ${key}, 1)
    ON CONFLICT (school_id, key)
      DO UPDATE SET value = school_counters.value + 1
    RETURNING value`;
  const value = rows[0]?.value;
  if (value === undefined) throw new Error('Counter did not return a value');
  return Number(value);
}

/**
 * Admission number: the school's prefix (settings, ADR-008), the start year
 * of the academic year and a sequence: 2026-0001, or DPS-2026-0001.
 */
export function formatAdmissionNumber(
  yearStart: Date,
  sequence: number,
  prefix = '',
): string {
  return `${prefix}${yearSequence(yearStart, sequence)}`;
}

/** Application number: APP-2026-0001. */
export function formatApplicationNumber(
  yearStart: Date,
  sequence: number,
): string {
  return `APP-${yearSequence(yearStart, sequence)}`;
}

function yearSequence(yearStart: Date, sequence: number): string {
  return `${yearStart.getUTCFullYear()}-${String(sequence).padStart(4, '0')}`;
}
