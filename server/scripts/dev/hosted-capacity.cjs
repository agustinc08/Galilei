'use strict';
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('@opensearch-project/opensearch');
const pg = require('pg');
const fs = require('node:fs');
const path = require('node:path');
const { measure } = require('./hosted-ocr-quality.cjs');

function distribution(samples, elapsed) {
  const times = samples.slice().sort((a, b) => a - b);
  const pct = (p) => +times[Math.ceil(times.length * p) - 1].toFixed(2);
  return { samples: times.length, p50: pct(.5), p95: pct(.95), p99: pct(.99), max: pct(1),
    rps: +(times.length * 1000 / elapsed).toFixed(2) };
}
function disk(root) {
  const { bavail, bsize } = fs.statfsSync(root);
  return bavail * bsize;
}

async function postgres(db, root) {
  const sql = async (query) => (await db.query(query)).rows;
  const [info] = await sql("SELECT current_setting('data_directory') AS dir, current_database() AS name");
  assert.equal(info.name, 'galilei_page_aware_suite9_fresh');
  assert.equal(fs.realpathSync(info.dir), path.join(root, 'pgdata'));
  const [summary] = await sql('SELECT pg_database_size(datname) AS bytes, deadlocks, numbackends, temp_bytes FROM pg_stat_database WHERE datname=current_database()');
  const tables = await sql("SELECT relname, n_live_tup, pg_table_size(relid) AS heap, pg_indexes_size(relid) AS indexes, seq_scan, idx_scan FROM pg_stat_user_tables WHERE schemaname='public' ORDER BY pg_total_relation_size(relid) DESC");
  const indexes = await sql("SELECT relname, indexrelname, idx_scan, pg_relation_size(indexrelid) AS bytes FROM pg_stat_user_indexes WHERE schemaname='public' ORDER BY pg_relation_size(indexrelid) DESC");
  const [integrity] = await sql("SELECT count(*) FILTER(WHERE contype='f') AS fk, count(*) FILTER(WHERE contype='p') AS pk, count(*) FILTER(WHERE contype='u') AS unique_constraints, count(*) FILTER(WHERE NOT convalidated) AS unvalidated FROM pg_constraint WHERE connamespace='public'::regnamespace");
  assert.equal(Number(integrity.unvalidated), 0);
  const [orphans] = await sql('SELECT count(*) AS missing FROM "CorpusDocumentFile" f LEFT JOIN "CorpusDocument" d ON d.id=f."documentId" WHERE d.id IS NULL');
  assert.equal(Number(orphans.missing), 0);
  const plan = await sql('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT d.id FROM "CorpusDocument" d WHERE "documentScope"=\'GENERAL\' ORDER BY id LIMIT 25');
  return { summary, integrity, orphans, tables, indexes, plan };
}

