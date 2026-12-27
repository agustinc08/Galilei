'use strict';

// Additional synthetic records only. Never used as a substitute for the historical suite.
const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');

module.exports = async function curation({ prisma, run, call, get, post, patch, remove }) {
  const root = 'corpus/curation/';
  const detail = root + 'documents/{id}';
  for (const [reviewer, operator, role] of [
    ['REVISOR', 'OPERADOR', 'DIGESTO'],
    ['ADMIN', 'ADMIN', 'ADMIN'],
    ['JURISPRUDENCIA', 'JURISPRUDENCIA', 'OPERADOR'],
    ['OPERADOR', null, null],
  ])
    await run('curation ' + reviewer, () => exercise(reviewer, operator, role));

  async function exercise(reviewer, operator, role) {
    const code = 'JURISPRUDENCIA_LOCAL_PDF';
    const source = await prisma.corpusSourceSystem.upsert({
      where: { code },
      update: {},
      create: { code, name: 'Fuente sintética TEST', sourceType: 'LOCAL_PDF' },
    });
    const marker = randomUUID();
    const { id } = await prisma.corpusDocument.create({
      data: {
        title: 'Daños y perjuicios TEST de revisión',
        status: 'INDEXED',
        visibility: 'INTERNAL',
        searchText: 'Documento auxiliar de prueba de metadatos',
        ingestions: {
          create: {
            sourceSystemId: source.id,
            checksum: createHash('sha256').update(marker).digest('hex'),
            originalFilename: 'curacion-sintetica.pdf',
            idempotencyKey: marker,
            metadataOriginal: { testFixture: true },
          },
        },
      },
    });
    const doc = { id };
    const batch = { documentIds: [id] };
    const absent = { id: 'absent-fixture' };
    const rejected = { status: 'REJECTED' };
    await run('curation detail', async () => {
      if (reviewer !== 'REVISOR') return;
      for (const actor of ['ADMIN', 'OPERADOR', 'LECTOR', 'REVISOR', 'DIGESTO', 'JURISPRUDENCIA'])
        await get(detail, actor, { params: doc, state: 'internal' });
      await call('GET /api/' + detail, operator, 404, { params: absent });
    });
    if (reviewer === 'REVISOR')
      await run('review scope and total', async () => {
        const queue = 'corpus/documents/admin/review';
        const restricted = await prisma.corpusDocument.create({
          data: {
            title: 'Revisión reservada TEST',
            status: 'INDEXED',
            visibility: 'RESTRICTED',
            ingestions: {
              create: {
                sourceSystemId: source.id,
                checksum: createHash('sha256')
                  .update(marker + 'restricted')
                  .digest('hex'),
                originalFilename: 'restringido-test.pdf',
                idempotencyKey: randomUUID(),
                metadataOriginal: { testFixture: true },
              },
            },
          },
        });
        const query = { filter: 'all', pageSize: 100 };
        const allowed = await get(queue, 'ADMIN', { query, state: 'restricted' });
        assert.ok(allowed.results.some((r) => r.id === restricted.id));
        for (const role of [reviewer, operator, 'JURISPRUDENCIA']) {
          const list = await get(queue, role, { query, state: 'internal' });
          assert.ok(list.results.some((r) => r.id === id));
          assert.ok(list.results.every((r) => r.id !== restricted.id));
          assert.ok(list.total < allowed.total);
          const denied = {
            params: { id: restricted.id },
            state: 'restricted',
            membership: 'internal',
            deny: true,
          };
          await call('GET /api/' + detail, role, 404, denied);
          for (const suffix of ['', '/citation', '/matches', '/structure', '/file']) {
            await call('GET /api/corpus/documents/{id}' + suffix, role, 404, {
              ...denied,
              query: suffix === '/matches' ? { q: 'prueba' } : suffix === '/citation' ? { page: 1 } : {},
            });
          }
        }
        await call('GET /api/' + queue, reviewer, 400, { query: { filter: 'unknown' } });
      });
    await run('review decisions', async () => {
      const { id: association } = await prisma.corpusDocumentAssociation.create({
        data: {
          documentId: id,
          targetDomain: 'JURISPRUDENCIA',
          targetType: 'SENTENCIA',
          confidence: 'UNRESOLVED',
        },
      });
      await patch(root + 'associations/{id}', reviewer, rejected, { id: association });
      const classification = await prisma.corpusDocumentClassification.create({
        data: {
          documentId: id,
          category: 'Materia',
          value: 'Civil',
          origin: 'SYNTHETIC',
        },
      });
      const unit = root + 'classifications/{id}';
      const params = { id: classification.id };
      await patch(unit, reviewer, { status: 'APPROVED' }, params);
      await call('PATCH /api/' + unit, reviewer, 400, { params, body: rejected, state: 'already reviewed' });
      await post(unit + '/revert', reviewer, { reason: 'Reversión sintética' }, params);
      await post(root + 'classifications/batch', reviewer, { ...rejected, ids: [classification.id] });
      assert.equal(
        (await prisma.corpusDocumentClassification.findUniqueOrThrow({ where: params })).reviewStatus,
        'REJECTED',
      );
    });
    if (!operator) return;
    await run('jurisprudence decisions', async () => {
      const url = root + 'documents/jurisprudence/review-pending/batch';
      const preview = await post(url + '/preview', operator, batch);
      assert.equal(preview.results[0].status, 'would_send_to_review');
      await post(url, operator, batch);
      await patch(detail + '/jurisprudence', operator, { status: 'NOT_SELECTED' }, doc);
      assert.equal((await get(detail, operator, { params: doc })).editorialStatus, 'NOT_SELECTED');
    });
    for (const name of ['collection', 'topic', 'tag']) {
      await run('digesto ' + name, async () => {
        const list = root + 'digesto/' + name + 's';
        const payload = { name: 'Ensayo sintético ' + role + ' ' + name };
        const creator = role === 'OPERADOR' ? 'ADMIN' : role;
        const created = await post(list, creator, payload);
        assert.ok(created.id);
        await call('POST /api/' + list, creator, 409, { body: payload, state: 'duplicate' });
        const param = name + 'Id';
        const route = detail + '/digesto/' + name + 's/{' + param + '}';
        const params = { ...doc, [param]: created.id };
        if (name === 'collection') {
          const unit = list + '/{id}';
          const scope = { id: created.id };
          await call('GET /api/' + unit, role, 404, { params: absent });
          const preview = await post(unit + '/memberships/preview', role, batch, scope);
          assert.equal(preview.results[0].status, 'would_add');
          const applied = await post(unit + '/memberships', role, batch, scope);
          assert.equal(applied.results[0].status, 'added');
          const items = await get(unit, role, { params: scope });
          assert.ok(items.documents.some((item) => item.id === id));
          if (role === 'DIGESTO') {
            for (const actor of ['LECTOR', 'REVISOR', 'JURISPRUDENCIA']) {
              const shared = await get(unit, actor, { params: scope, state: 'internal' });
              assert.ok(shared.documents.some((item) => item.id === id));
            }
          }
          const listed = (await get(list, role)).find((entry) => entry.id === created.id);
          assert.equal(listed._count.memberships, items.total);
          const beyond = await get(unit, role, { params: scope, query: { page: 2 } });
          assert.equal(beyond.page, 2);
          assert.equal(beyond.total, items.total);
          assert.deepEqual(beyond.documents, []);
          await call('GET /api/' + unit, role, 400, { params: scope, query: { page: '0' } });
        }
        await post(route, role, {}, params);
        for (const method of ['POST', 'DELETE'])
          await call(method + ' /api/' + route, role, 404, {
            params: { ...params, ...absent },
            state: 'absent fixture',
          });
        await remove(route, role, params);
      });
    }
  }
};
