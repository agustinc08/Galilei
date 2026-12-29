'use strict';

const { expect } = require('@playwright/test');
const { test } = require('../ux-qa/fixtures-playwright.cjs');

const users = Array.from({ length: 21 }, (_, i) => ({
  id: 8901 + i, rolId: i ? 2 : 1, rol: { id: i ? 2 : 1, nombre: i ? 'OPERADOR' : 'ADMIN' },
  nombre: i === 1 ? 'NombreConTildesÚnico'.repeat(5) : 'Celeste', apellido: 'Benítez',
  email: 'prueba.' + i + '@example.invalid', activo: true, workspaceMemberships: [],
  createdAt: '2026-09-09T10:00:00Z', updatedAt: '2026-09-09T10:00:00Z',
}));

async function openUsers(page) {
  await page.route('**/api/auth/me', (r) => r.fulfill({ json: users[0] }));
  await page.route('**/api/usuarios', (r) => r.fulfill({ json: { data: users } }));
  await page.route('**/api/roles', (r) => r.fulfill({ json: { data: users.slice(0, 2).map((u) => u.rol) } }));
  await page.route('**/api/workspaces/mine', (r) => r.fulfill({ json: [] }));
  await page.goto('/admin/usuarios');
  await expect(page.getByText('21 resultados')).toBeVisible();
}

test.describe('Administración de cuentas @product-polish @visual-final', () => {
  test('la ficha conserva el historial de la última cuenta aunque la anterior responda después', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    let release;
    const first = new Promise((done) => { release = done; });
    await page.route('**/api/usuarios/*/auditoria', async (route) => {
      const id = Number(new URL(route.request().url()).pathname.split('/').at(-2));
      if (id === 8901) await first;
      await route.fulfill({ json: { data: [{
        id, accion: 'CAMBIO', descripcion: 'Registro de cuenta ' + id, usuario: users[0], createdAt: users[0].createdAt,
      }] } });
    });
    await openUsers(page);
    const buttons = page.getByRole('button', { name: 'Ver detalle' });
    const close = page.getByRole('button', { name: 'Cerrar detalle' });
    const slow = page.waitForRequest('**/usuarios/8901/auditoria');
    try {
      await buttons.first().click();
      await slow;
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(buttons.first()).toBeFocused();
      await buttons.nth(1).click();
      await expect(page.getByText('Registro de cuenta 8902')).toBeVisible();
      const completed = page.waitForResponse('**/usuarios/8901/auditoria');
      release();
      await (await completed).finished();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Cuenta ID 8902');
      await expect(dialog).toContainText('Registro de cuenta 8902');
      await expect(dialog).not.toContainText('Registro de cuenta 8901');
      await expect(dialog.getByLabel('Cambiar rol')).toHaveValue('2');
      for (const width of [1366, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 768 });
        await expect(close).toBeInViewport({ ratio: 1 });
        expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
      }
      await page.keyboard.press('Escape');
      await expect(buttons.nth(1)).toBeFocused();
    } finally {
      release();
    }
  });

  test('las acciones quedan completas y una lista más corta retrocede a la página válida', async ({ page }) => {
    await openUsers(page);
    for (const width of [1920, 1366, 1280, 1121, 1024, 768, 390, 360]) {
      await page.setViewportSize({ width, height: 768 });
      const extra = await page.locator('table').evaluate((table) => {
        const root = table.parentElement;
        const { right } = root.getBoundingClientRect();
        return Math.max(root.scrollWidth - root.clientWidth, document.documentElement.scrollWidth - innerWidth,
          ...Array.from(table.querySelectorAll('button'), (el) => el.getBoundingClientRect().right - right));
      });
      expect(extra, 'Acciones de cuentas a ' + width).toBeLessThanOrEqual(1);
    }
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.getByText('ID 8921')).toBeVisible();
    await page.route('**/api/usuarios', (r) => r.fulfill({ json: { data: users.slice(0, 1) } }));
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await expect(page.getByText('1 resultado', { exact: true })).toBeVisible();
    await expect(page.getByText('ID 8901')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desactivar' })).toBeDisabled();
  });
});
