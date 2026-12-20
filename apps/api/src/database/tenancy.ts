import type { PrismaClient } from '../generated/prisma/client.js';

/**
 * Tenant isolation, layer 1: the application.
 *
 * Every request that touches school data uses a client made by
 * createScopedClient(). It does two things on every query:
 *   1. adds `schoolId` to the filter (or to the data, for creates) of models
 *      listed in TENANT_MODELS, so code never filters by school by hand;
 *   2. runs the query in a transaction that first sets app.school_id,
 *      app.user_id and app.platform_admin, which the PostgreSQL Row-Level
 *      Security policies (layer 2) read.
 *
 * Add every new model that has a school_id column to TENANT_MODELS, and give
 * its table an RLS policy in its migration.
 */
export const TENANT_MODELS: ReadonlySet<string> = new Set([
  'Membership',
  'SchoolModule',
  'AuditLog',
  'AcademicYear',
  'SchoolClass',
  'Section',
  'Enquiry',
  'Application',
  'Student',
  'Guardian',
  'StudentGuardian',
  'Enrolment',
  'Document',
  'SchoolCounter',
  'FeeHead',
  'FeeStructure',
  'FeeInstalment',
  'FeeStructureItem',
  'FeeConcession',
  'Invoice',
  'InvoiceLine',
  'Payment',
  'PaymentAllocation',
  'PaymentReversal',
  'PaymentOrder',
  'PaymentOrderInvoice',
  'GatewayEvent',
  'PaymentGatewaySetting',
  'Subject',
  'TeachingAssignment',
  'Period',
  'TimetableSlot',
  'AttendanceRegister',
  'AttendanceEntry',
  'Exam',
  'ExamPaper',
  'Mark',
  'SchoolSetting',
]);

export interface TenantContext {
  schoolId?: string | null;
  userId?: string | null;
  /** Only for audited platform-admin work across schools. */
  platformAdmin?: boolean;
}

type Args = Record<string, unknown> & {
  where?: unknown;
  data?: unknown;
  create?: unknown;
};

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
  'upsert',
]);

function withSchool(data: unknown, schoolId: string): unknown {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    if (record.schoolId !== undefined && record.schoolId !== schoolId) {
      throw new Error('Refusing to write a row for a different school');
    }
    if ('school' in record) return record;
    return { ...record, schoolId };
  }
  return data;
}

/** Adds the school filter and school id to one query's arguments. */
export function scopeArgs(
  model: string | undefined,
  operation: string,
  args: Args | undefined,
  schoolId: string | null | undefined,
): Args | undefined {
  if (!model || !schoolId || !TENANT_MODELS.has(model)) return args;
  const scoped: Args = { ...args };

  if (WHERE_OPERATIONS.has(operation)) {
    scoped.where = { ...(scoped.where as object | undefined), schoolId };
  }
  if (operation === 'create' || operation === 'upsert') {
    if (operation === 'create') scoped.data = withSchool(scoped.data, schoolId);
    if (operation === 'upsert')
      scoped.create = withSchool(scoped.create, schoolId);
  }
  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    const rows = scoped.data;
    scoped.data = Array.isArray(rows)
      ? rows.map((row) => withSchool(row, schoolId))
      : withSchool(rows, schoolId);
  }
  return scoped;
}

/**
 * A Prisma client bound to one school and one person. Safe to create per
 * request. Interactive transactions ($transaction with a callback) are not
 * scoped by this extension: use setTenantSettings() inside them.
 */
export function createScopedClient(base: PrismaClient, ctx: TenantContext) {
  return base.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const scoped = scopeArgs(
            model,
            operation,
            args as Args,
            ctx.schoolId,
          );
          const [, result] = await base.$transaction([
            tenantSettingsQuery(base, ctx),
            query(scoped as typeof args),
          ]);
          return result;
        },
      },
    },
  });
}

export type ScopedClient = ReturnType<typeof createScopedClient>;

function tenantSettingsQuery(
  db: Pick<PrismaClient, '$executeRaw'>,
  ctx: TenantContext,
) {
  return db.$executeRaw`SELECT
    set_config('app.school_id', ${ctx.schoolId ?? ''}, true),
    set_config('app.user_id', ${ctx.userId ?? ''}, true),
    set_config('app.platform_admin', ${ctx.platformAdmin ? 'on' : ''}, true)`;
}

/** A client inside an interactive transaction. */
export type TenantTransaction = Parameters<
  Parameters<PrismaClient['$transaction']>[0]
>[0];

/**
 * Runs fn in one interactive transaction with the tenant settings set first,
 * so Row-Level Security applies to every statement inside it. The school
 * filter is NOT added automatically here: writes must set schoolId
 * themselves (RLS refuses any other school), and reads are limited to the
 * school by RLS.
 */
export async function runTenantTransaction<T>(
  base: PrismaClient,
  ctx: TenantContext,
  fn: (tx: TenantTransaction) => Promise<T>,
  options?: TenantTransactionOptions,
): Promise<T> {
  if (!ctx.schoolId) throw new Error('A tenant transaction needs a school');
  return base.$transaction(
    async (tx) => {
      await setTenantSettings(tx, ctx);
      return fn(tx);
    },
    { timeout: options?.timeoutMs ?? 5_000, maxWait: 5_000 },
  );
}

export interface TenantTransactionOptions {
  /** For bulk work such as a year of invoices; the default is 5 seconds. */
  timeoutMs?: number;
}

/** For use as the first statement of an interactive transaction. */
export async function setTenantSettings(
  tx: Pick<PrismaClient, '$executeRaw'>,
  ctx: TenantContext,
): Promise<void> {
  await tenantSettingsQuery(tx, ctx);
}
