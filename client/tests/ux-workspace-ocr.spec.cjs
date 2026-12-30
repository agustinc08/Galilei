'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');
const fs = require('node:fs');
const path = require('node:path');

const scannedPdf = fs.readFileSync(path.resolve(__dirname, '../../server/src/corpus/fixtures/sprint154a1-image-only.pdf'));

function json(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

async function mountWorkspaceOcr(page, role, options = {}) {
  const workspaceId = `workspace-ocr-${role.toLowerCase()}`;
  const documentId = 'synthetic-private-scan';
  const pageCount = options.pageCount ?? 1;
  const workspace = {
    id: workspaceId,
    name: 'Sala OCR QA',
    code: 'SALA-OCR-QA',
    type: 'SALA',
    role,
  };
  const user = {
    id: 8931,
    nombre: 'Cuenta',
    apellido: 'OCR QA',
    email: 'workspace-ocr@example.invalid',
    activo: true,
    rol: { id: 13, nombre: 'JURISPRUDENCIA', descripcion: null },
  };
  const state = {
    ocr: options.initialOcr ?? 'NEEDS_OCR',
    canRetry: options.canRetry ?? false,
    startCalls: 0,
    metadataReadsAfterStart: 0,
    workspaceListCalls: 0,
    workspaceSearchCalls: 0,
    publicCalls: [],
  };

  await page.addInitScript((storedUser) => {
    // The native PDF viewer owns its child frames. Only seed the app window.
    if (window !== window.top) return;
    localStorage.setItem('jurisprudencia_token', 'synthetic-workspace-ocr-token');
    localStorage.setItem('jurisprudencia_user', JSON.stringify(storedUser));
  }, user);

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const method = request.method();
    const pathname = new URL(request.url()).pathname;
    if (pathname.startsWith('/api/public/')) {
      state.publicCalls.push({ method, pathname });
      return json(route, {});
    }
    if (pathname === '/api/auth/me') return json(route, user);
    if (pathname === '/api/workspaces/mine') return json(route, [workspace]);
    if (pathname === `/api/workspaces/${workspaceId}/folders`) return json(route, []);
    if (pathname === `/api/workspaces/${workspaceId}/search/sources`) return json(route, []);
    if (pathname === `/api/workspaces/${workspaceId}/documents/${documentId}/ocr` && method === 'POST') {
      state.startCalls += 1;
      if (role === 'VIEWER') return json(route, { message: 'forbidden' }, 403);
      state.ocr = 'PENDING';
      return json(route, { state: 'PENDING', canRetry: false });
    }
    if (pathname === `/api/workspaces/${workspaceId}/documents/${documentId}`) {
      if (state.revoked) return json(route, { message: 'Documento no disponible' }, 404);
      if (state.startCalls && state.ocr !== 'COMPLETED') {
        state.metadataReadsAfterStart += 1;
        if (state.metadataReadsAfterStart >= 1) state.ocr = 'COMPLETED';
      }
      const completed = state.ocr === 'COMPLETED';
      return json(route, {
        id: documentId,
        title: 'PDF escaneado de prueba',
        status: options.keepOriginalOcrRequired ? 'OCR_REQUIRED' : completed ? 'INDEXED' : state.ocr === 'PENDING' || state.ocr === 'PROCESSING' ? 'OCR_PROCESSING' : state.ocr === 'ERROR' ? 'OCR_FAILED' : 'OCR_REQUIRED',
        file: { filename: 'contrato-escaneado.pdf', mimeType: 'application/pdf', pageCount },
        extraction: { status: completed && !options.keepOriginalOcrRequired ? 'OCR_COMPLETE' : 'OCR_REQUIRED', pageCount },
        workspaceOcr: {
          state: state.ocr,
          reviewPages: options.reviewPages,
          canStart: role !== 'VIEWER' && (state.ocr === 'NEEDS_OCR' || (state.ocr === 'ERROR' && state.canRetry)),
          canRetry: state.canRetry,
          searchable: options.searchable ?? completed,
          failureMessage: state.ocr === 'ERROR' ? options.failureMessage : undefined,
        },
        selectedPage: completed
          ? { pageNumber: 1, text: 'Frase OCR QA exclusiva de la Sala', textKind: 'OCR', ocrConfidence: 45.63 }
          : undefined,
      });
    }
    if (pathname === `/api/workspaces/${workspaceId}/documents/${documentId}/file`) {
      return route.fulfill({ status: 200, contentType: 'application/pdf', body: options.pdf ?? scannedPdf });
    }
    if (pathname === `/api/workspaces/${workspaceId}/documents/${documentId}/matches`) {
      const matches = state.ocr === 'COMPLETED'
        ? [{ page: 1, start: 0, end: 8, ordinal: 1, context: 'Frase OCR QA exclusiva de la Sala', contextBefore: '', contextAfter: '', text: 'Frase OCR', kind: 'TERM', pageOccurrenceOrdinal: 1, total: 1 }]
        : [];
      return json(route, { total: matches.length, returned: matches.length, exactTotalKnown: true, truncated: false, matches });
    }
    if (pathname === `/api/workspaces/${workspaceId}/search` && method === 'GET') {
      state.workspaceSearchCalls += 1;
      const q = new URL(request.url()).searchParams.get('q') ?? '';
      const found = state.ocr === 'COMPLETED' && q.toLowerCase().includes('ocr qa');
      return json(route, {
        page: 1,
        pageSize: 20,
        total: found ? 1 : 0,
        totalExact: true,
        hasMore: false,
        results: found ? [{
          id: documentId,
          sourceId: documentId,
          title: 'contrato-escaneado.pdf',
          date: null,
          snippet: 'Frase OCR QA exclusiva de la Sala',
          document: { mimeType: 'application/pdf' },
          metadata: { filename: 'contrato-escaneado.pdf', status: 'INDEXED', folderName: 'Todos los documentos' },
        }] : [],
      });
    }
    if (pathname === `/api/workspaces/${workspaceId}/search/names`) {
      return json(route, { total: 0, totalExact: true, page: 1, pageSize: 20, results: [] });
    }
    if (pathname === `/api/workspaces/${workspaceId}/documents` && method === 'GET') {
      state.workspaceListCalls += 1;
      return json(route, {
        page: 1,
        pageSize: 20,
        total: 1,
        results: [{
          createdAt: '2026-11-03T12:00:00.000Z',
          folder: null,
          document: {
            id: documentId,
            title: 'PDF escaneado de prueba',
            status: state.ocr === 'COMPLETED' ? 'INDEXED' : 'OCR_REQUIRED',
            file: { filename: 'contrato-escaneado.pdf', mimeType: 'application/pdf' },
          },
        }],
      });
    }
    return json(route, {});
  });

  await page.setViewportSize({ width: 1366, height: 768 });
  if (options.fullViewer) {
    await page.goto(`/spaces/${workspaceId}/documents/${documentId}?workspaceId=${workspaceId}&workspaceName=${encodeURIComponent(workspace.name)}`);
    await expect(page.getByRole('heading', { name: 'PDF escaneado de prueba' })).toBeVisible();
  } else {
    await page.goto(`/spaces?workspaceId=${workspaceId}`);
    await page.getByRole('button', { name: 'Vista previa de contrato-escaneado.pdf' }).click();
    await expect(page.locator('[data-testid="pdf-viewer-ready"]')).toContainText('página 1');
  }
  return state;
}

