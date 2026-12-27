'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const viewports = require('./viewports.cjs');
const { publicRoutes, authenticatedRoutes, authScenarios } = require('./route-registry.cjs');
const { classifyConsoleMessage, classifyRequestFailure, isExpectedNetworkStatus } = require('./classifiers.cjs');
const { fixtureForRequest, pdfBuffer } = require('./fixtures.cjs');

test('the responsive matrix contains the eleven requested unique viewports', () => {
  assert.deepEqual(viewports.map(({ width, height }) => `${width}x${height}`), [
    '390x844', '430x932', '768x1024', '1024x768', '1366x768', '1440x900', '1536x864', '1600x900', '1920x1080', '1920x1200', '2560x1440',
  ]);
});

test('public and authenticated routes have explicit availability', () => {
  assert.deepEqual(publicRoutes.map((route) => route.route), ['/', '/login', '/consulta', '/fallos/ux-qa-001']);
  assert.deepEqual(authenticatedRoutes.map((route) => route.route), ['/galilei', '/personal', '/spaces/manage', '/admin/jurisprudencia/ocr']);
  assert.ok(authenticatedRoutes.every((route) => route.expectedAvailability === 'PRESENT_AUTHENTICATED'));
  assert.deepEqual(authScenarios.map((scenario) => scenario.id), [
    'ONE_DEPENDENCY', 'MULTI_DEPENDENCY', 'PERSONAL_OWNER', 'SHARED_MEMBER',
    'SHARED_NON_MEMBER', 'RESTRICTED_ALLOWED', 'RESTRICTED_DENIED', 'ADMIN_OPERATOR',
  ]);
  assert.ok(authenticatedRoutes.every((route) => route.status === 'COVERED_BY_PRODUCT_E2E' && route.coverageFiles.length > 0));
  assert.ok(authScenarios.every((scenario) => scenario.status === 'COVERED_BY_PRODUCT_E2E' && scenario.credentials === 'ISOLATED_QA' && scenario.coverageFiles.length > 0));
});

test('console and network classifiers separate React warnings, React tooling, and expected blob aborts', () => {
  assert.equal(classifyConsoleMessage('warning', 'Warning: React state update'), 'REACT_WARNING');
  assert.equal(classifyConsoleMessage('warning', 'Download the React DevTools'), 'REACT_DEV_TOOLING');
  assert.equal(classifyConsoleMessage('error', 'Failed to load resource: the server responded with a status of 503 (Service Unavailable)'), 'EXPECTED_SYNTHETIC_SERVICE_UNAVAILABLE');
  assert.equal(classifyRequestFailure('blob:http://local/doc', 'net::ERR_ABORTED'), 'EXPECTED_BLOB_ABORT');
  assert.equal(classifyRequestFailure('https://api.invalid/search', 'net::ERR_CONNECTION_REFUSED'), 'NETWORK_FAILURE');
});

test('synthetic PDF and paginated search fixtures are deterministic', () => {
  assert.equal(pdfBuffer.subarray(0, 8).toString('ascii'), '%PDF-1.4');
  const request = (page) => ({ url: () => `http://local/api/public/busqueda?page=${page}`, method: () => 'GET' });
  const first = fixtureForRequest(request(1));
  const second = fixtureForRequest(request(2));
  assert.equal(first.status, 200);
  assert.equal(JSON.parse(first.body).meta.pageCount, 2);
  assert.notEqual(JSON.parse(first.body).data[0].id, JSON.parse(second.body).data[0].id);
});

test('the anonymous browser fixture returns a scoped session denial', () => {
  const url = 'http://local/api/auth/me';
  const fixture = fixtureForRequest({ url: () => url, method: () => 'GET' });
  assert.equal(fixture.status, 401);
  assert.equal(fixture.fallback, undefined);
  assert.equal(isExpectedNetworkStatus(url, fixture.status), true);
  assert.equal(isExpectedNetworkStatus('http://local/api/usuarios', 401), false);
});

test('reporter separates product E2E references from actual responsive passes and accounts for every status', () => {
  const Reporter = require('./reporter.cjs');
  const input = ['PASS', 'FAIL', 'DEFERRED_ENV', 'AUTH_E2E_RUN_SEPARATELY', 'COVERED_BY_PRODUCT_E2E', 'UNKNOWN'];
  const totals = Reporter.countScenarios(input.map((status) => ({ status })));
  assert.equal(totals.total, 6);
  assert.equal(totals.pass, 1);
  assert.equal(totals.fail, 1);
  assert.equal(totals.mapped, 1);
  assert.equal(totals.deferred, 2);
  assert.equal(totals.other, 1);
  assert.equal(totals.byStatus.UNKNOWN, 1);
});
