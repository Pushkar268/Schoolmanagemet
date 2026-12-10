import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import {
  createScopedClient,
  runTenantTransaction,
  type ScopedClient,
  type TenantContext,
  type TenantTransaction,
  type TenantTransactionOptions,
} from './tenancy.js';

/**
 * The API's database connection. It connects as the restricted school_app
 * role, so Row-Level Security applies to every query.
 *
 * Use forTenant() for anything that touches school data. The unscoped client
 * (this service itself) is only for platform-wide tables: schools, users and
 * the sign-in tables.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({
      adapter: new PrismaPg({ connectionString: config.APP_DATABASE_URL }),
    });
  }

  forTenant(ctx: TenantContext): ScopedClient {
    return createScopedClient(this, ctx);
  }

  /** One all-or-nothing unit of work for one school (ADR-004). */
  inTenantTransaction<T>(
    ctx: TenantContext,
    fn: (tx: TenantTransaction) => Promise<T>,
    options?: TenantTransactionOptions,
  ): Promise<T> {
    return runTenantTransaction(this, ctx, fn, options);
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
