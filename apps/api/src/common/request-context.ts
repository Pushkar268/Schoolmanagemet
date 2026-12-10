import type { Permission, SchoolRole } from '@school/types';
import type { Request } from 'express';
import type { AuthSession, AuthUser } from '../auth/auth.js';
import type { ScopedClient } from '../database/tenancy.js';

export interface SchoolContext {
  school: { id: string; slug: string; name: string };
  roles: SchoolRole[];
  permissions: Permission[];
  /** Database client bound to this school and this person. */
  db: ScopedClient;
}

export interface AppRequest extends Request {
  auth?: { user: AuthUser; session: AuthSession['session'] };
  schoolContext?: SchoolContext;
}
