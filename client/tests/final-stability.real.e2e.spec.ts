import { expect, test, type Page } from '@playwright/test';
import { loadE2eCredentials } from './qa-credentials';

const { accounts } = loadE2eCredentials();
const cookieName = 'galilei_session';

async function login(page: Page, account: typeof accounts[string]) {
  await page.goto('/login');
  await page.getByLabel('Correo electrónico').fill(account.email);
  await page.getByLabel('Contraseña').fill(account.password);
  const responsePromise = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/auth/login' &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(201);
  expect(await response.json()).not.toHaveProperty('accessToken');
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
}

test('administrator creates a Sala through the real UI and proxy', async ({ page }) => {
  const ready = await page.request.get('/api/health/ready');
  expect(ready.status()).toBe(200);
  expect(await ready.json()).toMatchObject({
    checks: { api: 'ok', database: 'ok', storage: 'ok', search: 'ok' },
  });
  await login(page, accounts.admin);
  await page.goto('/spaces/manage');
  expect(await page.evaluate(async () => {
    const response = await fetch('/api/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Dependencia incompleta', type: 'SALA' }),
    });
    return response.status;
  })).toBe(400);
  await page.getByRole('button', { name: 'Crear espacio documental', exact: true }).click();
  await page.getByLabel('Código de dependencia').fill('HOSTED-CERT-SALA');
  await page.getByLabel('Nombre de dependencia').fill('Sala sintética de certificación');
  await page.getByLabel('Tipo de dependencia').selectOption('SALA');
  const creation = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/workspaces' &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Crear espacio', exact: true }).click();
  const created = await creation;
  expect(created.status()).toBe(201);
  const { id } = await created.json() as { id: string };
  await expect(page.getByText('Espacio creado. Ya figurás como administrador de esta dependencia.')).toBeVisible();
  expect(await page.evaluate(async (workspaceId) => {
    const response = await fetch(`/api/workspaces/${workspaceId}/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 123 }),
    });
    return response.status;
  }, id)).toBe(400);
});

test('reader opens Mis documentos with HttpOnly cookie and logout revokes both sessions', async ({ page, browser, baseURL }) => {
  await login(page, accounts.reader);
  const session = (await page.context().cookies()).find((cookie) => cookie.name === cookieName);
  expect(session).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
  expect(await page.evaluate(() => document.cookie)).not.toContain(cookieName);
  await page.goto('/personal');
  await expect(page.getByRole('heading', { name: 'Mis documentos', exact: true })).toBeVisible();
  expect((await page.request.get('/api/workspaces/admin/list')).status()).toBe(403);
  const secondContext = await browser.newContext({ baseURL });
  try {
    const secondPage = await secondContext.newPage();
    await login(secondPage, accounts.reader);
    expect((await secondPage.request.get('/api/auth/me')).status()).toBe(200);
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect.poll(async () => (await secondPage.request.get('/api/auth/me')).status()).toBe(401);
    expect((await page.context().cookies()).some((cookie) => cookie.name === cookieName)).toBe(false);
  } finally {
    await secondContext.close();
  }
});

test('the API expires a real cookie-backed session and the UI requests login', async ({ page }) => {
  await login(page, accounts.reader);
  expect((await page.request.get('/api/auth/me')).status()).toBe(200);
  await expect.poll(async () => (await page.request.get('/api/auth/me')).status(), {
    timeout: 30_000,
    intervals: [1_000],
  }).toBe(401);
  await page.goto('/personal');
  await expect(page).toHaveURL(/\/login(?:\?|$)/u);
});
