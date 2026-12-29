'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

async function installFixture(page, role, endpoint, json) {
  const user = {
    id: 8970,
    nombre: 'Cuenta',
    apellido: 'QA',
    email: 'consulta-qa@example.invalid',
    activo: true,
    rol: { id: 1, nombre: role },
  };
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: user });
    if (path === endpoint) return route.fulfill({ json });
    return route.fallback();
  });
}

for (const role of ['DIGESTO', 'ADMIN', 'OPERADOR']) {
  test('Digesto conserva el título y ofrece la ficha de Corpus según el rol ' + role + ' @product-polish', async ({ page }) => {
    const doc = {
      id: 'doc-qa-2026', title: 'Recurso de apelación de prueba', court: 'Tribunal de Prueba',
      chamber: 'Sala Sintética', caseNumber: 'TEST 565/26', decisionDate: '2026-04-21',
    };
    await installFixture(page, role, '/api/corpus/curation/digesto/collections/col-qa', {
      id: 'col-qa', name: 'Colección de prueba', description: null, total: 1, page: 1, pageSize: 25, documents: [doc],
    });
    if (role === 'DIGESTO') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/digesto/col-qa');
    await expect(page.getByText(doc.title, { exact: true })).toBeVisible();
    await expect(page.getByText(/TEST 565\/26.*Tribunal de Prueba/)).toBeVisible();
    const link = page.getByRole('link', { name: doc.title });
    if (role === 'DIGESTO') {
      await expect(link).toHaveCount(0);
      await expect(page.locator('a[href="/corpus/doc-qa-2026"]')).toHaveCount(0);
      await page.goto('/corpus/doc-qa-2026');
      await expect(page.getByText('No autorizado', { exact: true })).toBeVisible();
    } else {
      await expect(link).toHaveAttribute('href', '/corpus/doc-qa-2026');
    }
  });
}

for (const role of ['REVISOR', 'ADMIN', 'OPERADOR', 'JURISPRUDENCIA']) {
  test('Citas conserva contexto, origen y página con enlaces editoriales según el rol ' + role + ' @product-polish', async ({ page }) => {
    const item = {
      id: 25, sourceSentenceId: 803, targetSentenceId: null, rawCitation: 'Resolución TEST 35/26',
      normalizedIdentifier: 'TEST 35/26', identifierType: 'EXPEDIENTE', status: 'DETECTED_CANDIDATE',
      extractionMethod: 'PDF', page: 2, parserVersion: '1', citationFamily: 'fallo',
      sourcePage: 2, sourceTextKind: 'NATIVE', sourceContext: 'Referencia de prueba a la resolución TEST 35/26.',
      sourceChecksum: null, resolutionOutcome: null, resolutionReason: null, parsedFields: null,
      sourceSentence: {
        id: 803, slugPublico: null, caratula: 'Recurso extraordinario de prueba',
        expediente: 'TEST 560/26', sala: 'Sala Sintética', fecha: '2026-04-21',
      },
      targetSentence: null,
    };
    await installFixture(page, role, '/api/research/citation-candidates', { data: [item], meta: { total: 1 } });
    if (role === 'REVISOR') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/citas-pendientes');
    const source = page.locator('#citation-source-id');
    await expect(source).toBeVisible();
    await expect(source).toHaveAccessibleDescription(/referencias de este fallo/);
    expect(await source.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(40);
    const card = page.getByRole('article').filter({ hasText: item.rawCitation });
    await expect(card.getByText(item.sourceSentence.caratula, { exact: true })).toBeVisible();
    await expect(card.getByText(/página física del PDF 2 · texto del PDF/)).toBeVisible();
    await card.getByText('Ver contexto fuente', { exact: true }).click();
    await expect(card.getByText(item.sourceContext)).toBeVisible();
    await expect(card.getByRole('button', { name: 'Sin resolver' })).toBeEnabled();
    if (role === 'REVISOR') {
      await expect(card.locator('a[href^="/sentencias/"]')).toHaveCount(0);
      await expect(card.getByText('Abrir página fuente')).toHaveCount(0);
      for (const path of ['/sentencias/803', '/sentencias/803/documento?page=2']) {
        await page.goto(path);
        await expect(page.getByText('No autorizado', { exact: true })).toBeVisible();
      }
    } else {
      await expect(card.getByRole('link', { name: item.sourceSentence.caratula })).toHaveAttribute('href', '/sentencias/803');
      await expect(card.getByRole('link', { name: 'Abrir página fuente' })).toHaveAttribute('href', '/sentencias/803/documento?page=2');
    }
  });
}
