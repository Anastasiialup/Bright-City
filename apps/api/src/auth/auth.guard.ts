import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError, forbidden } from '../common/errors.js';
import { config } from '../config.js';
import type { User } from '../db/schema.js';
import { SessionService, SESSION_COOKIE } from './session.service.js';

export type AuthedRequest = Request & { user?: User };
type Role = User['role'];

/** Без аргументів — будь-який увійшовший користувач. Адміністратор проходить скрізь. */
export const Auth = (...roles: Role[]) => SetMetadata('roles', roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthedRequest>().user);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly sessions: SessionService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();

    // Захист від CSRF: браузер завжди надсилає Origin зі змінювальними запитами.
    const origin = req.headers.origin;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && origin !== config.siteUrl) throw forbidden();

    const token = req.cookies?.[SESSION_COOKIE];
    if (token) req.user = await this.sessions.find(token);

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>('roles', [ctx.getHandler(), ctx.getClass()]);
    if (!roles) return true;
    if (!req.user) throw new ApiError(401, 'unauthorized');
    if (roles.length && req.user.role !== 'admin' && !roles.includes(req.user.role)) throw forbidden();
    return true;
  }
}
