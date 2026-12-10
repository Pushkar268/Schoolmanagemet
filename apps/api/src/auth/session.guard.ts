import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import { IS_PUBLIC } from '../common/decorators.js';
import type { AppRequest } from '../common/request-context.js';
import { AUTH, type Auth } from './auth.js';

/** Loads the session for every request and rejects anonymous callers. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(AUTH) private readonly auth: Auth,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const result = await this.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (result) request.auth = { user: result.user, session: result.session };

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    if (!request.auth) throw new UnauthorizedException('Please sign in');
    return true;
  }
}