async function volume(client, root) {
  const { SEARCH_INDEX_DEFINITION_V4, phraseSequence, lexicalTokens } =
    require('../../dist/src/busqueda/opensearch/opensearch-mapping');
  const { normalizeSearchText } = require('../../dist/src/busqueda/utils/search-normalizer');
  const index = 'galilei-ci-audit-v004-' + randomUUID();
  const pid = process.env.GALILEI_HOSTED_SEARCH_PID;
  assert.match(pid, /^[1-9][0-9]*$/u);
  const info = (await client.nodes.info({ node_id:'_all', metric:'process' })).body;
  assert.equal(info.cluster_name, 'galilei-hosted-test');
  const nodes = Object.values(info.nodes);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].process.id, Number(pid));
  const hz = Number(require('node:child_process').execFileSync('/usr/bin/getconf',['CLK_TCK'],{encoding:'utf8'}));
  assert.ok(hz > 0);
  const stats = async () => {
    const { body } = await client.nodes.stats({ metric: 'jvm,process,fs' });
    const [node] = Object.values(body.nodes);
    // nodes.stats CPU counters may be cached longer than a short request
    // burst. Only read the verified child JVM's cumulative local counters.
    const stat = fs.readFileSync('/proc/'+pid+'/stat','utf8');
    const fields = stat.slice(stat.lastIndexOf(')')+2).split(' ');
    const status = fs.readFileSync('/proc/'+pid+'/status','utf8');
    const bytes = fs.readFileSync('/proc/'+pid+'/io','utf8');
    const procCpuMs = Math.round((Number(fields[11])+Number(fields[12])) * 1000/hz);
    const procRss = Number(status.match(/^VmRSS:\s+(\d+)/mu)[1])*1024;
    const readBytes = Number(bytes.match(/^read_bytes:\s+(\d+)/mu)[1]);
    const writtenBytes = Number(bytes.match(/^write_bytes:\s+(\d+)/mu)[1]);
    return { procCpuMs,procRss,readBytes,writtenBytes,heap: node.jvm.mem.heap_used_in_bytes, heapMax: node.jvm.mem.heap_max_in_bytes,
      heapPercent: node.jvm.mem.heap_used_percent, cpuTotalMs: node.process.cpu.total_in_millis,
      freeDisk: disk(root), nodeRss: process.memoryUsage.rss(), io: node.fs.io_stats?.total };
  };
  assert.equal((await client.info()).body.cluster_name, 'galilei-hosted-test');
  const definition = structuredClone(SEARCH_INDEX_DEFINITION_V4);
  definition.settings.refresh_interval = '-1';
  await client.indices.create({ index, body: definition });
  const settings = (await client.indices.getSettings({ index })).body[index].settings.index;
  assert.match(settings.uuid, /^[A-Za-z0-9_-]+$/u);
  const directory = fs.realpathSync(path.join(root, 'search-data', 'nodes', '0', 'indices', settings.uuid, '0', 'index'));
  assert.ok(directory.startsWith(path.join(root, 'search-data') + path.sep));
  const text = fs.readFileSync(path.join(root, 'ocr-synthetic-text.txt'), 'utf8');
  const doc = (i, content) => ({
    id: 'audit-' + i, sourceSystem: 'CORPUS', title: 'Resolución TEST ' + i,
    visibility: 'RESTRICTED', documentScope: 'PRIVATE_WORKSPACE', workspaceId: 'SALA-A-TEST',
    status: 'INDEXED', active: true, indexSchemaVersion: 4, canonicalSearchText: normalizeSearchText(content),
    lexicalTokens: lexicalTokens(normalizeSearchText(content)), phraseSequence: phraseSequence(normalizeSearchText(content)),
  });
  const phrase = 'responsabilidad civil';
  const find = async (q, from = 0, workspaceId = 'SALA-A-TEST') => {
    const { body } = await client.search({ index, request_cache: false, body: {
      query: { bool: { must: [{ match_phrase: { phraseSequence: phraseSequence(normalizeSearchText(q)) } }],
        filter: [{ term: { workspaceId } }] } },
      track_total_hits: true, sort: [{ id: 'asc' }], from, size: 10, _source: ['id', 'title'],
    } });
    assert.equal(body.timed_out, false);
    assert.equal(body._shards.failed, 0);
    return body.hits;
  };
  const write = (content) => client.index({ index, id: 'ocr', body: doc('ocr', content), refresh: true });
  await write(text);
  assert.equal((await find(phrase)).total.value, 1);
  assert.equal((await find('MARIA PEÑA')).total.value, 1);
  assert.equal((await find('María Pena')).total.value, 0);
  assert.equal((await find('expediente 7426/2026')).total.value, 1);
  assert.equal((await find('civil responsabilidad')).total.value, 0);
  assert.equal((await find(phrase,0,'SALA-B-TEST')).total.value, 0);
  console.log('HOSTED_V4_NORMALIZATION=PASS acute=true enye=true order=true sala=true');
  await write('Resolución reemplazada');
  assert.equal((await find(phrase)).total.value, 0);
  await client.delete({ index, id: 'ocr', refresh: true });
  assert.equal((await client.count({ index })).body.count, 0);
  console.log('HOSTED_SCAN_PHRASE=PASS image_only=true v4=true update=true delete=true');
  const series = [];
  let count = 0;
  for (const target of [1000, 5000, 10000, 25000, 50000, 100000]) {
    const before = await stats();
    if (before.freeDisk < 2 * 1024 ** 3 || before.heapPercent >= 90 ||
        (target > 50000 && (before.heapPercent >= 80 || before.freeDisk < 4 * 1024 ** 3))) {
      series.push({ target, status: 'CAPACITY_NOT_CERTIFIED', before });
      break;
    }
    const start = performance.now();
    let sourceBytes = 0;
    while (count < target) {
      const body = [];
      for (let j = 0; j < 250 && count < target; j++) {
        const n = count++;
        const row = doc(n, text + ' expediente sintético ' + n + ' sección ' + (n % 12));
        sourceBytes += Buffer.byteLength(JSON.stringify(row));
        body.push({ create: { _index: index, _id: row.id } }, row);
      }
      const result = await client.bulk({ body });
      assert.equal(result.body.errors, false);
    }
    await client.indices.refresh({ index });
    const indexMs = Math.round(performance.now() - start);
    assert.equal((await client.count({ index })).body.count, target);
    const page1 = await find(phrase);
    const page2 = await find(phrase, 10);
    assert.equal(new Set([...page1.hits, ...page2.hits].map((x) => x._id)).size, 20);
    // StoreStats is cached. Measure live Lucene files of the sole primary,
    // separate from transaction logs, using the physical UUID of this index.
    const storageBytes = fs.readdirSync(directory).reduce((sum, file) =>
      sum + (fs.statSync(path.join(directory, file), { throwIfNoEntry: false })?.size ?? 0), 0);
    assert.ok(storageBytes > 0);
    for (const parallel of [1, 5, 10, 25]) {
      const queryBefore = await stats();
      const samples = [];
      const since = performance.now();
      const n = Math.max(3, Math.ceil(100 / parallel));
      for (let k = 0; k < n; k++) {
        await Promise.all(Array.from({ length: parallel }, async (_, j) => {
          const t = performance.now();
          const hits = await find(phrase, ((j + k) % 10) * 10);
          samples.push(performance.now() - t);
          assert.equal(hits.total.value, target);
          assert.equal(hits.hits.length, 10);
        }));
      }
      const row = { target, parallel, ...distribution(samples, performance.now() - since),
        indexMs, sourceBytes, storageBytes, before, queryBefore, after: await stats() };
      series.push(row);
      console.log('HOSTED_V4_CAPACITY', JSON.stringify({ target, parallel, p95: row.p95, rps: row.rps, storageBytes }));
      // Diagnostic budget for the index alone, leaving time for DB, API and UI.
      if (row.p95 > 1000 || row.after.heapPercent >= 90 || row.after.freeDisk < 2 * 1024 ** 3) return series;
    }
  }
  return series;
}

