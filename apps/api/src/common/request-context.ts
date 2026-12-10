import type { Permission, SchoolRole } from '@school/types';
import type { Request } from 'express';
import type { AuthSession, AuthUser } from '../auth/auth.js';
import type {
  ScopedClient,
  TenantTransaction,
  TenantTransactionOptions,
} from '../database/tenancy.js';

export interface SchoolContext {
  school: { id: string; slug: string; name: string };
  roles: SchoolRole[];
  permissions: Permission[];
  /** The signed-in person's user id. */
  userId: string;
  /** Database client bound to this school and this person. */
  db: ScopedClient;
  /**
   * Several writes as one transaction, under Row-Level Security for this
   * school. Inside it, set schoolId on every create yourself.
   */
  transaction<T>(
    fn: (tx: TenantTransaction) => Promise<T>,
    options?: TenantTransactionOptions,
  ): Promise<T>;
}

export interface AppRequest extends Request {
  auth?: { user: AuthUser; session: AuthSession['session'] };
  schoolContext?: SchoolContext;
}
