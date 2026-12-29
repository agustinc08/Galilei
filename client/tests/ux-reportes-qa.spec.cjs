'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

async function reports(page) {
  const data = [43, 42].map((id) => ({
    id, tipo: 'ERROR', estado: 'NUEVO', prioridad: id === 42 ? 'P1' : 'P2', modulo: 'Jurisprudencia',
    version: 'QA', descripcion: 'Resultado de prueba con información multilínea.\nOtra línea de texto.',
    createdAt: '2026-08-24T12:00:00Z', usuario: null, duplicados: [], notasAdmin: '',
    ruta: '/consulta/' + 'resolución-ñ'.repeat(14),
  }));
  let unlock;
  const pending = new Promise((resolve) => { unlock = resolve; });
  const writes = [];
  let fail = true;
  await page.route('**/api/admin/reportes-problemas**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'PATCH') {
      const item = data.find((row) => url.pathname.endsWith('/' + row.id));
      writes.push(req.postDataJSON());
      await pending;
      Object.assign(item, req.postDataJSON());
      return route.fulfill({ json: { data: item } });
    }
    const priority = url.searchParams.get('prioridad');
    if (priority === 'P0' && fail) return route.fulfill({ status: 503, json: { message: 'Servicio de prueba no disponible' } });
    const rows = priority === 'P0' ? [] : priority === 'P1' ? data.slice(1) : data;
    return route.fulfill({ json: { data: rows, meta: { page: 1, pageSize: 20, total: rows.length, pageCount: 1 } } });
  });
  return { unlock, writes, recover: () => { fail = false; } };
}

async function open(page) {
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: {
    id: 8901, activo: true, nombre: 'Clara', apellido: 'Prueba', email: 'clara@example.invalid', rol: { id: 1, nombre: 'ADMIN' },
  } }));
  const controls = await reports(page);
  await page.goto('/admin/reportes-problemas');
  await expect(page.getByText('2 reportes', { exact: true })).toBeVisible();
  return controls;
}

test('los borradores de reportes sobreviven a guardar otra fila y a un error de red @product-polish', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = await open(page);
  const first = page.locator('#report-43-notes');
  const second = page.locator('#report-42-notes');
  const priority = page.locator('#report-priority-filter');
  try {
    await expect(page.getByText('Siguiente', { exact: true })).toHaveCount(0);
    await first.fill('Actualización del reporte');
    await second.fill('Comentario en preparación');
    await page.getByRole('button', { name: 'Guardar seguimiento' }).first().click();
    await expect(first).toBeDisabled();
    await expect(priority).toBeDisabled();
    await expect(second).toBeEnabled();
    await second.fill('Comentario todavía en preparación');
  } finally {
    controls.unlock();
  }
  await expect(page.getByText('Se actualizó el reporte 43.')).toBeVisible();
  await expect(first).toBeEnabled();
  await expect(first).toHaveValue('Actualización del reporte');
  await expect(second).toHaveValue('Comentario todavía en preparación');
  expect(controls.writes).toHaveLength(1);
  await priority.selectOption('P0');
  await expect(page.getByRole('alert')).toContainText('No se pudieron cargar los reportes.');
  await expect(page.locator('article')).toHaveCount(0);
  await expect(page.getByText('2 reportes')).toHaveCount(0);
  await expect(page.getByText('No hay reportes')).toHaveCount(0);
  await expect(page.getByText('Se actualizó el reporte 43.')).toHaveCount(0);
  controls.recover();
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(page.getByText('0 reportes', { exact: true })).toBeVisible();
  await priority.selectOption('P1');
  await expect(page.getByText('1 reporte', { exact: true })).toBeVisible();
  await expect(second).toHaveValue('Comentario todavía en preparación');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('un reporte relacionado debe tener un identificador anterior @product-polish', async ({ page }) => {
  const controls = await open(page);
  controls.unlock();
  const field = page.locator('#report-43-duplicate');
  const save = page.getByRole('button', { name: 'Guardar seguimiento' }).first();
  for (const invalid of ['0', '43', '21.5']) {
    await field.fill(invalid);
    await save.click();
    await expect(field).toBeFocused();
    expect(await field.evaluate((el) => el.matches(':invalid'))).toBe(true);
    expect(controls.writes).toHaveLength(0);
  }
  await field.fill('42');
  await save.click();
  await expect(page.getByText('Se actualizó el reporte 43.')).toBeVisible();
  expect(controls.writes).toHaveLength(1);
  expect(controls.writes[0].duplicadoDeId).toBe(42);
});

test('los enlaces de los resultados centran el texto en cada acción @product-polish', async ({ page }) => {
  await page.goto('/consulta?q=responsabilidad');
  const actions = page.locator('article').first().locator('aside [class*="primaryResultActions"] a');
  await expect(actions).toHaveCount(3);
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    for (const action of await actions.all()) {
      await expect(action).toBeVisible();
      await expect(action).toHaveCSS('align-items', 'center');
      const dy = await action.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const text = range.getBoundingClientRect();
        return Math.abs((rect.top + rect.bottom - text.top - text.bottom) / 2);
      });
      expect(dy).toBeLessThanOrEqual(2);
    }
  }
  await page.goto('/consulta/sentencia/ux-qa-001');
  const related = page.getByRole('complementary', { name: 'Fallo relacionado' }).getByRole('link');
  await expect(related).toHaveCount(3);
  for (const width of [390, 1366]) {
    await page.setViewportSize({ width, height: 844 });
    for (const link of await related.all()) {
      await expect(link).toBeVisible();
      await expect(link).toHaveCSS('display', 'flex');
      await expect(link).toHaveCSS('align-items', 'center');
    }
  }
});
