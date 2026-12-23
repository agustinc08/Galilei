'use strict';
const { Client } = require('@opensearch-project/opensearch');
const { OpenSearchIndexService } = require('../../dist/src/busqueda/opensearch/opensearch-index.service');
const { OpenSearchDocumentRepository } = require('../../dist/src/busqueda/opensearch/opensearch-document.repository');

async function rebuild() {
  if (process.env.RUNNER_ENVIRONMENT !== 'github-hosted' ||
      process.env.OPENSEARCH_NODE !== 'http://127.0.0.1:19239') {
    throw new Error('The hosted TEST Search target is required');
  }
  const client = new Client({ node: process.env.OPENSEARCH_NODE });
  const repository = new OpenSearchDocumentRepository();
  const restored = process.argv[2] === 'restored';
  try {
    const alias = restored ? 'galilei-ci-restore-active' : 'galilei-ci-active';
    const prefix = restored ? 'galilei-ci-restore' : 'galilei-ci';
    const result = await new OpenSearchIndexService(client, repository, alias, prefix, 3).rebuild();
    console.log('HOSTED_INDEX_REBUILD=PASS', result);
  } finally {
    await repository.close();
    await client.close();
  }
}
rebuild().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
