import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { expectPdfViewer } from './pdf-viewer-assertions';
import { getE2eArtifactPath, loadE2eCredentials } from './qa-credentials';

const credentials = loadE2eCredentials();
const apiBase = process.env.BJC_HOSTED_CERTIFICATION === '1' ? '/api' : 'http://127.0.0.1:4001/api';
const artifactRoot = getE2eArtifactPath('jurisprudencia-j901');
const marker = `J9VALIDACIONUNICA${Date.now()}`;

// The native PDF viewer requires full Chromium in the hosted headless run.
if (process.env.BJC_HOSTED_CERTIFICATION === '1') test.use({ channel: 'chromium' });

function makePdf(lines: string[]) {
  const escaped = lines.map((text) => text.replace(/\\/gu, '\\\\').replace(/\(/gu, '\\(').replace(/\)/gu, '\\)'));
  const stream = `BT /F1 11 Tf 48 760 Td ${escaped.map(line => '(' + line + ') Tj').join(' 0 -18 Td ')} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n%J9 synthetic fixture\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

async function signIn(page: import('@playwright/test').Page, account: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(account.email);
  await page.getByLabel('Contraseña').fill(account.password);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
}

async function signOut(page: import('@playwright/test').Page) {
  await page.goto('/galilei');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect.poll(async () => (await page.request.get(`${apiBase}/auth/me`)).status()).toBe(401);
}

test('J9.0.1 operator valid PDF lifecycle is visible to readers then archived', async ({ page, request }) => {
  test.setTimeout(300_000);
  mkdirSync(artifactRoot, { recursive: true });
  const expediente = `CIV-${marker}/2026`;
  const numeroSentencia = `J9-${marker}/2026`;
  const pdf = makePdf([
    expediente,
    'Camara Nacional de Apelaciones en lo Civil Sala H',
    'Responsabilidad civil y dano moral ' + marker + '.',
    'Demandante de prueba Demandado de prueba.',
  ]);
  const pdfSha256 = createHash('sha256').update(pdf).digest('hex');
  let sentenceId: number | null = null;
  let publicSlug = '';
  const evidence: Record<string, unknown> = { marker, pdfSha256, pdfBytes: pdf.length, statuses: {} };

  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.name));
  await signIn(page, credentials.accounts.operator);
  await page
    .getByRole('navigation', { name: 'Navegación principal' })
    .getByRole('link', { name: /Jurisprudencia/u })
    .click();
  const create = page.getByRole('link', { name: '+ Nuevo fallo', exact: true });
  await expect(create.getByRole('button')).toHaveCount(0);
  await create.press('Enter');
  await page.locator('input[type="file"]').setInputFiles({ name: 'fallo-j901-sintetico.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByRole('button', { name: 'Subir PDF y continuar' }).click();
  await expect(page.getByRole('button', { name: 'Completar datos del fallo' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Completar datos del fallo' }).click();
  await expect(page.getByRole('heading', { name: 'Datos del fallo', exact: true })).toBeVisible();
  sentenceId = Number(new URL(page.url()).pathname.split('/').filter(Boolean).at(-1));
  await page.screenshot({ path: resolve(artifactRoot, 'operator-new-valid-upload.png'), fullPage: true });

  const catalog = async (label: string, value: string) => {
    const field = page.getByLabel(label, { exact: true });
    if (await field.evaluate(el => el.tagName === 'SELECT')) {
      const options = await field.locator('option').allTextContents();
      await field.selectOption({ index: options.includes(value) ? options.indexOf(value) : 1 });
      await expect(field).not.toHaveValue('');
    } else {
      await field.fill(value);
    }
  };
  await page.getByLabel('Nº de sentencia').fill(numeroSentencia);
  await catalog('Tipo de fallo', 'Sentencia civil');
  await catalog('Sala', 'Sala H');
  await page.getByLabel('Fecha').fill('2026-10-14');
  await page.getByLabel('Expediente').fill(expediente);
  await catalog('Tribunal de origen', 'Cámara Nacional de Apelaciones en lo Civil');
  await page.getByLabel('Carátula').fill(`Demandante de prueba c/ Demandado de prueba s/ danos ${marker}`);
  await page.getByLabel('Actor').fill('Demandante de prueba');
  await page.getByLabel('Demandado').fill('Demandado de prueba');
  await page.getByLabel('Objeto').fill(`Responsabilidad civil y dano moral ${marker}`);
  await page.getByLabel('Magistrados').fill('Magistrada de prueba');
  const metadataSave = page.waitForResponse((response) =>
    response.url().includes(`/api/sentencias/${sentenceId}`) && response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  expect((await metadataSave).status()).toBe(200);
  await page.reload();
  await expect(page.getByLabel('Carátula')).toHaveValue(new RegExp(marker));
  await page.screenshot({ path: resolve(artifactRoot, 'operator-draft.png'), fullPage: true });

  await page.goto(`/sentencias?activo=true&expediente=${encodeURIComponent(expediente)}`);
  await expect(page.getByRole('heading', { name: new RegExp(marker) })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Editar fallo', exact: true }).first().click();
  await expect(page.getByLabel('Carátula')).toHaveValue(new RegExp(marker));

  const draftSearch = await request.get(`${apiBase}/public/busqueda?q=${marker}`);
  expect((await draftSearch.json()).meta.total).toBe(0);
  const draftDirect = await request.get(`${apiBase}/public/sentencias/${sentenceId}`);
  expect(draftDirect.status()).toBe(404);
  const readerLogin = await request.post(`${apiBase}/auth/login`, { data: credentials.accounts.reader });
  expect(readerLogin.ok()).toBeTruthy();
  const readerToken = (await readerLogin.json()).accessToken as string;
  const readerDirect = await request.get(`${apiBase}/sentencias/${sentenceId}/completa`, { headers: { Authorization: `Bearer ${readerToken}` } });
  expect(readerDirect.status()).toBe(403);
  evidence.statuses = { upload: 'PASS', metadata: 'PASS', draftSearchVisible: 0, draftDirect: draftDirect.status() };

  await expect(page.getByLabel('Carátula')).toHaveValue(new RegExp(marker));
  await expect(page.getByLabel('Expediente')).toHaveValue(expediente);
  const publish = page.getByRole('button', { name: 'Publicar fallo' });
  await page.route('**/api/sentencias/' + sentenceId + '/publicar', route => route.abort('internetdisconnected'), { times: 1 });
  page.once('dialog', dialog => dialog.accept());
  await publish.click();
  await expect(page.getByRole('alert').filter({hasText:'Se perdió la conexión'})).toBeVisible();
  await expect(publish).toBeEnabled();
  expect((await request.get(`${apiBase}/public/sentencias/${sentenceId}`)).status()).toBe(404);
  await page.reload();
  page.once('dialog', dialog => dialog.accept());
  await publish.click();
  await expect(page.getByText('Sentencia publicada.')).toBeVisible();
  const publicationCitations = page.locator('[class*="codeBlock"]').filter({ hasText: 'Sala H' });
  await expect(publicationCitations).toHaveCount(2);
  await expect(page.getByText(/Sala Sala H/u)).toHaveCount(0);
  await page.screenshot({ path: resolve(artifactRoot, 'operator-published.png'), fullPage: true });

  let publishedBody: { meta: { total: number }; data: Array<{ esFalloCorpus: boolean; extractoFallo: string | null; slugPublico: string }> };
  await expect.poll(async () => {
    const publishedSearch = await request.get(`${apiBase}/public/busqueda?q=${marker}`);
    publishedBody = await publishedSearch.json();
    return publishedBody.meta.total;
  }, { timeout: 60_000, intervals: [250, 500, 1_000, 2_000] }).toBe(1);
  expect(publishedBody!.data[0].esFalloCorpus).toBe(true);
  expect(publishedBody!.data[0].extractoFallo).toContain(marker);
  publicSlug = publishedBody!.data[0].slugPublico;
  evidence.statuses = { ...(evidence.statuses as object), publish: 'PASS', search: 'PASS', publicSlug };

  await signOut(page);
  await signIn(page, credentials.accounts.reader);
  await page.goto(`/consulta?q=${marker}`);
  await expect(page.getByText('1 resultado', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Extracto del fallo', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('1 resultado · página 1 de 1', { exact: true })).toBeVisible();
  const ficha = page.getByRole('link', { name: 'Ver ficha del fallo', exact: true });
  const fallo = page.getByRole('link', { name: 'Ver fallo', exact: true });
  await expect(ficha).toHaveCount(1);
  await expect(fallo).toHaveCount(1);
  const detailUrl = new URL((await ficha.getAttribute('href'))!, page.url());
  expect(detailUrl.pathname).toBe('/consulta/sentencia/' + publicSlug);
  expect(detailUrl.hash).toBe('#sumarios');
  expect(new URL((await fallo.getAttribute('href'))!, page.url()).pathname).toBe('/fallos/' + publicSlug);
  await page.screenshot({ path: resolve(artifactRoot, 'reader-published-result.png'), fullPage: true });
  const viewerStartedAt = Date.now();
  await page.goto(`/consulta/sentencia/${publicSlug}/documento`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  evidence.viewerFirstDisplayMs = Date.now() - viewerStartedAt;
  await page.getByRole('button', { name: 'Buscar dentro del fallo' }).click();
  await page.getByLabel('Buscar en este fallo').fill('Camara Nacional');
  const search = page.getByRole('region', { name: 'Buscar dentro del fallo' });
  await search.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(search.getByRole('status')).toHaveText('1 de 1 · Página 1');
  await expect(page.getByRole('spinbutton', { name: 'Página', exact: true })).toHaveValue('1');
  const { native } = await expectPdfViewer(page, 1, 'Camara Nacional');
  evidence.pdfViewer = native ? 'native' : 'pdfjs';
  evidence.pdfSearchFirstPageMs = Date.now() - viewerStartedAt;
  if (process.env.BJC_HOSTED_CERTIFICATION === '1') {
    expect(native, 'Hosted certification requires full Chromium with its native reader').toBe(true);
    // Search uses the extracted text and can finish before the native frame paints.
    // Check for ink on a light sheet below the toolbar, excluding the frame edges.
    await expect.poll(async () => {
      const png = await page.locator('iframe').screenshot({ path: resolve(artifactRoot, 'viewer-frame.png'), timeout: 5_000 });
      return page.evaluate(async (base64) => {
        const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const { width, height } = bitmap;
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const { data } = ctx.getImageData(0, 0, width, height);
        let withInk = 0;
        for (let y = 72; y < height - 8; y++) {
          let light = 0, dark = 0;
          for (let x = Math.floor(width * 0.15); x < width * 0.85; x++) {
            const i = (y * width + x) * 4;
            if (Math.min(data[i], data[i + 1], data[i + 2]) > 240) light++;
            if (Math.max(data[i], data[i + 1], data[i + 2]) < 110) dark++;
          }
          if (light > width * 0.32 && dark >= 10) withInk++;
        }
        return withInk;
      }, png.toString('base64'));
    }, { timeout: 15_000, message: 'J901 PDF page must paint content below the native toolbar' }).toBeGreaterThan(8);
    evidence.pdfFirstPaintCheckedMs = Date.now() - viewerStartedAt;
  }
  await page.screenshot({ path: resolve(artifactRoot, 'viewer-valid-upload.png'), fullPage: true });
  const pdfResponse = await request.get(`${apiBase}/public/sentencias/${publicSlug}/pdf`);
  expect(pdfResponse.status()).toBe(200);
  expect((await pdfResponse.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(createHash('sha256').update(await pdfResponse.body()).digest('hex')).toBe(pdfSha256);
  evidence.statuses = { ...(evidence.statuses as object), reader: 'PASS', detail: 'PASS', viewer: 'PASS', download: 'PASS' };

  await signOut(page);
  await signIn(page, credentials.accounts.operator);
  await page.goto(`/sentencias?publicado=true&activo=true&expediente=${encodeURIComponent(expediente)}`);
  await expect(page.getByRole('heading', { name: new RegExp(marker) })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Editar fallo', exact: true }).first().click();
  await page.waitForURL(new RegExp(`/sentencias/${sentenceId}$`, 'u'));
  await page.getByText('¿Por qué se conserva el PDF?', { exact: true }).click();
  await expect(page.getByText(/El original se conserva para acreditar su procedencia/u)).toBeVisible();
  await page.getByLabel('Objeto').fill(`Objeto editado ${marker}`);
  const editSave = page.waitForResponse((response) =>
    response.url().includes(`/api/sentencias/${sentenceId}`) && response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  expect((await editSave).status()).toBe(200);
  const editedQuery = `Objeto editado ${marker}`;
  await expect.poll(async () => {
    const edited = await request.get(`${apiBase}/public/busqueda`, { params: { q: editedQuery } });
    const body = await edited.json() as { data: Array<{ expediente: string }> };
    return body.data.some((row) => row.expediente === expediente);
  }, { timeout: 60_000, intervals: [250, 500, 1_000, 2_000] }).toBe(true);
  await page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Archivar' }).click();
  await expect(page.getByText('Fallo archivado.')).toBeVisible();
  await expect.poll(async () => {
    const afterArchive = await request.get(`${apiBase}/public/busqueda`, { params: { q: marker } });
    const body = await afterArchive.json() as { meta: { total: number } };
    return body.meta.total;
  }, { timeout: 60_000, intervals: [250, 500, 1_000, 2_000] }).toBe(0);
  expect((await request.get(`${apiBase}/public/sentencias/${publicSlug}/pdf`)).status()).toBe(404);
  evidence.statuses = { ...(evidence.statuses as object), edit: 'PASS', archive: 'PASS', afterArchive: 0 };
  evidence.sentenceId = sentenceId;
  evidence.publicSlug = publicSlug;
  writeFileSync(resolve(artifactRoot, 'valid-upload-e2e.json'), `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');

  await page.goto('/sentencias/nueva');
  await page.locator('input[type="file"]').setInputFiles({ name: 'fallo-j901-sintetico-duplicado.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByRole('button', { name: 'Subir PDF y continuar' }).click();
  await expect(page.getByText('Este archivo ya fue incorporado. Revisa el fallo existente antes de volver a cargarlo.')).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: resolve(artifactRoot, 'duplicate-e2e.png'), fullPage: true });
  expect(errors).toEqual([]);
});
