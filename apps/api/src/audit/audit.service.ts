import { Injectable } from '@nestjs/common';
import type { AppRequest } from '../common/request-context.js';
import type { ScopedClient, TenantTransaction } from '../database/tenancy.js';
import type { Prisma } from '../generated/prisma/client.js';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}

/**
 * Records who changed what, when and from where. Call it for every change to
 * money, marks, admissions and roles. The API's database role can insert
 * audit rows but never update or delete them.
 */
@Injectable()
export class AuditService {
  async record(
    db: ScopedClient,
    request: AppRequest,
    entry: AuditEntry,
    schoolId?: string,
  ): Promise<void> {
    await db.auditLog.create({
      data: {
        ...(schoolId ? { schoolId } : {}),
        actorUserId: request.auth?.user.id ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        before: entry.before,
        after: entry.after,
        ipAddress: request.ip ?? null,
        userAgent: request.headers['user-agent'] ?? null,
      },
    });
  }

  /**
   * The same, inside ctx.transaction(), so the entry commits with the change.
   * Without a request (a payment gateway's webhook) there is no actor.
   */
  async recordInTransaction(
    tx: TenantTransaction,
    request: AppRequest | null,
    entry: AuditEntry,
    schoolId: string,
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        schoolId,
        actorUserId: request?.auth?.user.id ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        before: entry.before,
        after: entry.after,
        ipAddress: request?.ip ?? null,
        userAgent: request?.headers['user-agent'] ?? null,
      },
    });
  }
}
