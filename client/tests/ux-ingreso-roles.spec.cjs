'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');
const { pdfBuffer } = require('../ux-qa/fixtures.cjs');

const pdf = { name: 'prueba.pdf', mimeType: 'application/pdf', buffer: pdfBuffer };
const ingestion = '/api/corpus/institutional-ingestions';
const editableRoles = ['ADMIN', 'OPERADOR', 'JURISPRUDENCIA'];
const userFor = (role) => ({
  id: 8961, nombre: 'Cuenta', apellido: 'QA', email: 'ingreso-rol@example.invalid',
  activo: true, rol: { id: 1, nombre: role },
});
const summary = {
  id: 765, texto: 'Sumario de prueba.', activo: true, publicado: false, tema: 'Prueba',
};
const sentence = {
  id: 365, numeroSentencia: '365/2026', salaId: 12, sala: 'Sala de prueba',
  archivosPdf: [], sumarios: [{ ...summary, id: 760, texto: 'Otro sumario.' }, summary],
  estadoCarga: 'BORRADOR', publicado: false,
};

async function mockRole(page, role, handler) {
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/auth/me') return route.fulfill({ json: userFor(role) });
    if (url.pathname.startsWith('/api/catalogos/')) {
      return route.fulfill({ json: { data: url.pathname.endsWith('/salas') ? [{ id: 12, nombre: 'Sala de prueba' }] : [] } });
    }
    return handler(route, url);
  });
}

const record = {
  id: 'qa-1', status: 'OCR_REQUIRED', originalFilename: 'enero.pdf', sizeBytes: 8041, sha256: '1'.repeat(64),
  duplicateDetected: false, extractionStatus: 'OCR_REQUIRED', matchClassification: null,
  documentId: 'doc-01', fileId: 'pdf-01', linkedSentenciaId: null,
  confirmedMetadata: null, failureCode: null, failureMessageSafe: null,
  createdAt: '2026-01-21T15:20:01Z', updatedAt: '2026-01-21T15:20:01Z',
  document: null, file: null, linkedSentencia: null, candidates: [], duplicateCandidates: [], events: [],
};
const records = [
  record,
  {
    ...record, id: 'qa-2', status: 'MATCH_CANDIDATE', originalFilename: 'coincidencia.pdf', extractionStatus: 'INDEXED',
    matchClassification: 'EXACT_UNIQUE',
    candidates: [{ ...sentence, caratula: 'Causa sintética', expediente: 'TEST 2026', fecha: '2026-01-01' }],
  },
  {
    ...record, id: 'qa-3', status: 'READY_TO_CREATE_DRAFT', originalFilename: 'pendiente.pdf', extractionStatus: 'INDEXED',
    confirmedMetadata: { caratula: 'Carátula de prueba', expediente: 'TEST 26', sala: 'Sala de prueba', fecha: '2026-02-01' },
  },
];

function queue(data, page = 1, pageCount = 1) {
  return {
    data,
    meta: {
      total: pageCount > 1 ? 26 : data.length, page, pageSize: 25, pageCount,
      counters: { pending: data.length, ocrRequired: 1, duplicates: 0, reviewRequired: 0, completed: 0 },
    },
  };
}

