import type { SchoolSettings } from '@school/types';
import { parseSchoolSettings } from '@school/validation';
import type { ScopedClient, TenantTransaction } from '../database/tenancy.js';

/**
 * One school's policy (ADR-008), with defaults for anything not set. Works
 * with the request's scoped client or inside a tenant transaction.
 */
export async function readSchoolSettings(
  db: ScopedClient | TenantTransaction,
  schoolId: string,
): Promise<SchoolSettings> {
  const row = await (db as TenantTransaction).schoolSetting.findUnique({
    where: { schoolId },
  });
  return parseSchoolSettings(row ?? {});
}
