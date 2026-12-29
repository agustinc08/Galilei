'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');
const { ficha } = require('../ux-qa/fixtures.cjs');

const detalle = '/sentencias/901';
const boton = (page, name) => page.getByRole('button', { name, exact: true });
const panel = (page, name) => page.locator('section').filter({ has: page.getByText(name, { exact: true }) });
const captura = (element, file) => element.screenshot({ path: test.info().outputPath(file + '.png'), animations: 'disabled' });

async function comprobarRequisito(ambito, accion, campos, ayuda) {
  const guardar = boton(ambito, accion);
  await expect(guardar).toBeDisabled();
  await expect(guardar).toHaveAccessibleDescription(ayuda);
  await expect(ambito.getByText(ayuda)).toBeVisible();
  for (const nombre of campos) {
    const campo = ambito.getByRole('textbox', { name: nombre, exact: true });
    await expect(campo).toHaveAccessibleDescription(ayuda);
    await campo.fill('   ');
    await expect(guardar).toBeDisabled();
    await campo.fill(nombre === 'Norma cargada (ID)' ? '12' : 'Prueba');
    await expect(guardar).toBeEnabled();
    await campo.fill('');
    await expect(guardar).toBeDisabled();
  }
}

async function simular(page, rol = 'ADMIN') {
  const cambios = [];
  const fallo = { ...ficha, ...ficha.sentencia };
  await page.route('**/api/**', route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(4);
    const data = value => route.fulfill({ json: { data: value } });
    if (path === '/auth/me') return route.fulfill({ json: {
      id: 8989, nombre: 'Carolina', apellido: 'Prueba', email: 'fallos@example.invalid',
      activo: true, rol: { id: 1, nombre: rol },
    } });
    if (request.method() !== 'GET') {
      cambios.push([request.method(), path]);
      if (path === detalle + '/destacar') fallo.destacada = true;
      if (path === detalle + '/quitar-destacada') fallo.destacada = false;
      return data(fallo);
    }
    if (path === detalle + '/completa' || path === '/sentencias/por-numero/QA-001') return data(fallo);
    if (path === '/archivos/sentencia/901') return data(ficha.archivosPdf);
    if (['/favoritos', detalle + '/timeline', detalle + '/similares'].includes(path)) return data([]);
    return route.fallback();
  });
  return cambios;
}

