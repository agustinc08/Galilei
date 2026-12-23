import { appendFileSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect } from '@jest/globals';
import supertest from 'supertest';

const verbs = new Set([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);
const output = process.env.GALILEI_HTTP_JEST_CASES;
type Operation = { method: string; url: string };
const catalog = process.env.GALILEI_HTTP_ROUTE_CATALOG;
if (output && !catalog)
  throw new Error('HTTP evidence requires a route catalog');
const operations = catalog
  ? (JSON.parse(readFileSync(catalog, 'utf8')) as { routes: Operation[] })
      .routes
  : [];

function routeFor(method: string, path: string) {
  const parts = path.split('?')[0].split('/').filter(Boolean);
  if (parts[0] !== 'api') parts.unshift('api');
  const ranked = operations
    .flatMap(({ method: verb, url }) => {
      const template = url.split('/').filter(Boolean);
      if (verb !== method || template.length !== parts.length) return [];
      const matches = template.map((segment, index) =>
        segment === parts[index] ? 2 : /^\{\w+\}$/u.test(segment) ? 1 : 0,
      );
      return matches.includes(0) ? [] : [{ url, rank: matches.join('') }];
    })
    .sort((a, b) => b.rank.localeCompare(a.rank));
  return ranked[0]?.rank === ranked[1]?.rank ? null : (ranked[0]?.url ?? null);
}

function observeAgent<T extends object>(agent: T): T {
  if (!output) return agent;
  return new Proxy(agent, {
    get(target, property, receiver) {
      const original = Reflect.get(target, property, receiver) as unknown;
      if (typeof property !== 'string' || typeof original !== 'function')
        return original;
      const method = property.toUpperCase();
      const invoke = original as (...args: unknown[]) => unknown;
      if (!verbs.has(method)) {
        return (...args: unknown[]) =>
          Reflect.apply<object, unknown[], unknown>(invoke, target, args);
      }
      return (path: string) => {
        const call = Reflect.apply(invoke, target, [path]) as supertest.Test;
        const originalExpect = Reflect.get(call, 'expect') as (
          ...args: unknown[]
        ) => supertest.Test;
        const assert = (...args: unknown[]) =>
          Reflect.apply(originalExpect, call, args);
        call.expect = ((...args: unknown[]) => {
          const result = assert(...args);
          const [status, second, third] = args;
          if (
            typeof status === 'number' &&
            typeof second !== 'function' &&
            !third
          ) {
            const state = expect.getState();
            const suite = basename(state.testPath ?? '');
            const test = state.currentTestName;
            const route = routeFor(method, path);
            if (test && suite) {
              assert((response: supertest.Response) => {
                appendFileSync(
                  output,
                  JSON.stringify({
                    suite,
                    test,
                    method,
                    route,
                    expected: [status],
                    observed: response.status,
                  }) + '\n',
                );
              });
            }
          }
          return result;
        }) as typeof call.expect;
        return call;
      };
    },
  });
}

const request = output
  ? new Proxy(supertest, {
      apply(target, receiver, args) {
        return observeAgent(
          Reflect.apply(target, receiver, args) as supertest.Agent,
        );
      },
      get(target, property, receiver) {
        if (property === 'agent') {
          return (...args: Parameters<typeof supertest.agent>) =>
            observeAgent(supertest.agent(...args));
        }
        return Reflect.get(target, property, receiver) as unknown;
      },
    })
  : supertest;

export default request;
