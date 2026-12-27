import type { NextFunction, Request, Response } from 'express';
import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  type NestInterceptor,
} from '@nestjs/common';

type Bucket = { count: number; resetAt: number };
type Category =
  'auth' | 'search' | 'matches' | 'download' | 'upload' | 'ocr' | 'report';
const maxBuckets = 10_000;
const limitedBody = {
  statusCode: 429,
  code: 'RATE_LIMITED',
  message: 'Demasiadas solicitudes. Esperá antes de reintentar.',
};

export class LocalApiRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly windowMs: number;
  private readonly enabled: boolean;
  private readonly limits: Record<Category, number>;
  private nextPruneAt = 0;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.windowMs = positiveInteger(env.API_RATE_LIMIT_WINDOW_MS, 60_000);
    this.enabled = env.API_RATE_LIMIT_ENABLED !== 'false';
    this.limits = {
      auth: positiveInteger(env.API_RATE_LIMIT_AUTH_MAX, 30),
      search: positiveInteger(env.API_RATE_LIMIT_SEARCH_MAX, 120),
      matches: positiveInteger(env.API_RATE_LIMIT_MATCHES_MAX, 120),
      download: positiveInteger(env.API_RATE_LIMIT_DOWNLOAD_MAX, 120),
      upload: positiveInteger(env.API_RATE_LIMIT_UPLOAD_MAX, 60),
      ocr: positiveInteger(env.API_RATE_LIMIT_OCR_MAX, 15),
      report: positiveInteger(env.API_RATE_LIMIT_REPORT_MAX, 15),
    };
  }

  middleware() {
    return (request: Request, response: Response, next: NextFunction) => {
      if (!this.enabled) return next();
      if (!isAnonymousRoute(request)) return next();
      const delay = this.consume(
        request,
        `ip:${request.ip ?? request.socket.remoteAddress ?? 'unknown'}`,
      );
      if (!delay) return next();
      response.setHeader('Retry-After', String(delay));
      response.status(429).json(limitedBody);
    };
  }

  authenticated(): NestInterceptor {
    return {
      intercept: (context: ExecutionContext, next: CallHandler) => {
        const http = context.switchToHttp();
        const request = http.getRequest<Request & { user?: { id: number } }>();
        const id = request.user?.id;
        if (!this.enabled || !id || isAnonymousRoute(request))
          return next.handle();
        const delay = this.consume(request, `user:${id}`);
        if (!delay) return next.handle();
        http.getResponse<Response>().setHeader('Retry-After', String(delay));
        throw new HttpException(limitedBody, 429);
      },
    };
  }

  private consume(request: Request, identity: string) {
    const category = classifyRequest(request);
    if (!category) return 0;
    const now = Date.now();
    const key = `${identity}:${category}`;
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (!bucket && this.buckets.size >= maxBuckets) {
        if (now >= this.nextPruneAt) {
          this.prune(now);
          this.nextPruneAt = now + 1_000;
        }
        if (this.buckets.size >= maxBuckets)
          return Math.ceil(this.windowMs / 1000);
      }
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }
    if (bucket.count < this.limits[category]) {
      bucket.count += 1;
      return 0;
    }
    return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  }

  private prune(now: number) {
    for (const [key, bucket] of this.buckets)
      if (bucket.resetAt <= now) this.buckets.delete(key);
  }
}

function isAnonymousRoute(request: Request) {
  const path = normalizedPath(request);
  return (
    path === '/api/auth/login' ||
    path.startsWith('/api/public/') ||
    path === '/api/busqueda/publica' ||
    path === '/api/estadisticas/eventos/share-link'
  );
}

function normalizedPath(request: Pick<Request, 'path'>) {
  return request.path.toLowerCase().replace(/\/+$/u, '');
}

export function classifyRequest(
  request: Pick<Request, 'method' | 'path'>,
): Category | null {
  const path = normalizedPath(request);
  if (request.method === 'POST' && path === '/api/auth/login') return 'auth';
  if (
    request.method === 'POST' &&
    ['/api/auth/change-password', '/api/auth/logout'].includes(path)
  )
    return 'auth';
  const privateDocuments =
    /^\/api\/(?:personal|workspaces\/[^/]+)\/(.+)$/u.exec(path)?.[1];
  if (request.method === 'POST') {
    if (
      privateDocuments &&
      /^documents\/(?:upload|folder-upload)$/u.test(privateDocuments)
    )
      return 'upload';
    if (privateDocuments && /^documents\/[^/]+\/ocr$/u.test(privateDocuments))
      return 'ocr';
    if (path === '/api/reportes-problemas') return 'report';
    if (
      path === '/api/public/eventos' ||
      path === '/api/estadisticas/eventos/share-link'
    )
      return 'report';
  }
  if (
    (request.method === 'GET' || request.method === 'HEAD') &&
    privateDocuments
  ) {
    if (
      /^search(?:\/|$)/u.test(privateDocuments) ||
      privateDocuments === 'documents' ||
      privateDocuments === 'folders'
    )
      return 'search';
    if (/^documents\/[^/]+\/(?:matches|structure)$/u.test(privateDocuments))
      return 'matches';
    if (/^documents\/[^/]+\/file$/u.test(privateDocuments)) return 'download';
  }
  if (
    (request.method === 'GET' || request.method === 'HEAD') &&
    (path.startsWith('/api/busqueda/') ||
      path === '/api/public/busqueda' ||
      path.startsWith('/api/public/busqueda/'))
  )
    return 'search';
  if (
    (request.method === 'GET' || request.method === 'HEAD') &&
    (/^\/api\/(?:public\/)?corpus\/documents\/[^/]+\/matches$/u.test(path) ||
      /^\/api\/public\/sentencias\/[^/]+\/coincidencias$/u.test(path))
  )
    return 'matches';
  if (
    (request.method === 'GET' || request.method === 'HEAD') &&
    (/^\/api\/(?:public\/)?corpus\/documents\/[^/]+\/file$/u.test(path) ||
      /^\/api\/(?:public\/)?sentencias\/[^/]+\/pdf$/u.test(path))
  )
    return 'download';
  return null;
}

function positiveInteger(value: string | undefined, fallback: number) {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}
