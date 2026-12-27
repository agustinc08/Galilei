'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

module.exports = async function sourceCases({ workspaceId, role, post, patch, get, call, outside }) {
  const workspace = 'workspaces/{workspaceId}';
  const params = { workspaceId };
  // Backslashes are ordinary characters on Linux. No network share is opened.
  assert.equal(process.platform, 'linux');
  assert.equal(
    fs.realpathSync(process.cwd()),
    path.join(fs.realpathSync(process.env.GITHUB_WORKSPACE), 'server'),
  );
  const location = '\\\\localhost\\GalileiTestFiles' + role;
  assert.equal(path.dirname(path.resolve(location)), process.cwd());
  fs.mkdirSync(location);
  fs.copyFileSync('src/corpus/fixtures/sprint154a1-image-only.pdf', path.join(location, 'resolucion.pdf'));
  const collection = workspace + '/sources';
  const source = collection + '/{sourceId}';
  const { status } = await post(collection + '/test-access', role, { path: location }, params);
  assert.equal(status, 'CONNECTED');
  const { id: sourceId } = await post(collection, role, { name: 'Documentos TEST', path: location }, params);
  const scope = { workspaceId, sourceId };
  if (outside) {
    for (const suffix of ['', '/files', '/runs']) {
      await outside('GET', 'sources/{sourceId}' + suffix, { params: scope });
    }
    await outside('GET', 'search/sources/{sourceId}/folders', { params: scope });
    await outside('POST', 'sources/test-access', { body: { path: location } });
    await outside('POST', 'sources', { body: { name: 'Intento TEST', path: location } });
    await outside('POST', 'sources/{sourceId}/scan', { params: scope, body: {} });
    await outside('PATCH', 'sources/{sourceId}', { params: scope, body: { enabled: false } });
  }
  await get(source, role, { params: scope });
  await patch(source, role, { enabled: false }, scope);
  await call('POST /api/' + source + '/scan', role, 400, { params: scope, state: 'paused' });
  await patch(source, role, { enabled: true }, scope);
  await post(source + '/scan', role, {}, scope);
  const until = Date.now() + 15000;
  let last;
  do {
    [last] = await get(source + '/runs', role, { params: scope });
    if (!['RUNNING', 'QUEUED'].includes(last.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  } while (Date.now() < until);
  assert.equal(last.status, 'COMPLETED');
  assert.equal(last.filesSeen, 1);
  await get(source + '/files', role, { params: scope });
  await get(workspace + '/search/sources/{sourceId}/folders', role, { params: scope });
  console.log('HOSTED_SOURCE=PASS local_posix_fixture=true smb=false');
};
