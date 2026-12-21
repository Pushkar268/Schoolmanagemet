import {
  ForbiddenException,
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppRequest } from '../common/request-context.js';

/** Metadata: the platform route is also open to the support team (ADR-009). */
export const ALLOW_SUPPORT = 'platformAllowSupport';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const user = request.auth?.user;
    if (user?.isPlatformAdmin) return true;
    const allowSupport = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOW_SUPPORT,
      [context.getHandler(), context.getClass()],
    );
    if (allowSupport && user?.isSupportStaff) return true;
    throw new ForbiddenException('Platform admins only');
  }
}
