'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

const operator = {
  id: 747, nombre: 'Clara', apellido: 'Ensayo', email: 'g33@example.invalid',
  activo: true, rol: { id: 4, nombre: 'OPERADOR' },
};
const admin = { ...operator, id: 746, email: 'g51@example.invalid', rol: { id: 1, nombre: 'ADMIN' } };
const action = (scope, name) => scope.getByRole('button', { name, exact: true });
const field = (page, name) => page.getByLabel(name, { exact: true });

async function layout(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function session(page, user = operator) {
  await page.route('**/api/auth/me', route => route.fulfill({ json: user }));
}

test('Favoritos explica cómo guardar el primer fallo @product-polish', async ({ page }) => {
  await session(page);
  await page.route('**/api/favoritos', route => route.fulfill({ json: { data: [] } }));
  await page.goto('/favoritos');
  await expect(page.getByText('No hay favoritos', { exact: true })).toBeVisible();
  await layout(page, 390, 844);
  await expect(page.getByText('Guardá sentencias desde el detalle para encontrarlas rápido aquí.', { exact: true })).toBeVisible();
});

test('El estado de uso del catálogo acompaña a la búsqueda y conserva los tres filtros @product-polish', async ({ page }) => {
  await session(page);
  const data = [
    { id: 410, nombre: 'Responsabilidad contractual', estadoValidacion: 'APROBADO', activo: true },
    { id: 411, nombre: 'Acción de amparo', estadoValidacion: 'PENDIENTE_REVISION', activo: false },
  ];
  await page.route('**/api/institutos-juridicos', route => route.fulfill({ json: { data } }));
  await page.goto('/institutos-juridicos');
  const query = field(page, 'Buscar voz, materia, procedencia o equivalencia');
  const filter = page.getByRole('combobox', { name: 'Estado de uso', exact: true });
  const count = page.getByRole('status').filter({ hasText: 'Coincidencias' });
  await expect(count).toHaveText('Coincidencias: 2');
  await expect(filter).toHaveValue('ALL');
  for (const [width, height] of [[320, 568], [390, 844], [540, 768], [768, 1024], [1366, 768]]) {
    await layout(page, width, height);
    const [input, select] = await Promise.all([query.boundingBox(), filter.boundingBox()]);
    expect(select.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(select.width - input.width)).toBeLessThanOrEqual(1);
    if (width <= 390) {
      expect(select.y).toBeGreaterThan(input.y + input.height);
    } else {
      expect(select.x).toBeGreaterThan(input.x + input.width);
      expect(Math.abs(select.y - input.y)).toBeLessThanOrEqual(1);
    }
    // Firefox puede redondear las coordenadas de Playwright al restar los bordes.
    // Comparamos directamente las alturas de las cajas CSS sin redondeo ni tolerancia.
    const heightOf = control => control.evaluate(el => el.getBoundingClientRect().height);
    const searchHeight = await heightOf(query);
    expect(searchHeight).toBeGreaterThanOrEqual(44);
    expect(await heightOf(filter)).toBe(searchHeight);
    expect(await heightOf(field(page, 'Identificador en la fuente'))).toBe(searchHeight);
  }
  await query.fill('accion');
  await page.keyboard.press('Tab');
  await expect(filter).toBeFocused();
  await filter.selectOption('ACTIVE');
  await expect(count).toHaveText('Coincidencias: 0');
  await expect(page.getByText('Sin coincidencias', { exact: true })).toBeVisible();
  await filter.selectOption('INACTIVE');
  await expect(page.getByText(data[1].nombre, { exact: true })).toBeVisible();
  await expect(page.getByText(data[0].nombre, { exact: true })).toHaveCount(0);
  await expect(count).toHaveText('Coincidencias: 1');
  await query.clear();
  await filter.selectOption('ALL');
  await expect(count).toHaveText('Coincidencias: 2');
});

test('Normas explica los datos obligatorios y conserva los valores enviados @product-polish', async ({ page }) => {
  await session(page);
  const data = [];
  const writes = [];
  await page.route('**/api/normas', route => {
    if (route.request().method() === 'POST') {
      writes.push(route.request().postDataJSON());
      data.push({ id: 71, vigente: true, ...writes[0] });
      return route.fulfill({ status: 201, json: { data: data[0] } });
    }
    return route.fulfill({ json: { data } });
  });
  await page.route('**/api/normas/71/equivalencias', route => {
    if (route.request().method() === 'POST') writes.push(route.request().postDataJSON());
    return route.fulfill({ json: { data: [] } });
  });
  await page.goto('/normas');
  await expect(page.getByRole('heading', { name: 'Normas y artículos', exact: true })).toBeVisible();
  await expect(page.getByText('Todavía no hay artículos cargados.', { exact: true })).toBeVisible();
  const create = action(page, 'Crear norma');
  await expect(create).toBeDisabled();
  await field(page, 'Código').fill('QA');
  await field(page, 'Artículo').fill('   ');
  await expect(create).toBeDisabled();
  const norma = { codigo: 'QA', articulo: '23', titulo: 'Norma de prueba', url: 'https://example.invalid/qa' };
  await field(page, 'Título').fill(norma.titulo);
  await field(page, 'URL').fill(norma.url);
  await field(page, 'Artículo').fill(norma.articulo);
  await create.click();
  await expect(page.getByText('Operación realizada', { exact: true })).toBeVisible();
  expect(writes).toEqual([norma]);
  await layout(page, 390, 844);
  const link = page.getByRole('link', { name: 'Abrir enlace', exact: true });
  await expect(link).toHaveAttribute('href', norma.url);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link.getByRole('button')).toHaveCount(0);
  const add = action(page, 'Agregar equivalencia');
  await expect(add).toBeDisabled();
  const target = field(page, 'ID del artículo de destino');
  await field(page, 'Tipo de relación').fill('equivalente');
  await field(page, 'Observación').fill('Revisión sintética');
  await target.fill('sin ID');
  await expect(add).toBeDisabled();
  await target.fill('72');
  await add.click();
  await expect(page.getByText('Equivalencia agregada.', { exact: true })).toBeVisible();
  expect(writes[1]).toEqual({ articuloDestinoId: 72, tipoRelacion: 'equivalente', observacion: 'Revisión sintética' });
  await expect(add).toBeDisabled();
});

