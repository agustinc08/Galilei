import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { sessionCookie } from '../browser-session';

it.each([true, false])(
  'applies private cache policy before authorization when public=%s',
  (isPublic) => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(isPublic);
    const response = { setHeader: jest.fn() };
    const request = {
      method: 'POST',
      headers: { cookie: sessionCookie + '=test' },
      get: () => 'cross-site',
    };
    const context = {
      getHandler: () => null,
      getClass: () => null,
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ExecutionContext;
    const guard = new JwtAuthGuard(reflector);
    if (isPublic) {
      expect(guard.canActivate(context)).toBe(true);
      expect(response.setHeader).not.toHaveBeenCalled();
    } else {
      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(response.setHeader).toHaveBeenCalledWith(
        'Cache-Control',
        'private, no-store',
      );
    }
  },
);
