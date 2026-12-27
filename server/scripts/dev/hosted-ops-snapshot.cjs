'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const { Client } = require('pg');

module.exports = async function snapshot(root, retained) {
  const env = process.env;
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.BJC_DEPLOYMENT_ENV, 'development');
  assert.equal(path.dirname(root), fs.realpathSync(env.RUNNER_TEMP));
  const storage = fs.realpathSync(env.BJC_CORPUS_STORAGE_PATH);
  assert.equal(storage, path.join(root, 'browser-storage'));
  assert.ok(/^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_from38$/u.test(env.DATABASE_URL));
  const db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  const query = async (q, params) => (await db.query(q, params)).rows;
  const snapshot = { sha: env.GITHUB_SHA, dryRun: true };
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    assert.equal(fs.realpathSync((await query("SELECT current_setting('data_directory') AS dir"))[0].dir), path.join(root, 'pgdata'));
    const [summary] = await query(`SELECT pg_database_size(current_database()) AS bytes,
      (SELECT count(*) FROM "CorpusDocument") AS docs,
      (SELECT count(*) FROM "Usuario") AS users,
      (SELECT count(*) FROM "AccionLog") AS logs,
      (SELECT count(*) FROM "WorkspaceFolder") AS folders,
      (SELECT count(*) FROM "WorkspaceMembership") AS memberships,
      (SELECT count(*) FROM "WorkspaceFolderGrant") AS grants,
      (SELECT count(*) FROM "WorkspaceDocument" WHERE ("workspaceId" IS NULL) = ("ownerUserId" IS NULL)) AS invalid_owner,
      (SELECT count(*) FROM "WorkspaceDocument" d JOIN "WorkspaceFolder" f ON f.id=d."folderId"
        WHERE (d."workspaceId", d."ownerUserId") IS DISTINCT FROM (f."workspaceId", f."ownerUserId")) AS invalid_scope,
      (SELECT count(*) FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid WHERE c.relnamespace='public'::regnamespace AND indisunique) AS unique_indexes,
      (SELECT count(*) FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid WHERE c.relnamespace='public'::regnamespace AND NOT indisvalid) AS invalid_indexes`);
    snapshot.summary = summary;
    snapshot.retainedByAction = await query(`SELECT accion, count(*) AS events,
      sum(("datosDespues"->>'orphanCandidateCount')::int) AS candidates,
      sum(("datosDespues"->>'sharedBlobCount')::int) AS shared
      FROM "AccionLog" WHERE "datosDespues" ? 'orphanCandidateCount' GROUP BY accion`);
    snapshot.stages = await query(`SELECT 'workspace' AS queue, status, count(*) AS jobs FROM "WorkspaceOcrJob" GROUP BY status
      UNION ALL SELECT 'corpus', status, count(*) FROM "CorpusOcrJob" GROUP BY status
      UNION ALL SELECT 'outbox', CASE WHEN "processedAt" IS NOT NULL THEN 'done' WHEN "failedAt" IS NOT NULL THEN 'failed' ELSE 'pending' END, count(*) FROM "SearchIndexOutbox" GROUP BY 2`);
    snapshot.tableSizes = await query(`SELECT relname,pg_table_size(relid) AS heap,pg_indexes_size(relid) AS indexes,
      n_live_tup, n_dead_tup, seq_scan,idx_scan FROM pg_stat_user_tables WHERE schemaname='public' ORDER BY pg_total_relation_size(relid) DESC`);
    snapshot.repeatedDefinitions = await query(`SELECT indrelid::regclass::text AS relation, count(*) AS n
      FROM pg_index JOIN pg_class ON indrelid=pg_class.oid WHERE relnamespace='public'::regnamespace
      GROUP BY indrelid, indkey, indcollation, indclass, indoption, indisunique, indexprs::text, indpred::text HAVING count(*)>1`);
    const [sample] = await query(`SELECT "workspaceId", "folderId" FROM "WorkspaceDocument"
      WHERE "workspaceId" IS NOT NULL AND "folderId" IS NOT NULL GROUP BY 1,2 ORDER BY count(*) DESC LIMIT 1`);
    const planNode = (node) => ({
      node: node['Node Type'], rows: node['Actual Rows'], ms: node['Actual Total Time'],
      index: node['Index Name'], hits: node['Shared Hit Blocks'], reads: node['Shared Read Blocks'],
      children: node.Plans?.map(planNode),
    });
    if (sample) {
      snapshot.plans = {};
      for (const [name, offset] of [['first', 0], ['later', 100]]) {
        const [res] = await query(`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT d."documentId", f.title FROM "WorkspaceDocument" d
          JOIN "CorpusDocument" f ON f.id=d."documentId" WHERE d."workspaceId"=$1 AND d."folderId"=$2
          ORDER BY d."createdAt" DESC, d.id DESC LIMIT 20 OFFSET $3`, [sample.workspaceId, sample.folderId, offset]);
        snapshot.plans[name] = planNode(res['QUERY PLAN'][0].Plan);
      }
    }
    const deletions = await query(`SELECT "datosDespues"->>'documentId' AS id,
      ("datosDespues"->>'orphanCandidateCount')::int AS candidates,
      ("datosDespues"->>'physicalBlobsDeleted')::boolean AS removed
      FROM "AccionLog" WHERE accion IN ('PERSONAL_DOCUMENT_DELETE','WORKSPACE_DOCUMENT_DELETE')`);
    const stored = await query('SELECT "storageKey",sha256,"sizeBytes" FROM "CorpusDocumentFile"');
    await db.query('COMMIT');
    const keys = new Set(stored.map(({storageKey}) => storageKey));
    assert.ok(retained.size > 0 && deletions.length === retained.size);
    const expected = new Map();
    for (const row of deletions) {
      assert.equal(row.removed, false);
      const refs = retained.get(row.id);
      assert.ok(refs);
      const candidates = refs.filter((ref) => !keys.has(ref.storageKey));
      assert.equal(row.candidates, candidates.length);
      for (const ref of candidates) expected.set(ref.storageKey, ref);
    }
    assert.equal(new Set(deletions.map((r) => r.id)).size, retained.size);
    const seen = new Map();
    const files = { references: stored.length, bytes: 0, referencedBytes: 0, physical: 0, temporary: 0,
      candidateSizes: [], unreferenced: 0, unreferencedBytes: 0, invalid: 0, missing: 0 };
    const hash = async (f) => {
      const value = createHash('sha256');
      for await (const chunk of fs.createReadStream(f)) value.update(chunk);
      return value.digest('hex');
    };
    async function visit(directory) {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const f = path.join(directory, entry.name);
        assert.ok(!entry.isSymbolicLink() && fs.realpathSync(f).startsWith(storage + path.sep));
        if (entry.isDirectory()) await visit(f);
        else if (entry.isFile()) {
          const key = path.relative(storage, f);
          const size = fs.statSync(f).size;
          files.physical++;
          files.bytes += size;
          if (key.endsWith('.tmp')) files.temporary++;
          if (!keys.has(key)) {
            const ref = expected.get(key);
            if (!ref || Number(ref.sizeBytes) !== size || ref.sha256 !== await hash(f)) files.invalid++;
            else expected.delete(key);
            files.candidateSizes.push(size);
            files.unreferenced++;
            files.unreferencedBytes += size;
          } else {
            files.referencedBytes += size;
            seen.set(key, { sha: await hash(f), size });
          }
        }
      }
    }
    await visit(storage);
    for (const ref of stored) {
      const actual = seen.get(ref.storageKey);
      if (!actual) files.missing++;
      else if (actual.sha !== ref.sha256 || actual.size !== +ref.sizeBytes) files.invalid++;
    }
    files.matchedDeletes = deletions.length;
    files.unreconciledKeys = expected.size;
    snapshot.files = files;
    fs.writeFileSync(path.join(env.RUNNER_TEMP, 'galilei-measurements', 'retention.json'), JSON.stringify(snapshot, null, 2));
    console.log('HOSTED_RETENTION_DRY_RUN', JSON.stringify({ summary, files }));
    assert.equal(+summary.invalid_scope + +summary.invalid_owner + +summary.invalid_indexes, 0);
    assert.equal(files.invalid + files.temporary + files.missing + files.unreconciledKeys, 0);
  } finally {
    await db.end();
  }
};
