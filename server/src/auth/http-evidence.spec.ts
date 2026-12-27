import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
  new URL('../../scripts/dev/http-contract-inventory.cjs', import.meta.url),
);

describe('HTTP evidence quality', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'galilei-evidence-'));
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  it('distinguishes a PostgreSQL test module from the full application', () => {
    const file = join(scratch, 'evidence.ndjson');
    const evidence = (id: string, route: string, app: boolean) => ({
      id,
      method: 'GET',
      route,
      expected: [200],
      observed: 200,
      kind: 'http-integration',
      suite: app ? 'scripts/dev/hosted-contracts.cjs' : 'synthetic.spec.ts',
      test: 'fixture',
      environment: app
        ? 'hosted-nest-appmodule-postgresql-v4'
        : 'hosted-postgresql-test-module',
    });
    writeFileSync(
      file,
      [
        evidence('partial', '/api/health/live', false),
        evidence('full', '/api/health/ready', true),
      ]
        .map((e) => JSON.stringify(e))
        .join('\n'),
    );
    const inventory = JSON.parse(
      execFileSync(process.execPath, [script, '--jest', file], {
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      }),
    ) as {
      routes: {
        url: string;
        coverage: { realHttp: boolean };
        executedCases: unknown[];
      }[];
    };
    const partial = inventory.routes.find(
      (route) => route.url === '/api/health/live',
    );
    expect(partial?.executedCases).toHaveLength(1);
    expect(partial?.coverage.realHttp).toBe(false);
    expect(
      inventory.routes.find((route) => route.url === '/api/health/ready')
        ?.coverage.realHttp,
    ).toBe(true);
  });

  it('distinguishes a filtered read and provisional status from successful access', () => {
    const file = join(scratch, 'filtered.ndjson');
    const route = '/api/workspaces/{workspaceId}/search';
    const common = {
      method: 'GET',
      route,
      suite: 'scripts/dev/hosted-contracts.cjs',
      kind: 'http-integration',
      environment: 'hosted-nest-appmodule-postgresql-v4',
      test: 'filtered example',
      role: 'LECTOR',
    };
    writeFileSync(
      file,
      [
        {
          ...common,
          id: 'ACL-filtered',
          membership: 'revoked',
          resourceState: 'indexed',
          permission: 'DENY',
          observed: 200,
          expected: [200],
        },
        { ...common, id: 'provisional', observed: 102, expected: [102] },
      ]
        .map((item) => JSON.stringify(item))
        .join('\n'),
    );
    const result = JSON.parse(
      execFileSync(process.execPath, [script, '--jest', file], {
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      }),
    ) as {
      routes: {
        url: string;
        method: string;
        coverage: Record<string, unknown>;
      }[];
    };
    expect(
      result.routes.find((r) => r.url === route && r.method === 'GET')
        ?.coverage,
    ).toMatchObject({
      realHttp: true,
      positiveHttp: false,
      negativeAcl: true,
      authorized: false,
      sessionDenied: false,
    });
  });

  it('distinguishes each admitted and excluded role from merely having a valid session', () => {
    const file = join(scratch, 'role-pairs.ndjson');
    const common = {
      method: 'GET',
      route: '/api/admin/reportes-problemas',
      suite: 'scripts/dev/hosted-contracts.cjs',
      kind: 'http-integration',
      environment: 'hosted-nest-appmodule-postgresql-v4',
      test: 'role matrix',
    };
    const examples = [
      { id: 'ACL-admin', role: 'ADMIN', observed: 200 },
      { id: 'ACL-no-session', role: 'ANONYMOUS', observed: 401 },
      { id: 'ACL-reader', role: 'LECTOR', observed: 403 },
      { id: 'ACL-reader-again', role: 'LECTOR', observed: 403 },
      { id: 'ACL-wrong', role: 'REVISOR', observed: 400 },
      { id: 'ACL-hidden', role: 'OPERADOR', observed: 404 },
    ];
    writeFileSync(
      file,
      examples
        .map((e) => JSON.stringify({ ...common, ...e, expected: [e.observed] }))
        .join('\n'),
    );
    const result = JSON.parse(
      execFileSync(process.execPath, [script, '--jest', file], {
        encoding: 'utf8',
        maxBuffer: 4 * 1024 * 1024,
      }),
    ) as { summary: Record<string, unknown> };
    expect(result.summary).toMatchObject({
      roleAllowsObserved: 1,
      roleExclusionsObserved: 1,
    });
  });

  it('does not accept a positive flag backed only by controlled HTTP', () => {
    const file = join(scratch, 'inconsistent.json');
    writeFileSync(
      file,
      JSON.stringify({
        sha: 'synthetic',
        summary: {
          totalOperations: 1,
          observedOperations: 1,
          inventoryMatch: true,
          protectedOperations: 0,
          sessionDenials: 0,
          protectedWithoutAllow: 0,
          withoutRealHttp: 0,
          withoutPositiveHttp: 0,
          withoutValidationEvidence: 0,
          withoutNegativeAcl: 0,
          unmappedCases: 0,
          conflictingAuthorization: 0,
        },
        routes: [
          {
            method: 'GET',
            url: '/api/health/live',
            public: true,
            roles: [],
            inputs: [],
            inRuntimeOpenApi: true,
            coverage: {
              realHttp: true,
              positiveHttp: true,
              validationRequired: false,
            },
            executedCases: [
              {
                id: 'synthetic',
                method: 'GET',
                route: '/api/health/live',
                sha: 'synthetic',
                kind: 'http-controlled',
                environment: 'hosted-nest-test-module-with-stubs',
                result: 'PASS',
                observed: 200,
                expected: [200],
                scenario: 'positive-contract',
              },
            ],
          },
        ],
        unmapped: [],
        onlyInOpenApi: [],
      }),
    );
    const run = spawnSync(
      process.execPath,
      [script, '--check-coverage', file],
      {
        env: { ...process.env, GITHUB_SHA: 'synthetic' },
        encoding: 'utf8',
      },
    );
    expect(run.status).toBe(1);
    expect(run.stderr).toContain('HTTP_ACL_GATE=FAIL');
  });

  it('fails closed when the inventory summary is incomplete', () => {
    const file = join(scratch, 'incomplete.json');
    writeFileSync(
      file,
      JSON.stringify({ sha: 'synthetic', summary: { inventoryMatch: true } }),
    );
    const result = spawnSync(
      process.execPath,
      [script, '--check-coverage', file],
      {
        env: { ...process.env, GITHUB_SHA: 'synthetic' },
        encoding: 'utf8',
      },
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('HTTP_ACL_GATE=FAIL');
  });
});
