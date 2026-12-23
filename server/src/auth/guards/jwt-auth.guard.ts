import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../constants';
import type { Request } from 'express';
import { assertBrowserOrigin, browserSessionToken } from '../browser-session';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest<Request>();
    if (
      !request.headers.authorization &&
      browserSessionToken(request) &&
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
    )
      assertBrowserOrigin(request);

    return super.canActivate(context);
  }
}
