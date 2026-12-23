import { ForbiddenException } from '@nestjs/common';
import type { Request, Response } from 'express';

export const sessionCookie = 'galilei_session';

export function browserSessionToken(request: Request) {
  const matches =
    request.headers.cookie
      ?.split(';')
      .map((item) => item.trim())
      .filter((item) => item.startsWith(sessionCookie + '=')) ?? [];
  if (matches.length !== 1) return null;
  const token = matches[0].slice(sessionCookie.length + 1);
  return /^[\w.-]+$/u.test(token) && token.length <= 4096 ? token : null;
}

export function assertBrowserOrigin(request: Request) {
  // Fetch Metadata is set by browsers and unavailable to page scripts.
  if (request.get('Sec-Fetch-Site') !== 'same-origin')
    throw new ForbiddenException(
      'La sesión del navegador requiere el mismo origen.',
    );
}

export function browserSessionCookie(response: Response, token?: string) {
  const options = {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: response.req.secure || process.env.NODE_ENV === 'production',
    path: '/',
  };
  if (token) response.cookie(sessionCookie, token, options);
  else response.clearCookie(sessionCookie, options);
  response.setHeader('Cache-Control', 'no-store');
}
