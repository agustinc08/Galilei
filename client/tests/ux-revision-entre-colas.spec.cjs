'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

const queuePath = '/api/corpus/documents/admin/review';
const batchPath = '/api/corpus/curation/classifications/batch';
const empty = { page: 1, pageSize: 50, total: 0, results: [] };
const source = {
  id: 'doc-qa', title: 'Causa de prueba sobre contrato', caseNumber: 'QA-2026',
  status: 'INDEXED', locations: [], associations: [], classifications: [],
};
const associations = {
  ...empty, total: 1,
  results: [{
    ...source, associations: [{
      id: 'assoc-1', targetId: 'sin-referencia', confidence: 'CANDIDATE',
      reviewStatus: 'REVIEW_PENDING', evidence: null,
    }],
  }],
};

function topics(page) {
  return {
    ...empty, page, total: 51,
    results: [{
      ...source, id: 'doc-tema-' + page, title: 'Documento de temas ' + page,
      classifications: [{
        id: 'tema-' + page, category: 'Materia', value: 'Tema de prueba ' + page,
        origin: 'Asistida', confidence: 0.72, reviewStatus: 'SUGGESTED',
      }],
    }],
  };
}

function gate() {
  let release;
  const ready = new Promise((resolve) => { release = resolve; });
  return { ready, release };
}

async function mockReview(page, role, handle) {
  const user = {
    id: 8965, nombre: 'Cuenta', apellido: 'QA', email: 'revision-qa@example.invalid',
    activo: true, rol: { id: 1, nombre: role },
  };
  const calls = [];
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: user });
    calls.push(route.request().method() + ' ' + url.pathname);
    return handle(route, url);
  });
  return calls;
}

function matchesQueue(filter, number) {
  return (request) => {
    const url = new URL(request.url());
    return url.pathname === queuePath && url.searchParams.get('filter') === filter &&
      url.searchParams.get('page') === String(number);
  };
}

test('La selección se limpia al paginar y una respuesta tardía no cambia la cola visible @product-polish', async ({ page }) => {
  const first = gate();
  const next = gate();
  await page.setViewportSize({ width: 390, height: 844 });
  const calls = await mockReview(page, 'REVISOR', async (route, url) => {
    if (url.pathname !== queuePath) return route.fallback();
    if (url.searchParams.get('filter') === 'candidate') return route.fulfill({ json: associations });
    const number = Number(url.searchParams.get('page'));
    await (number === 1 ? first.ready : next.ready);
    return route.fulfill({ json: topics(number) });
  });
  try {
    const firstRead = page.waitForRequest(matchesQueue('classification', 1));
    await page.goto('/revision?filter=classification');
    await firstRead;
    await expect(page.getByText(/Cargando la cola de revisión/)).toBeVisible();
    await expect(page.getByText(/No hay temas sugeridos/)).toHaveCount(0);
    first.release();
    await page.getByRole('checkbox', { name: /Tema de prueba 1/ }).check();
    await expect(page.getByRole('button', { name: 'Aprobar seleccionadas' })).toBeEnabled();
    const secondRead = page.waitForRequest(matchesQueue('classification', 2));
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await secondRead;
    await expect(page.getByText(/Cargando la cola de revisión/)).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Aprobar seleccionadas' })).toHaveCount(0);
    await page.getByRole('button', { name: /^Asociaciones/ }).click();
    const link = page.getByRole('link', { name: /Causa de prueba sobre contrato/ });
    await expect(link).toHaveAttribute('href', '/corpus/doc-qa');
    const late = page.waitForResponse(matchesQueue('classification', 2));
    next.release();
    await (await late).finished();
    await page.waitForLoadState('networkidle');
    await expect(link).toBeVisible();
    await expect(page.getByRole('button', { name: 'Asociaciones · 1' })).toHaveAttribute('aria-pressed', 'true');
    const approve = page.getByRole('button', { name: 'Aprobar vínculo' });
    await expect(approve).toBeDisabled();
    await expect(approve).toHaveAccessibleDescription(/se necesita un ID de sentencia verificable/);
    await expect(page.getByText('Para aprobar el vínculo se necesita un ID de sentencia verificable.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rechazar', exact: true })).toBeEnabled();
    expect(calls).toEqual(Array(3).fill('GET ' + queuePath));
  } finally {
    first.release();
    next.release();
  }
});

