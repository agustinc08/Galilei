'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

test('Fechas y acciones de los archivos y sumarios se leen sin mover lateralmente la tabla @product-polish @visual-final', async ({ page }) => {
  await page.route('**/api/auth/me', route => route.fulfill({ json: {
    id: 8901, nombre: 'Cuenta', apellido: 'Visual', email: 'visual@example.invalid',
    activo: true, rol: { id: 1, nombre: 'ADMIN' },
  } }));
  await page.route('**/api/sentencias?*', route => route.fulfill({ json: {
    data: [901, 902].map(id => ({ id, numeroSentencia: 'QA-' + id + '-2026', sala: 'Sala ' + id, fecha: '2026-11-23T15:30:00Z' })),
    meta: { total: 2, page: 1, pageSize: 10, pageCount: 1 },
  } }));
  await page.route('**/api/sumarios?*', route => route.fulfill({ json: {
    data: [1, 2].map(id => ({
      id, numeroSumario: 'SUM-' + id, sentenciaId: 901, publicado: true, activo: true, createdAt: '2026-11-23T15:30:00Z',
      tema: 'Responsabilidad por daños en el transporte interurbano', sentencia: { numeroSentencia: 'QA-901' },
    })),
    meta: { total: 2, page: 1, pageSize: 20, pageCount: 1 },
  } }));
  await page.goto('/archivos');
  const table = page.locator('table');
  const first = table.locator('tbody tr').first();
  await expect(first).toContainText('QA-901');
  await expect(first.getByRole('link', { name: 'Ver sentencia' })).toHaveAttribute('href', '/sentencias/901');
  for (const action of ['Administrar PDFs', 'Editar']) {
    if (action === 'Editar') await page.goto('/sumarios');
    await expect(first.getByRole('button', { name: action })).toBeVisible();
    for (const width of [360, 390, 430, 768, 1024, 1366, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const overhang = await table.evaluate(node => {
        const wrapper = node.parentElement;
        return Math.max(wrapper.scrollWidth - wrapper.clientWidth, document.body.scrollWidth - innerWidth);
      });
      expect(overhang, action + ' · ' + width).toBeLessThanOrEqual(1);
    }
  }
});

test('Anterior, página actual y Siguiente quedan alineados al cambiar el ancho @product-polish @visual-final', async ({ page }) => {
  await page.goto('/consulta');
  const current = page.locator('main [aria-current="page"]').filter({ hasText: /^1$/ });
  await expect(current).toBeVisible();
  for (const width of [360, 390, 430, 768, 1366, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const row = await current.evaluate(marker => [marker.previousElementSibling, marker, marker.nextElementSibling].map(el => {
      const { top, bottom, height } = el.getBoundingClientRect();
      return { center: (top + bottom) / 2, height };
    }));
    for (const item of row) {
      expect(item.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(row[1].center - item.center)).toBeLessThanOrEqual(1);
    }
  }
});

test('La cuenta de Sala habla en singular cuando solo hay un archivo @product-polish @visual-final', async ({ page }) => {
  const id = 'sala-lista';
  await page.route('**/api/auth/me', r => r.fulfill({ json: {
    id: 8901, nombre: 'Cuenta', apellido: 'Visual', email: 'visual@example.invalid',
    activo: true, rol: { id: 3, nombre: 'LECTOR' },
  } }));
  await page.route('**/api/workspaces/mine', r => r.fulfill({ json: [
    { id, name: 'Sala de prueba', code: 'QA', type: 'SALA', role: 'VIEWER' },
  ] }));
  await page.route('**/api/workspaces/*/folders', r => r.fulfill({ json: [] }));
  await page.route('**/api/workspaces/*/search/sources', r => r.fulfill({ json: [] }));
  await page.route('**/api/workspaces/*/documents**', r => r.fulfill({ json: {
    page: 1, pageSize: 20, total: 1, results: [{
      createdAt: '2026-11-23T12:00:00Z', folder: null, document: {
        id: 'qa-901', title: 'Acta', status: 'INDEXED', documentType: 'PDF', file: { filename: 'Acta.pdf', mimeType: 'application/pdf' },
      },
    }],
  } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/spaces?workspaceId=' + id);
  await expect(page.getByText('1 documento en esta página', { exact: true })).toBeVisible();
  await expect(page.getByText(/1 accesible en Documentos compartidos/u)).toBeVisible();
});

test('el lector conserva la posición de los controles al conocer el número de páginas @visual-final @product-polish', async ({ page }) => {
  const { pdfBuffer } = require('../ux-qa/fixtures.cjs');
  const path = '/api/corpus/documents/901';
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/auth/me', route => route.fulfill({ json: {
    id: 8901, nombre: 'Cuenta', apellido: 'Visual', email: 'visual@example.invalid',
    activo: true, rol: { id: 1, nombre: 'ADMIN' },
  } }));
  await page.route('**/api/corpus/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === path + '/file') {
      await pending;
      return route.fulfill({ contentType: 'application/pdf', body: pdfBuffer });
    }
    if (url.pathname === path) return route.fulfill({ json: {
      id: '901', title: 'Dictamen sobre responsabilidad contractual', status: 'READY',
      source: { code: 'QA' }, file: { filename: 'qa.pdf', pageCount: 1, mimeType: 'application/pdf' },
      extraction: { status: 'EXTRACTED', pageCount: 1 },
    } });
    if (url.pathname === path + '/structure') return route.fulfill({ json: { data: { status: 'NO_STRUCTURE', sections: [] } } });
    if (/\/(collections|topics|tags)$/u.test(url.pathname)) return route.fulfill({ json: [] });
    if (url.pathname === '/api/corpus/curation/documents/901') return route.fulfill({ json: {
      editorialStatus: 'NO_REVIEWED', metadata: null, visibility: 'INTERNAL', anonymizationStatus: 'NOT_REQUIRED',
      associations: [], classifications: [], digestoCollections: [], digestoTopics: [], digestoTags: [], linkedSentencias: [], history: [],
    } });
    return route.fallback();
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  const zoom = page.getByRole('combobox', { name: /^Zoom/u });
  const controls = [page.getByRole('spinbutton', { name: 'Página' }), zoom,
    page.getByRole('button', { name: 'Descargar PDF' }), page.getByRole('button', { name: 'Página siguiente' })];
  const positions = () => Promise.all(controls.map(control => control.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  })));
  let before;
  try {
    await page.goto('/corpus/901');
    await expect(zoom).toBeDisabled();
    await page.evaluate(() => document.fonts.ready);
    before = await positions();
  } finally {
    release();
  }
  await expect(zoom).toBeEnabled();
  await expect(page.getByTestId('pdf-viewer-ready')).toBeVisible();
  const after = await positions();
  for (const [index, box] of after.entries()) {
    for (const key of ['x', 'y', 'width', 'height']) {
      expect(Math.abs(box[key] - before[index][key]), 'control ' + index + ' · ' + key).toBeLessThanOrEqual(1);
    }
  }
});
