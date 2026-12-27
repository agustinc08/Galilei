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
