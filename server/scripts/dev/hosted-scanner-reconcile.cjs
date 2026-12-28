'use strict';
// Invoked inside the guarded recovery process, after both victim scans have
// been reclaimed and all three competing workers have exited.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

const sha = (data) => createHash('sha256').update(data).digest('hex');
module.exports = async function verifyRecovery({
  db, workspaceId, actors, scanner, documents, jobs, baseline,
  stages, recovered, storage, setPartial, OpenSearchRuntimeService,
}) {
  const { sourceId } = jobs[0];
  const original = recovered[0];
  const root = stages[0].dir;
  const pathFor = (name) => path.join(root, name);
  const sources = jobs.map((item) => item.sourceId);
  const whereSources = { sourceId: { in: sources } };
  const readSource = () => db.sourceFile.findMany({ where: { sourceId } });
  const fingerprint = (row) => [row.id, row.documentId, row.normalizedPath, row.sha256];
  async function request(expected) {
    const { id } = await scanner.scan(workspaceId, sourceId, actors.admin);
    for (let i = 0; i < 200; i++) {
      const run = await db.sourceScanRun.findUniqueOrThrow({ where: { id } });
      if (['QUEUED', 'RUNNING'].includes(run.status)) {
        await sleep(50);
        continue;
      }
      assert.equal(run.status, expected);
      assert.equal(run.attempt, 1);
      assert.equal(run.activeLockSourceId, null);
      assert.equal(run.leaseToken, null);
      assert.equal(run.leaseExpiresAt, null);
      assert.equal(run.scanComplete, expected === 'COMPLETED');
      assert.equal(run.errorCount, 0);
      assert.equal(run.missingCount, 0);
      return run;
    }
    throw new Error('Scanner did not complete');
  }

  const index = new OpenSearchRuntimeService();
  async function checkDocuments(expectedRows) {
    const ids = expectedRows.map(({ documentId }) => documentId);
    const n = ids.length;
    assert.equal(new Set(ids).size, n);
    assert.equal(await db.sourceFile.count({ where: whereSources }), n);
    assert.equal(await db.workspaceDocument.count({ where: { workspaceId } }), baseline + n);
    assert.equal(await db.corpusDocument.count({ where: { id: { in: ids } } }), n);
    assert.equal(await db.corpusDocumentFile.count({
      where: { sha256: { in: jobs.map((item) => item.expected) } },
    }), n);
    const keys = new Set();
    for (const file of expectedRows) {
      const { documentId, sha256 } = file;
      assert.ok(documentId);
      const source = stages[sources.indexOf(file.sourceId)];
      const raw = fs.readFileSync(path.join(source.dir, file.fileName));
      assert.equal(sha(raw), sha256);
      assert.equal(sha256, sha(Buffer.from(source.text)));
      assert.equal(await db.workspaceDocument.count({ where: { workspaceId, documentId } }), 1);
      assert.equal(await db.corpusDocumentFile.count({ where: { documentId } }), 1);
      assert.equal(await db.corpusExtraction.count({ where: { documentId } }), 1);
      assert.equal(await db.corpusOcrJob.count({ where: { documentId } }), 0);
      assert.equal(await db.corpusIngestionRecord.count({ where: { documentId } }), 1);
      assert.equal(await db.accionLog.count({
        where: { entidad: 'WorkspaceDocument', accion: 'UPLOAD', datosDespues: { path: ['documentId'], equals: documentId } },
      }), 1);
      const link = await db.corpusDocumentFile.findFirstOrThrow({ where: { documentId } });
      const doc = await db.corpusDocument.findUniqueOrThrow({ where: { id: documentId } });
      const extraction = await db.corpusExtraction.findFirstOrThrow({ where: { documentId } });
      const ingestion = await db.corpusIngestionRecord.findFirstOrThrow({ where: { documentId } });
      assert.equal(doc.latestExtractionId, extraction.id);
      assert.equal(doc.visibility, 'RESTRICTED');
      assert.equal(extraction.fileId, link.id);
      assert.equal(ingestion.fileId, link.id);
      assert.equal(ingestion.checksum, sha256);
      assert.equal(link.sha256, sha256);
      assert.equal(link.version, 1);
      const disk = path.resolve(storage, link.storageKey);
      assert.ok(disk.startsWith(storage + path.sep));
      assert.equal(fs.realpathSync(disk), disk);
      assert.equal(sha(fs.readFileSync(disk)), sha256);
      keys.add(link.storageKey);
      const download = await documents.file(workspaceId, documentId, actors.admin);
      assert.equal(download.sha256, sha256);
      assert.equal(sha(download.content), sha256);
      await assert.rejects(documents.file(workspaceId, documentId, actors.operator), { status: 404 });
      await index.index.indexKey('CORPUS:' + documentId);
      const hit = (await index.client.get({ index: index.config.alias, id: documentId })).body;
      assert.match(hit._index, /^galilei-ci-restore-v004-/u);
      assert.equal(hit._source.workspaceId, workspaceId);
      assert.equal(hit._source.visibility, 'RESTRICTED');
      assert.match(hit._source.canonicalSearchText, /Recuperaciondocumental/iu);
    }
    assert.equal(keys.size, 2);
    const alias = index.config.alias;
    await index.client.indices.refresh({ index: alias });
    const found = (await index.client.search({
      index: alias,
      body: {
        size: 10, track_total_hits: true, _source: false,
        query: { bool: { filter: [
          { term: { workspaceId } },
          { term: { visibility: 'RESTRICTED' } },
          { wildcard: { canonicalSearchText: { value: '*recuperaciondocumental*', case_insensitive: true } } },
        ] } },
      },
    })).body;
    assert.equal(found.timed_out, false);
    assert.equal(found._shards.failed, 0);
    assert.equal(found.hits.total.value, n);
    assert.deepEqual(found.hits.hits.map((hit) => hit._id).sort(), ids.sort());
    return { documents: n, sourceLinks: n, workspaceLinks: n, files: n, distinctBlobs: keys.size,
      ingestions: n, uploads: n, extractions: n, ocrJobs: 0, indexed: found.hits.total.value };
  }

  try {
    assert.equal(await index.isReady(), true);
    const afterRecovery = await checkDocuments(recovered);
    fs.copyFileSync(pathFor(stages[0].name), pathFor('Copia.txt'), fs.constants.COPYFILE_EXCL);
    setPartial(true);
    let partial;
    try {
      partial = await request('PARTIAL');
    } finally {
      setPartial(false);
    }
    assert.equal(partial.filesSeen, 1);
    assert.equal(partial.hashCount, 1);
    assert.equal(partial.newCount, 0);
    assert.equal(partial.renamedCount, 0);
    assert.equal(partial.errorMessage, 'OFFLINE');
    assert.deepEqual((await readSource()).map(fingerprint), [fingerprint(original)]);
    const afterInterruption = await checkDocuments(recovered);

    const retry = await request('COMPLETED');
    assert.equal(retry.newCount, 1);
    assert.equal(retry.unchangedCount, 1);
    assert.equal(retry.renamedCount, 0);
    const pair = await readSource();
    assert.equal(pair.length, 2);
    assert.deepEqual(fingerprint(pair.find((f) => f.id === original.id)), fingerprint(original));
    const copy = pair.find((f) => f.fileName === 'Copia.txt');
    assert.equal(copy.sha256, original.sha256);
    assert.notEqual(copy.documentId, original.documentId);
    const again = await request('COMPLETED');
    assert.equal(again.unchangedCount, 2);
    assert.equal(again.newCount, 0);
    assert.equal(again.hashCount, 0);
    assert.equal(again.renamedCount, 0);
    const repeated = await readSource();
    for (const f of pair) {
      assert.deepEqual(fingerprint(repeated.find((r) => r.id === f.id)), fingerprint(f));
    }
    const afterRetry = await checkDocuments([...repeated, recovered[1]]);
    const scans = await db.sourceScanRun.findMany({ where: whereSources });
    assert.equal(scans.length, 5);
    assert.equal(scans.filter((r) => r.status === 'COMPLETED').length, 4);
    assert.equal(scans.filter((r) => r.status === 'PARTIAL').length, 1);
    assert.equal(scans.filter((r) => r.attempt === 2).length, 2);
    assert.ok(scans.every((r) => !r.activeLockSourceId && !r.leaseToken && !r.leaseExpiresAt));
    console.log('HOSTED_SCANNER_P1=PASS interrupted=2 recovered=2 partial=1 renamed=0 retry=1 unchanged=2 documents=3 distinctBlobs=2 v4=3');
    return { afterRecovery, afterInterruption, afterRetry, recoveredAttempts: 2, scans: scans.length,
      retryUnchanged: again.unchangedCount, partialRenames: partial.renamedCount, partialMissing: partial.missingCount };
  } finally {
    await index.onModuleDestroy();
  }
};
