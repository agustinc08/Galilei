'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

const first = { id: 'sala-a', name: 'Sala de prueba', code: 'SA', type: 'SALA', role: 'EDITOR' };
const second = { id: 'juzgado-b', name: 'Juzgado de prueba', code: 'JB', type: 'JUZGADO', role: 'EDITOR' };
const user = { id: 735, nombre: 'Usuario', apellido: 'Sintético', email: 'sala@example.invalid', activo: true, rol: { id: 3, nombre: 'LECTOR' } };
const folders = [
  { id: 'causa', name: 'Causa de Sala', parentId: null, _count: { documents: 0, children: 1 } },
  { id: 'actas', name: 'Actas', parentId: 'causa', _count: { documents: 0, children: 0 } },
  { id: 'recursos', name: 'Recursos', parentId: null, _count: { documents: 0, children: 2 } },
  { id: 'quejas', name: 'Quejas', parentId: 'recursos', _count: { documents: 0, children: 0 } },
  { id: 'apelaciones', name: 'Apelaciones', parentId: 'recursos', _count: { documents: 0, children: 0 } },
].map(row => ({ ...row, visibilityLabel: 'Compartido', effectiveVisibilityScope: 'DEPENDENCY_SHARED' }));

function row(id, title) {
  return {
    documentId: id, createdAt: '2026-11-14T12:00:00Z', folder: null,
    canMakePersonal: true, uploadedBy: user, visibilityLabel: 'Compartido',
    document: {
      title, status: 'INDEXED',
      file: { filename: title, mimeType: 'application/pdf', sizeBytes: 805 },
      extraction: { status: 'TEXT_EXTRACTED', pageCount: 1 },
    },
  };
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    const json = data => route.fulfill({ json: data });
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405 });
    switch (url.pathname) {
      case '/api/auth/me': return json(user);
      case '/api/workspaces/mine': return json([first, second]);
      case '/api/workspaces/sala-a/folders': return json(folders);
      case '/api/workspaces/juzgado-b/folders':
      case '/api/workspaces/sala-a/search/sources':
      case '/api/personal/folders': return json([]);
      case '/api/personal/documents': return json({ items: [row('personal', 'Borrador.pdf')], total: 1 });
      case '/api/workspaces/juzgado-b/documents': return json([row('dos', 'Sólo Juzgado.pdf')]);
      case '/api/workspaces/sala-a/documents': {
        const results = ['causa', 'actas'].includes(url.searchParams.get('folderId')) ? [] : [row('uno', 'Sólo Sala.pdf')];
        return json(url.searchParams.has('page')
          ? { results, total: results.length, page: 1, pageSize: 20, totalExact: true, hasMore: false }
          : results);
      }
      default: return route.fulfill({ status: 404 });
    }
  });
});

