'use strict';
const { execFileSync, spawnSync } = require('node:child_process');
const { appendFileSync, existsSync, readFileSync, realpathSync, readdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

async function main() {
  const env = process.env;
  if (env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted' ||
      env.BJC_DEPLOYMENT_ENV !== 'development' ||
      env.OPENSEARCH_NODE !== 'http://127.0.0.1:19239' ||
      env.OPENSEARCH_INDEX_ALIAS !== 'galilei-ci-active' ||
      env.OPENSEARCH_INDEX_PREFIX !== 'galilei-ci') {
    throw new Error('Hosted TEST identity mismatch');
  }
  const root = realpathSync(env.BJC_QA_ROOT);
  if (!root.startsWith(realpathSync(env.RUNNER_TEMP) + path.sep) ||
      realpathSync(env.BJC_CORPUS_STORAGE_PATH) !== path.join(root, 'storage')) {
    throw new Error('Hosted TEST storage identity mismatch');
  }
  const db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  try {
    const { rows: [identity] } = await db.query(
      "select current_database() as db, current_user as role, current_setting('data_directory') as data, inet_server_port() as port",
    );
    if (identity.db !== 'galilei_page_aware_suite9_fresh' || identity.role !== 'bjc_dev' ||
        identity.port !== 55435 || realpathSync(identity.data) !== path.join(root, 'pgdata')) {
      throw new Error('Hosted TEST PostgreSQL identity mismatch');
    }
  } finally {
    await db.end();
  }
  const search = await fetch(env.OPENSEARCH_NODE, { signal: AbortSignal.timeout(5000) });
  if (!search.ok || (await search.json()).cluster_name !== 'galilei-hosted-test') {
    throw new Error('Hosted TEST OpenSearch identity mismatch');
  }
  const run = (file, args) => execFileSync(process.execPath, [file, ...args], { stdio: 'inherit', env });
  run('node_modules/prisma/build/index.js', ['migrate', 'deploy']);
  run('scripts/dev/hosted-test-seed.cjs', []);
  if (env.GALILEI_TEST_PROFILE) {
    if (!['pilot','soak'].includes(env.GALILEI_TEST_PROFILE) ||
        env.GITHUB_REF !== 'refs/heads/feature/galilei-final-stability-certification') throw new Error('Hosted profile mismatch');
    const fixture=new Client({ connectionString: env.DATABASE_URL });
    await fixture.connect();
    try {
      await fixture.query(`INSERT INTO "CorpusDocument" (id,title,"searchText",visibility,status,"updatedAt")
        VALUES ('soak-control','Test controljudicial','controljudicial responsabilidad civil','PUBLIC','INDEXED',CURRENT_TIMESTAMP)`);
    } finally { await fixture.end(); }
    run('scripts/dev/hosted-search-rebuild.cjs', []);
    Object.assign(env,{JWT_EXPIRES_IN:'10m', OCR_ENABLED:'true', BJC_OCR_QUEUE_NAME:'hosted-soak',
      FRONTEND_URL:'http://127.0.0.1:4619', BJC_API_BIND_HOST:'127.0.0.1',
      BJC_DOCUMENT_UPLOAD_BATCH_MIB:'1',API_RATE_LIMIT_DOWNLOAD_MAX:'8', API_RATE_LIMIT_AUTH_MAX:'60'});
    run('scripts/dev/hosted-soak.cjs', []);
    return;
  }
  run('scripts/dev/hosted-search-rebuild.cjs', []);
  // Snapshot the clean seed before the volume tests enqueue thousands of changes.
  // The browser must see a fresh queue, storage and alias, as a normal TEST user would.
  const browserDb = new URL(env.DATABASE_URL);
  browserDb.pathname = '/galilei_page_aware_suite9_from38';
  execFileSync('/usr/lib/postgresql/16/bin/createdb', [
    '-h', '127.0.0.1', '-p', '55435', '-U', 'bjc_dev',
    '-T', 'galilei_page_aware_suite9_fresh', 'galilei_page_aware_suite9_from38',
  ], { stdio: 'inherit', env: { ...env, PGPASSWORD: decodeURIComponent(browserDb.password) } });
  const reporter = path.resolve('scripts/dev/certification-jest-reporter.cjs');
  const catalog = path.join(root, 'http-route-catalog.json');
  const consolidated = path.join(root, 'jest-http-evidence.ndjson');
  writeFileSync(catalog, execFileSync(process.execPath, ['scripts/dev/http-contract-inventory.cjs']));
  writeFileSync(consolidated, '');
  function evidenceEnvironment(suite) {
    return {
      GALILEI_HTTP_ROUTE_CATALOG: catalog,
      GALILEI_HTTP_JEST_CASES: path.join(root, suite + '.ndjson'),
    };
  }
  function retainEvidence(suite, kind) {
    const file = evidenceEnvironment(suite).GALILEI_HTTP_JEST_CASES;
    if (!existsSync(file)) throw new Error('Missing executed HTTP evidence for ' + suite);
    const rows = readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    for (const [index, row] of rows.entries()) {
      appendFileSync(consolidated, JSON.stringify({
        ...row, id: `JEST-${suite}-${index + 1}`, kind,
        role: null, membership: null, environment: kind === 'http-integration'
          ? 'hosted-postgresql-test-module' : 'hosted-nest-test-module-with-stubs',
      }) + '\n');
    }
  }
  const observedIntegrations = new Set([
    'sprint10-pilot.integration.spec.ts', 'institutional-ingestion.integration.spec.ts',
    'ocr-human-review.integration.spec.ts', 'final-stability.integration.spec.ts',
  ]);
  const cases = {
    SPRINT10_POSTGRES_TEST: 'sprint10-pilot.integration.spec.ts',
    CORPUS_POSTGRES_TEST: 'corpus.integration.spec.ts',
    CORPUS_PACKAGE_POSTGRES_TEST: 'corpus-package.integration.spec.ts',
    SPRINT7_INSTITUTIONAL_POSTGRES_TEST: 'institutional-ingestion.integration.spec.ts',
    SPRINT152_SOURCE_TEST: 'document-source.integration.spec.ts',
    BJC_SPRINT9_PAGE_AWARE_POSTGRES_TEST: 'ocr-human-review.integration.spec.ts',
    SPRINT1561_POSTGRES_TEST: 'sprint1561-personal-acl.integration.spec.ts',
    'SPRINT15_POSTGRES_TEST:workspace': 'workspace-document.integration.spec.ts',
    'SPRINT15_POSTGRES_TEST:delete': 'workspace-document-delete.integration.spec.ts',
    SPRINT9_POSTGRES_TEST: 'corpus-curation.integration.spec.ts',
    SPRINT155_POSTGRES_TEST: 'sprint155-search-golden.integration.spec.ts',
    SPRINT_J9_POSTGRES_TEST: 'sentencias.workflow.integration.spec.ts',
    LOCAL_OCR: 'document-local-processors.integration.spec.ts',
    FINAL_STABILITY: 'final-stability.integration.spec.ts',
  };
  const byName = new Map(readdirSync('src', { recursive: true })
    .filter((file) => file.endsWith('.integration.spec.ts')).map((file) => [path.basename(file), path.join('src', file)]));
  if (byName.size !== Object.keys(cases).length) throw new Error('Integration inventory changed');
  let failures = 0;
  try {
    require('node:fs').mkdirSync(path.join(env.RUNNER_TEMP,'galilei-measurements'),{recursive:true});
    await require('./hosted-upgrade.cjs')(root);
  } catch (error) {
    failures += 1;
    console.error('HOSTED_MIGRATION_CHECKS=FAIL', error.code ?? error.name,
      error.stack?.split('\n').find((line) => line.includes('hosted-upgrade.cjs:')));
  }
  for (const [toggle, name] of Object.entries(cases)) {
    if (!byName.has(name)) throw new Error('Integration suite missing');
    const result = spawnSync(process.execPath, [
      '--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--runInBand',
      '--testTimeout=300000', '--testPathIgnorePatterns=NEVER_MATCH_HOSTED',
      '--reporters=default', `--reporters=${reporter}`,
      '--runTestsByPath', byName.get(name),
    ], {
      stdio: 'inherit',
      timeout: name === 'workspace-document.integration.spec.ts' ? 330_000 : 150_000,
      killSignal: 'SIGKILL',
      env: { ...env, [toggle.split(':')[0]]: '1', OCR_ENABLED: 'true', BJC_OCR_QUEUE_NAME: 'hosted-test',
        ...(observedIntegrations.has(name) || name === 'sprint1561-personal-acl.integration.spec.ts'
          ? evidenceEnvironment(name) : {}) },
    });
    if (result.error) console.error('HOSTED_SUITE_PROCESS_ERROR %s %s', name, result.error.code ?? result.error.message);
    console.log('HOSTED_SUITE %s %s', name, result.status === 0 ? 'PASS_PROCESS' : 'FAIL');
    if (result.status !== 0) failures += 1;
    else if (observedIntegrations.has(name)) retainEvidence(name, 'http-integration');
    else if (name === 'sprint1561-personal-acl.integration.spec.ts' &&
        existsSync(evidenceEnvironment(name).GALILEI_HTTP_JEST_CASES)) retainEvidence(name, 'http-integration');
  }
  for (const file of [
    'src/health/health-http.spec.ts',
    'src/busqueda/public-busqueda-query.validation.spec.ts',
    'src/corpus/personal-document-upload.encoding.spec.ts',
    'src/corpus/digesto-catalog-http.spec.ts',
    'src/estadisticas/estadisticas-http.spec.ts',
  ]) {
    const name = path.basename(file);
    const result = spawnSync(process.execPath, [
      '--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--runInBand',
      '--reporters=default', `--reporters=${reporter}`, '--runTestsByPath', file,
    ], { stdio: 'inherit', timeout: 45_000, env: { ...env, ...evidenceEnvironment(name) } });
    if (result.status !== 0) failures += 1;
    else retainEvidence(name, 'http-controlled');
  }
  try {
    execFileSync(process.execPath, [
      '--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--runInBand',
      '--reporters=default', `--reporters=${reporter}`, '--runTestsByPath',
      'src/busqueda/adapters/postgres-jurisprudencia-search.adapter.spec.ts',
    ], {
      stdio: 'inherit',
      timeout: 45_000,
      env: { ...env, BJC_HOSTED_SEARCH_FIXTURES: 'true', SEARCH_POSTGRES_TEST: '1' },
    });
  } catch {
    failures += 1;
  }
  try {
    execFileSync('bash', ['scripts/dev/hosted-browser.sh'], {
      stdio: 'inherit',
      env: {
        ...env,
        DATABASE_URL: browserDb.toString(),
        BJC_SPRINT9_PAGE_AWARE_DATABASE: 'galilei_page_aware_suite9_from38',
        OPENSEARCH_INDEX_ALIAS: 'galilei-ci-browser-active',
        OPENSEARCH_INDEX_PREFIX: 'galilei-ci-browser',
      },
    });
  } catch {
    failures += 1;
  }
  try {
    execFileSync(process.execPath, ['scripts/dev/hosted-capacity.cjs'], {
      stdio: 'inherit', timeout: 300000, env: { ...env, OCR_ENABLED: 'true' },
    });
  } catch {
    failures += 1;
  }
  try {
    execFileSync('bash', ['scripts/dev/hosted-backup-drill.sh'], { stdio: 'inherit', env });
  } catch {
    failures += 1;
  }
  process.exitCode = failures ? 1 : 0;
}

main().catch((error) => {
  console.error('Hosted integration failed:', error.message);
  process.exitCode = 1;
});