test.describe('Textos y formularios de jurisprudencia @product-polish', () => {
  test.afterEach(async ({ page }) => {
    expect(page.__uxQaDiagnostics.fixtureMisses).toEqual([]);
    expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
    expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
  });

  for (const rol of ['ADMIN', 'OPERADOR', 'JURISPRUDENCIA']) {
    test('Los dos accesos para destacar reflejan el estado y el rol ' + rol, async ({ page }) => {
      const cambios = await simular(page, rol);
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto(detalle);
      await expect(boton(page, 'Ver ficha')).toBeVisible();
      await captura(page, 'G43-rol-' + rol);
      const marcar = boton(page, 'Marcar destacada');
      const quitar = boton(page, 'Quitar destacada');
      if (rol === 'JURISPRUDENCIA') {
        await expect(marcar.or(quitar)).toHaveCount(0);
        expect(cambios).toEqual([]);
        return;
      }
      await expect(marcar).toHaveCount(2);
      await marcar.first().click();
      await expect(quitar).toHaveCount(2);
      await expect(page.getByText('Destacado', { exact: true })).toBeVisible();
      await quitar.last().click();
      await expect(marcar).toHaveCount(2);
      await expect(page.getByText('Destacado', { exact: true })).toHaveCount(0);
      expect(cambios).toEqual([['PATCH', detalle + '/destacar'], ['PATCH', detalle + '/quitar-destacada']]);
    });
  }

  test('Al desplazarse hasta Doctrina se puede seguir usando el panel de acciones', async ({ page }) => {
    await simular(page);
    await page.goto(detalle);
    const acciones = page.locator('section').filter({ has: boton(page, 'Ver ficha') });
    await expect(acciones).toBeVisible();
    const editar = boton(page, 'Ver ficha');
    for (const [width, height] of [[1366, 768], [1024, 360], [360, 800], [3440, 1440]]) {
      await page.setViewportSize({ width, height });
      await page.getByText('Doctrina', { exact: true }).evaluate(el => el.scrollIntoView({ block: 'center' }));
      if (width >= 1366) {
        const rect = await editar.boundingBox();
        expect.soft(rect.y).toBeGreaterThanOrEqual(0);
        expect.soft(rect.y + rect.height).toBeLessThanOrEqual(height);
        expect.soft((await acciones.boundingBox()).height).toBeLessThan(height);
      } else {
        await editar.scrollIntoViewIfNeeded();
        await expect(editar).toBeInViewport({ ratio: 0.99 });
      }
      await captura(page, 'G43-panel-' + width);
      await editar.click({ trial: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test('El detalle explica la anonimización, las citas y la carga de sumarios', async ({ page }) => {
    await simular(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(detalle);
    const anon = panel(page, 'Anonimización');
    await expect(anon).toBeVisible();
    for (const [name, file] of [['Anonimización', 'anon'], ['Este fallo cita a', 'citas'], ['Doctrina', 'doctrina'], ['Historial', 'historial']]) {
      await captura(panel(page, name), 'G43-' + file);
    }
    expect.soft(await anon.innerText()).not.toMatch(/actorPublico|demandadoPublico/);
    for (const name of ['Actor público', 'Demandado público', 'La detección automática', 'Podés detectarlas automáticamente', 'Todavía no hay acciones']) {
      expect.soft(await page.getByText(name).count(), name).toBeGreaterThan(0);
    }
    expect.soft(await page.getByLabel('Título', { exact: true }).count()).toBe(1);
    const pagina = await page.getByLabel('Página', { exact: true }).boundingBox();
    const contexto = await page.getByLabel('Contexto', { exact: true }).boundingBox();
    expect.soft(Math.abs(pagina.y - contexto.y)).toBeLessThanOrEqual(1);
    const lote = page.getByLabel('Lote de sumarios');
    await captura(lote, 'G43-lote');
    expect.soft(await lote.getAttribute('placeholder')).toBe('Número de sumario | Tema | Texto');
    await lote.fill('1 | Tema de prueba | Sumario sintético.');
    await boton(page, 'Agregar sumarios por lote').click();
    await expect(lote).toHaveValue('');
    await captura(panel(page, 'Sumarios'), 'G43-confirmacion');
    await expect(page.getByText('Se cargó 1 sumario.')).toBeVisible();
  });

  test('Cada tipo de referencia habilita la acción solo con sus datos mínimos', async ({ page }) => {
    const cambios = await simular(page, 'OPERADOR');
    await page.goto(detalle);
    const norma = panel(page, 'Normas relacionadas');
    const fallo = panel(page, 'Jurisprudencia relacionada');
    const doctrina = panel(page, 'Doctrina');
    await comprobarRequisito(norma, 'Agregar referencia', ['Norma cargada (ID)', 'Tipo de norma'], /Para agregar una norma, completá Norma cargada/);
    await comprobarRequisito(fallo, 'Agregar referencia', ['Referencia'], /Para vincular un fallo/);
    await comprobarRequisito(doctrina, 'Agregar referencia', ['Autor', 'Título', 'Texto de referencia'], /Para agregar doctrina/);
    expect(cambios).toEqual([]);
    await norma.getByLabel('Tipo de norma').fill('Ley');
    await boton(norma, 'Agregar referencia').click();
    await expect(page.getByText('Referencia normativa agregada.')).toBeVisible();
    await expect(norma.getByLabel('Tipo de norma')).toHaveValue('');
    await expect(boton(norma, 'Agregar referencia')).toBeDisabled();
    expect(cambios).toEqual([['POST', detalle + '/referencias-normativas']]);
  });

  test('La búsqueda rápida alinea Buscar con Sentencia y conserva la consulta', async ({ page }) => {
    const cambios = await simular(page, 'JURISPRUDENCIA');
    await page.goto('/sentencias/carga-rapida');
    const campo = page.getByLabel('Sentencia', { exact: true }).first();
    const buscar = boton(page, 'Buscar');
    await expect(campo).toBeVisible();
    for (const width of [1366, 3440, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await captura(panel(page, 'Buscar'), 'G46-buscar-' + width);
      const a = await campo.boundingBox();
      const b = await buscar.boundingBox();
      if (width > 360 || b.x >= a.x + a.width) {
        expect.soft(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThanOrEqual(2);
      } else {
        expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
      }
      expect(b.x + b.width).toBeLessThanOrEqual(width);
    }
    await campo.fill(ficha.sentencia.numeroSentencia);
    await buscar.click();
    await expect(page.getByRole('link', { name: 'Abrir detalle completo' })).toHaveAttribute('href', detalle);
    expect(cambios).toEqual([]);
  });

  test('El asistente rotula la carátula, la edición de sumarios y las referencias', async ({ page }) => {
    await simular(page, 'OPERADOR');
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/sentencias/nueva-completa');
    const next = () => boton(page, 'Siguiente').click();
    await page.getByLabel('N° de sentencia', { exact: true }).fill('TEST 901');
    await captura(page, 'G48-datos');
    expect.soft(await page.getByLabel('Carátula', { exact: true }).count()).toBe(1);
    await next();
    await expect(page.locator('input[type="file"]')).toHaveCount(1);
    await next();
    await comprobarRequisito(page, 'Agregar sumario', ['Texto'], /Para guardar un sumario/);
    const texto = page.getByRole('textbox', { name: 'Texto', exact: true });
    await texto.fill('Sumario de prueba');
    await boton(page, 'Agregar sumario').click();
    await boton(page, 'Editar').click();
    await captura(page, 'G48-editar');
    await texto.fill(' ');
    await expect(boton(page, 'Actualizar sumario')).toBeDisabled();
    const cancelar = page.getByRole('button', { name: /Cancelar edici/ });
    expect.soft(await cancelar.innerText()).toBe('Cancelar edición');
    await cancelar.click();
    await next();
    await expect(page.getByLabel('Reseña editorial')).toBeVisible();
    await next();
    await expect(page.getByLabel('Tipo de norma')).toBeVisible();
    await captura(page, 'G48-referencias');
    await expect(page.getByLabel('Artículo', { exact: true })).toBeVisible();
    await comprobarRequisito(page, 'Agregar referencia normativa', ['Tipo de norma'], /Para agregar una norma, completá Tipo de norma/);
    await boton(page, 'Jurisprudenciales (0)').click();
    await comprobarRequisito(page, 'Agregar referencia jurisprudencial', ['Referencia'], /Para vincular un fallo/);
    await boton(page, 'Doctrinarias (0)').click();
    await comprobarRequisito(page, 'Agregar referencia doctrinaria', ['Autor', 'Título', 'Texto de referencia'], /Para agregar doctrina/);
  });

  test('La tabla de búsqueda avanzada presenta carátula y coincidencias en español', async ({ page }) => {
    await simular(page, 'JURISPRUDENCIA');
    await page.route('**/api/corpus/curation/digesto/**', route => route.fulfill({ json: [] }));
    await page.route('**/api/busqueda/**', route => {
      if (new URL(route.request().url()).pathname !== '/api/busqueda/avanzada') return route.fulfill({ json: { data: [] } });
      return route.fulfill({ json: {
        data: [{ sentencia: ficha.sentencia, highlights: [], score: 4, matchedFields: [], resumenBreve: 'Síntesis', matchInfo: { exactPhraseMatches: 1, termMatches: 1 } }],
        meta: { total: 1, page: 1, pageSize: 10, pageCount: 1 },
      } });
    });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/busqueda-avanzada');
    await page.getByLabel('Buscar jurisprudencia').fill('Civil');
    await boton(page, 'Buscar').click();
    await expect(page.getByText(ficha.sentencia.caratula, { exact: true })).toBeVisible();
    await captura(page.locator('table'), 'G08-tabla');
    const tabla = await page.locator('table').innerText();
    expect.soft(tabla).toContain('Carátula');
    expect.soft(tabla).toContain('1 frase exacta');
    expect.soft(tabla).toContain('1 término');
    expect(tabla).not.toContain('highlights');
  });

  test('Más información del documento muestra la carátula', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/consulta/sentencia/ux-qa-001/documento');
    const info = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Más información' }) });
    await info.locator('summary').click();
    await expect(info.getByText('Expediente', { exact: true })).toBeVisible();
    await captura(info, 'G19-info');
    await expect(info.getByText('Carátula', { exact: true })).toBeVisible();
  });
});
