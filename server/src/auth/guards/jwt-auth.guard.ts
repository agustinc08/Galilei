import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ExtractJwt } from 'passport-jwt';
import { IS_PUBLIC_KEY } from '../constants';
import type { Request, Response } from 'express';
import { assertBrowserOrigin, browserSessionToken } from '../browser-session';
const readBearerToken = ExtractJwt.fromAuthHeaderAsBearerToken();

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
    const http = context.switchToHttp();
    http
      .getResponse<Response>()
      .setHeader('Cache-Control', 'private, no-store');
    const request = http.getRequest<Request>();
    if (
      !readBearerToken(request) &&
      browserSessionToken(request) &&
      !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
    )
      assertBrowserOrigin(request);

    return super.canActivate(context);
  }
}
