'use strict';

const { expect } = require('@playwright/test');
const path = require('node:path');
const { test } = require('../fixtures-playwright.cjs');

const review = process.env.GALILEI_CANDIDATES === '1';
const scenarios = [
  ['inicio', '/', 1366, 768, 'Jurisprudencia Civil'],
  ['acceso', '/login', 390, 844, 'Ingresar'],
  ['consulta', '/consulta', 1366, 768, 'Jurisprudencia'],
  ['resultados', '/consulta/resultados?q=responsabilidad', 390, 844, 'Jurisprudencia'],
  ['detalle', '/consulta/sentencia/ux-qa-001', 768, 1024, /Pérez/u],
  ['impresion-vacia', '/consulta/imprimir', 360, 800, 'Sin resultados para imprimir'],
  ['inicio-personal', '/galilei', 1920, 1080, '¿Qué querés consultar?', 'LECTOR'],
  ['menu', '/reportar-problema', 390, 844, 'Reportar un problema', 'ADMIN'],
  ['reporte', '/reportar-problema', 1366, 768, 'Reportar un problema', 'OPERADOR'],
  ['cola-ocr', '/admin/jurisprudencia/ocr', 1366, 768, 'Revisión humana de OCR', 'REVISOR'],
  ['digesto', '/digesto', 390, 844, 'Digesto', 'DIGESTO'],
  ['documentos', '/personal', 1024, 768, 'Mis documentos', 'JURISPRUDENCIA'],
  ['seleccion', '/consulta', 390, 844, 'Jurisprudencia'],
  ['no-encontrada', '/pagina-inexistente', 360, 800, 'Página no encontrada'],
];

async function seed(page, role, name) {
  await page.clock.setFixedTime(new Date('2026-05-11T15:00:00Z'));
  if (role) {
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: {
      id: 8901, nombre: 'Celeste', apellido: 'Benítez', email: 'cuenta@example.invalid',
      activo: true, rol: { id: 1, nombre: role },
    } }));
  }
  if (name === 'cola-ocr') {
    await page.route('**/api/ocr-human-review/queue**', (route) => route.fulfill({ json: {
      results: [], page: 1, pageSize: 25, total: 0, pageCount: 1,
      counts: { total: 0, unreviewed: 0, mine: 0, ready: 0 },
    } }));
  }
  if (name === 'digesto') {
    await page.route('**/api/corpus/curation/digesto/collections', (route) => route.fulfill({ json: [{
      id: '901', name: 'Contratos civiles', description: 'Selección de prueba', _count: { memberships: 1 },
    }] }));
  }
  if (name === 'documentos') {
    for (const url of ['personal/documents', 'personal/folders', 'workspaces/mine']) {
      await page.route('**/api/' + url + '**', (route) => route.fulfill({ json: [] }));
    }
  }
  if (name === 'seleccion') {
    await page.addInitScript(() => {
      const items = [1, 2, 3, 4].map((index) => ({ title: 'Resolución de prueba ' + index, slug: 'qa-' + index }));
      for (const kind of ['comparison', 'evolution']) {
        sessionStorage.setItem('galilei.public-' + kind + '-selection.v1', JSON.stringify(items));
      }
    });
  }
}

async function checkLayout(page, menu) {
  const failures = await page.evaluate((drawer) => {
    const problems = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) problems.push('desborde horizontal');
    if (document.querySelectorAll('main').length !== 1) problems.push('región principal');
    const area = drawer ? document.querySelector('aside') : document;
    const targets = area.querySelectorAll('button, input:not([type=hidden]), textarea, a[href], select, summary');
    for (const control of targets) {
      const rect = control.getBoundingClientRect();
      const css = getComputedStyle(control);
      if (!rect.width || !rect.height || css.visibility !== 'visible' || control.closest('[inert],[aria-hidden=true]')) continue;
      if (control.closest('details:not([open])') && !control.matches('summary')) continue;
      const label = control.getAttribute('aria-label') || control.innerText?.slice(0, 40) || control.localName;
      if (rect.left < -1 || rect.right > root.clientWidth + 1) problems.push('fuera de ancho ' + label);
      if (control.matches('button') && (control.scrollWidth > control.clientWidth + 2 ||
          control.scrollHeight > control.clientHeight + 2)) problems.push('recorte ' + label);
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (x < 0 || y < 0 || y >= innerHeight || x >= root.clientWidth || control.disabled || css.pointerEvents === 'none') continue;
      const at = document.elementFromPoint(x, y);
      if (at && !control.contains(at) && !at.contains(control) && at.closest('label')?.control !== control) {
        problems.push('tapado ' + label);
      }
    }
    return problems;
  }, menu);
  expect(failures).toEqual([]);
}

for (const [name, url, width, height, title, role] of scenarios) {
  test((review ? 'Candidata para revisión · ' : 'Regresión · ') + name, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await seed(page, role, name);
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    if (name === 'menu') {
      await page.getByRole('button', { name: /Abrir navegación/u }).click();
      await expect(page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link').first()).toBeFocused();
    }
    if (name === 'cola-ocr') await expect(page.getByText('No hay documentos con esos filtros.')).toBeVisible();
    if (name === 'digesto') await expect(page.getByText('1 documento', { exact: true })).toBeVisible();
    if (name === 'consulta' || name === 'resultados') await expect(page.getByRole('heading', { name: /Pérez/u }).first()).toBeVisible();
    if (name === 'seleccion') await expect(page.getByRole('complementary', { name: /Fallos seleccionados/ })).toHaveCount(2);
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const diag = page.__uxQaDiagnostics;
    expect(diag.pageErrors).toEqual([]);
    expect(diag.networkErrors).toEqual([]);
    expect(diag.fixtureMisses).toEqual([]);
    await checkLayout(page, name === 'menu');
    const fullPage = ['inicio', 'acceso', 'impresion-vacia', 'reporte', 'digesto', 'no-encontrada'].includes(name);
    const file = name + '-' + width + 'x' + height + '.png';
    if (review) {
      // Independent export for visual inspection. Never write to the baseline tree.
      await page.screenshot({
        path: path.join(testInfo.project.outputDir, 'candidates', file), animations: 'disabled',
        scale: 'css', caret: 'hide', fullPage,
      });
    } else {
      await expect(page).toHaveScreenshot(file, { fullPage });
    }
  });
}