test('La administración de la Sala alinea las acciones y explica la búsqueda de miembros @product-polish', async ({ page }) => {
  await session(page, admin);
  const space = { id: 'sala-qa', code: 'SC', name: 'Sala Civil de Prueba', type: 'SALA', role: 'ADMIN' };
  await page.route('**/api/workspaces/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/workspaces/mine') return route.fulfill({ json: [space] });
    if (path === '/api/workspaces/admin/list') return route.fulfill({ json: [{ ...space, active: true, administrators: [admin] }] });
    if (path === '/api/workspaces/upload-policy') return route.fulfill({ json: { concurrency: 1, batchSize: 10, maxFiles: 100 } });
    if (path === '/api/workspaces/sala-qa/members') return route.fulfill({ json: [{ userId: admin.id, role: 'ADMIN', active: true, user: admin }] });
    if (/^\/api\/workspaces\/sala-qa\/(activity|sources|documents|folders)$/.test(path)) return route.fulfill({ json: [] });
    return route.fulfill({ status: 404 });
  });
  await page.goto('/spaces/manage');
  await expect(page.getByText(/Revisá las carpetas de la dependencia/)).toBeVisible();
  const member = field(page, 'Buscar persona por nombre o correo');
  const find = action(page.locator('form').filter({ has: member }), 'Buscar');
  const open = action(page, 'Crear espacio documental');
  await expect(member).toHaveAccessibleDescription(/al menos 3 caracteres/);
  await expect(member).toHaveAttribute('placeholder', 'Nombre o correo');
  await member.fill('Cl');
  await expect(find).toBeDisabled();
  await member.fill('Cla');
  await expect(find).toBeEnabled();
  const pairs = [
    [field(page, 'Ruta de red'), action(page, 'Probar acceso')],
    [field(page, 'Ruta de red'), action(page, 'Guardar fuente')],
    [field(page, 'Rol para la nueva membresía'), find],
  ];
  for (const [width, height] of [[1366, 768], [768, 1024], [390, 844], [320, 568]]) {
    await layout(page, width, height);
    expect((await open.boundingBox()).height).toBeGreaterThanOrEqual(42);
    for (const [input, button] of pairs) {
      const [a, b] = await Promise.all([input.boundingBox(), button.boundingBox()]);
      if (b.y < a.y + a.height) expect(Math.abs(a.y + a.height - b.y - b.height)).toBeLessThanOrEqual(1);
    }
  }
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await open.click();
  await expect(field(page, 'Código de dependencia')).toBeVisible();
  const close = action(page, 'Cerrar formulario');
  await expect(close).toHaveAttribute('aria-expanded', 'true');
  await close.click();
  await expect(field(page, 'Código de dependencia')).toHaveCount(0);
});