for (const role of ['REVISOR', ...editableRoles]) {
  test('Ingreso permite consultar los tres estados y respeta las acciones de ' + role + ' @product-polish @ingreso', async ({ page }) => {
    await mockRole(page, role, (route, url) => {
      if (url.pathname === ingestion) return route.fulfill({ json: queue(records) });
      const detail = records.find((item) => url.pathname === ingestion + '/' + item.id);
      if (detail) return route.fulfill({ json: { data: detail } });
      return route.fallback();
    });
    if (role === 'REVISOR') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/jurisprudencia/ingreso');
    const detail = page.getByRole('region', { name: 'Detalle del ingreso' });
    const writable = role !== 'REVISOR';
    await page.getByRole('button', { name: /enero.pdf/ }).click();
    await expect(detail.getByRole('heading', { name: 'Historial' })).toBeVisible();
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Recibir PDF' })).toHaveCount(writable ? 1 : 0);
    await expect(page.locator('#institutional-pdf')).toHaveCount(writable ? 1 : 0);
    for (const name of ['Confirmar datos y buscar coincidencias', 'Reintentar extracción', 'Cancelar ingreso']) {
      await expect(detail.getByRole('button', { name })).toHaveCount(writable ? 1 : 0);
    }
    await page.getByRole('button', { name: /coincidencia.pdf/ }).click();
    await expect(detail.getByText('Causa sintética')).toBeVisible();
    await expect(detail.getByRole('radio')).toHaveCount(writable ? 1 : 0);
    await expect(detail.getByRole('button', { name: 'Confirmar vínculo' })).toHaveCount(writable ? 1 : 0);
    await page.getByRole('button', { name: /pendiente.pdf/ }).click();
    await expect(detail.getByText('Carátula de prueba')).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Crear sentencia en borrador' })).toHaveCount(writable ? 1 : 0);
    if (!writable) await expect(page.getByText(/perfil es de solo lectura/)).toBeVisible();
  });
}

test('Ingreso conserva página 2 hasta volver con Anterior @product-polish @ingreso', async ({ page }) => {
  const requests = [];
  await mockRole(page, 'REVISOR', (route, url) => {
    if (url.pathname !== ingestion) return route.fallback();
    const number = Number(url.searchParams.get('page'));
    requests.push(number);
    const item = number === 1 ? record : { ...record, id: 'qa-26', originalFilename: 'febrero.pdf' };
    return route.fulfill({ json: queue([item], number, 2) });
  });
  await page.goto('/jurisprudencia/ingreso');
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Siguiente').click();
  await expect(page.getByText('febrero.pdf')).toBeVisible();
  await expect(button('Siguiente')).toBeDisabled();
  await button('Anterior').click();
  await expect(page.getByText('enero.pdf')).toBeVisible();
  await expect(button('Anterior')).toBeDisabled();
  expect(requests).toEqual([1, 2, 1]);
});

test('Ingreso conserva el motivo de rechazo del PDF al actualizar la cola @product-polish @ingreso', async ({ page }) => {
  let reloads = 0;
  await mockRole(page, 'OPERADOR', (route, url) => {
    if (url.pathname === ingestion) return route.fulfill({ json: queue([{ ...record, originalFilename: 'lista-' + ++reloads + '.pdf' }]) });
    if (url.pathname === ingestion + '/upload') return route.fulfill({ status: 422, json: { message: 'No se pudo validar el PDF de prueba.' } });
    return route.fallback();
  });
  await page.goto('/jurisprudencia/ingreso');
  await expect(page.getByText('lista-1.pdf')).toBeVisible();
  await page.locator('#institutional-pdf').setInputFiles(pdf);
  await page.getByRole('button', { name: 'Recibir PDF' }).click();
  await expect(page.getByText('lista-2.pdf')).toBeVisible();
  await expect(page.getByText('No se pudo validar el PDF de prueba.')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('G35-3.png'), fullPage: true, animations: 'disabled' });
});