test('Revisión no presenta datos viejos ni un vacío durante el error y reintenta la misma cola @product-polish', async ({ page }) => {
  let ocrCalls = 0;
  await mockReview(page, 'OPERADOR', async (route, url) => {
    if (url.pathname !== queuePath) return route.fallback();
    if (url.searchParams.get('filter') === 'candidate') return route.fulfill({ json: associations });
    if (url.searchParams.get('filter') !== 'ocr') return route.fallback();
    if (++ocrCalls === 1) return route.fulfill({ status: 503, json: { message: 'Cola en mantenimiento de prueba.' } });
    return route.fulfill({ json: empty });
  });
  await page.goto('/revision');
  await expect(page.getByRole('link', { name: /Causa de prueba sobre contrato/ })).toBeVisible();
  await page.getByRole('button', { name: /^OCR pendiente/ }).click();
  await expect(page.getByRole('alert')).toContainText('Cola en mantenimiento de prueba.');
  await expect(page.getByText('Causa de prueba sobre contrato')).toHaveCount(0);
  await expect(page.getByText(/No hay documentos para revisar/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText(/No hay documentos para revisar/)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(ocrCalls).toBe(2);
});

test('Un fallo tardío de una cola descartada no oculta los temas activos @product-polish', async ({ page }) => {
  const previous = gate();
  await mockReview(page, 'JURISPRUDENCIA', async (route, url) => {
    if (url.pathname !== queuePath) return route.fallback();
    if (url.searchParams.get('filter') === 'classification') return route.fulfill({ json: topics(1) });
    await previous.ready;
    return route.fulfill({ status: 503, json: { message: 'Error de la cola anterior.' } });
  });
  try {
    const pending = page.waitForRequest(matchesQueue('candidate', 1));
    await page.goto('/revision');
    await pending;
    await page.getByRole('button', { name: /^Temas sugeridos/ }).click();
    const topic = page.getByRole('checkbox', { name: /Tema de prueba 1/ });
    await topic.check();
    const late = page.waitForResponse(matchesQueue('candidate', 1));
    previous.release();
    await (await late).finished();
    await page.waitForLoadState('networkidle');
    await expect(topic).toBeChecked();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Documento de temas 1/ })).toHaveAttribute('href', '/corpus/doc-tema-1');
  } finally {
    previous.release();
  }
});

test('Una decisión de lote mantiene bloqueada la navegación hasta terminar y refresca una vez @product-polish', async ({ page }) => {
  const saving = gate();
  const payloads = [];
  const calls = await mockReview(page, 'ADMIN', async (route, url) => {
    if (url.pathname === queuePath) return route.fulfill({ json: payloads.length ? empty : topics(1) });
    if (url.pathname !== batchPath) return route.fallback();
    payloads.push(route.request().postDataJSON());
    await saving.ready;
    return route.fulfill({ json: { count: 1 } });
  });
  try {
    await page.goto('/revision?filter=classification');
    const item = page.getByRole('checkbox', { name: /Tema de prueba 1/ });
    await item.check();
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Aprobar seleccionadas' }).click();
    await expect(page.getByText(/Guardando decisión/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Asociaciones/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    await expect(item).toBeDisabled();
    saving.release();
    await expect(page.getByText(/No hay temas sugeridos/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Asociaciones/ })).toBeEnabled();
    expect(payloads).toEqual([{ ids: ['tema-1'], status: 'APPROVED' }]);
    expect(calls).toEqual(['GET ' + queuePath, 'POST ' + batchPath, 'GET ' + queuePath]);
  } finally {
    saving.release();
  }
});

test('Tras resolver el último vínculo de la segunda página se recuperan los 50 pendientes @product-polish', async ({ page }) => {
  const reads = [];
  const writes = [];
  await mockReview(page, 'REVISOR', async (route, url) => {
    if (url.pathname === '/api/corpus/curation/associations/assoc-51') {
      writes.push([route.request().method(), route.request().postDataJSON()]);
      return route.fulfill({ json: { id: 'assoc-51' } });
    }
    if (url.pathname !== queuePath) return route.fallback();
    const number = Number(url.searchParams.get('page'));
    const total = writes.length ? 50 : 51;
    reads.push(number);
    const results = Array.from({ length: total }, (_, index) => {
      const id = String(index + 1);
      return {
        ...source, id: 'doc-' + id, title: 'Documento asociado ' + id,
        associations: [{ ...associations.results[0].associations[0], id: 'assoc-' + id, targetId: id }],
      };
    }).slice((number - 1) * 50, number * 50);
    return route.fulfill({ json: { ...empty, page: number, total, results } });
  });
  await page.goto('/revision');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('link', { name: /Documento asociado 51/ })).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar vínculo' }).click();
  await expect(page.getByRole('button', { name: 'Asociaciones · 50' })).toBeEnabled();
  await expect(page.getByRole('link', { name: /Documento asociado 1 ·/ })).toBeVisible();
  await expect(page.getByText('No hay asociaciones pendientes en esta página.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Siguiente' })).toHaveCount(0);
  expect(reads).toEqual([1, 2, 2, 1]);
  expect(writes).toEqual([['PATCH', { status: 'APPROVED' }]]);
});

for (const role of ['LECTOR', 'DIGESTO']) {
  test('La ruta de revisión mantiene excluido a ' + role + ' sin solicitar la cola @product-polish', async ({ page }) => {
    const calls = await mockReview(page, role, (route) => route.fallback());
    await page.goto('/revision');
    await expect(page.getByText('No autorizado', { exact: true })).toBeVisible();
    await expect(page.locator('a[href^="/corpus/"]')).toHaveCount(0);
    expect(calls).toEqual([]);
  });
}
