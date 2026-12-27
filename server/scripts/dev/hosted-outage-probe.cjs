'use strict';
const { strict: assert } = require('node:assert');
const { writeSync } = require('node:fs');

const env = process.env;
assert.equal(env.GITHUB_ACTIONS, 'true');
assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.equal(env.OPENSEARCH_NODE, 'http://127.0.0.1:19239');
if (!/^postgresql:\/\/bjc_dev:[0-9a-f]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_from39$/.test(env.DATABASE_URL ?? '')) {
  throw new Error('Expected the hosted restore database');
}

if (require.main !== module) {
  // Observe only. Never change Node's default exit on uncaught errors.
  process.on('uncaughtExceptionMonitor', (error, origin) => {
    const type = origin === 'unhandledRejection' ? 'REJECTION' : 'EXCEPTION';
    const code = ['57P01', '57P02', 'ECONNRESET', 'ECONNREFUSED', 'P1001', 'P1017'].includes(error?.code)
      ? error.code : 'OTHER';
    const tags = ['pg-pool', 'pg/lib/client', 'adapter-pg', 'prisma', 'opensearch', 'ocr-worker', 'corpus-search']
      .filter(marker => String(error?.stack ?? '').toLowerCase().includes(marker)).join(',') || 'unknown';
    writeSync(2, 'HOSTED_API_FATAL=' + type + ' code=' + code + ' components=' + tags + '\n');
  });
} else {
  main().catch(() => {
    console.error('HOSTED_CHECKED_OUT_CONNECTION=FAIL');
    process.exitCode = 1;
  });
}

async function main() {
  const { OpenSearchDocumentRepository } = require('../../dist/src/busqueda/opensearch/opensearch-document.repository');
  const repository = new OpenSearchDocumentRepository();
  try {
    await assert.rejects(repository.withReadSnapshot(async (client) => {
      const check = await client.query('SELECT current_database() AS db');
      assert.equal(check.rows[0].db, 'galilei_page_aware_suite9_from39');
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('No database interruption')), 20000);
        client.once('end', () => {
          clearTimeout(timer);
          resolve();
        });
        process.stdout.write('SNAPSHOT_HELD\n');
      });
    }), /SEARCH_CONNECTION_LOST/);
    console.error('HOSTED_CHECKED_OUT_CONNECTION=PASS');
  } finally {
    await repository.close();
  }
}
