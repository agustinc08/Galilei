'use strict';
const { randomUUID } = require('node:crypto');
const { Client } = require('@opensearch-project/opensearch');
const { OpenSearchIndexService } = require('../../dist/src/busqueda/opensearch/opensearch-index.service');
const { OpenSearchDocumentRepository } = require('../../dist/src/busqueda/opensearch/opensearch-document.repository');
const { SEARCH_INDEX_SCHEMA_VERSION_V4 } = require('../../dist/src/busqueda/opensearch/opensearch-mapping');
const { buildAtomicAliasSwapActions } = require('../../dist/src/busqueda/opensearch/opensearch-alias-safety');

async function rebuild() {
  if (process.env.RUNNER_ENVIRONMENT !== 'github-hosted' ||
      process.env.OPENSEARCH_NODE !== 'http://127.0.0.1:19239') {
    throw new Error('The hosted TEST Search target is required');
  }
  const client = new Client({ node: process.env.OPENSEARCH_NODE });
  const repository = new OpenSearchDocumentRepository();
  const mode = process.argv[2];
  try {
    const prefix = mode === 'restored' ? 'galilei-ci-restore'
      : mode === 'browser' ? 'galilei-ci-browser' : 'galilei-ci';
    const alias = `${prefix}-active`;
    const schema = SEARCH_INDEX_SCHEMA_VERSION_V4;
    if (mode === 'backup-fixtures') {
      const writer = new OpenSearchIndexService(
        client, repository, alias, prefix, schema, false, alias, false, true,
      );
      await writer.indexKey('CORPUS:hosted-backup-fixture');
      await client.indices.refresh({ index: alias });
      return;
    }
    const started = performance.now();
    const timestamp = new Date().toISOString().replace(/[-:.]/gu, '').toLowerCase();
    const target = `${prefix}-v004-${timestamp}-${randomUUID().slice(0, 8)}`;
    const index = new OpenSearchIndexService(
      client, repository, alias, prefix, schema, false, target, true,
    );
    await index.createFreshV4Index(target);
    const result = await index.projectFreshV4(target);
    const parity = await index.verifyFreshV4SourceParity(target);
    if (!parity.pass) throw new Error('Hosted TEST V4 source parity failed');
    // Both isolated namespaces start without an alias and have no running writer.
    const actions = buildAtomicAliasSwapActions([], target, alias, prefix, schema);
    await client.indices.updateAliases({ body: { actions } });
    const { body: mappings } = await client.indices.getMapping({ index: alias });
    const [physicalIndex, ...unexpected] = Object.entries(mappings);
    if (!physicalIndex || unexpected.length ||
        physicalIndex[1].mappings._meta?.galileiSearchSchemaVersion !== schema) {
      throw new Error('Hosted TEST alias must resolve to exactly one V4 index');
    }
    console.log('HOSTED_INDEX_REBUILD=PASS', JSON.stringify({
      mode:mode ?? 'initial', elapsedMs:Math.round(performance.now()-started), parity:parity.pass, result,
    }));
  } finally {
    await repository.close();
    await client.close();
  }
}
rebuild().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
