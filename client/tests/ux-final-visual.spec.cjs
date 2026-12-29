'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

async function useAccount(page, role) {
  await page.route('**/api/auth/me', (route) => route.fulfill({
    json: {
      id: 8901, nombre: 'Cuenta', apellido: 'Visual', email: 'visual@example.invalid',
      activo: true, rol: { id: 1, nombre: role },
    },
  }));
}

test.describe('Galilei · navegación y lectura @product-polish @visual-final', () => {
  test('una ruta privada sin sesión conduce a un ingreso utilizable', async ({ page }) => {
    await page.goto('/reportar-problema');
    await expect(page).toHaveURL(/\/login$/u);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeEditable();
  });

  test('DIGESTO tiene acceso a sus colecciones sin recibir herramientas de revisión', async ({ page }) => {
    await useAccount(page, 'DIGESTO');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.route('**/api/corpus/curation/digesto/*', (route) => route.fulfill({ json: [] }));
    await page.goto('/reportar-problema');
    const management = page.getByRole('navigation', { name: 'Gestión' });
    await expect(management.getByRole('link')).toHaveCount(1);
    await management.getByRole('link', { name: 'Digesto' }).click();
    await expect(page).toHaveURL(/\/digesto$/u);
    await expect(page.getByRole('main')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: 'Digesto' })).toBeVisible();
  });

  for (const role of ['REVISOR', 'JURISPRUDENCIA']) {
    test('el menú de ' + role + ' muestra sus herramientas y respeta la carga editorial', async ({ page }) => {
      await useAccount(page, role);
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto('/reportar-problema');
      const menu = page.getByRole('navigation', { name: 'Gestión' });
      for (const href of ['/corpus', '/jurisprudencia/ingreso', '/citas-pendientes', '/admin/jurisprudencia/ocr']) {
        await expect(menu.locator('a[href="' + href + '"]')).toBeVisible();
      }
      for (const href of ['/sumarios', '/sentencias/carga-rapida']) {
        await expect(menu.locator('a[href="' + href + '"]')).toHaveCount(role === 'JURISPRUDENCIA' ? 1 : 0);
      }
      await expect(menu.locator('a[href="/dashboard"]')).toHaveCount(0);
    });
  }

  test('el panel conserva enlaces secundarios y permite cerrar sesión con una única barra lateral', async ({ page }) => {
    await useAccount(page, 'ADMIN');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.route('**/api/estadisticas/**', (route) => {
      const list = route.request().url().includes('mas-vistas');
      return route.fulfill({ json: { data: list ? [] : {
        totalSentencias: 0, totalSumarios: 0, totalConPdf: 0, totalPublicadas: 0, totalDestacadas: 0,
        totalConResumen: 0, totalConResena: 0, sentenciasSinPdf: 0, sentenciasSinResena: 0,
        sentenciasSinResumen: 0, sentenciasSinSumarios: 0, sumariosSinTema: 0,
        sentenciasSinActor: 0, sentenciasSinDemandado: 0, sentenciasSinObjeto: 0,
      } } });
    });
    await page.route('**/api/corpus/documents/admin/summary', (route) => route.fulfill({
      json: {
        documents: 0, physicalFiles: 0, statusCounts: {}, classificationCounts: {},
        digestoDocuments: 0, digestoMemberships: 0, pendingAssociations: 0,
        selected: 0, sourceMissing: 0, runs: [],
      },
    }));
    await page.route('**/api/sentencias?*', (route) => route.fulfill({ json: { data: [], meta: { total: 0, page: 1, pageCount: 1 } } }));
    await page.goto('/dashboard');
    const links = page.getByRole('navigation', { name: 'Herramientas del panel' });
    for (const href of ['/normas', '/archivos', '/favoritos', '/institutos-juridicos']) {
      await expect(links.locator('a[href="' + href + '"]')).toBeVisible();
    }
    const sidebar = page.getByRole('complementary', { name: 'Navegación de Galilei' });
    const logout = sidebar.getByRole('button', { name: 'Cerrar sesión' });
    await expect(logout).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 1024, height: 500 });
    await logout.focus();
    await expect(logout).toBeInViewport({ ratio: 1 });
    expect(await sidebar.evaluate((el) => [...el.querySelectorAll('*')].filter((node) =>
      getComputedStyle(node).overflowY === 'auto' && node.scrollHeight > node.clientHeight + 1).length)).toBe(0);
  });

  test('el menú móvil mantiene el foco y se cierra al pasar a escritorio', async ({ page }) => {
    await useAccount(page, 'ADMIN');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/reportar-problema');
    const trigger = page.getByRole('button', { name: /Abrir navegación/u });
    const sidebar = page.getByRole('complementary', { name: 'Navegación de Galilei' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(sidebar.getByRole('link', { name: 'Jurisprudencia', exact: true })).toBeFocused();
    const allControls = sidebar.locator('a[href],button:enabled');
    const count = await allControls.count();
    for (const key of ['Tab', 'Shift+Tab']) {
      const visited = new Set();
      for (let i = 0; i < 21; i += 1) {
        await page.keyboard.press(key);
        expect(await sidebar.evaluate((el) => el.contains(document.activeElement))).toBe(true);
        visited.add(await allControls.evaluateAll((nodes) => nodes.indexOf(document.activeElement)));
      }
      expect(visited.has(-1)).toBe(false);
      expect(visited.size).toBe(count);
    }
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(sidebar).toBeVisible();
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page.locator('button[aria-controls="galilei-primary-navigation"]')).toHaveAttribute('aria-expanded', 'false');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sidebar).toBeHidden();
    await trigger.click();
    await expect(sidebar.getByRole('link', { name: 'Jurisprudencia', exact: true })).toBeFocused();
    await sidebar.getByRole('button', { name: 'Cerrar menú' }).click();
    await expect(trigger).toBeFocused();
  });

  test('el botón para copiar la búsqueda se alinea con el selector de orden', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/consulta');
    const copy = page.getByRole('button', { name: 'Copiar enlace de búsqueda' });
    const order = page.getByRole('combobox', { name: 'Ordenar resultados' });
    await expect(copy).toBeVisible();
    await expect(order).toBeVisible();
    const [button, field] = await Promise.all([copy.boundingBox(), order.boundingBox()]);
    expect(Math.abs(button.y + button.height - field.y - field.height)).toBeLessThanOrEqual(1);
  });

  test('comparación y evolución simultáneas dejan legibles el formulario y las acciones', async ({ page }) => {
    await page.addInitScript(() => {
      const items = Array.from({ length: 4 }, (_, index) => ({
        slug: 'ux-qa-00' + (index + 1),
        title: 'Resolución sintética sobre responsabilidad profesional ' + (index + 1),
      }));
      for (const kind of ['comparison', 'evolution']) {
        sessionStorage.setItem('galilei.public-' + kind + '-selection.v1', JSON.stringify(items));
      }
    });
    await page.goto('/consulta');
    const compare = page.getByRole('complementary', { name: 'Fallos seleccionados para comparar' });
    const history = page.getByRole('complementary', { name: 'Fallos seleccionados para evolución' });
    await expect(compare).toBeVisible();
    await expect(history).toBeVisible();
    for (const [width, height] of [[390, 844], [844, 390], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      for (const open of [false, true]) {
        if (open) await history.locator('summary').click();
        // Read all three rectangles in the same frame, even while scrolling to a summary.
        const [a, b, c] = await page.evaluate(() => [
          'aside[aria-label="Fallos seleccionados para comparar"]',
          'aside[aria-label="Fallos seleccionados para evolución"]',
          'main',
        ].map((selector) => {
          const { y, height } = document.querySelector(selector).getBoundingClientRect();
          return { y, height };
        }));
        expect(a.y + a.height).toBeLessThanOrEqual(b.y);
        expect(b.y + b.height).toBeLessThanOrEqual(c.y);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
        if (open) {
          const first = history.getByRole('button', { name: /^Quitar / }).first();
          await first.click({ trial: true });
          await history.locator('summary').click();
        }
      }
    }
    await history.getByRole('button', { name: 'Vaciar' }).click();
    await expect(history).toHaveCount(0);
    await expect(compare).toBeVisible();
  });

  test('Auditoría muestra el tamaño de página solicitado y el singular correcto', async ({ page }) => {
    await useAccount(page, 'ADMIN');
    const sizes = [];
    await page.route('**/api/logs?*', (route) => {
      const pageSize = Number(new URL(route.request().url()).searchParams.get('pageSize'));
      sizes.push(pageSize);
      return route.fulfill({ json: {
        data: [{
          id: 17, usuarioId: 8901, entidad: 'SENTENCIA', entidadId: 901, accion: 'UPDATE',
          descripcion: 'Actualizó metadatos', createdAt: '2026-11-20T12:00:00Z',
          usuario: { id: 8901, nombre: 'Cuenta', apellido: 'Visual' },
        }],
        meta: { total: 1, page: 1, pageCount: 1, pageSize },
      } });
    });
    await page.goto('/admin/logs');
    await expect(page.getByText('1 registro', { exact: true })).toBeVisible();
    const sizeControl = page.getByRole('combobox', { name: 'Mostrar', exact: true });
    await expect(sizeControl).toHaveValue('20');
    await expect(page.getByText('1 resultado, página 1 de 1, 20 por página')).toBeVisible();
    await sizeControl.selectOption('50');
    await expect(sizeControl).toHaveValue('50');
    await expect(page.getByText('1 resultado, página 1 de 1, 50 por página')).toBeVisible();
    expect(sizes[0]).toBe(20);
    expect(sizes.at(-1)).toBe(50);
    const summary = page.getByRole('button', { name: /^Ver detalle del registro 17/ });
    await expect(summary).toHaveAccessibleName(/Cuenta Visual/);
  });

  test('los filtros identifican el rango inválido, incluso si se habían contraído', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/consulta');
    await page.getByRole('button', { name: 'Más filtros' }).click();
    const from = page.getByLabel(/Fecha desde/);
    const to = page.getByLabel(/Fecha hasta/);
    await from.fill('25/12/2026');
    await to.fill('12/12/2026');
    await page.getByRole('button', { name: 'Menos filtros' }).click();
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    const error = page.getByRole('alert').filter({ hasText: /debe ser anterior/ });
    await expect(error).toBeVisible();
    for (const field of [from, to]) {
      await expect(field).toBeVisible();
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(/debe ser anterior/);
    }
    await expect(error).toHaveCSS('border-left-style', 'solid');
    await to.fill('28/12/2026');
    await expect(error).toHaveCount(0);
    await expect(from).not.toHaveAttribute('aria-invalid', 'true');
    await from.fill('31/02/2026');
    await from.press('Enter');
    await expect(from).toHaveAccessibleDescription(/fechas válidas/);
    await expect(to).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('el puntero no borra el estado inválido ni el foco de teclado', async ({ page }) => {
    await useAccount(page, 'OPERADOR');
    await page.route('**/api/sentencias?*', (route) => route.fulfill({ json: { data: [], meta: { total: 0 } } }));
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/archivos');
    const field = page.getByLabel('ID de sentencia', { exact: true });
    const lookup = page.getByRole('button', { name: 'Consultar archivos' });
    await field.fill('2147483648');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(lookup).toBeDisabled();
    const original = 'rgb(180, 35, 24)';
    await expect(field).toHaveCSS('border-color', original);
    await field.hover();
    await field.evaluate(async (el) => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      await Promise.all(el.getAnimations().filter((animation) => animation instanceof CSSTransition)
        .map((animation) => animation.finished));
    });
    await expect(field).toHaveCSS('border-color', original);
    await expect(field).toHaveCSS('outline-color', 'rgb(23, 105, 170)');
    await field.fill('901');
    await expect(lookup).toBeEnabled();
    const [a, b] = await Promise.all([field.boundingBox(), lookup.boundingBox()]);
    expect(b.y).toBeGreaterThan(a.y + a.height);
    expect(b.width).toBeCloseTo(a.width, 0);
    await page.goto('/galilei');
    const choices = page.getByRole('navigation', { name: 'Elegir dónde consultar' });
    await choices.getByRole('link').first().focus();
    await page.keyboard.press('Tab');
    const second = choices.getByRole('link').nth(1);
    await expect(second).toBeFocused();
    await expect(second).toHaveCSS('outline-style', 'solid');
    await expect(second).toHaveCSS('outline-width', '3px');
  });

  test('el resultado de un borrador siempre corresponde al PDF seleccionado', async ({ page }) => {
    const { pdfBuffer } = require('../ux-qa/fixtures.cjs');
    await useAccount(page, 'JURISPRUDENCIA');
    await page.setViewportSize({ width: 360, height: 800 });
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    let requests = 0;
    await page.route('**/api/archivos/upload/jurisprudencia', async (route) => {
      requests += 1;
      await pending;
      await route.fulfill({ status: 201, json: { data: {
        sentenciaId: 901, status: 'BORRADOR', pageCount: 1, textAvailable: true,
      } } });
    });
    await page.goto('/sentencias/nueva');
    const file = (name) => ({ name, mimeType: 'application/pdf', buffer: pdfBuffer });
    const chooser = page.getByRole('button', { name: /Arrastrá el PDF/ });
    await chooser.focus();
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Space')]);
    await picker.setFiles(file('Resolución 001.pdf'));
    const input = page.locator('input[type=file]');
    const start = page.getByRole('button', { name: 'Subir PDF y continuar' });
    await start.click();
    try {
      await expect(input).toBeDisabled();
      await expect(page.getByRole('button', { name: /Resolución 001/ })).toBeDisabled();
    } finally {
      release();
    }
    const next = page.getByRole('button', { name: 'Completar datos del fallo' });
    await expect(next).toBeVisible();
    await expect(page.getByText(/Documento válido de 1 página\./u)).toBeVisible();
    await input.setInputFiles(file('Dictamen 002.pdf'));
    await expect(next).toHaveCount(0);
    await expect(page.getByText('PDF incorporado como borrador')).toHaveCount(0);
    await expect(start).toBeEnabled();
    await expect(page.getByRole('button', { name: /Dictamen 002/ })).toBeEnabled();
    expect(requests).toBe(1);
  });

  test('la impresión sin selección o con un estado inválido conserva una salida accesible', async ({ page }) => {
    for (const stored of [null, '{}', '[null]', '{']) {
      await page.goto('/consulta/imprimir');
      if (stored) {
        await page.evaluate((value) => localStorage.setItem('consulta-print-payload', value), stored);
        await page.reload();
      }
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1, name: 'Sin resultados para imprimir' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Volver a la consulta pública' })).toHaveAttribute('href', '/consulta');
    }
  });
});
