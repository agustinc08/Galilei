'use strict';

const assert = require('node:assert/strict');
const { Client } = require('pg');
const { readFileSync } = require('node:fs');

module.exports = async function editorial({ run, get, post, patch, remove, call, identities, catalog, prisma }) {
  const admin = 'ADMIN';
  const reader = 'LECTOR';
  const base = 'sentencias/{id}';
  const publicBase = 'public/sentencias/{slug}';
  const slugs = [];
  const sentence = (numeroSentencia) => ({
    numeroSentencia,
    caratula: 'Caso de prueba de responsabilidad civil ' + numeroSentencia,
    expediente: '2026/777',
    fecha: '2026-01-02',
    objeto: 'Daños y perjuicios',
    actor: 'Persona Alfa TEST',
    demandado: 'Persona Beta TEST',
  });
  const digest = (value) => require('node:crypto').createHash('sha256').update(
    Buffer.isBuffer(value) ? value : JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v)
  ).digest('hex');
  async function snapshot(id, fileId, documentId, bytes) {
    const [sentence, file, document, logs] = await prisma.$transaction([
      prisma.sentencia.findUniqueOrThrow({ where: { id } }),
      prisma.archivoPdf.findUniqueOrThrow({ where: { id: fileId } }),
      prisma.corpusDocument.findUniqueOrThrow({ where: { id: documentId }, include: { links: true, files: true } }),
      prisma.accionLog.findMany({ where: { entidad: 'PDF', entidadId: fileId }, orderBy: { id: 'asc' } }),
    ]);
    const { links, files, ...metadata } = document;
    assert.equal(file.sentenciaId,id);
    assert.equal(file.tamanioBytes,bytes.length);
    assert.equal(files.length,1);
    assert.equal(files[0].sha256,digest(bytes));
    assert.equal(links.length,1);
    assert.equal(links[0].targetId,String(id));
    assert.equal(links[0].relationship,'ASSOCIATED_WITH');
    assert.equal(logs.filter(l => l.accion === 'UPLOAD').length,1);
    return { pdf: digest(bytes), metadata: digest({sentence,metadata}), references: digest({links,files,file}),
      fileCount: files.length, linkCount: links.length, uploadCount: 1, audit: digest(logs) };
  }
  async function prepare(actor, number) {
    const {
      data: { id },
    } = await post('sentencias', actor, sentence(number));
    const params = { id };
    const pdf = Buffer.concat([
      readFileSync('src/corpus/fixtures/sprint154a1-hybrid.pdf'),
      Buffer.from('\n% Ruling ' + actor + '\n'),
    ]);
    let documentId, fileId;
    await run('attach and retrieve original', async () => {
      const upload = 'archivos/upload/sentencia/{sentenciaId}';
      const options = { multipart: (req) => req.attach('file', pdf, 'fallo-test.pdf') };
      const uploader = actor === 'JURISPRUDENCIA' ? admin : actor;
      const { data: file } = await post(upload, uploader, undefined, { sentenciaId: id }, options);
      fileId = file.id;
      const db = new Client({ connectionString: process.env.DATABASE_URL });
      await db.connect();
      try {
        const { rows } = await db.query(
          'SELECT "documentId" FROM "CorpusDocumentLink" WHERE "targetDomain"=$1 AND "targetType"=$2 AND "targetId"=$3',
          ['JURISPRUDENCIA', 'SENTENCIA', String(id)],
        );
        assert.equal(rows.length, 1);
        documentId = rows[0].documentId;
      } finally {
        await db.end();
      }
      await call('POST /api/' + upload, uploader, 409, { ...options, params: { sentenciaId: id } });
      await get('archivos/sentencia/{sentenciaId}', uploader, { params: { sentenciaId: id } });
      await get('archivos/{id}', uploader, { params: { id: file.id } });
      const download = () => get('archivos/{id}/download', actor, {
        params: { id: file.id }, check: (res) => assert.ok(pdf.equals(res.body)),
      });
      const bytes = await download();
      if (actor === admin) {
        const before = await snapshot(id,fileId,documentId,bytes);
        const key = 'DELETE /api/archivos/{id}';
        const target = { params: {id:fileId}, state:'retained' };
        await call(key,null,401,{ ...target, deny:true });
        for (const role of identities.keys()) if (role !== admin)
          await call(key,role,403,{ ...target, deny:true });
        await call(key,admin,409,{
          ...target, preservation: async (res) => {
            assert.equal(res.body.message, 'Los PDFs de jurisprudencia se conservan para mantener su procedencia. Archiva el fallo para retirarlo de consulta.');
            const after = await snapshot(id,fileId,documentId,await download());
            assert.deepEqual(after,before);
            return { policy:'judicial-preservation-v1', reason:'provenance', before, after };
          },
        });
      }
    });
    await run('draft by PDF', async () => {
      const url = 'archivos/upload/jurisprudencia';
      await call('POST /api/' + url, actor, 400);
      await post(
        url,
        actor,
        undefined,
        {},
        {
          multipart: (req) =>
            req.attach(
              'file',
              Buffer.concat([
                readFileSync('src/corpus/fixtures/sprint154a1-ten-pages.pdf'),
                Buffer.from('\n% Draft ' + actor + '\n'),
              ]),
              'Draft-' + actor + '.pdf',
            ),
          check: (res) => assert.ok(res.body.data.sentenciaId),
        },
      );
    });
    await run('draft workflows', async () => {
      const sumario = { texto: 'Síntesis de una resolución sintética', tema: 'Daños' };
      await post('sentencias/carga-rapida', actor, { sentencia: sentence('TEST-RAPIDA-' + actor), sumario });
      await post('sentencias/crear-completa', actor, {
        sentencia: sentence('TEST-COMPLETA-' + actor),
        sumarios: [sumario],
      });
      await post(base + '/sumarios/lote', actor, { sumarios: [sumario] }, params);
    });
    await run('edit and anonymize', async () => {
      await patch(base, actor, { objeto: 'Responsabilidad civil' }, params);
      if (actor !== 'JURISPRUDENCIA') await patch(base + '/anonimizar', actor, {}, params);
      if (actor !== 'JURISPRUDENCIA') await patch(base + '/desanonimizar', actor, {}, params);
      await patch(
        base + '/resumen',
        actor,
        { resumenIa: 'Resumen manual TEST', resumenFuente: 'manual' },
        params,
      );
      await patch(base + '/resena', actor, { resena: 'Reseña sintética de ensayo' }, params);
      if (actor !== 'JURISPRUDENCIA') await patch(base + '/resena/publicar', actor, {}, params);
      if (actor !== 'JURISPRUDENCIA') await patch(base + '/resena/despublicar', actor, {}, params);
    });
    if (actor !== 'JURISPRUDENCIA')
      for (const [suffix, url, body] of [
        ['citas', 'citas-fallo', { tipo: 'FALLOS', referencia: 'TEST-REF-01' }],
        ['referencias-doctrinarias', 'referencias-doctrinarias', { autor: 'TEST', titulo: 'Ensayo de prueba' }],
        ['referencias-jurisprudenciales', 'referencias-jurisprudenciales', { referencia: 'TEST-REF-02' }],
        ['referencias-normativas', 'referencias-normativas', { tipoNorma: 'TEST', articulo: '123' }],
      ]) {
        await run('reference ' + url, async () => {
          const { data } = await post(base + '/' + suffix, actor, body, params);
          const ref = { id: data.id };
          await patch(url + '/{id}', actor, body, ref);
          await remove(url + '/{id}', actor, ref);
        });
      }
    for (const suffix of ['citas/detectar', 'referencias-normativas/detectar', 'generar-cita']) {
      if (actor === 'JURISPRUDENCIA' && suffix !== 'generar-cita') continue;
      await run(suffix, () => post(base + '/' + suffix, actor, {}, params));
    }
    await run('sumario lifecycle', async () => {
      const { data } = await post('sumarios', actor, {
        sentenciaId: id,
        texto: 'Sumario TEST de sentencia sintética',
      });
      const scope = { id: data.id };
      if (actor === 'JURISPRUDENCIA') {
        const entry = { texto: 'Versión de trabajo', publicado: true };
        const denied = { deny: true, state: 'draft', membership: 'text editor' };
        await call('POST /api/sumarios', actor, 403, { ...denied, body: { sentenciaId: id, ...entry } });
        await call('PATCH /api/sumarios/{id}', actor, 403, { ...denied, params: scope, body: { publicado:true } });
        await call('POST /api/sentencias/{id}/sumarios/lote', actor, 403, {
          ...denied, params: {id}, body: {sumarios:[{texto:'Primero'},entry]},
        });
      }
      if (actor !== admin) {
        await call('PATCH /api/sumarios/{id}', actor, 403, {
          params: scope, body: {activo:false}, deny:true, state:'active', membership:'non-administrator',
        });
      }
      await call('PATCH /api/sumarios/{id}', actor, 400, {params:scope, body:{texto:'   '}});
      const current = await get('sumarios/{id}', actor, { params: scope });
      assert.equal(current.data.publicado,false);
      assert.equal(current.data.activo,true);
      await patch('sumarios/{id}', actor, { tema: 'Daños' }, scope);
      if (actor !== 'JURISPRUDENCIA') await patch('sumarios/{id}/publicar', actor, {}, scope);
      if (actor !== 'JURISPRUDENCIA') await patch('sumarios/{id}/despublicar', actor, {}, scope);
      await remove('sumarios/{id}', admin, scope);
    });
    return { id, params, number, pdf, documentId, fileId };
  }
  const { id, params, number, pdf, documentId } = await prepare(admin, 'TEST-AUDIT-2026-01');
  for (const actor of ['OPERADOR', 'JURISPRUDENCIA']) {
    await run('editorial lifecycle ' + actor, async () => {
      const record = await prepare(actor, 'TEST-RULING-' + actor);
      const scope = record.params;
      await get('sentencias/por-numero/{numeroSentencia}', actor, {
        params: { numeroSentencia: record.number },
      });
      const { data: published } = await patch(base + '/publicar', actor, {}, scope);
      assert.equal(published.publicado, true);
      const { data: updated } = await post(base + '/generar-slug', actor, {}, scope);
      assert.ok(updated.slugPublico);
      if (actor === 'OPERADOR') {
        await patch(base + '/destacar', actor, {}, scope);
        await patch(base + '/quitar-destacada', actor, {}, scope);
      }
      await patch(base + '/despublicar', actor, {}, scope);
      const before = await snapshot(record.id,record.fileId,record.documentId,record.pdf);
      await patch(base + '/archivar', actor, {}, scope);
      const params = { id:record.fileId };
      const bytes = await get('archivos/{id}/download',admin,{params});
      const after = await snapshot(record.id,record.fileId,record.documentId,bytes);
      for (const field of ['pdf','references','audit']) assert.equal(before[field],after[field]);
      assert.equal(await prisma.accionLog.count({where:{entidad:'SENTENCIA',entidadId:record.id,accion:'ARCHIVAR'}}),1);
      await call('GET /api/archivos/{id}/download',reader,403,{params, deny:true, state:'archived'});
      await call('GET /api/' + publicBase + '/pdf',null,404,{params:{slug:updated.slugPublico},state:'archived'});
      await call('GET /api/' + publicBase, null, 404, {
        params: { slug: updated.slugPublico },
        state: 'archived',
      });
    });
  }
  const { data: second } = await post('sentencias', admin, sentence('TEST-AUDIT-2026-02'));
  for (const item of [id, second.id]) {
    const { data } = await patch(base + '/publicar', admin, {}, { id: item });
    assert.ok(data.publicado && data.slugPublico);
    slugs.push(data.slugPublico);
  }
  await run('published copy', async () => {
    const { id: workspaceId } = await post('workspaces', admin, {
      name: 'Dependencia TEST C',
      type: 'SALA',
      code: 'AUDIT-TEST-C',
    });
    const url = 'workspaces/{workspaceId}/jurisprudencia/{sentenceId}';
    const params = { workspaceId, sentenceId: id };
    const body = { reason: 'Copia de prueba para revisión en la dependencia' };
    await call('POST /api/' + url, reader, 404, { params, body, membership: 'outside', deny: true });
    await post(url, admin, body, params, { state: 'published', membership: 'ADMIN' });
    const files = await get('workspaces/{workspaceId}/documents', admin, { params });
    assert.equal(files.length, 1);
  });
  await run('missing number', () => call('GET /api/sentencias/por-numero/{numeroSentencia}', admin, 404));
  await run('featured', async () => {
    const updated = await post(base + '/generar-slug', admin, {}, params);
    slugs[0] = updated.data.slugPublico;
    await patch(base + '/destacar', admin, {}, params);
    await patch(base + '/quitar-destacada', admin, {}, params);
  });
  await run('favorite', async () => {
    const route = 'favoritos/{sentenciaId}';
    for (const actor of [admin, 'OPERADOR']) {
      await post(route, actor, {}, { sentenciaId: id });
      await remove(route, actor, { sentenciaId: id });
    }
  });
  await run('number lookup', () =>
    get('sentencias/por-numero/{numeroSentencia}', admin, { params: { numeroSentencia: number } }),
  );
  for (const suffix of [
    '',
    '/cita',
    '/citas',
    '/completa',
    '/documento',
    '/estructura',
    '/exportar-ficha',
    '/ficha',
    '/posibles-duplicados',
    '/referencias-doctrinarias',
    '/referencias-jurisprudenciales',
    '/referencias-normativas',
    '/resena',
    '/resumen',
    '/similares',
    '/timeline',
  ]) {
    const route = catalog.get('GET /api/' + base + suffix);
    for (const actor of identities.keys()) {
      if (route.roles.length && !route.roles.includes('ROLES.' + actor)) continue;
      await run('internal ' + suffix + ' ' + actor, () =>
        get(base + suffix, actor, { params, state: 'published' }),
      );
    }
  }
  for (const suffix of [
    '',
    '/cita',
    '/citas',
    '/coincidencias',
    '/documento',
    '/estructura',
    '/ficha',
    '/mismo-expediente',
    '/pdf',
    '/relacionados',
    '/relaciones-verificadas',
  ]) {
    const route = publicBase + suffix;
    const query = suffix === '/coincidencias' ? { q: 'NATIVE' } : {};
    await run('public ' + suffix, () =>
      get(route, null, {
        params: { slug: slugs[0] },
        query,
        state: 'published',
        check: suffix === '/pdf' ? (r) => assert.ok(pdf.equals(r.body)) : undefined,
      }),
    );
    await run('missing ' + suffix, () =>
      call('GET /api/' + route, null, 404, {
        params: { slug: 'synthetic-missing-ruling' },
        query,
        state: 'absent fixture',
      }),
    );
  }
  if (documentId) {
    for (const prefix of ['', 'public/']) {
      for (const suffix of ['', '/file', '/structure', ...(prefix ? [] : ['/citation', '/matches'])]) {
        const route = prefix + 'corpus/documents/{id}' + suffix;
        const role = prefix ? null : admin;
        const query = suffix === '/matches' ? { q: 'NATIVE' } : suffix === '/citation' ? { page: 1 } : {};
        if (!prefix) {
          for (const actor of identities.keys()) {
            if (actor === admin) continue;
            await run('published corpus ' + actor + ' ' + suffix, () =>
              get(route, actor, {
                params: { id: documentId },
                query,
                state: 'published',
                membership: 'internal',
                check: suffix === '/file' ? (res) => assert.ok(pdf.equals(res.body)) : undefined,
              }),
            );
          }
        }
        await run(route, () => get(route, role, { params: { id: documentId }, query, state: 'published' }));
        await run('absent ' + route, () =>
          call('GET /api/' + route, role, 404, {
            params: { id: 'absent-synthetic-doc' },
            query,
            state: 'absent fixture',
          }),
        );
      }
    }
  }
  for (const path of ['/ia/resena-sugerida', '/resena/generar-ia']) {
    await run('generation unavailable ' + path, () =>
      call('POST /api/' + base + path, admin, 503, {
        params: { id: second.id },
        state: 'inference service offline',
      }),
    );
  }
  await run('local inference', () =>
    require('./hosted-inference.cjs')(async () => {
      const status = await get('ia/health', null);
      assert.equal(status.ok, true);
      for (const actor of [admin, 'OPERADOR', 'JURISPRUDENCIA']) {
        for (const path of ['/ia/resena-sugerida', '/resena/generar-ia']) {
          const { data } = await post(
            base + path,
            actor,
            {},
            { id: second.id },
            { state: 'synthetic with local model' },
          );
          assert.ok(data.resenaIa.trim().length > 0);
          const stored = await get(base, actor, { params: { id: second.id } });
          assert.equal(stored.data.resenaAi, data.resenaIa);
        }
      }
      console.log('HOSTED_MODEL_DRAFT=PASS stored=true');
    }),
  );
  for (const actor of [admin, 'OPERADOR', 'REVISOR', 'JURISPRUDENCIA']) {
    await run('candidate review ' + actor, async () => {
      const { data: source } = await post('sentencias', admin, sentence('REVISION-' + actor));
      await post(base + '/citas', admin, {
        tipo: 'FALLOS', referencia: 'Expte. N° 1234/2020', confirmada: false,
      }, {id:source.id});
      const extract = () => post('research/citation-candidates/{sentenciaId}/extract',actor,{},
        {sentenciaId:source.id});
      const { data } = await extract();
      assert.ok(data.created > 0 && data.candidates.length === data.created);
      await patch('research/citation-candidates/{id}/review',actor,{status:'UNRESOLVED'},
        {id:data.candidates[0].id});
      // Re-extraction is idempotent and must not re-open the resolved review.
      const {data: repeated} = await extract();
      assert.equal(repeated.created,0);
      assert.ok(!repeated.candidates.some((row) => row.id === data.candidates[0].id));
    });
  }
  await run('compare', () => get('research/comparisons/resolve', null, { query: { ids: slugs.join(',') } }));
  await run('evolution', () => post('research/evolution/resolve', null, { slugs }));
  for (const name of ['timelines', 'comparisons']) {
    await run(name, async () => {
      const route = 'research/' + name;
      const { data } = await post(route, reader, { name: 'Responsabilidad civil TEST', slugs });
      const scope = { id: data.id };
      const detail = route + '/{id}';
      await get(detail, reader, { params: scope, membership: 'owner', state: 'private' });
      await call('GET /api/' + detail, admin, 404, {
        params: scope,
        membership: 'non-owner',
        state: 'private',
        deny: true,
      });
      const nonOwner = { params: scope, membership: 'non-owner', state: 'private', deny: true };
      await call('PATCH /api/' + detail, admin, 404, { ...nonOwner, body: { name: 'Cambio TEST' } });
      if (name === 'timelines') {
        await call('POST /api/' + detail + '/export', admin, 404, { ...nonOwner, body: {} });
      }
      await call('DELETE /api/' + detail, admin, 404, nonOwner);
      await patch(detail, reader, { name: 'Investigación TEST' }, scope);
      if (name === 'timelines') await post(detail + '/export', reader, {}, scope);
      await remove(detail, reader, scope);
    });
  }
  await run('collection items', async () => {
    const { data } = await post('research/collections', reader, { nombre: 'Colección privada TEST' });
    const scope = { id: data.id };
    const route = 'research/collections/{id}';
    await get(route, reader, { params: scope, membership: 'owner' });
    const { data: item } = await post(
      route + '/items/{sentenciaId}',
      reader,
      {},
      { ...scope, sentenciaId: id },
    );
    for (const [method, path, body] of [
      ['GET', ''],
      ['PATCH', '', { nombre: 'Actualización TEST' }],
      ['POST', '/export', {}],
      ['POST', '/items/{sentenciaId}', {}],
      ['PATCH', '/items/{itemId}/note', { nota: 'Actualización TEST' }],
      ['DELETE', '/items/{itemId}'],
      ['DELETE', ''],
    ]) {
      await call(method + ' /api/' + route + path, admin, 404, {
        body,
        params: { ...scope, sentenciaId: second.id, itemId: item.id },
        membership: 'non-owner',
        state: 'private',
        deny: true,
      });
    }
    await patch(
      route + '/items/{itemId}/note',
      reader,
      { nota: 'Lectura de prueba' },
      { ...scope, itemId: item.id },
    );
    await remove(route + '/items/{itemId}', reader, { ...scope, itemId: item.id });
    await remove(route, reader, scope);
  });
  await require('./hosted-role-cases.cjs')({ identities, run, get, post, patch, call, id, slugs });
  await run('withdrawal', async () => {
    await patch(base + '/despublicar', admin, {}, params);
    await call('GET /api/' + publicBase, null, 404, { params: { slug: slugs[0] }, state: 'withdrawn' });
    await remove(base, admin, params);
    await call('PATCH /api/' + base + '/publicar', admin, 400, { params, state: 'archived' });
    await patch(base + '/archivar', admin, {}, { id: second.id });
  });
};
