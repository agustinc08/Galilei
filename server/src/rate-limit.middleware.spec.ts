import { classifyRequest, LocalApiRateLimiter } from './rate-limit.middleware';
import { of } from 'rxjs';

function invoke(
  limiter: LocalApiRateLimiter,
  path = '/api/public/busqueda',
  method = 'GET',
) {
  const request = {
    path,
    method,
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
  };
  const state: {
    status?: number;
    headers: Record<string, string>;
    body?: unknown;
    next: boolean;
  } = { headers: {}, next: false };
  const response = {
    setHeader: (name: string, value: string) => {
      state.headers[name] = value;
    },
    status: (status: number) => {
      state.status = status;
      return response;
    },
    json: (body: unknown) => {
      state.body = body;
      return response;
    },
  };
  limiter.middleware()(
    request as never,
    response as never,
    (() => {
      state.next = true;
    }) as never,
  );
  return state;
}

describe('LocalApiRateLimiter', () => {
  it('limits by route category and returns Retry-After without exposing request data', () => {
    const limiter = new LocalApiRateLimiter({
      API_RATE_LIMIT_SEARCH_MAX: '1',
      API_RATE_LIMIT_AUTH_MAX: '1',
    });
    expect(invoke(limiter).next).toBe(true);
    const rejected = invoke(limiter);
    expect(rejected.status).toBe(429);
    expect(Number(rejected.headers['Retry-After'])).toBeGreaterThan(0);
    expect(rejected.body).toEqual({
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: 'Demasiadas solicitudes. Esperá antes de reintentar.',
    });
    expect(invoke(limiter, '/api/auth/login', 'POST').next).toBe(true);
  });

  it('can be disabled through its configuration', () => {
    const limiter = new LocalApiRateLimiter({
      API_RATE_LIMIT_ENABLED: 'false',
      API_RATE_LIMIT_SEARCH_MAX: '1',
    });
    expect(invoke(limiter).next).toBe(true);
    expect(invoke(limiter).next).toBe(true);
  });

  it('uses the verified user ID for private routes behind the same proxy', () => {
    const limiter = new LocalApiRateLimiter({ API_RATE_LIMIT_SEARCH_MAX: '1' });
    const next = { handle: () => of(true) };
    const context = (id: number) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({
            path: '/api/workspaces/test/search/names',
            method: 'GET',
            ip: '127.0.0.1',
            user: { id },
          }),
          getResponse: () => ({ setHeader: jest.fn() }),
        }),
      }) as never;
    const interceptor = limiter.authenticated();
    expect(() => interceptor.intercept(context(1), next)).not.toThrow();
    expect(() => interceptor.intercept(context(2), next)).not.toThrow();
    expect(() => interceptor.intercept(context(1), next)).toThrow();
  });
});

it.each([
  '/api/personal/documents/a/file',
  '/api/workspaces/w/documents/b/file',
  '/api/corpus/documents/c/file',
  '/api/sentencias/42/pdf',
])('accounts for %s in the same authenticated download category', (path) => {
  expect(classifyRequest({ method: 'GET', path })).toBe('download');
  expect(classifyRequest({ method: 'HEAD', path })).toBe('download');
  expect(classifyRequest({ method: 'PATCH', path })).toBeNull();
});