test('dependency Editor starts Workspace OCR from the preview, refreshes state, then finds its private text @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'EDITOR');
  await page.getByRole('button', { name: 'Reconocer texto (OCR)' }).click();
  const confirm = page.getByRole('group', { name: 'Confirmar reconocimiento de texto' });
  await expect(confirm).toContainText('El archivo original no será modificado.');
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Reconocer texto (OCR)' })).toBeVisible();
  await page.getByRole('button', { name: 'Reconocer texto (OCR)' }).click();
  await page.getByRole('group', { name: 'Confirmar reconocimiento de texto' }).getByRole('button', { name: 'Iniciar OCR' }).click();
  expect(state.startCalls).toBe(1);
  await expect(page.getByRole('status').filter({ hasText: 'OCR pendiente' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('status').filter({ hasText: 'Texto reconocido. Ahora podés buscar dentro de este documento.' })).toBeVisible({ timeout: 10_000 });

  await page.getByLabel('Buscar documentos de la dependencia').fill('OCR QA');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vista previa de contrato-escaneado.pdf' })).toBeVisible();
  await expect(page.getByText('Frase OCR QA exclusiva de la Sala')).toBeVisible();
  expect(state.workspaceSearchCalls).toBeGreaterThan(0);
  expect(state.publicCalls).toEqual([]);
  expect(state.startCalls).toBe(1);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});

test('dependency Admin can start Workspace OCR from the preview @workspace-ocr @workspace', async ({ page }) => {
  const adminState = await mountWorkspaceOcr(page, 'ADMIN');
  await expect(page.getByRole('button', { name: 'Reconocer texto (OCR)' })).toBeVisible();
  await page.getByRole('button', { name: 'Reconocer texto (OCR)' }).click();
  await page.getByRole('group', { name: 'Confirmar reconocimiento de texto' }).getByRole('button', { name: 'Iniciar OCR' }).click();
  expect(adminState.startCalls).toBe(1);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});

test('dependency Viewer sees Workspace OCR status but has no action to start it @workspace-ocr @workspace', async ({ page }) => {
  const viewerState = await mountWorkspaceOcr(page, 'VIEWER');
  await expect(page.getByText('Un editor o administrador de la dependencia puede iniciar el reconocimiento.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Reconocer texto|Iniciar OCR|Reintentar OCR/u })).toHaveCount(0);
  expect(viewerState.startCalls).toBe(0);
  expect(viewerState.publicCalls).toEqual([]);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});

async function expectOriginalReader(page) {
  const { expectsNativePdf, expectCompatiblePage } = await import('./pdf-viewer-assertions.ts');
  if (await expectsNativePdf(page)) {
    const frame = page.locator('iframe[title="PDF original: contrato-escaneado.pdf"]');
    await expect(frame).toBeVisible();
    await expect(frame).toHaveAttribute('src', /^blob:/u);
    await expect(page.getByText('PDF original · navegación del visor')).toBeVisible();
  } else {
    await expectCompatiblePage(page, 1, null);
    await expect(page.getByRole('button', { name: 'Página siguiente' })).toBeDisabled();
  }
  await expect(page.getByLabel('Buscar en el documento')).toBeDisabled();
}

test('existing shared PDF exposes OCR from its full viewer to an Editor without starting a job @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'EDITOR', { fullViewer: true });
  await expectOriginalReader(page);
  await expect(page.getByRole('status').filter({ hasText: 'todavía no hay texto para buscar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconocer texto (OCR)' })).toBeVisible();
  expect(state.startCalls).toBe(0);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});

test('existing shared PDF exposes OCR from its full viewer to an Admin without starting a job @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'ADMIN', { fullViewer: true });
  await expectOriginalReader(page);
  await expect(page.getByRole('button', { name: 'Reconocer texto (OCR)' })).toBeVisible();
  expect(state.startCalls).toBe(0);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});

test('full viewer keeps OCR unavailable to a Viewer @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'VIEWER', { fullViewer: true });
  await expectOriginalReader(page);
  await expect(page.getByText('Un editor o administrador de la dependencia puede iniciar el reconocimiento.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Reconocer texto|Iniciar OCR|Reintentar OCR/u })).toHaveCount(0);
  expect(state.startCalls).toBe(0);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});

test('the original mixed PDF keeps page navigation, download and revocation without OCR @workspace-ocr @workspace @visor-regression', async ({ page }) => {
  const { expectsNativePdf, expectCompatiblePage } = await import('./pdf-viewer-assertions.ts');
  const pdf = fs.readFileSync(path.resolve(__dirname, '../../server/src/corpus/fixtures/sprint154a1-hybrid.pdf'));
  const downloads = [];
  page.on('download', (file) => downloads.push(file.suggestedFilename()));
  const state = await mountWorkspaceOcr(page, 'VIEWER', { fullViewer: true, pdf, pageCount: 4 });
  if (await expectsNativePdf(page)) {
    await expect(page.locator('iframe[title^="PDF original:"]')).toHaveAttribute('src', /^blob:/u);
    await page.getByRole('button', { name: 'Usar visor compatible' }).click();
  }
  await expectCompatiblePage(page, 1, 'NATIVE PAGE ONE TEXT SOURCE');
  const next = page.getByRole('button', { name: 'Página siguiente' });
  const previous = page.getByRole('button', { name: 'Página anterior' });
  await expect(previous).toBeDisabled();
  await next.click();
  await expectCompatiblePage(page, 2, null);
  await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBe('2');
  await next.click();
  await expectCompatiblePage(page, 3, 'NATIVE PAGE THREE TEXT SOURCE');
  await next.click();
  await expectCompatiblePage(page, 4, null);
  await expect(next).toBeDisabled();
  await previous.click();
  await expectCompatiblePage(page, 3, 'NATIVE PAGE THREE TEXT SOURCE');
  await expect(page.getByLabel('Buscar en el documento')).toBeDisabled();
  await expect(page.getByRole('button', { name: /Reconocer texto|Iniciar OCR|Reintentar OCR/u })).toHaveCount(0);
  expect(downloads).toEqual([]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar PDF' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('contrato-escaneado.pdf');
  expect(fs.readFileSync(await download.path()).equals(pdf)).toBe(true);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
  state.revoked = true;
  const denial = page.waitForResponse((response) =>
    response.status() === 404 && response.url().includes('/documents/synthetic-private-scan?'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await denial;
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('iframe, canvas, .react-pdf__Page__textContent')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Descargar PDF' })).toHaveCount(0);
  expect(state.startCalls).toBe(0);
  expect(state.publicCalls).toEqual([]);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
});

test('full viewer offers retry only for retryable OCR errors and eligible roles @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'EDITOR', { fullViewer: true, initialOcr: 'ERROR', canRetry: true });
  await expect(page.getByRole('button', { name: 'Reintentar OCR' })).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar OCR' }).click();
  const confirm = page.getByRole('group', { name: 'Confirmar reintento de reconocimiento' });
  await expect(confirm).toContainText('PDF original');
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  expect(state.startCalls).toBe(0);
});

test('full viewer lists several pages for OCR review @workspace-ocr @workspace', async ({ page }) => {
  const pdf = fs.readFileSync(path.resolve(__dirname, '../../server/src/corpus/fixtures/sprint154a1-hybrid.pdf'));
  await mountWorkspaceOcr(page, 'EDITOR', { fullViewer: true, initialOcr: 'COMPLETED', reviewPages: [2, 4], pdf, pageCount: 4 });
  await expect(page.getByText('Revisá especialmente las páginas 2, 4.', { exact: true })).toBeVisible();
});

test('full viewer does not offer OCR again after recognition completes @workspace-ocr @workspace', async ({ page }) => {
  await mountWorkspaceOcr(page, 'EDITOR', { fullViewer: true, initialOcr: 'COMPLETED', reviewPages: [1] });
  await expect(page.getByText('Revisá especialmente la página 1.', { exact: true })).toBeVisible();
  await expect(page.getByText(/Confianza del motor en esta página: 45,6 sobre 100.*Antes de citar.*PDF original/u)).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Listo para buscar dentro de este documento' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Reconocer texto|Iniciar OCR|Reintentar OCR/u })).toHaveCount(0);
});

test('completed scoped OCR keeps search and PDF navigation even when the original needs OCR @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'EDITOR', {
    fullViewer: true,
    initialOcr: 'COMPLETED',
    keepOriginalOcrRequired: true,
  });
  await expect(page.getByRole('status').filter({ hasText: 'Listo para buscar dentro de este documento' })).toBeVisible();
  await expect(page.getByTestId('pdf-viewer-ready')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Página siguiente' })).toBeVisible();
  await page.getByLabel('Buscar en el documento').fill('Frase OCR');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByText('1 coincidencia', { exact: false })).toBeVisible();
  expect(state.startCalls).toBe(0);
  expect(state.publicCalls).toEqual([]);
});

test('OCR completion without searchable text never promises a searchable document @workspace-ocr @workspace', async ({ page }) => {
  await mountWorkspaceOcr(page, 'EDITOR', {
    fullViewer: true,
    initialOcr: 'COMPLETED',
    searchable: false,
  });
  await expect(page.getByRole('status').filter({ hasText: 'todavía no hay texto disponible para buscar' })).toBeVisible();
  await expect(page.getByLabel('Buscar en el documento')).toBeDisabled();
  await expect(page.getByText('Texto reconocido. Listo para buscar dentro de este documento.')).toHaveCount(0);
});

test('workspace search keeps name pagination available when content is unavailable and recovers on retry @workspace-ocr @workspace', async ({ page }) => {
  await mountWorkspaceOcr(page, 'EDITOR');
  let contentAvailable = false;
  const names = Array.from({ length: 21 }, (_, index) => ({
    documentId: 'synthetic-name-' + index,
    title: 'Expediente sintético ' + index,
    filename: 'expediente-' + index + '.pdf',
    mimeType: 'application/pdf',
    status: 'INDEXED',
    uploadedAt: null,
    folder: null,
    matchedIn: ['FILENAME'],
  }));
  await page.route(/\/api\/workspaces\/[^/]+\/search\?/u, (route) => {
    const number = Number(new URL(route.request().url()).searchParams.get('page'));
    return json(route, contentAvailable ? { total: 0, page: number, pageSize: 20, totalExact: true, hasMore: false, results: [] } : null);
  });
  await page.route(/\/api\/workspaces\/[^/]+\/search\/names\?/u, (route) => {
    const number = Number(new URL(route.request().url()).searchParams.get('page'));
    return json(route, { total: names.length, page: number, pageSize: 20, totalExact: true, results: names.slice((number - 1) * 20, number * 20) });
  });
  await page.getByLabel('Buscar documentos de la dependencia').fill('expediente');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'No pudimos completar la búsqueda por contenido.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vista previa de expediente-0.pdf' })).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vista previa de expediente-20.pdf' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vista previa de expediente-0.pdf' })).toHaveCount(0);
  contentAvailable = true;
  await page.getByRole('button', { name: 'Reintentar búsqueda' }).click();
  await expect(page.getByText('No pudimos completar la búsqueda por contenido.', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Vista previa de expediente-20.pdf' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Siguiente', exact: true })).toBeDisabled();
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
});

test('workspace OCR displays persisted failure guidance in the full viewer @workspace-ocr @workspace', async ({ page }) => {
  const guidance = 'El texto no tiene calidad suficiente. Revisá la legibilidad del original o incorporá una copia más nítida.';
  await mountWorkspaceOcr(page, 'EDITOR', {
    fullViewer: true,
    initialOcr: 'ERROR',
    canRetry: false,
    failureMessage: guidance,
  });
  await expect(page.getByText(guidance, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reintentar OCR' })).toHaveCount(0);
  await expect(page.getByText(/El PDF original sigue disponible/)).toBeVisible();
});

test('revocation closes the selected PDF when focus returns @workspace-ocr @workspace', async ({ page }) => {
  const state = await mountWorkspaceOcr(page, 'VIEWER');
  state.revoked = true;
  const denied = page.waitForResponse((r) => r.status() === 404 && r.url().includes('/documents/synthetic-private-scan?'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await denied;
  await expect(page.locator('[data-testid="pdf-viewer-ready"]')).toHaveCount(0);
  await expect(page.getByText('contrato-escaneado.pdf', { exact: true })).toHaveCount(0);
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
});
