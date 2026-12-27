'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const request = require('supertest');

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const admin = 'ADMIN';
const reader = 'LECTOR';
const workspace = 'workspaces/{workspaceId}';
const folders = workspace + '/folders';
const uploads = workspace + '/documents/upload';
const current = workspace + '/documents/{id}';
const reason = 'Fin del ensayo sintético';
const entry = (name, bytes) => ({ name, bytes: Buffer.from(bytes) });
const attach = (files) => (req) => {
  for (const { name, bytes } of files) req.attach('files', bytes, name);
};

module.exports = async function documents({ run, get, post, patch, call, server, tokens, identities }) {
  const out = path.join(process.env.RUNNER_TEMP, 'galilei-measurements');
  fs.mkdirSync(out, { recursive: true });
  const save = (name, data) => fs.writeFileSync(path.join(out, name + '.json'),
    JSON.stringify({ sha: process.env.GITHUB_SHA, data }, null, 2));
  const { id: workspaceId } = await post('workspaces', admin, { name: 'Sala TEST A', type: 'SALA', code: 'AUDIT-TEST-A' });
  const { id: salaB } = await post('workspaces', admin, { name: 'Sala TEST B', type: 'SALA', code: 'AUDIT-TEST-B' });
  const params = { workspaceId };
  const member = (scope, role, active = true) => post(workspace + '/members', admin,
    { userId: identities.get(reader), role, active }, { workspaceId: scope });
  const folder = (name, parentId) => post(folders, admin, { name, parentId }, params);
  const { id: root } = await folder('Expedientes');
  await folder('2025', root);
  const { id: year } = await folder('2026', root);
  const { id: folderId } = await folder('Daños y perjuicios', year);
  const { id: contracts } = await folder('Contratos', year);
  for (const name of ['Familia', 'Responsabilidad civil']) await folder(name, year);
  for (const name of ['Sentencias', 'Jurisprudencia', 'Modelos', 'Resoluciones', 'Doctrina', 'Documentación de trabajo'])
    await folder(name);
  await member(salaB, 'EDITOR');
  for (const url of ['activity','folders','members','member-candidates','membership-candidates','search/sources','sources']) {
    await run('absent workspace ' + url, () => call('GET /api/' + workspace + '/' + url, admin, 404,
      { params: {workspaceId: 'absent-test'}, query: { q: 'name' }, state: 'absent fixture' }));
  }
  for (const url of ['sources/{sourceId}', 'sources/{sourceId}/files', 'sources/{sourceId}/runs', 'search/sources/{sourceId}/folders',
    'folders/{folderId}/access', 'documents/{id}/structure']) {
    await run('absent child ' + url, () => call('GET /api/' + workspace + '/' + url, admin, 404,
      { params, membership: 'ADMIN', state: 'absent fixture' }));
  }
  await run('missing OCR job input', () => call('POST /api/' + current + '/ocr', admin, 404, { params, state: 'absent fixture' }));
  await run('invalid personal upload field', () => call('POST /api/personal/documents/folder-upload', reader, 400,
    { multipart: (req) => req.attach('unexpected', Buffer.from('TEST'), 'file.txt') }));
  // The reader is an editor in Sala B and has no membership at all in A yet.
  const outside = (method, url, options = {}) => call(method + ' /api/' + workspace + '/' + url,
    reader, 404, { params, membership: 'other Sala', state: 'active', deny: true, ...options });
  for (const url of ['members', 'membership-candidates', 'sources']) {
    await run('outside ' + url, () => outside('GET', url, { query: { q: 'reader' } }));
  }
  await run('membership isolation', () => outside('POST', 'members',
    { body: { userId: identities.get(reader), role: 'EDITOR', active: true } }));
  await run('upload summary', async () => {
    const route = workspace + '/folder-uploads/summary';
    const body = { folderImportId: 'folder-test-12345', rootFolderCount: 1, rootFolderNames: ['Expedientes'],
      folderCount: 1, totalFiles: 1, eligibleFiles: 1, omittedFiles: 0, preflightErrorFiles: 0, attemptedFiles: 1,
      addedFiles: 1, duplicateFiles: 0, failedFiles: 0, notSentFiles: 0 };
    await call('POST /api/' + route, admin, 400, { params, body: { ...body, rootFolderNames: 'texto' } });
    await call('POST /api/' + route, admin, 400, { params, body: { ...body, failedFiles: 2 } });
    assert.ok((await post(route, admin, body, params)).recorded);
    await outside('POST', 'folder-uploads/summary', { body });
  });
  await run('duplicate folder transaction', async () => {
    for (const url of ['/api/personal/folders', '/api/workspaces/' + workspaceId + '/folders']) {
      const responses = await Promise.all([1, 2].map(() => request(server).post(url)
        .set('Authorization', 'Bearer ' + tokens.get(admin)).send({ name: 'Concurrencia TEST' }).timeout(10000)));
      assert.deepEqual(responses.map((r) => r.status).sort(), [201, 400]);
    }
    console.log('HOSTED_FOLDER_RACE=PASS personal=1/2 workspace=1/2');
  });
  await run('workspace lifecycle', async () => {
    const active = 'workspaces/admin/{workspaceId}/active';
    await patch(active, admin, { active: false }, { workspaceId: salaB });
    await call('GET /api/' + folders, reader, 404,
      { params: { workspaceId: salaB }, state: 'inactive', membership: 'EDITOR', deny: true });
    await patch(active, admin, { active: true }, { workspaceId: salaB });
    await get(folders, reader, { params: { workspaceId: salaB }, membership: 'EDITOR', state: 'active' });
    for (const name of ['member-candidates', 'membership-candidates', 'members', 'activity', 'sources', 'search/sources'])
      await get(workspace + '/' + name, admin, { params, membership: 'ADMIN', query: { q: 'reader' } });
  });
  await run('document source on isolated Linux filesystem', async () => {
    // Backslashes are ordinary characters on Linux. No network share is opened.
    assert.equal(process.platform, 'linux');
    assert.equal(fs.realpathSync(process.cwd()), path.join(fs.realpathSync(process.env.GITHUB_WORKSPACE), 'server'));
    const location = '\\\\localhost\\GalileiTestFiles';
    assert.equal(path.dirname(path.resolve(location)), process.cwd());
    fs.mkdirSync(location);
    fs.copyFileSync('src/corpus/fixtures/sprint154a1-image-only.pdf', path.join(location, 'resolucion.pdf'));
    const collection = workspace + '/sources';
    const source = collection + '/{sourceId}';
    const { status } = await post(collection + '/test-access', admin, { path: location }, params);
    assert.equal(status, 'CONNECTED');
    const { id: sourceId } = await post(collection, admin, { name: 'Documentos TEST', path: location }, params);
    const scope = { workspaceId, sourceId };
    for (const suffix of ['', '/files', '/runs']) {
      await outside('GET', 'sources/{sourceId}' + suffix, { params: scope });
    }
    await outside('GET', 'search/sources/{sourceId}/folders', { params: scope });
    await outside('POST', 'sources/test-access', { body: { path: location } });
    await outside('POST', 'sources', { body: { name: 'Intento TEST', path: location } });
    await outside('POST', 'sources/{sourceId}/scan', { params: scope, body: {} });
    await outside('PATCH', 'sources/{sourceId}', { params: scope, body: { enabled: false } });
    await get(source, admin, { params: scope });
    await patch(source, admin, { enabled: false }, scope);
    await call('POST /api/' + source + '/scan', admin, 400, { params: scope, state: 'paused' });
    await patch(source, admin, { enabled: true }, scope);
    await post(source + '/scan', admin, {}, scope);
    const until = Date.now() + 15000;
    let last;
    do {
      [last] = await get(source + '/runs', admin, { params: scope });
      if (!['RUNNING', 'QUEUED'].includes(last.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    } while (Date.now() < until);
    assert.equal(last.status, 'COMPLETED');
    assert.equal(last.filesSeen, 1);
    await get(source + '/files', admin, { params: scope });
    await get(workspace + '/search/sources/{sourceId}/folders', admin, { params: scope });
    console.log('HOSTED_SOURCE=PASS local_posix_fixture=true smb=false');
  });
  await run('folder rules', async () => {
    const item = folders + '/{folderId}';
    const { id } = await post(folders, admin,
      { name: 'Temporal', visibilityScope: 'RESTRICTED', userIds: [] }, params);
    const scope = { workspaceId, folderId: id };
    await outside('GET', 'folders/{folderId}/access', { params: scope });
    await outside('PATCH', 'folders/{folderId}/access', { params: scope, body: { userIds: [], confirmAccessChange: true } });
    await outside('PATCH', 'folders/{folderId}', { params: scope, body: { name: 'Solo TEST' } });
    await outside('DELETE', 'folders/{folderId}', { params: scope, body: { reason } });
    await call('PATCH /api/' + item, admin, 400, { params: scope, body: { name: '..' } });
    await patch(item, admin, { name: 'Renombrada' }, scope);
    await patch(item + '/access', admin, { userIds: [], confirmAccessChange: true }, scope);
    await get(item + '/access', admin, { params: scope, membership: 'ADMIN' });
    await call('DELETE /api/' + item, admin, 400, { params: scope, body: { reason: 'x' } });
    await call('DELETE /api/' + item, admin, 200, { params: scope, body: { reason } });
    await call('POST /api/' + folders, admin, 400, { params, body: { name: 'Expedientes' } });
    await call('POST /api/personal/folders', admin, 400, { body: { name: 'a\u0000b' } });
    await call('GET /api/' + workspace + '/documents', admin, 400, { params, query: { page: '0' } });
    await call('GET /api/' + workspace + '/search/names', admin, 400, { params, query: { page: '-1' } });
    await call('GET /api/' + workspace + '/search', admin, 400, { params, query: { q: 'texto', page: '-1' } });
  });
  await run('personal files', async () => {
    const { id: own } = await post('personal/folders', reader, { name: 'Trabajo privado' });
    await patch('personal/folders/{id}', reader, { name: 'Carpeta de trabajo' }, { id: own });
    const file = entry('Peña — TEST.txt', 'Archivo privado de prueba sinteticopersonal para revisión');
    const uploaded = await post('personal/documents/upload', reader, undefined, {}, {
      query: { folderId: own }, multipart: attach([file]),
      check: (r) => assert.ok(r.body.results[0].documentId),
    });
    const { documentId: id } = uploaded.results[0];
    const base = 'personal/documents/{id}';
    const personalDenial = (method, route, options) => call(method + ' /api/personal/' + route, admin, 404,
      { membership: 'non-owner', state: 'private', deny: true, ...options });
    await personalDenial('POST', 'folders', {body:{ name: 'Prueba anidada', parentId: own }});
    await personalDenial('PATCH', 'folders/{id}', {params:{ id: own }, body:{ name: 'Prueba de edición' }});
    for (const path of ['documents', 'search', 'search/names']) {
      await personalDenial('GET', path, { query: { folderId: own, q: 'sinteticopersonal' } });
    }
    for (const path of ['upload', 'folder-upload']) {
      await personalDenial('POST', 'documents/' + path, { query: { folderId: own }, multipart: attach([file]) });
    }
    await personalDenial('GET', 'documents/{id}/file', { params: {id} });
    await personalDenial('PATCH', 'documents/{id}/share', { params: {id}, body: {workspaceId, confirmAccessChange:true} });
    await personalDenial('DELETE', 'documents/{id}', { params: {id}, body: {reason} });
    const visible = await get('personal/folders', admin, {membership: 'non-owner'});
    assert.ok(visible.every((folder) => folder.id !== own));
    for (const suffix of ['', '/matches', '/structure']) {
      const opts = { params: { id }, query: { q: 'sinteticopersonal' } };
      await get(base + suffix, reader, { ...opts, membership: 'owner', state: 'private' });
      await call('GET /api/' + base + suffix, admin, 404, { ...opts, membership: 'non-owner', state: 'private', deny: true });
    }
    await call('DELETE /api/' + base, reader, 400, { params: { id }, body: {} });
    await call('DELETE /api/' + base, reader, 200, { params: { id }, body: { reason } });
    await call('GET /api/' + base, reader, 404, { params: { id }, state: 'deleted' });
    await post('personal/documents/folder-upload', reader, undefined, {}, {
      query: { folderId: own }, multipart: (req) => req.attach('files', 'src/corpus/fixtures/sprint154a1-hybrid.pdf'),
      check: (r) => assert.ok(r.body.results[0].documentId),
    });
  });

  const upload = (files, check) => post(uploads, admin, undefined, params, {
    query: { folderId }, multipart: attach(files), check, membership: 'ADMIN', state: 'shared',
  });
  const file = entry('Año 2026 resolución TEST.txt', 'Decisión de prueba sobre responsabilidad civil sinteticofraseqa.');
  const check = (r) => assert.ok(r.body.results.every((item) => item.documentId && item.status !== 'ERROR'));
  const { results: [{ documentId: id }] } = await upload([file], check);
  const resource = { workspaceId, id };
  const query = { q: 'sinteticofraseqa' };
  const deny = async (membership) => {
    for (const suffix of ['', '/file', '/matches', '/structure'])
      await call('GET /api/' + current + suffix, reader, 404,
        { params: resource, query, membership, state: 'shared', deny: true });
    for (const suffix of ['/search', '/search/names', '/folders', '/documents', '/search/sources'])
      await call('GET /api/' + workspace + suffix, reader, 404,
        { params, query, membership, state: 'shared', deny: true });
  };
  await run('absent match input', () => call('GET /api/' + current + '/matches', admin, 404, {
    params: { workspaceId, id: 'synthetic-missing-document' }, query, state:'absent fixture',
  }));
  await run('other Sala', async () => {
    await deny('other Sala');
    await outside('PATCH', 'documents/{id}/folder', { params: resource, body: {folderId: contracts, confirmVisibilityChange: true} });
    await outside('DELETE', 'documents/{id}', { params: resource, body: {reason} });
  });
  await member(workspaceId, 'VIEWER');
  await run('viewer', async () => {
    for (const suffix of ['', '/matches', '/structure'])
      await get(current + suffix, reader, { params: resource, query, membership: 'VIEWER', state: 'shared' });
    await get(current + '/file', reader, { params: resource, membership: 'VIEWER', state: 'shared',
      query: { download: 'true' }, check: (r) => assert.equal(digest(r.text ?? r.body), digest(file.bytes)) });
    for (const url of ['/member-candidates', '/activity']) await call('GET /api/' + workspace + url, reader, 403,
      { params, membership: 'VIEWER', deny: true });
    await call('POST /api/' + folders, reader, 403, { params, body: { name: 'Nueva' }, membership: 'VIEWER', deny: true });
    await call('POST /api/' + uploads, reader, 403, { params, multipart: attach([file]), membership: 'VIEWER', deny: true });
    await get(workspace + '/search/names', reader, { params, query: { q: 'resolución' }, membership: 'VIEWER' });
  });
  await run('workspace content search after grant', async () => {
    const until = Date.now() + 8000;
    let found = false;
    do {
      const data = await get(workspace + '/search', reader, { params, query, membership: 'VIEWER', state: 'shared' });
      found = data.results.some((hit) => hit.sourceId === resource.id);
      if (found) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    } while (Date.now() < until);
    assert.equal(found, true);
  });
  await member(workspaceId, 'VIEWER', false);
  await run('revocation', () => deny('revoked'));
  await run('move and delete', async () => {
    const move = current + '/folder';
    await patch(move, admin, { folderId: contracts, confirmVisibilityChange: true }, resource);
    await get(workspace + '/documents', admin, { params, query: { folderId: contracts },
      check: (r) => assert.equal(r.body.length, 1) });
    await call('DELETE /api/' + current, admin, 400, { params: resource });
    await call('DELETE /api/' + current, admin, 200, { params: resource, body: { reason } });
    await call('GET /api/' + current + '/file', admin, 404, { params: resource, state: 'deleted' });
  });
  await run('personal transition', async () => {
    const { results: [row] } = await upload([entry('Traslado.txt', 'Documento de traslado individual TEST.')], check);
    const scope = { workspaceId, id: row.documentId };
    const body = { confirmAccessChange: true };
    await call('PATCH /api/' + current + '/personal', reader, 404,
      { params: scope, body, membership: 'revoked', deny: true });
    await patch(current + '/personal', admin, body, scope);
    await get('personal/documents/{id}', admin, { params: scope, membership: 'owner', state: 'private' });
    await call('GET /api/' + current, admin, 404, { params: scope, state: 'moved to personal' });
    await patch('personal/documents/{id}/share', admin, { ...body, workspaceId }, scope);
    await get(current, admin, { params: scope, state: 'shared' });
  });
  await run('image OCR', async () => {
    const { results: [row] } = await post(uploads, admin, undefined, params, {
      multipart: (req) => req.attach('files', 'src/corpus/fixtures/sprint154a1-image-only.pdf'), check,
    });
    const scope = { workspaceId, id: row.documentId };
    await call('POST /api/' + current + '/ocr', reader, 404, { params: scope, deny: true, membership: 'revoked' });
    const result = await post(current + '/ocr', admin, {}, scope);
    assert.ok(result.state && result.state !== 'NOT_REQUIRED');
  });
  await run('long unicode names and nearly full multipart budget', async () => {
    const role = 'DIGESTO';
    const text = 'Prueba de nombre largo sintética.';
    const name = '📁' + 'ñ'.repeat(250) + '.txt';
    const files = [entry(name, text),entry('X' + name, text + ' Prueba de rechazo.')];
    const endpoint = 'personal/documents/upload';
    const details = {membership:'owner',state:'private'};
    const {results} = await post(endpoint, role, undefined, {}, { multipart:attach(files), ...details });
    assert.ok(results[0].documentId && results[1].status === 'ERROR' && results[1].message.includes('255'));
    const response = await get('personal/documents/{id}', role, {
      ...details,params: { id:results[0].documentId },
    });
    assert.equal(response.file.filename, name);
    const bytes = require('./hosted-ocr-quality.cjs').pdf(
      ('% ' + 'A'.repeat(120) + '\n').repeat(8000) + 'BT /F 12 Tf 54 682 Td (Sentencia TEST documento extenso) Tj ET',
      '/Font << /F 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    assert.ok(bytes.length > 950*1024 && bytes.length < 1024*1024);
    const large = await post(endpoint,role,undefined,{},{
      multipart:req=>req.attach('files',bytes,'Expediente grande.pdf'),...details,
    });
    assert.ok(large.results[0].documentId);
    await get('personal/documents/{id}/file',role,{
      ...details,params:{id:large.results[0].documentId},
      check:r=>assert.ok(bytes.equals(r.body)),
    });
    console.log('HOSTED_MULTIPART_BOUNDARY',JSON.stringify({accepted:255,rejected:256,pdfBytes:bytes.length}));
  });
  await run('partial rejection', async () => {
    await upload([entry('cero.txt', ''), entry('dañado.pdf', '%PDF-bad'),
      entry('no-admitido.test', 'invalid'), entry('válido.txt', 'Lote válido de control sintético.')],
    (r) => assert.deepEqual(r.body.results.map((x) => x.status === 'ERROR'), [true, true, true, false]));
    await call('POST /api/' + uploads, admin, 400, { params, multipart: attach(Array(21).fill(file)) });
  });
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const volumes = [];
  try {
    for (const count of [1, 10, 20, 50, 100, 500]) {
      if (count > 100) {
        const { bavail, bsize } = fs.statfsSync(out);
        if (process.memoryUsage.rss() >= 1024 ** 3 || require('node:os').freemem() < 1024 ** 3 ||
          bavail * bsize < 2 * 1024 ** 3 || volumes.at(-1).ms > 10000) {
          console.log('HOSTED_DOCUMENT_BATCH_STOP=resource_guard');
          break;
        }
      }
      const items = Array.from({ length: count }, (_, i) =>
        entry('Resolución año ' + count + ' Nº ' + i + '.txt', 'Prueba sintética de lote ' + count + ' índice ' + i));
      const started = performance.now();
      const ids = [];
      for (let i = 0; i < count; i += 20) {
        const { results } = await upload(items.slice(i, i + 20), check);
        ids.push(...results.map((x) => x.documentId));
      }
      const ms = Math.round(performance.now() - started);
      assert.equal(new Set(ids).size, count);
      const { rows } = await db.query('SELECT d."documentId", d."folderId", f."originalFilename", f."storageKey", f.sha256 FROM "WorkspaceDocument" d JOIN "CorpusDocumentFile" f ON f."documentId"=d."documentId" WHERE d."workspaceId"=$1 AND d."documentId"=ANY($2::text[])', [workspaceId, ids]);
      assert.equal(rows.length, count);
      for (const row of rows) {
        const expected = items[ids.indexOf(row.documentId)];
        assert.equal(row.folderId, folderId);
        assert.equal(row.originalFilename, expected.name);
        assert.equal(row.sha256, digest(expected.bytes));
        assert.equal(row.storageKey, row.sha256.slice(0, 2) + '/' + row.sha256 + '.txt');
        assert.equal(digest(fs.readFileSync(path.join(process.env.BJC_CORPUS_STORAGE_PATH, row.storageKey))), row.sha256);
      }
      const duplicate = await upload([items[0]], check);
      assert.equal(duplicate.results[0].duplicate, true);
      assert.equal(duplicate.results[0].documentId, ids[0]);
      const row = { count, requests: Math.ceil(count / 20), ms, rss: process.memoryUsage.rss(),
        bytes: items.reduce((total, x) => total + x.bytes.length, 0), verified: rows.length };
      volumes.push(row);
      console.log('HOSTED_DOCUMENT_BATCH', JSON.stringify(row));
      save('uploads', volumes);
    }
    const pageMeasurements = [];
    let reference;
    for (const pageSize of [100, 1, 10, 20, 50, 100]) {
      const start = performance.now();
      const {results,total} = await get(workspace + '/documents',admin,{
        params,query:{folderId,page:1,pageSize},membership:'ADMIN',state:'shared',
      });
      const durationMs = +(performance.now()-start).toFixed(2);
      assert.ok(total >= 100);
      assert.equal(results.length,pageSize);
      const ids = results.map((row)=>row.documentId);
      reference ??= ids;
      assert.deepEqual(ids,reference.slice(0,pageSize));
      assert.equal(new Set(ids).size,pageSize);
      assert.ok(results.every((row)=>row.folder.id===folderId &&
        row.visibilityLabel==='Compartido' && row.folder.visibilityLabel===row.visibilityLabel));
      pageMeasurements.push({pageSize,durationMs,total});
    }
    save('pages',pageMeasurements);
  } finally {
    await db.end();
  }
};
