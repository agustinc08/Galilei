'use strict';
// Resolve the ID of a synthetic attachment, which is intentionally absent
// from the public API. All subsequent reads must go through the browser.
const { Client } = require('pg');
const fs = require('node:fs');
const path = require('node:path');
const env = process.env;
async function read() {
  if (env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted' ||
    !/^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_from38$/u.test(env.DATABASE_URL) ||
    !/^\d+$/u.test(process.argv[2])) throw Error();
  const root = fs.realpathSync(env.BJC_QA_ROOT);
  if (!root.startsWith(fs.realpathSync(env.RUNNER_TEMP) + '/galilei-test.')) throw Error();
  const db = new Client({ connectionString:env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN READ ONLY');
    const directory = (await db.query('SHOW data_directory')).rows[0].data_directory;
    if (fs.realpathSync(directory) !== path.join(root,'pgdata')) throw Error();
    const { rows } = await db.query(
      'SELECT "documentId" FROM "CorpusDocumentLink" WHERE "targetDomain"=$1 AND "targetType"=$2 AND "targetId"=$3',
      ['JURISPRUDENCIA','SENTENCIA',process.argv[2]]);
    if(rows.length !== 1 || !rows[0].documentId) throw Error();
    process.stdout.write(rows[0].documentId);
  } finally {
    await db.end();
  }
}
read().catch(() => { console.error('Missing unique hosted fixture link'); process.exitCode = 1; });
