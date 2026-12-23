'use strict';

const { test: base } = require('@playwright/test');
const { fixtureForRequest } = require('./fixtures.cjs');
const { classifyConsoleMessage, classifyRequestFailure, isExpectedNetworkStatus } = require('./classifiers.cjs');

const test = base.extend({
  page: async ({ page }, use) => {
    const diagnostics = { console: [], pageErrors: [], networkErrors: [], fixtureMisses: [], expectedInvalidSearchPageConsoleErrors: 0, expectedLongSearchConsoleErrors: 0, expectedAnonymousConsoleErrors: 0 };
    page.__uxQaDiagnostics = diagnostics;
    page.on('console', (message) => {
      const text = message.text();
      let classification = classifyConsoleMessage(message.type(), text);
      if (message.type() === 'error' && diagnostics.expectedAnonymousConsoleErrors > 0 && /status of 401 \(Unauthorized\)/iu.test(text)) {
        diagnostics.expectedAnonymousConsoleErrors -= 1;
        classification = 'EXPECTED_ANONYMOUS_SESSION';
      }
      if (
        message.type() === 'error' &&
        diagnostics.expectedInvalidSearchPageConsoleErrors > 0 &&
        /status of 400 \(Bad Request\)/iu.test(text)
      ) {
        diagnostics.expectedInvalidSearchPageConsoleErrors -= 1;
        classification = 'EXPECTED_INVALID_SEARCH_PAGE';
      }
      if (
        message.type() === 'error' &&
        diagnostics.expectedLongSearchConsoleErrors > 0 &&
        /status of 400 \(Bad Request\)/iu.test(text)
      ) {
        diagnostics.expectedLongSearchConsoleErrors -= 1;
        classification = 'EXPECTED_LONG_SEARCH_REJECTION';
      }
      diagnostics.console.push({ type: message.type(), text, classification });
    });
    page.on('pageerror', (error) => diagnostics.pageErrors.push({ text: error.message }));
    page.on('response', (response) => {
      if (response.status() === 401 && new URL(response.url()).pathname === '/api/auth/me') {
        diagnostics.expectedAnonymousConsoleErrors += 1;
      }
      if (response.status() === 400) {
        const url = new URL(response.url());
        if (url.pathname.endsWith('/api/public/busqueda') && Number(url.searchParams.get('page')) === 999999) {
          diagnostics.expectedInvalidSearchPageConsoleErrors += 1;
        }
        if (url.pathname.endsWith('/api/public/busqueda') && (url.searchParams.get('q') || '').length > 512) {
          diagnostics.expectedLongSearchConsoleErrors += 1;
        }
      }
      if (response.status() >= 400 && !isExpectedNetworkStatus(response.url(), response.status())) {
        diagnostics.networkErrors.push({ kind: 'http', url: response.url(), status: response.status() });
      }
    });
    page.on('requestfailed', (request) => {
      const failure = request.failure()?.errorText || 'request failed';
      const classification = classifyRequestFailure(request.url(), failure);
      if (classification !== 'EXPECTED_BLOB_ABORT' && classification !== 'NAVIGATION_ABORT') {
        diagnostics.networkErrors.push({ kind: 'request', url: request.url(), error: failure, classification });
      }
    });
    await page.route('**/api/**', async (route) => {
      const requestUrl = new URL(route.request().url());
      if (
        route.request().method() === 'GET' &&
        requestUrl.pathname.endsWith('/public/busqueda') &&
        requestUrl.searchParams.get('q') === 'UX_QA_LOADING'
      ) {
        await new Promise((resolve) => setTimeout(resolve, 600));
      }
      const fixture = fixtureForRequest(route.request());
      if (fixture.fallback) diagnostics.fixtureMisses.push({ method: route.request().method(), url: route.request().url() });
      await route.fulfill({
        status: fixture.status,
        contentType: fixture.contentType,
        body: fixture.body,
      });
    });
    await use(page);
  },
});

module.exports = { test };