async function main() {
  const env = process.env;
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.OPENSEARCH_NODE, 'http://127.0.0.1:19239');
  assert.equal(env.OPENSEARCH_INDEX_ALIAS, 'galilei-ci-active');
  assert.ok(/^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_fresh$/u.test(env.DATABASE_URL));
  const root = fs.realpathSync(env.BJC_QA_ROOT);
  assert.equal(path.dirname(root), fs.realpathSync(env.RUNNER_TEMP));
  assert.match(path.basename(root), /^galilei-test\./u);
  const output = path.join(env.RUNNER_TEMP, 'galilei-measurements');
  fs.mkdirSync(output, { recursive: true });
  const save = (name, data) => fs.writeFileSync(path.join(output, name + '.json'),
    JSON.stringify({ sha: env.GITHUB_SHA, data }, null, 2));
  const db = new pg.Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  try {
    save('postgres', await postgres(db, root));
  } finally {
    await db.end();
  }
  const quality = await measure(root);
  save('ocr', quality);
  assert.equal(quality[0].phrase, true);
  const client = new Client({ node: env.OPENSEARCH_NODE });
  try {
    save('v4', await volume(client, root));
  } finally {
    await client.close();
  }
}

if (require.main === module) main().catch((error) => {
  console.error('HOSTED_MEASUREMENT_FAILED', error.code ?? error.name, error.meta?.body?.error?.type,
    error.stack?.split('\n').find((s) => s.includes('hosted-')));
  process.exitCode = 1;
});
module.exports = { distribution };