test('no conserva cargas, borradores ni resultados de otra dependencia @workspace @sala', async ({ page }) => {
  await page.goto('/spaces/manage?workspaceId=sala-a');
  const current = page.getByLabel('Dependencia', { exact: true });
  const draft = page.getByLabel('Nombre de carpeta', { exact: true });
  const search = page.getByLabel('Buscar documentos de la dependencia');
  const upload = page.getByRole('button', { name: 'Subir carpeta', exact: true });
  const oldFile = page.getByRole('link', { name: 'Sólo Sala.pdf' });
  await expect(oldFile).toBeVisible();
  await expect(page.locator('article').filter({ has: oldFile }).getByText('1 página', { exact: true })).toBeVisible();
  await draft.fill('Borrador A');
  await search.fill('intereses');
  const picker = page.getByLabel('Seleccionar una carpeta de la dependencia');
  await expect(picker).toBeEnabled();
  await picker.evaluate(input => {
    const data = new DataTransfer();
    const file = new File(['acta sintética'], 'Acta.txt', { type: 'text/plain' });
    Object.defineProperty(file, 'webkitRelativePath', { value: 'Sala/Acta.txt' });
    data.items.add(file);
    input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(upload).toBeEnabled();
  await expect(page.getByText(/1 carpeta · 1 archivo admitido · 0 omitidos/u)).toBeVisible();

  let release;
  const wait = new Promise(resolve => { release = resolve; });
  // Al montar la nueva dependencia, StrictMode puede repetir la lectura.
  // Retener todas las respuestas hasta verificar el estado intermedio.
  const destination = '**/api/workspaces/juzgado-b/documents*';
  await page.route(destination, async route => {
    await wait;
    await route.fallback();
  });
  try {
    await Promise.all([page.waitForRequest(destination), current.selectOption(second.id)]);
    await expect(current).toHaveValue(second.id);
    await expect(page.getByText('Cargando carpetas y documentos…')).toBeVisible();
    await expect(oldFile).toHaveCount(0);
    await expect(page.getByTestId('workspace-folder-open')).toHaveCount(0);
    await expect(upload).toHaveCount(0);
  } finally {
    release();
  }
  const newFile = page.getByRole('link', { name: 'Sólo Juzgado.pdf' });
  await expect(newFile).toBeVisible();
  await expect(upload).toHaveCount(0);
  await expect(draft).toHaveValue('');
  await expect(search).toHaveValue('');
  await expect(page).toHaveURL(/workspaceId=juzgado-b/u);
  await page.reload();
  await expect(newFile).toBeVisible();
  await expect(oldFile).toHaveCount(0);
});

test('la carga en la subcarpeta activa conserva el error de conexión y reintenta en el mismo destino @workspace @sala', async ({ page }) => {
  await page.goto('/spaces/manage?workspaceId=sala-a');
  const open = page.getByTestId('workspace-folder-open');
  await open.filter({ hasText: 'Causa de Sala' }).click();
  await open.filter({ hasText: 'Actas' }).click();
  const current = page.getByRole('navigation', { name: 'Ruta de carpetas' }).locator('[aria-current=page]');
  await expect(current).toHaveText('Actas');
  const picker = page.getByLabel('Seleccionar documentos PDF, TXT, RTF, DOC, DOCX u ODT');
  const file = { name: 'Acta sintética.txt', mimeType: 'text/plain', buffer: Buffer.from('Prueba de carga') };
  const attempts = [];
  await page.route('**/api/workspaces/sala-a/documents/upload*', route => {
    attempts.push(new URL(route.request().url()).searchParams.get('folderId'));
    if (attempts.length === 1) return route.abort('internetdisconnected');
    return route.fulfill({ status: 201, json: { results: [{ status: 'INDEXED', duplicate: false }] } });
  });
  await picker.setInputFiles(file);
  await expect(page.getByText(/Se perdió la conexión/)).toBeVisible();
  await expect(picker).toBeEnabled();
  await picker.setInputFiles(file);
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Acta sintética.txt' })).toContainText('Listo para buscar');
  await expect(page.getByText(/Se perdió la conexión/)).toHaveCount(0);
  expect(attempts).toEqual(['actas', 'actas']);
});

test('una carga en curso no admite otra por arrastre y avisa si falla la actualización posterior @workspace @sala', async ({ page }) => {
  await page.goto('/spaces/manage?workspaceId=sala-a');
  const picker = page.getByLabel('Seleccionar documentos PDF, TXT, RTF, DOC, DOCX u ODT');
  await expect(picker).toBeEnabled();
  const files = [];
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/workspaces/sala-a/documents/upload*', async route => {
    files.push(new URL(route.request().url()).pathname);
    await pending;
    await route.fulfill({ status: 201, json: { results: [{ status: 'INDEXED', duplicate: false }] } });
  });
  await page.route('**/api/workspaces/sala-a/folders', route => route.fulfill({ status: 503, json: {} }), { times: 1 });
  try {
    await picker.setInputFiles({ name: 'Primera.txt', mimeType: 'text/plain', buffer: Buffer.from('Primera') });
    await expect(picker).toBeDisabled();
    await expect.poll(() => files.length).toBe(1);
    await picker.evaluate(el => {
      const data = new DataTransfer();
      data.items.add(new File(['Segunda'], 'Segunda.txt', { type: 'text/plain' }));
      el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
    });
    await expect(page.getByText('Segunda.txt')).toHaveCount(0);
    await expect(page.getByText('Primera.txt')).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole('alert')).toContainText('No se pudo actualizar la lista');
  await expect(page.locator('[aria-live="polite"]').filter({ hasText: 'Primera.txt' })).toContainText('Listo para buscar');
  await expect(picker).toBeEnabled();
  expect(files).toHaveLength(1);
});