for (const role of editableRoles) {
  test('Carga rápida guarda sin cambiar de sumario ni ofrecer adjuntos indebidos a ' + role + ' @product-polish', async ({ page }) => {
    const writes = [];
    const withPdf = role !== 'JURISPRUDENCIA';
    let attachments = 0;
    await mockRole(page, role, (route, url) => {
      if (url.pathname === '/api/sentencias/carga-rapida') {
        writes.push(route.request().postDataJSON());
        return route.fulfill({ json: { data: { sentencia: sentence, sumario: summary, createdSentencia: false, updatedSumario: writes.length > 1 } } });
      }
      if (url.pathname === '/api/archivos/upload/sentencia/365') {
        attachments += 1;
        if (role === 'OPERADOR' && attachments === 1) return route.fulfill({ status: 422, json: { message: 'Carga rechazada en TEST.' } });
        return route.fulfill({ json: { data: {} } });
      }
      if (url.pathname === '/api/sentencias/365/completa') return route.fulfill({ json: { data: sentence } });
      return route.fallback();
    });
    await page.goto('/sentencias/carga-rapida');
    await page.getByLabel('Sentencia', { exact: true }).nth(1).fill('365/2026');
    await page.getByRole('combobox', { name: 'Sala', exact: true }).selectOption('12');
    const text = page.getByRole('textbox', { name: 'Texto sumario', exact: true });
    await text.fill(summary.texto);
    const picker = page.locator('input[type="file"]');
    await expect(picker).toHaveCount(withPdf ? 1 : 0);
    if (withPdf) await picker.setInputFiles(pdf);
    const submit = page.getByRole('button', { name: 'Grabar', exact: true });
    await submit.click();
    await expect(page.getByRole('link', { name: 'Abrir detalle completo' })).toBeVisible();
    await expect(text).toHaveValue(summary.texto);
    await expect(page.getByRole('button', { name: 'Eliminar', exact: true })).toHaveCount(role === 'ADMIN' ? 1 : 0);
    expect(writes[0].sumario).toMatchObject({ publicado: false, activo: true });
    if (role === 'OPERADOR') {
      await expect(page.getByText(/Se guardó el sumario, pero no se adjuntó el PDF/)).toBeVisible();
      await submit.click();
      await expect(page.getByText('Se actualizó el sumario de la sentencia.')).toBeVisible();
      expect(writes[1].sumario.id).toBe(summary.id);
    }
    expect(attachments).toBe(withPdf ? writes.length : 0);
  });

  test('Asistente de carga ofrece los pasos y estados permitidos a ' + role + ' @product-polish', async ({ page }) => {
    const canEditSources = role !== 'JURISPRUDENCIA';
    const writes = [];
    await mockRole(page, role, (route, url) => {
      const request = route.request();
      if (request.method() !== 'GET') {
        writes.push({ path: url.pathname, body: request.postDataJSON() });
        return route.fulfill({ json: { data: sentence } });
      }
      if (url.pathname === '/api/sentencias/365/completa') return route.fulfill({ json: { data: sentence } });
      return route.fallback();
    });
    await page.goto('/sentencias/nueva-completa');
    await page.getByLabel('N° de sentencia', { exact: true }).fill('365/2026');
    const next = () => page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    const checkbox = (name) => page.getByRole('checkbox', { name, exact: true });
    await next();
    if (canEditSources) {
      await expect(page.locator('input[type="file"]')).toHaveCount(1);
      await next();
    }
    await page.getByLabel('Texto', { exact: true }).fill(summary.texto);
    await expect(checkbox('Publicado')).toHaveCount(canEditSources ? 1 : 0);
    await expect(checkbox('Activo')).toHaveCount(role === 'ADMIN' ? 1 : 0);
    await page.getByRole('button', { name: 'Agregar sumario' }).click();
    await next();
    await page.getByLabel('Reseña editorial').fill('Reseña sintética.');
    await expect(checkbox('Publicar reseña')).toHaveCount(canEditSources ? 1 : 0);
    await next();
    if (canEditSources) await next();
    await expect(checkbox('Publicar sentencia')).toBeVisible();
    for (const name of ['Publicar sumarios', 'Publicar reseña', 'Anonimizar actor y demandado', 'Marcar destacada']) {
      await expect(checkbox(name)).toHaveCount(canEditSources ? 1 : 0);
    }
    await next();
    await page.getByRole('button', { name: 'Guardar y publicar' }).click();
    await expect(page).toHaveURL(/\/sentencias\/365$/);
    const batch = writes.find((row) => row.path.endsWith('/sumarios/lote'));
    expect(batch.body.sumarios[0]).toMatchObject({ publicado: canEditSources, activo: true });
    expect(writes.some((row) => row.path.endsWith('/resena/publicar'))).toBe(canEditSources);
    expect(writes.some((row) => row.path === '/api/sentencias/365/publicar')).toBe(true);
  });
}
