'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

const routePath = '/busqueda-avanzada';
const fields = ['Colección Digesto', 'Tema Digesto', 'Etiqueta Digesto'];
const sentencia = { id: 81, caratula: 'Expediente de prueba', fecha: '2026-09-01', sala: 'Sala Civil' };
const documentTitle = 'Resolución de prueba';

async function installSearch(page) {
  const searches = [];
  const exports = [];
  await page.route('**/api/**', route => {
    const { pathname, searchParams } = new URL(route.request().url());
    const json = data => route.fulfill({ json: data });
    switch (pathname) {
      case '/api/auth/me': return json({
        id: 741, nombre: 'Celeste', apellido: 'Ensayo', email: 'g08@example.invalid', activo: true,
        rol: { id: 5, nombre: 'JURISPRUDENCIA' },
      });
      case '/api/catalogos/salas': return json({ data: [{ id: 9, nombre: 'Sala Civil' }] });
      case '/api/catalogos/tipos-fallo':
      case '/api/catalogos/tribunales-origen':
      case '/api/busqueda/sugerencias': return json({ data: [] });
      case '/api/corpus/curation/digesto/collections': return json([{ id: 'c1', name: 'Civil', _count: { memberships: 4 } }]);
      case '/api/corpus/curation/digesto/topics': return json([{ id: 't1', name: 'Daños' }]);
      case '/api/corpus/curation/digesto/tags': return json([{ id: 'e1', name: 'Intereses' }]);
      case '/api/busqueda/avanzada': {
        searches.push(Object.fromEntries(searchParams));
        const meta = { total: 1, page: 1, pageSize: 10, pageCount: 1 };
        if (searchParams.get('fuenteDocumental') === 'CORPUS') {
          const item = {
            id: 'doc-1', sourceId: 'doc-1', sourceSystem: 'CORPUS', title: documentTitle,
            metadata: { pageNumber: 4, matchSource: 'PDF_TEXT', digestoCollections: 'Civil', digestoTopics: 'Daños', digestoTags: 'Intereses' },
          };
          const other = {
            id: 'doc-2', sourceId: 'doc-2', sourceSystem: 'CORPUS', title: 'Fallo sin página', metadata: {},
          };
          return json({ data: [], meta, federated: { ...meta, total: 2, results: [item, other] } });
        }
        return json({ data: [{
          sentencia, score: 10, matchedFields: [], highlights: [], resumenBreve: 'Daños e intereses',
          matchInfo: { exactPhraseMatches: 0, termMatches: 2 },
        }], meta });
      }
      case '/api/busqueda/avanzada/exportar': {
        exports.push(Object.fromEntries(searchParams));
        const output = {
          csv: ['text/csv', 'titulo\nResolución de prueba\n'],
          json: ['application/json', JSON.stringify([{ titulo: documentTitle }])],
          txt: ['text/plain', documentTitle],
        }[searchParams.get('formato')];
        return route.fulfill({ contentType: output[0], body: output[1] });
      }
      case '/api/estadisticas/eventos': return json({ ok: true });
      default: return route.fulfill({ status: 404 });
    }
  });
  return { searches, exports };
}

const select = (page, name) => page.getByRole('combobox', { name, exact: true });
const action = (page, name) => page.getByRole('button', { name, exact: true });