test('la ruta y el contenido se conservan al entrar en una subcarpeta y recargar @workspace @sala', async ({ page }) => {
  await page.goto('/spaces/manage?workspaceId=sala-a');
  const root = page.getByTestId('workspace-folder-open').filter({ hasText: 'Causa de Sala' });
  await expect(root).toContainText(/\b1 subcarpeta\b/u);
  await expect(page.getByTestId('workspace-folder-open').filter({ hasText: 'Recursos' })).toContainText(/\b2 subcarpetas\b/u);
  await root.click();
  await page.getByTestId('workspace-folder-open').filter({ hasText: 'Actas' }).click();
  await expect(page).toHaveURL(/folderId=actas/u);
  await page.reload();
  const crumbs = page.getByRole('navigation', { name: 'Ruta de carpetas' });
  await expect(crumbs.getByRole('button', { name: 'Actas' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Sólo Sala.pdf' })).toHaveCount(0);
  await crumbs.getByRole('button', { name: 'Documentos compartidos' }).click();
  await expect(root).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sólo Sala.pdf' })).toBeVisible();
});

test('se puede entrar, recorrer y seleccionar carpetas en móvil @workspace @sala', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/spaces');
  await expect(page.getByLabel('Elegir dependencia')).toBeVisible();
  const margin = await page.getByRole('heading', { name: 'Buscar documentos' }).evaluate(el =>
    el.closest('header').getBoundingClientRect().bottom - el.getBoundingClientRect().bottom);
  expect(margin).toBeLessThan(48);
  await page.getByLabel('Elegir dependencia').selectOption(first.id);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Búsqueda y resultados' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Vista previa de Sólo Sala.pdf/u })).toBeVisible();
  const actions = page.getByLabel('Acciones para Sólo Sala.pdf', { exact: true });
  await actions.press('Enter');
  const open = page.getByRole('button', { name: 'Abrir completo', exact: true });
  await expect(open).toBeVisible();
  const triggerArea = await actions.boundingBox();
  const commandArea = await open.boundingBox();
  expect(commandArea.y).toBeGreaterThanOrEqual(triggerArea.y + triggerArea.height);
  await open.press('Escape');
  await expect(open).toBeHidden();
  await expect(actions).toBeFocused();
  const tree = page.getByRole('tree');
  const cause = tree.getByRole('treeitem', { name: /Causa de Sala/u });
  const item = tree.getByRole('treeitem', { name: /Actas/u });
  await cause.click();
  await expect(cause).toHaveAttribute('aria-selected', 'true');
  await cause.press('ArrowDown');
  await expect(item).toBeFocused();
  await item.press('Home');
  await expect(cause).toBeFocused();
  await cause.press('ArrowLeft');
  await expect(item).toHaveCount(0);
  await cause.getByTitle('Expandir Causa de Sala').click();
  await expect(cause).toHaveAttribute('aria-expanded', 'true');
  await cause.press('ArrowRight');
  await expect(item).toBeFocused();
  await item.click();
  await expect(item).toHaveAttribute('aria-selected', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('una carpeta duplicada se explica junto al campo y conserva el borrador @workspace @sala', async ({ page }) => {
  await page.route('**/api/workspaces/sala-a/folders', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 400, json: { message: 'Ya existe una carpeta con ese nombre.' } })
    : route.fallback());
  await page.goto('/spaces/manage?workspaceId=sala-a');
  const form = page.getByTestId('workspace-folder-create-form');
  const input = form.getByLabel('Nombre de carpeta');
  await input.fill('Causa de Sala');
  await form.getByRole('button', { name: 'Crear carpeta', exact: true }).click();
  const error = form.getByRole('alert');
  await expect(error).toContainText('Ya existe una carpeta');
  await expect(error).toBeInViewport();
  await expect(input).toHaveValue('Causa de Sala');
  await expect(input).toHaveAccessibleDescription(/Ya existe una carpeta/u);
  await input.fill('Otro nombre');
  await expect(error).toHaveCount(0);
});

test('el filtro de fechas muestra un solo aviso asociado a ambos campos @workspace @sala', async ({ page }) => {
  await page.goto('/spaces?workspaceId=sala-a');
  await page.getByLabel('Filtrar por fecha').selectOption('custom');
  const from = page.getByLabel('Fecha desde');
  const to = page.getByLabel('Fecha hasta');
  await from.fill('2026-11-15');
  await to.fill('2026-11-12');
  const warning = /La fecha desde no puede ser posterior/u;
  await expect(page.getByRole('alert').filter({ hasText: warning })).toHaveCount(1);
  await expect(from).toHaveAccessibleDescription(warning);
  await expect(to).toHaveAccessibleDescription(warning);
  await to.fill('2026-11-20');
  await expect(page.getByRole('alert').filter({ hasText: warning })).toHaveCount(0);
  await expect(to).not.toHaveAttribute('aria-invalid', 'true');
});

for (const [route, action] of [
  ['/spaces/manage?workspaceId=sala-a', 'Hacer personal'],
  ['/personal', 'Compartir con una dependencia'],
]) {
  test('foco y cancelación con teclado en ' + action + ' @workspace @sala', async ({ page }) => {
    await page.goto(route);
    const trigger = page.getByRole('button', { name: action, exact: true });
    await trigger.click();
    const dialog = page.getByRole('alertdialog');
    const cancel = dialog.getByRole('button', { name: 'Cancelar' });
    await expect(cancel).toBeFocused();
    for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Tab']) {
      await page.keyboard.press(key);
      expect(await dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test('cambio de acceso en horizontal con el nombre completo de la dependencia @workspace @sala', async ({ page }) => {
  const name = 'Cámara de Apelaciones en lo Civil, Comercial, de Familia, Laboral y Contencioso Administrativo de Prueba · Sala de Recursos Directos y Resoluciones Interlocutorias · Secretaría Especial de Trámites de Primera y Segunda Instancia';
  await page.route('**/api/workspaces/mine', route => route.fulfill({ json: [{ ...first, name }] }));
  await page.setViewportSize({ width: 800, height: 360 });
  await page.goto('/personal');
  const trigger = page.getByRole('button', { name: 'Compartir con una dependencia' });
  const dialog = page.getByRole('alertdialog');
  const cancel = dialog.getByRole('button', { name: 'Cancelar' });
  const share = dialog.getByRole('button', { name: 'Compartir documento' });
  for (const viewport of [{ width: 800, height: 360 }, { width: 320, height: 480 }]) {
    await page.setViewportSize(viewport);
    await trigger.click();
    await expect(dialog).toContainText(name);
    await expect(dialog).toBeInViewport({ ratio: 0.99 });
    const overflow = await dialog.evaluate(el => Math.max(
      document.documentElement.scrollWidth - window.innerWidth, el.scrollWidth - el.clientWidth,
    ));
    expect(overflow).toBeLessThanOrEqual(1);
    await expect(cancel).toBeFocused();
    await expect(cancel).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press('Tab');
    await expect(share).toBeFocused();
    await expect(share).toBeInViewport({ ratio: 0.99 });
    await share.click({ trial: true });
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('combobox')).toBeFocused();
    await cancel.click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test('la Sala muestra el permiso completo en móvil y traduce la actividad sin descripción @workspace @sala', async ({ page }) => {
  const admin = { ...first, role: 'ADMIN' };
  const event = { nombre: 'Persona', apellido: 'Sintética', createdAt: '2026-11-14T12:00:00Z', accion: 'DOCUMENT_MOVE' };
  await page.route('**/api/workspaces/mine', route => route.fulfill({ json: [admin, second] }));
  await page.route('**/api/workspaces/sala-a/sources', route => route.fulfill({ json: [] }));
  await page.route('**/api/workspaces/sala-a/members', route => route.fulfill({
    json: [{ userId: user.id, role: 'ADMIN', active: true, user }],
  }));
  await page.route('**/api/workspaces/sala-a/activity', route => route.fulfill({
    json: [
      { ...event, id: 3, descripcion: 'Documento movido entre carpetas.' },
      { ...event, id: 2, descripcion: null },
      { ...event, id: 1, accion: 'VISIBILITY_CHANGED', descripcion: '   ' },
    ],
  }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/spaces/manage?workspaceId=sala-a');
  const panel = page.getByRole('heading', { name: 'Actividad del espacio' });
  await expect(panel).toBeVisible();
  const rows = page.locator('li').filter({ has: page.locator('time') });
  await expect(rows).toHaveCount(3);
  await expect(rows).toContainText(['Documento movido entre carpetas.', 'Mover documento', 'Cambiar el alcance de acceso']);
  const role = page.getByRole('combobox', { name: 'Permiso de sala@example.invalid' });
  await expect(role).toBeDisabled();
  await expect(role).toHaveValue('ADMIN');
  for (const width of [390, 320, 480]) {
    await page.setViewportSize({ width, height: 800 });
    await role.scrollIntoViewIfNeeded();
    await expect(role).toBeInViewport({ ratio: 0.99 });
    const fits = await role.evaluate(async el => {
      await document.fonts.ready;
      const style = getComputedStyle(el);
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = style.font;
      const text = ctx.measureText(el.selectedOptions[0].textContent).width;
      const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      // Reservamos espacio para la flecha del selector nativo.
      return text + padding + 20 <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth;
    });
    expect(fits).toBe(true);
  }
  await page.getByLabel('Dependencia', { exact: true }).selectOption(second.id);
  await expect(page.getByRole('link', { name: 'Sólo Juzgado.pdf' })).toBeVisible();
  await expect(panel).toHaveCount(0);
  await expect(rows).toHaveCount(0);
});
