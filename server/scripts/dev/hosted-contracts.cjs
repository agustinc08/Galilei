'use strict';
// Hosted-only application tests. No target URL or externally supplied account list.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
const request = require('supertest');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');

async function main() {
  const env = process.env;
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.BJC_DEPLOYMENT_ENV, 'development');
  assert.equal(env.OPENSEARCH_NODE, 'http://127.0.0.1:19239');
  assert.equal(env.OPENSEARCH_INDEX_ALIAS, 'galilei-ci-browser-active');
  assert.match(env.DATABASE_URL, /^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_from38$/u);
  const root = fs.realpathSync(env.BJC_QA_ROOT);
  assert.equal(path.dirname(root), fs.realpathSync(env.RUNNER_TEMP));
  assert.equal(fs.realpathSync(env.BJC_CORPUS_STORAGE_PATH), path.join(root, 'browser-storage'));
  assert.equal(fs.realpathSync(env.SPRINT10_CREDENTIALS_PATH), path.join(root, 'pilot-credentials.json'));
  const db = new Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  try {
    const { rows: [identity] } = await db.query("SELECT current_setting('data_directory') AS dir");
    assert.equal(fs.realpathSync(identity.dir), path.join(root, 'pgdata'));
  } finally {
    await db.end();
  }
  const { createApplicationAfterPreflight } = require('../../dist/src/config/runtime-bootstrap');
  const { AppModule } = require('../../dist/src/app.module');
  const { SafeExceptionFilter } = require('../../dist/src/safe-exception.filter');
  const { LocalApiRateLimiter } = require('../../dist/src/rate-limit.middleware');
  const { application: app } = await createApplicationAfterPreflight(env,
    () => NestFactory.create(AppModule, { logger: ['error'] }));
  const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  const { routes } = read('http-route-catalog.json');
  const catalog = new Map(routes.map((r) => [r.method + ' ' + r.url, r]));
  const { accounts } = read('pilot-credentials.json');
  const roleKeys = {
    ADMIN: 'admin', OPERADOR: 'operator', LECTOR: 'reader', REVISOR: 'reviewer',
    DIGESTO: 'digesto', JURISPRUDENCIA: 'jurisprudencia',
  };
  const identities = new Map();
  const tokens = new Map();
  const failures = [];
  let attempts = 0;
  try {
    const limiter = new LocalApiRateLimiter();
    app.set('json replacer',require('../../dist/src/http-json-value').httpJsonValue);
    app.use(limiter.middleware());
    app.useGlobalInterceptors(limiter.authenticated());
    app.useGlobalFilters(new SafeExceptionFilter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    const server = app.getHttpServer();
    const paths = app.getHttpAdapter().getInstance().router.stack.flatMap(({ route }) => {
      if (!route || !route.path.startsWith('/api/')) return [];
      return Object.keys(route.methods).map((method) =>
        method.toUpperCase() + ' ' + route.path.replace(/:(\w+)/gu, '{$1}').replace(/\/$/u, ''));
    });
    assert.deepEqual(paths.sort(), [...catalog.keys()].sort());
    console.log('HOSTED_REGISTERED_ROUTES_MATCH', paths.length);
    const run = async (name, fn) => {
      try {
        await fn();
      } catch (error) {
        // Do not serialize response bodies, request arguments, headers, or tokens.
        failures.push(name);
        console.error('CONTRACT_FAILURE', name, error.code ?? error.name, error.stack?.split('\n').find((s) => /hosted-.*cjs:/u.test(s)));
      }
    };
    // Preserve references in memory only, before the authorized logical delete.
    const retained = new Map();
    const prisma = app.get(require('../../dist/src/prisma/prisma.service').PrismaService);
    const call = async (key, role, status, opts = {}) => {
      const route = catalog.get(key);
      assert.ok(route, 'Unknown operation');
      const target = route.url.replace(/\{(\w+)\}/gu, (_, field) =>
        encodeURIComponent(opts.params?.[field] ?? 'fixture-absent'));
      const req = request(server)[route.method.toLowerCase()](target).timeout(30000);
      if (role) {
        assert.ok(tokens.has(role));
        req.set('Authorization', 'Bearer ' + tokens.get(role));
      }
      if (opts.query) req.query(opts.query);
      if (opts.body) req.send(opts.body);
      if (opts.multipart) opts.multipart(req);
      const track = status === 200 && (key === 'DELETE /api/personal/documents/{id}' ||
        key === 'DELETE /api/workspaces/{workspaceId}/documents/{id}');
      const documentId = opts.params?.id;
      const before = track ? await prisma.corpusDocumentFile.findMany({
        where: { documentId }, select: { storageKey: true, sizeBytes: true, sha256: true },
      }) : [];
      const res = await req;
      const attemptId = ++attempts;
      if (res.status !== status) {
        console.error('CONTRACT_STATUS', key, role ?? 'anonymous', opts.test ?? '', status, res.status);
        throw new Error('Unexpected HTTP status');
      }
      if (!route.public) assert.match(res.headers['cache-control'] ?? '', /\bno-store\b/u);
      if (res.type==='application/json' && /"(?:rutaArchivo|legacyPath|absolutePath|storageKey|passwordHash)"\s*:/u.test(res.text)) {
        throw new Error('Unexpected internal field in JSON response');
      }
      if (track) {
        assert.ok(documentId && before.length > 0 && !retained.has(documentId));
        retained.set(documentId, before);
      }
      if (opts.check) await opts.check(res);
      const preservation = opts.preservation ? await opts.preservation(res) : undefined;
      const permission = preservation ? 'REACH_POLICY' : opts.deny ? 'DENY' : !route.public && status < 300 && role ? 'ALLOW' : null;
      const entry = {
        id: (permission ? 'ACL-' : '') + 'SUPERTEST-' + attemptId, preservation,
        kind: 'http-integration', method: route.method, route: route.url,
        environment: 'hosted-nest-appmodule-postgresql-v4', suite: 'scripts/dev/hosted-contracts.cjs',
        test: opts.test ?? key, role: role ?? (opts.deny ? 'ANONYMOUS' : null),
        membership: opts.membership ?? null, resourceState: opts.state ?? null,
        permission, expected: [status], observed: res.status,
      };
      fs.appendFileSync(path.join(root, 'jest-http-evidence.ndjson'), JSON.stringify(entry) + '\n');
      return res.body;
    };
    const get = (url, role, opts) => call('GET /api/' + url, role, 200, opts);
    const post = (url, role, body, params, opts) => call('POST /api/' + url, role, 201, { body, params, ...opts });
    const patch = (url, role, body, params, opts) => call('PATCH /api/' + url, role, 200, { body, params, ...opts });
    const remove = (url, role, params) => call('DELETE /api/' + url, role, 200, { params });
    const authStart = performance.now();
    const admin = 'ADMIN';
    const reader = 'LECTOR';
    for (const [role, key] of Object.entries(roleKeys)) {
      const session = await post('auth/login', null, accounts[key], undefined, {
        check: (res) => {
          assert.ok(res.body.accessToken);
          assert.equal(res.body.user.rol.nombre, role);
        },
      });
      tokens.set(role, session.accessToken);
      identities.set(role, session.user.id);
      await get('auth/me', role, { check: (res) => assert.equal(res.body.id, session.user.id) });
    }

    // Only the session and global role policy is tested here. Resource decisions
    // require separate fixtures with a known owner, membership and lifecycle.
    for (const [key, route] of catalog) {
      if (!route.public) {
        await run('session ' + key, () => call(key, null, 401,
          { deny: true, test: 'session required', state: 'before resource lookup' }));
        for (const role of Object.keys(roleKeys)) {
          if (!route.roles.length || route.roles.includes('ROLES.' + role)) continue;
          await run('role ' + role + ' ' + key, () => call(key, role, 403,
            { deny: true, test: 'role excluded', state: 'before resource lookup' }));
        }
      }
      const actor = route.public ? null : route.roles[0]?.slice(6) ?? admin;
      if (route.inputs.some((input) => input.kind === 'Param' && input.pipes.includes('ParseIntPipe'))) {
        await run('integer ' + key, () => call(key, actor, 400, { test: 'non-numeric path parameter' }));
      }
      const dto = route.inputs.find((entry) =>
        ['Body', 'Query'].includes(entry.kind) && entry.type?.endsWith('Dto'));
      if (dto) {
        await run('DTO ' + key, () => call(key, actor, 400, {
          params: Object.fromEntries(route.inputs.filter((p) => p.kind === 'Param').map((p) => [p.field, 1])),
          [dto.kind.toLowerCase()]: { campoFueraDelContrato: 'TEST' }, test: 'reject undeclared ' + dto.kind + ' property',
        }));
      }
    }
    for (const [key, route] of catalog) {
      if (route.method !== 'GET' || route.url.includes('{')) continue;
      const url = route.url.slice(5);
      const actor = route.public ? null : route.roles[0]?.slice(6) ?? admin;
      if (url === 'research/comparisons/resolve' || url === 'research/comparisons/notes') continue;
      const query = {
        'busqueda/simple': { query: 'responsabilidad civil' }, 'busqueda/cita': { q: 'daños' },
        'busqueda/interpretar': { q: 'daños', operador: 'AND' },
        'busqueda/avanzada/exportar': { q: 'daños', formato: 'csv' },
        'public/busqueda/interpretacion': { q: 'daños' }, 'public/busqueda': { q: 'daños' },
        'sentencias/buscar': { query: 'daños' }, 'sumarios/buscar': { query: 'daños' },
        'personal/search': { q: 'daños' }, 'personal/search/names': { q: 'daños' },
      }[url] ?? (url.includes('busqueda/sugerencias') ? { q: 'daño' } : undefined);
      const readRoles = route.public ? [actor] : Object.keys(roleKeys).filter((role) =>
        !route.roles.length || route.roles.includes('ROLES.' + role));
      for (const readRole of readRoles) {
        await run('read ' + key + ' ' + readRole, () => get(url, readRole, { query,
          membership: url.startsWith('personal/') || url.startsWith('research/') ? 'owner' : undefined,
          check: (res) => {
        if (url === 'ia/health') assert.deepEqual(Object.keys(res.body).sort(), ['message', 'ok']);
        if (url === 'usuarios') assert.ok(res.body.data.every((user) => !('passwordHash' in user)));
        if (url === 'public/busqueda') assert.ok(Array.isArray(res.body.federated.results));
        if (url === 'auth/me') assert.equal(res.body.id, identities.get(readRole));
      } }));
      }
    }
    await run('own comparison notes', async () => {
      await get('research/comparisons/notes', reader, { query: { slugs: 'test-uno,test-dos' } });
      await call('GET /api/research/comparisons/notes', reader, 400);
    });
    await run('anonymous comparison syntax', () => call('GET /api/research/comparisons/resolve', null, 400));
    await run('stats inputs', async () => {
      await post('public/eventos', null, { tipoEvento: 'print_result' });
      for(const actor of ['ADMIN','OPERADOR']) await post('estadisticas/eventos', actor, { tipoEvento: 'print_result' });
      await post('estadisticas/eventos/share-link', null, {});
      await call('GET /api/estadisticas/uso/resumen', admin, 400, { query: { fechaDesde: 'ayer' } });
    });
    await run('catalogs', async () => {
      for (const name of ['salas', 'tipos-fallo', 'tribunales-origen']) {
        const url = 'catalogos/' + name;
        for (const actor of [admin, 'OPERADOR']) {
          const { data } = await post(url, actor, { nombre: 'Sintético ' + name + ' ' + actor });
          await patch(url + '/{id}', actor, { nombre: 'TEST ' + name + ' ' + actor }, { id: data.id });
        }
      }
    });
    await run('user lifecycle', async () => {
      const { data: roles } = await get('roles', admin);
      const rolId = roles.find((role) => role.nombre === reader).id;
      const initial = randomUUID();
      const email = 'synthetic-lifecycle@example.invalid';
      const { data: { id } } = await post('usuarios', admin,
        { nombre: 'TEST', password: initial, email, rolId });
      const url = 'usuarios/{id}';
      await get(url, admin, { params: { id } });
      await patch(url, admin, { apellido: 'Sintético' }, { id });
      const login = async (password) => {
        const session = await post('auth/login', null, { email, password });
        tokens.set(reader, session.accessToken);
      };
      const previous = tokens.get(reader);
      try {
        await login(initial);
        const changed = randomUUID();
        await post('auth/change-password', reader, { currentPassword: initial, newPassword: changed });
        await call('GET /api/auth/me', reader, 401, { deny: true, state: 'password changed' });
        await login(changed);
        const reset = randomUUID();
        await post(url + '/reset-password', admin, { newPassword: reset }, { id });
        await call('GET /api/auth/me', reader, 401, { deny: true, state: 'reset by admin' });
        await login(reset);
        await patch(url, admin, {rolId:roles.find((role)=>role.nombre==='REVISOR').id},{id});
        await call('GET /api/auth/me',reader,401,{deny:true,state:'role changed'});
        await patch(url, admin, {rolId},{id});
        await login(reset);
        await remove(url, admin, { id });
        await call('GET /api/auth/me', reader, 401, { deny: true, state: 'disabled' });
        await get(url + '/auditoria', admin, { params: { id } });
      } finally {
        tokens.set(reader, previous);
      }
    });
    for (const role of identities.keys()) {
      if (role === reader) continue; // Covered with reset and deactivation above.
      await run('change own credential ' + role, async () => {
        const { data: roles } = await get('roles', admin);
        const email = 'session-' + role.toLowerCase() + '@example.invalid';
        const password = randomUUID();
        const {data:user} = await post('usuarios', admin, {
          nombre:'Cuenta efímera TEST',email,password,rolId:roles.find((r)=>r.nombre===role).id,
        });
        const session = await post('auth/login', null, {email,password});
        assert.equal(session.user.rol.nombre, role);
        assert.equal(session.user.id, user.id);
        const previous = tokens.get(role);
        try {
          tokens.set(role,session.accessToken);
          await post('auth/change-password',role,{currentPassword:password,newPassword:randomUUID()}, {},
            {membership:'self',state:'new temporary account'});
          await call('GET /api/auth/me',role,401,{deny:true,state:'password changed'});
        } finally {
          tokens.set(role,previous);
        }
        await remove('usuarios/{id}',admin,{id:user.id});
      });
    }
    await run('saved search', async () => {
      const url = 'busquedas-guardadas/{id}';
      const { data: { id } } = await post('busquedas-guardadas', 'OPERADOR',
        { nombre: 'Daños sintéticos', queryJson: { q: 'daños' } });
      await get(url, 'OPERADOR', { params: { id } });
      await call('GET /api/' + url, admin, 404, { params: { id }, deny: true, membership: 'non-owner', state: 'saved' });
      const { meta } = await get(url + '/novedades', 'OPERADOR', { params: { id } });
      await post(url + '/novedades/vistas', 'OPERADOR', { viewedThrough: meta.evaluatedAt }, { id });
      await remove(url, 'OPERADOR', { id });
    });
    await run('role lifecycle', async () => {
      const { data: { id } } = await post('roles', admin, { nombre: 'SYNTHETIC_UNUSED' });
      await get('roles/{id}', admin, { params: { id } });
      await patch('roles/{id}', admin, { descripcion: 'TEST' }, { id });
      await remove('roles/{id}', admin, { id });
    });
    await run('incident report', async () => {
      const { data } = await post('reportes-problemas', reader,
        { tipo: 'FUNCIONAMIENTO', descripcion: 'Informe sintético de ensayo', ruta: '/personal' });
      await patch('admin/reportes-problemas/{id}', admin, { notasAdmin: 'Revisado' }, { id: data.id });
      const logs = await get('logs', admin);
      await get('logs/{id}', admin, { params: { id: logs.data[0].id } });
    });
    for (const actor of ['ADMIN', 'OPERADOR']) {
      await run('norms ' + actor, async () => {
        const route = 'normas/{id}';
        const { data: first } = await post('normas', actor, { codigo: 'TEST-' + actor, articulo: '123' });
        const { data: second } = await post('normas', actor, { codigo: 'TEST-' + actor, articulo: '456' });
        const params = { id: first.id };
        await get(route, actor, { params });
        await patch(route, actor, { titulo: 'Artículo de prueba' }, params);
        const relation = { articuloDestinoId: second.id, tipoRelacion: 'equivalente' };
        const { data } = await post(route + '/equivalencias', actor, relation, params);
        await get(route + '/equivalencias', actor, { params });
        await call('POST /api/' + route + '/equivalencias', actor, 400, { body: relation, params });
        await remove('equivalencias-normativas/{id}', actor, { id: data.id });
        await remove(route, actor, params);
      });
      await run('vocabulary ' + actor, async () => {
        const institute = 'institutos-juridicos/{id}';
        const synonym = 'sinonimos-juridicos/{id}';
        const source = { fuente: 'Procedencia sintética', identificadorFuente: 'TEST-0123-' + actor };
        const { data: item } = await post('institutos-juridicos', actor,
          { nombre: 'Voz sintética de ensayo ' + actor, materia: 'Civil', ...source });
        const params = { id: item.id };
        await get(institute, actor, {params});
        await patch(institute, actor, { descripcion: 'Ejemplo de prueba' }, params);
        await call('POST /api/' + institute + '/activacion', admin, 400, { body: { activo: true }, params });
        await post(institute + '/revision', admin, { estado: 'APROBADO' }, params);
        await post(institute + '/activacion', admin, { activo: true }, params);
        const { data } = await post(institute + '/sinonimos', actor,
          { termino: 'Voz de prueba ' + actor, ...source }, params);
        await get(institute + '/sinonimos', actor, { params });
        const syn = { id: data.id };
        await patch(synonym, actor, { termino: 'Voz alterna TEST ' + actor }, syn);
        await post(synonym + '/revision', admin, { estado: 'APROBADO' }, syn);
        await post(synonym + '/activacion', admin, { activo: true }, syn);
        await remove(synonym, actor, syn);
        await remove(institute, actor, params);
      });
    }
    for (const url of ['corpus/documents/admin/review','corpus/institutional-ingestions','ocr-human-review/queue',
      'personal/documents','personal/search','personal/search/names']) {
      await run('page zero ' + url, () => call('GET /api/' + url, admin, 400, { query: {page: '0'} }));
    }
    for (const suffix of ['/matches','/structure']) {
      await run('absent personal ' + suffix, () => call('GET /api/personal/documents/{id}' + suffix, reader, 404,
        { query: { q: 'ejemplo' }, state: 'absent fixture' }));
    }
    for (const url of ['sentencias/buscar', 'sumarios/buscar'])
      await run('missing term ' + url, () => call('GET /api/' + url, admin, 400));
    for (const route of ['GET corpus/institutional-ingestions/{id}', 'POST corpus/institutional-ingestions/{id}/cancel',
      'POST corpus/institutional-ingestions/{id}/retry-extraction', 'GET ocr-human-review/{reviewId}',
      'GET ocr-human-review/{reviewId}/file', 'POST ocr-human-review/{reviewId}/assign', 'POST ocr-human-review/{reviewId}/ocr']) {
      await run('absent ' + route, () => call(route.replace(' ', ' /api/'), admin, 404, {state: 'absent fixture'}));
    }
    await run('runtime OCR invalid field', () => call('POST /api/ocr-human-review/runtime/verify', admin, 400,
      { multipart: (req) => req.attach('unexpected', Buffer.from('TEST'), 'file.txt') }));
    await run('runtime OCR verification', async () => {
      await post('ocr-human-review/runtime/verify', admin, undefined, {}, {
        multipart: (req) => req.attach('file', 'src/corpus/fixtures/sprint154a1-image-only.pdf'),
        check: (res) => {
          assert.equal(res.body.originalPreserved, true);
          assert.equal(res.body.ocrAttempted, true);
          assert.notEqual(res.body.status, 'CONTROLLED_ERROR');
        },
      });
    });
    await run('ingestion fixtures', () => require('./hosted-ingestion-cases.cjs')({
      run, get, post, patch, call,
    }));
    await run('curation fixtures', () => require('./hosted-curation-cases.cjs')({
      prisma: app.get(require('../../dist/src/prisma/prisma.service').PrismaService),
      run, get, post, patch, remove, call,
    }));
    await run('document workflow', () => require('./hosted-document-cases.cjs')({
      run, get, post, patch, call, server, tokens, identities,
    }));
    await run('editorial workflow', () => require('./hosted-editorial-cases.cjs')({
      run, get, post, patch, remove, call, identities, catalog, prisma,
    }));
    await run('capacity fixture', () => require('./hosted-user-capacity.cjs')({ server, tokens, root, authStart }));
    await run('retention dry run', () => require('./hosted-ops-snapshot.cjs')(root, retained));
    for (const role of identities.keys()) {
      await run('logout ' + role, async () => {
        await post('auth/logout', role, {}, {}, { membership: 'self', state: 'active' });
        await call('GET /api/auth/me', role, 401, { deny: true, state: 'logged out' });
      });
    }
    console.log('HOSTED_CONTRACTS', JSON.stringify({ attempts, failures: failures.length }));
    if (failures.length) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error('Hosted contracts failed', error.code ?? error.name,
    error.stack?.split('\n').find((s) => s.includes('hosted-contracts.cjs:')));
  process.exitCode = 1;
});