test('los filtros avanzados conservan tamaño, alineación y foco @busqueda-avanzada', async ({ page }) => {
  await installSearch(page);
  await page.goto(routePath);
  const source = select(page, 'Fuente documental');
  await expect(source).toHaveValue('SENTENCIAS');
  await expect(select(page, 'Buscar en')).toHaveValue('todo');
  for (const [width, height] of [[390, 844], [320, 568], [768, 1024], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const group = [source, ...fields.map(name => select(page, name))];
    const rects = [];
    for (const field of group) {
      await expect(field).toBeVisible();
      const box = await field.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      rects.push(box);
    }
    const [origin, collection, topic, tag] = rects;
    expect(Math.abs(origin.width - collection.width)).toBeLessThanOrEqual(1);
    if (width < 600) {
      expect(collection.width).toBeGreaterThan(width * 0.7);
      expect(topic.y).toBeGreaterThan(collection.y + collection.height);
      expect(tag.y).toBeGreaterThan(topic.y + topic.height);
    } else {
      expect(tag.y).toBe(collection.y);
      expect(topic.y).toBe(collection.y);
      expect(topic.x).toBeGreaterThan(collection.x + collection.width);
      expect(tag.x).toBeGreaterThan(topic.x + topic.width);
    }
    const exportBox = await action(page, 'Exportar').boundingBox();
    const clearBox = await action(page, 'Limpiar filtros').boundingBox();
    if (clearBox.y < exportBox.y + exportBox.height) {
      expect(Math.abs(exportBox.y + exportBox.height - clearBox.y - clearBox.height)).toBeLessThanOrEqual(1);
    }
    const fits = await select(page, 'Coincidencia').evaluate(el => {
      const style = getComputedStyle(el);
      const canvas = document.createElement('canvas').getContext('2d');
      canvas.font = style.font;
      const available = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 20;
      return canvas.measureText(el.selectedOptions[0].textContent).width <= available;
    });
    expect(fits).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await select(page, fields[0]).focus();
  await page.keyboard.press('Tab');
  await expect(select(page, fields[1])).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(select(page, fields[2])).toBeFocused();
});

test('sentencias y Corpus mantienen sus filtros al buscar y exportar @busqueda-avanzada', async ({ page }) => {
  const { searches, exports } = await installSearch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(routePath);
  const source = select(page, 'Fuente documental');
  await page.getByLabel('Buscar jurisprudencia').fill('intereses');
  await action(page, 'Buscar').click();
  await expect(page.getByText(sentencia.caratula, { exact: true })).toBeVisible();
  const view = page.getByRole('link', { name: 'Ver documento', exact: true });
  await view.scrollIntoViewIfNeeded();
  await expect(view).toBeInViewport({ ratio: 0.99 });
  await expect(view).toHaveAttribute('href', /\/sentencias\/81\/documento\?q=intereses/u);
  expect(searches[0].fuenteDocumental).toBeUndefined();
  await source.selectOption('CORPUS');
  await expect(page.getByText(sentencia.caratula, { exact: true })).toHaveCount(0);
  await select(page, fields[0]).selectOption({ label: 'Civil (4)' });
  await select(page, fields[1]).selectOption('t1');
  await select(page, fields[2]).selectOption('e1');
  await action(page, 'Buscar').click();
  await expect(page.getByRole('region', { name: 'Documentos del Corpus' })).toContainText(documentTitle);
  const openPage = page.getByRole('link', { name: 'Abrir Resolución de prueba en página 4', exact: true });
  await expect(openPage).toHaveText('Abrir Resolución de prueba en página 4');
  await expect(openPage).toHaveAttribute('href', '/corpus/doc-1?q=intereses&page=4');
  const openDoc = page.getByRole('link', { name: 'Abrir Fallo sin página', exact: true });
  await expect(openDoc).toHaveText('Abrir Fallo sin página');
  await expect(openDoc).toHaveAttribute('href', '/corpus/doc-2?q=intereses');
  await expect(openPage).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const expected = {
    q: 'intereses', fuenteDocumental: 'CORPUS', digestoCollectionId: 'c1', digestoTopicId: 't1', digestoTagId: 'e1',
  };
  expect(searches.at(-1)).toMatchObject(expected);
  for (const formato of ['csv', 'json', 'txt']) {
    await select(page, 'Formato').selectOption(formato);
    const download = page.waitForEvent('download');
    await action(page, 'Exportar').click();
    expect((await download).suggestedFilename()).toBe('busqueda-avanzada.' + formato);
    expect(exports.at(-1)).toMatchObject({ ...expected, formato });
  }
  await source.selectOption('SENTENCIAS');
  for (const name of fields) await expect(select(page, name)).toHaveValue('');
  await expect(page.getByRole('region', { name: 'Documentos del Corpus' })).toHaveCount(0);
  await action(page, 'Limpiar filtros').click();
  await expect(page.getByLabel('Buscar jurisprudencia')).toHaveValue('');
  await expect(source).toHaveValue('SENTENCIAS');
  expect(page.__uxQaDiagnostics.pageErrors).toEqual([]);
  expect(page.__uxQaDiagnostics.networkErrors).toEqual([]);
});
