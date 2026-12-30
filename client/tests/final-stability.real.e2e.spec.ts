import { chromium, expect, test, type APIRequestContext, type APIResponse, type Page, type Response } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { getE2eArtifactPath, loadE2eCredentials } from './qa-credentials';

const { accounts } = loadE2eCredentials();
const cookieName = 'galilei_session';

async function apiSession(request: APIRequestContext, account: string) {
  const response = await request.post('/api/auth/login', { data: accounts[account] });
  expect(response.status()).toBe(201);
  const body = await response.json() as { accessToken: string; user: { id: number; rol: { id: number } } };
  return { id: body.user.id, roleId: body.user.rol.id, headers: { Authorization: `Bearer ${body.accessToken}` } };
}

async function recordContract(
  id: string, method: string, route: string, role: string, membership: string,
  response: Pick<APIResponse, 'status'>, expected: number[],
  context?: { permission?: 'ALLOW' | 'DENY'; resourceState?: string },
) {
  const observed = response.status();
  await test.info().attach('http-contract', {
    contentType: 'application/json',
    body: JSON.stringify({ id, method, route, role, membership, expected, observed, ...context }),
  });
  expect(expected, id).toContain(observed);
}

async function login(page: Page, account: typeof accounts[string], mobile = false) {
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
  if (mobile) await page.getByRole('button', { name: 'Abrir navegación' }).click();
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
  if (mobile) {
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Abrir navegación' })).toBeVisible();
  }
}

test('administrator creates a Sala, searches a real upload and moves it to Mis documentos', async ({ page }) => {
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

  const workspaceApi = `/api/workspaces/${id}`;
  await page.goto(`/spaces/manage?workspaceId=${encodeURIComponent(id)}`);
  const filename = 'certificacion-sala.txt';
  const term = 'sinteticogalileisala';
  const bytes = Buffer.from(`${term} responsabilidad civil de prueba.`);
  const upload = page.waitForResponse(
    (response) => new URL(response.url()).pathname === `${workspaceApi}/documents/upload` &&
      response.request().method() === 'POST',
  );
  await page.getByLabel('Seleccionar documentos PDF, TXT, RTF, DOC, DOCX u ODT')
    .setInputFiles({ name: filename, mimeType: 'text/plain', buffer: bytes });
  const uploaded = await upload;
  expect(uploaded.status()).toBe(201);
  const { results: [{ documentId }] } = await uploaded.json() as {
    results: Array<{ documentId: string }>;
  };
  const search = async (path: string) => {
    const response = await page.request.get(path, { params: { q: term } });
    expect(response.status()).toBe(200);
    return await response.json() as { total: number; results: Array<{ sourceId: string; snippet: string }> };
  };
  await expect.poll(async () => (await search(`${workspaceApi}/search`)).results, {
    timeout: 10_000,
  }).toEqual([
    expect.objectContaining({ sourceId: documentId, snippet: expect.stringContaining(term) }),
  ]);
  const file = await page.request.get(`${workspaceApi}/documents/${documentId}/file?download=true`);
  expect(file.status()).toBe(200);
  expect(await file.body()).toEqual(bytes);
  const document = page.locator('article').filter({ hasText: filename });
  await document.getByRole('button', { name: 'Hacer personal' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mover a Mis documentos' }).click();
  await expect.poll(async () => (await search(`${workspaceApi}/search`)).total).toBe(0);
  expect((await page.request.get(`${workspaceApi}/documents/${documentId}/file`)).status()).toBe(404);
  await page.goto('/personal');
  await expect(page.getByText(filename, { exact: true }).first()).toBeVisible();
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

test('the real API enforces global permissions for all six roles', async ({ request }) => {
  const roles = {
    admin: 'ADMIN',
    operator: 'OPERADOR',
    reader: 'LECTOR',
    reviewer: 'REVISOR',
    jurisprudencia: 'JURISPRUDENCIA',
    digesto: 'DIGESTO',
  };
  const sessions = new Map<string, {
    headers: { Authorization: string };
    userId: number;
    roleId: number;
  }>();
  await recordContract('ACL-no-session-workspaces', 'GET', '/api/workspaces/mine', 'ANONIMO', 'sin sesión',
    await request.get('/api/workspaces/mine'), [401]);
  for (const [key, role] of Object.entries(roles)) {
    const loginResponse = await request.post('/api/auth/login', { data: accounts[key] });
    expect(loginResponse.status()).toBe(201);
    const credentials = await loginResponse.json() as { accessToken: string };
    const headers = { Authorization: `Bearer ${credentials.accessToken}` };
    const me = await request.get('/api/auth/me', { headers });
    expect(me.status()).toBe(200);
    const principal = await me.json() as { id: number; rol: { id: number; nombre: string } };
    expect(principal.rol.nombre).toBe(role);
    sessions.set(key, { headers, userId: principal.id, roleId: principal.rol.id });
    const editorial = ['ADMIN', 'OPERADOR'].includes(role);
    const researchRoutes = [
      ['workspaces', '/api/workspaces/mine', true],
      ['global-users', '/api/usuarios', role === 'ADMIN'],
      ['personal', '/api/personal/folders', true],
      ['collections', '/api/research/collections', true],
      ['saved', '/api/busquedas-guardadas', ['ADMIN', 'OPERADOR', 'JURISPRUDENCIA'].includes(role)],
      ['institutes', '/api/institutos-juridicos', editorial],
      ['statistics', '/api/estadisticas/resumen-general', editorial],
      ['digesto-collections', '/api/corpus/curation/digesto/collections', true],
    ] as const;
    for (const [caseId, route, allowed] of researchRoutes) {
      await recordContract(`ACL-${caseId}-${role}`, 'GET', route, role, 'sin membresía aplicada',
        await request.get(route, { headers }), [allowed ? 200 : 403]);
    }
    const searchRoute = '/api/busqueda/avanzada';
    await recordContract(`ACL-advanced-search-${role}`, 'GET', searchRoute, role, 'sin membresía aplicada',
      await request.get(searchRoute, { headers, params: { q: 'galilei', page: 1, pageSize: 10 } }),
      [role === 'JURISPRUDENCIA' ? 200 : 403]);
  }
  const administrator = sessions.get('admin')!;
  const operator = sessions.get('operator')!;
  const reviewer = sessions.get('reviewer')!;
  const userPath = `/api/usuarios/${operator.userId}`;
  const changeRole = async (rolId: number) => request.patch(userPath, {
    headers: administrator.headers, data: { rolId },
  });
  expect((await changeRole(reviewer.roleId)).status()).toBe(200);
  try {
    await recordContract('ACL-role-change-session', 'GET', '/api/auth/me', 'OPERADOR', 'sesión anterior al cambio',
      await request.get('/api/auth/me', { headers: operator.headers }), [401]);
    const renewed = await request.post('/api/auth/login', { data: accounts.operator });
    expect(renewed.status()).toBe(201);
    expect(await renewed.json()).toMatchObject({ user: { rol: { nombre: 'REVISOR' } } });
  } finally {
    expect((await changeRole(operator.roleId)).status()).toBe(200);
  }
});

test('private research lists stay scoped to their owners and an owner can export a collection', async ({ request }) => {
  const [owner, other] = await Promise.all([apiSession(request, 'operator'), apiSession(request, 'jurisprudencia')]);
  const cases = [
    { id: 'collection', route: '/api/research/collections', data: { nombre: 'Colección sintética ACL' } },
    { id: 'saved', route: '/api/busquedas-guardadas', data: {
      nombre: 'Búsqueda sintética ACL', queryJson: { q: 'contrato sintético' }, alertasActivas: false,
    } },
  ];
  for (const item of cases) {
    const created = await request.post(item.route, { headers: owner.headers, data: item.data });
    await recordContract(`ACL-${item.id}-create`, 'POST', item.route, 'OPERADOR', 'owner', created, [201]);
    const { data: { id } } = await created.json() as { data: { id: number } };
    try {
      const ownerList = await request.get(item.route, { headers: owner.headers });
      const otherList = await request.get(item.route, { headers: other.headers });
      await recordContract(`ACL-${item.id}-owner-list`, 'GET', item.route, 'OPERADOR', 'owner', ownerList, [200]);
      await recordContract(`ACL-${item.id}-own-list`, 'GET', item.route, 'JURISPRUDENCIA', 'separate owner', otherList, [200]);
      expect(await ownerList.json()).toMatchObject({ data: expect.arrayContaining([expect.objectContaining({ id })]) });
      expect(await otherList.json()).not.toMatchObject({ data: expect.arrayContaining([expect.objectContaining({ id })]) });

      const rename = await request.patch(`${item.route}/${id}`, { headers: owner.headers, data: { nombre: `${item.data.nombre} editada` } });
      await recordContract(`ACL-${item.id}-edit`, 'PATCH', `${item.route}/{id}`, 'OPERADOR', 'owner', rename, [200]);
      if (item.id === 'collection') {
        const exported = await request.post(`${item.route}/${id}/export`, { headers: owner.headers });
        await recordContract('ACL-collection-export', 'POST', `${item.route}/{id}/export`, 'OPERADOR', 'owner', exported, [201]);
        expect(exported.headers()['content-type']).toContain('application/zip');
        expect((await exported.body()).length).toBeGreaterThan(0);
      }
    } finally {
      const removed = await request.delete(`${item.route}/${id}`, { headers: owner.headers });
      await recordContract(`ACL-${item.id}-remove`, 'DELETE', `${item.route}/{id}`, 'OPERADOR', 'owner', removed, [200]);
    }
  }
});

test('an owner can move a personal document into a Sala once and a viewer receives the shared file', async ({ request }) => {
  const [admin, owner, viewer] = await Promise.all([
    apiSession(request, 'admin'), apiSession(request, 'operator'), apiSession(request, 'reader'),
  ]);
  const room = await request.post('/api/workspaces', { headers: admin.headers, data: {
    code: 'HOSTED-ACL-SHARE', name: 'Sala sintética de compartición', type: 'SALA',
  } });
  expect(room.status()).toBe(201);
  const { id: workspaceId } = await room.json() as { id: string };
  const workspace = `/api/workspaces/${workspaceId}`;
  const memberships = await Promise.all([
    request.post(`${workspace}/members`, { headers: admin.headers, data: { userId: owner.id, role: 'EDITOR' } }),
    request.post(`${workspace}/members`, { headers: admin.headers, data: { userId: viewer.id, role: 'VIEWER' } }),
  ]);
  expect(memberships.map((response) => response.status())).toEqual([201, 201]);
  const content = 'registrocompartidodesalaparaacl';
  const upload = await request.post('/api/personal/documents/upload', { headers: owner.headers, multipart: {
    files: { name: 'comparticion-sintetica.txt', mimeType: 'text/plain', buffer: Buffer.from(content) },
  } });
  expect(upload.status()).toBe(201);
  const { results: [{ documentId }] } = await upload.json() as { results: Array<{ documentId: string }> };
  expect(documentId).toBeTruthy();
  const personal = `/api/personal/documents/${documentId}`;
  const personalFile = await request.get(`${personal}/file`, { headers: owner.headers });
  await recordContract('ACL-personal-download', 'GET', '/api/personal/documents/{id}/file', 'OPERADOR', 'owner', personalFile, [200]);
  expect(await personalFile.text()).toBe(content);
  const shared = await Promise.all(Array.from({ length: 2 }, () =>
    request.patch(`${personal}/share`, {
      headers: owner.headers, data: { workspaceId, confirmAccessChange: true },
    }),
  ));
  const successful = shared.filter((response) => response.status() === 200);
  expect(successful).toHaveLength(1);
  await recordContract('ACL-personal-share', 'PATCH', '/api/personal/documents/{id}/share', 'OPERADOR', 'owner and editor', successful[0], [200]);
  await recordContract('HTTP-personal-share-repeat', 'PATCH', '/api/personal/documents/{id}/share', 'OPERADOR', 'owner and editor',
    shared.find((response) => response !== successful[0])!, [404, 409]);
  const sharedFile = await request.get(`${workspace}/documents/${documentId}/file`, { headers: viewer.headers });
  await recordContract('ACL-shared-download', 'GET', '/api/workspaces/{workspaceId}/documents/{id}/file', 'LECTOR', 'viewer', sharedFile, [200]);
  expect(await sharedFile.text()).toBe(content);
  const roomB = await request.post('/api/workspaces', { headers: admin.headers, data: {
    code: 'HOSTED-ACL-SECOND', name: 'Sala sintética de contraste', type: 'SALA',
  } });
  expect(roomB.status()).toBe(201);
  const second = '/api/workspaces/' + (await roomB.json() as { id: string }).id;
  expect(second).not.toEqual(workspace);
  const member = await request.post(`${second}/members`, {
    headers: admin.headers, data: { userId: viewer.id, role: 'VIEWER' },
  });
  expect(member.status()).toBe(201);
  const otherText = 'segundasalatestigoprivado';
  const otherUpload = await request.post(`${second}/documents/upload`, {
    headers: admin.headers,
    multipart: { files: { name: 'segunda-sala.txt', mimeType: 'text/plain', buffer: Buffer.from(otherText) } },
  });
  expect(otherUpload.status()).toBe(201);
  const { results: [{ documentId: otherId }] } = await otherUpload.json() as { results: { documentId: string }[] };
  expect(otherId).toBeTruthy();
  expect(otherId).not.toEqual(documentId);
  await expect.poll(async () => {
    const response = await request.get(`${workspace}/search`, { headers: viewer.headers, params: { q: content } });
    expect(response.status()).toBe(200);
    return (await response.json() as { total: number }).total;
  }, { timeout: 8000 }).toBe(1);
  const count = async (base: string, q: string) => {
    const response = await request.get(`${base}/search`, { headers: viewer.headers, params: { q } });
    expect(response.status()).toBe(200);
    return (await response.json() as { total: number }).total;
  };
  await expect.poll(() => count(second, otherText), { timeout: 8000 }).toBe(1);
  expect(await Promise.all([count(workspace, otherText), count(second, content)])).toEqual([0, 0]);
  for (const [base, foreign] of [[workspace, otherId], [second, documentId]]) {
    const response = await request.get(`${base}/documents/${foreign}`, { headers: viewer.headers });
    expect(response.status()).toBe(404);
  }
  const revoke = await request.post(`${workspace}/members`, {
    headers: admin.headers, data: { userId: viewer.id, role: 'VIEWER', active: false },
  });
  expect(revoke.status()).toBe(201);
  const stale = await request.get(`${workspace}/documents/${documentId}/file`, { headers: viewer.headers });
  expect(stale.status()).toBe(404);
  expect(await count(second, otherText)).toBe(1);
  const retained = await request.get(`${second}/documents/${otherId}/file`, { headers: viewer.headers });
  expect(retained.status()).toBe(200);
  expect(await retained.text()).toBe(otherText);
  console.log('TWO_SALAS=PASS crossed=404 revoked=404 retained=200');
});

test('upload, byte ranges and the bounded download quota preserve the document contract', async ({ request }) => {
  const { headers } = await apiSession(request, 'digesto');
  const uploadRoute = '/api/personal/documents/upload';
  const upload = (buffer: Buffer) => request.post(uploadRoute, { headers, multipart: {
    files: { name: 'limites-sinteticos.txt', mimeType: 'text/plain', buffer },
  } });
  const tooLarge = await upload(Buffer.alloc(1024 * 1024 + 1, 'a'));
  await recordContract('HTTP-upload-size', 'POST', uploadRoute, 'DIGESTO', 'owner', tooLarge, [413]);
  const content = 'Documento sintético para comprobar rangos';
  const bytes = Buffer.from(content);
  const created = await upload(bytes);
  await recordContract('HTTP-upload-recovery', 'POST', uploadRoute, 'DIGESTO', 'owner', created, [201]);
  const { results: [{ documentId }] } = await created.json() as { results: Array<{ documentId: string }> };
  const file = `/api/personal/documents/${documentId}/file`;
  const route = '/api/personal/documents/{id}/file';
  const rangeError = await request.get(file, { headers: { ...headers, Range: 'bytes=999-1000' } });
  await recordContract('HTTP-download-range-invalid', 'GET', route, 'DIGESTO', 'owner', rangeError, [416]);
  expect(rangeError.headers()['content-range']).toBe(`bytes */${bytes.length}`);
  const range = await request.get(file, { headers: { ...headers, Range: 'bytes=0-3' } });
  await recordContract('HTTP-download-range', 'GET', route, 'DIGESTO', 'owner', range, [206]);
  expect(await range.body()).toEqual(bytes.subarray(0, 4));
  for (let i = 0; i < 6; i += 1) {
    const download = await request.get(file, { headers });
    expect(download.status()).toBe(200);
    expect(await download.text()).toBe(content);
  }
  const limited = await request.get(file, { headers });
  await recordContract('HTTP-download-quota', 'GET', route, 'DIGESTO', 'owner', limited, [429]);
  expect(Number(limited.headers()['retry-after'])).toBeGreaterThan(0);
});

test('mobile user administration resets the password and deactivates a synthetic account', async ({ page, request }) => {
  const [admin, reader] = await Promise.all([apiSession(request, 'admin'), apiSession(request, 'reader')]);
  const account = { email: 'galilei-visual-users@example.invalid', password: randomUUID() };
  const invalid = await request.post('/api/usuarios', { headers: admin.headers, data: { email: null, inesperado: true } });
  await recordContract('HTTP-user-required-fields', 'POST', '/api/usuarios', 'ADMIN', 'global', invalid, [400]);
  const created = await request.post('/api/usuarios', { headers: admin.headers, data: {
    ...account, nombre: 'Cuenta visual QA', rolId: reader.roleId,
  } });
  expect(created.status()).toBe(201);
  const { data: { id } } = await created.json() as { data: { id: number } };

  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, accounts.admin, true);
  await page.goto('/admin/usuarios');
  await expect(page.getByRole('heading', { name: 'Administración de usuarios' })).toBeVisible();
  await page.getByLabel('Buscar usuarios').fill(account.email);
  const row = page.getByRole('row').filter({ hasText: account.email });
  const details = row.getByRole('button', { name: 'Ver detalle' });
  await details.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Cuenta visual QA' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Cerrar detalle' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(details).toBeFocused();
  await details.click();

  const subject = await request.post('/api/auth/login', { data: account });
  expect(subject.status()).toBe(201);
  const { accessToken } = await subject.json() as { accessToken: string };
  const session = { Authorization: `Bearer ${accessToken}` };
  const replacement = randomUUID();
  const password = dialog.getByLabel('Nueva contraseña (enmascarada)');
  await password.fill(replacement);
  const reset = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === `/api/usuarios/${id}/reset-password`,
  );
  await dialog.getByRole('button', { name: 'Restablecer', exact: true }).click();
  expect((await reset).status()).toBe(201);
  await expect(password).toHaveValue('');
  expect((await request.get('/api/auth/me', { headers: session })).status()).toBe(401);
  await expect(dialog.getByText('USER_PASSWORD_RESET', { exact: true })).toBeVisible();

  page.once('dialog', (confirmation) => confirmation.accept());
  const deactivation = page.waitForResponse((response) =>
    response.request().method() === 'DELETE' && new URL(response.url()).pathname === `/api/usuarios/${id}`,
  );
  await dialog.getByRole('button', { name: 'Desactivar cuenta' }).click();
  expect((await deactivation).status()).toBe(200);
  await expect(dialog.getByRole('button', { name: 'Activar cuenta' })).toBeVisible();
  const failedLogin = await request.post('/api/auth/login', { data: { email: account.email, password: replacement } });
  await recordContract('HTTP-inactive-account-login', 'POST', '/api/auth/login', 'LECTOR', 'account inactive', failedLogin, [401]);
});

test('a Juzgado viewer loses inherited access to the same document URL after revocation', async ({ page, request }) => {
  const authenticate = async (account: typeof accounts[string]) => {
    const response = await request.post('/api/auth/login', { data: account });
    expect(response.status()).toBe(201);
    const body = await response.json() as {
      accessToken: string;
      user: { id: number };
    };
    return { id: body.user.id, headers: { Authorization: `Bearer ${body.accessToken}` } };
  };
  const [admin, reader, reviewer] = await Promise.all([
    authenticate(accounts.admin), authenticate(accounts.reader), authenticate(accounts.reviewer),
  ]);
  const create = async (path: string, data: Record<string, unknown>) => {
    const response = await request.post(path, { headers: admin.headers, data });
    expect(response.status()).toBe(201);
    return await response.json() as { id: string };
  };
  const workspace = await create('/api/workspaces', {
    code: 'HOSTED-CERT-JUZGADO', name: 'Juzgado sintético ACL', type: 'JUZGADO',
  });
  const base = `/api/workspaces/${workspace.id}`;
  await Promise.all([reader, reviewer].map((member) =>
    create(`${base}/members`, { userId: member.id, role: 'VIEWER' }),
  ));
  const parent = await create(`${base}/folders`, {
    name: 'Carpeta de consulta autorizada',
    visibilityScope: 'RESTRICTED',
    userIds: [reader.id],
  });
  const child = await create(`${base}/folders`, { name: 'Consulta heredada', parentId: parent.id });
  const term = 'lecturajuzgadosintetica';
  const uploaded = await request.post(`${base}/documents/upload`, {
    headers: admin.headers,
    params: { folderId: child.id },
    multipart: {
      files: { name: 'caso-sintetico-acl.txt', mimeType: 'text/plain', buffer: Buffer.from(term) },
    },
  });
  expect(uploaded.status()).toBe(201);
  const { results: [{ documentId }] } = await uploaded.json() as { results: Array<{ documentId: string }> };
  const metadata = `${base}/documents/${documentId}`;
  const viewer = `/spaces/${workspace.id}/documents/${documentId}`;
  const metadataRoute = '/api/workspaces/{workspaceId}/documents/{id}';
  await recordContract('ACL-juzgado-viewer-no-grant', 'GET', metadataRoute, 'REVISOR', 'VIEWER sin permiso de carpeta',
    await request.get(metadata, { headers: reviewer.headers }), [404]);
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, accounts.reader, true);
  await page.goto(viewer);
  await expect(page.getByLabel('Texto extraído del documento')).toContainText(term);
  await recordContract('ACL-juzgado-inherited-range', 'GET', `${metadataRoute}/file`, 'LECTOR', 'VIEWER con permiso heredado',
    await page.request.get(`${metadata}/file`, { headers: { Range: 'bytes=0-5' } }), [206]);
  await expect.poll(async () => {
    const response = await page.request.get(`${base}/search`, { params: { q: term } });
    expect(response.status()).toBe(200);
    return (await response.json() as { total: number }).total;
  }, { timeout: 8000 }).toBe(1);
  const revocation = await request.patch(`${base}/folders/${parent.id}/access`, {
    headers: admin.headers, data: { userIds: [] },
  });
  await recordContract('ACL-juzgado-admin-revocation', 'PATCH', '/api/workspaces/{workspaceId}/folders/{folderId}/access',
    'ADMIN', 'administrador de dependencia', revocation, [200]);
  const search = await page.request.get(`${base}/search`, { params: { q: term } });
  await recordContract('ACL-juzgado-revoked-search', 'GET', '/api/workspaces/{workspaceId}/search',
    'LECTOR', 'VIEWER con permiso revocado', search, [200], { permission: 'DENY', resourceState: 'indexado' });
  expect(await search.json()).toMatchObject({ total: 0, results: [] });
  for (const operation of ['', '/file', '/matches']) {
    await recordContract(`ACL-juzgado-revoked-${operation || 'metadata'}`, 'GET', metadataRoute + operation,
      'LECTOR', 'VIEWER con permiso revocado', await page.request.get(metadata + operation,
        operation === '/matches' ? { params: { q: term } } : undefined), [404]);
  }
  const recheck = page.waitForResponse((response) =>
    new URL(response.url()).pathname === metadata && response.request().method() === 'GET',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  expect((await recheck).status()).toBe(404);
  await expect(page.getByRole('alert').filter({ hasText: 'no tenés acceso' })).toBeVisible();
  await expect(page.getByLabel('Texto extraído del documento')).toHaveCount(0);
  await expect(page.getByText(term, { exact: false })).toHaveCount(0);
  const denied = page.waitForResponse((response) =>
    new URL(response.url()).pathname === metadata && response.request().method() === 'GET',
  );
  await page.reload();
  expect((await denied).status()).toBe(404);
  await expect(page.getByLabel('Texto extraído del documento')).toHaveCount(0);
});

test('operator proposes a legal institute, filters the catalog and sees it after reload', async ({ page, request }) => {
  const route = '/api/institutos-juridicos';
  const name = 'Voz sintética de certificación ' + randomUUID();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, accounts.operator, true);
  const listing = page.waitForResponse((response) =>
    new URL(response.url()).pathname === route && response.request().method() === 'GET');
  await page.goto('/institutos-juridicos');
  await expect(page.getByRole('heading', { name: 'Catálogo de voces jurídicas' })).toBeVisible();
  expect((await listing).status()).toBe(200);
  const submit = page.getByRole('button', { name: 'Guardar propuesta' });
  await expect(submit).toBeDisabled();
  await page.getByLabel('Voz jurídica').fill(name);
  const creation = page.waitForResponse((response) =>
    new URL(response.url()).pathname === route && response.request().method() === 'POST');
  await submit.press('Enter');
  const created = await creation;
  await recordContract('ACL-institute-operator-create', 'POST', route, 'OPERADOR', 'rol editorial', created, [201]);
  const { data: { id } } = await created.json() as { data: { id: number } };
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.reload();
  await page.getByLabel('Buscar voz, materia, procedencia o equivalencia').fill(name);
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  const detail = await page.request.get(`${route}/${id}`);
  await recordContract('ACL-institute-operator-detail', 'GET', `${route}/{id}`, 'OPERADOR', 'rol editorial', detail, [200]);
  expect(await detail.json()).toMatchObject({ data: { id, nombre: name, activo: false } });
  const operator = await apiSession(request, 'operator');
  const invalid = await request.post(route, {
    headers: operator.headers, data: { nombre: null, campoInesperado: true },
  });
  await recordContract('HTTP-institute-required-fields', 'POST', route, 'OPERADOR', 'rol editorial', invalid, [400]);
});

test('editorial users retain their archived ruling while public catalog reads require no session', async ({ request }) => {
  for (const name of ['salas', 'tipos-fallo', 'tribunales-origen']) {
    const route = `/api/catalogos/${name}`;
    const catalog = await request.get(route);
    await recordContract(`HTTP-public-catalog-${name}`, 'GET', route, 'ANONIMO', 'catálogo público', catalog, [200]);
    expect(await catalog.json()).toMatchObject({ data: expect.any(Array) });
  }
  const shareEvent = '/api/estadisticas/eventos/share-link';
  const shared = await request.post(shareEvent, { data: {} });
  await recordContract('HTTP-public-share-event', 'POST', shareEvent, 'ANONIMO', 'evento público', shared, [201]);
  expect(await shared.json()).toMatchObject({ data: { tracked: true } });
  const [editor, reader] = await Promise.all([apiSession(request, 'jurisprudencia'), apiSession(request, 'reader')]);
  const route = '/api/sentencias';
  const detail = `${route}/{id}`;
  const number = 'TEST-ARCH-' + randomUUID();
  const created = await request.post(route, { headers: editor.headers, data: {
    numeroSentencia: number, caratula: 'Sentencia sintética para certificación de archivo',
  } });
  await recordContract('ACL-editorial-draft-create', 'POST', route, 'JURISPRUDENCIA', 'editorial', created, [201]);
  const { data: { id } } = await created.json() as { data: { id: number } };
  const path = `${route}/${id}`;
  const archive = await request.patch(`${path}/archivar`, { headers: editor.headers });
  await recordContract('ACL-editorial-archive', 'PATCH', `${detail}/archivar`, 'JURISPRUDENCIA', 'editorial', archive, [200],
    { resourceState: 'borrador' });
  const archived = await request.get(path, { headers: editor.headers });
  await recordContract('ACL-editorial-archived-detail', 'GET', detail, 'JURISPRUDENCIA', 'editorial', archived, [200],
    { resourceState: 'archivada' });
  expect(await archived.json()).toMatchObject({ data: { id, activo: false, publicado: false, estadoCarga: 'ARCHIVADA' } });
  await recordContract('ACL-reader-archived-detail', 'GET', detail, 'LECTOR', 'sin rol editorial',
    await request.get(path, { headers: reader.headers }), [403], { resourceState: 'archivada' });
  const listing = await request.get(route, { headers: editor.headers, params: {
    activo: false, numeroSentencia: number, page: 1, pageSize: 10,
  } });
  await recordContract('ACL-editorial-archived-list', 'GET', route, 'JURISPRUDENCIA', 'editorial, archivada', listing, [200]);
  expect(await listing.json()).toMatchObject({
    data: [expect.objectContaining({ id, estadoCarga: 'ARCHIVADA' })], meta: { total: 1, page: 1 },
  });
  await recordContract('HTTP-rulings-page-limit', 'GET', route, 'JURISPRUDENCIA', 'editorial',
    await request.get(route, { headers: editor.headers, params: { page: 0 } }), [400]);

  const operator = await apiSession(request, 'operator');
  const annual = '/api/estadisticas/anual';
  const exportAnnual = `${annual}/exportar`;
  const report = await request.get(annual, { headers: operator.headers, params: { anio: '2026' } });
  await recordContract('ACL-operator-annual-report', 'GET', annual, 'OPERADOR', 'rol editorial', report, [200]);
  expect(await report.json()).toMatchObject({ data: { anio: 2026 } });
  await recordContract('HTTP-annual-report-invalid-year', 'GET', annual, 'OPERADOR', 'rol editorial',
    await request.get(annual, { headers: operator.headers, params: { anio: 'dos mil' } }), [400]);
  const pdf = await request.get(exportAnnual, { headers: operator.headers, params: { anio: '2026', formato: 'pdf' } });
  await recordContract('ACL-operator-annual-pdf', 'GET', exportAnnual, 'OPERADOR', 'rol editorial', pdf, [200]);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-');
  await recordContract('HTTP-annual-unsupported-format', 'GET', exportAnnual, 'OPERADOR', 'rol editorial',
    await request.get(exportAnnual, { headers: operator.headers, params: { formato: 'csv' } }), [400]);
  await recordContract('ACL-reader-annual-export', 'GET', exportAnnual, 'LECTOR', 'sin rol editorial',
    await request.get(exportAnnual, { headers: reader.headers }), [403]);
});

test('Digesto creates a catalog collection from its mobile form and validates the API input', async ({ page, request }) => {
  const base = '/api/corpus/curation/digesto';
  const route = `${base}/collections`;
  const name = 'Colección sintética ' + randomUUID();
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, accounts.digesto, true);
  await page.goto('/digesto');
  await expect(page.getByRole('heading', { name: 'Digesto', exact: true })).toBeVisible();
  await page.getByLabel('Nombre', { exact: true }).fill(name);
  const submitted = page.waitForResponse((response) =>
    new URL(response.url()).pathname === route && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Crear colección' }).press('Enter');
  const created = await submitted;
  await recordContract('ACL-digesto-create-collection', 'POST', route, 'DIGESTO', 'editor de catálogos', created, [201]);
  const { id } = await created.json() as { id: string };
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  const detail = await page.request.get(`${route}/${id}`);
  await recordContract('ACL-digesto-collection-detail', 'GET', `${route}/{id}`, 'DIGESTO', 'editor de catálogos', detail, [200]);
  expect(await detail.json()).toMatchObject({ id, name, total: 0, documents: [] });
  const digesto = await apiSession(request, 'digesto');
  await recordContract('HTTP-digesto-collection-duplicate', 'POST', route, 'DIGESTO', 'editor de catálogos',
    await request.post(route, { headers: digesto.headers, data: { name: name.toLocaleUpperCase('es-AR') } }), [409]);
  for (const resource of ['collections', 'topics', 'tags']) {
    const operation = `${base}/${resource}`;
    await recordContract(`HTTP-digesto-invalid-${resource}`, 'POST', operation, 'DIGESTO', 'editor de catálogos',
      await request.post(operation, { headers: digesto.headers, data: { name: null } }), [400]);
  }
  for (const resource of ['topics', 'tags']) {
    const operation = `${base}/${resource}`;
    const label = `${resource} ${name}`;
    const item = await request.post(operation, { headers: digesto.headers, data: { name: label } });
    await recordContract(`ACL-digesto-create-${resource}`, 'POST', operation, 'DIGESTO', 'editor de catálogos', item, [201]);
    const listed = await page.request.get(operation);
    await recordContract(`ACL-digesto-list-${resource}`, 'GET', operation, 'DIGESTO', 'editor de catálogos', listed, [200]);
    expect(await listed.json()).toEqual(expect.arrayContaining([expect.objectContaining({ name: label })]));
  }
  const reader = await apiSession(request, 'reader');
  await recordContract('ACL-reader-digesto-create', 'POST', route, 'LECTOR', 'sin permiso de edición',
    await request.post(route, { headers: reader.headers, data: { name } }), [403]);
});

async function captureScreen(page: Page, key: string) {
  mkdirSync(getE2eArtifactPath('screens'), { recursive: true });
  const name = key + '-' + page.viewportSize()?.width;
  await page.screenshot({ path: getE2eArtifactPath('screens', name + '.png'), animations: 'disabled' });
  const unnamedButtons = await page.getByRole('button', { name: '', exact: true }).count();
  const unnamedForms = await Promise.all((['textbox', 'combobox', 'searchbox', 'checkbox', 'radio', 'spinbutton'] as const)
    .map(async role => [role, await page.getByRole(role, {name:'',exact:true}).count()] as const));
  const visual = await page.evaluate(() => {
    const sample = (el: Element) => el.tagName.toLowerCase() + '.' + Array.from(el.classList).slice(0,2).join('.');
    const levels = (css: string) => {
      const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/u.exec(css);
      if (!rgb) return null;
      const [r,g,b] = rgb.slice(1).map(channel => {
        const x = Number(channel)/255;
        return x <= 0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4;
      });
      return 0.2126*r + 0.7152*g + 0.0722*b;
    };
    const low = new Set<string>();
    const nested = new Set<string>();
    let measured = 0, excluded = 0, minimum = 22;
    for (const el of document.querySelectorAll<HTMLElement>('a[href],button,label,summary,h1,h2,h3,p,th,td,span')) {
      if (!el.getClientRects().length || el.closest('[hidden],[aria-hidden=true],:disabled,[aria-disabled=true]')) continue;
      if (el.matches('a[href] button,button a[href]')) nested.add(sample(el.parentElement!) + ' > ' + sample(el));
      if (!Array.from(el.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) continue;
      const style = getComputedStyle(el);
      if (style.visibility !== 'visible') continue;
      const fg = levels(style.color);
      let bg: number|null = null, eligible = true;
      for (let parent: HTMLElement|null = el; parent; parent=parent.parentElement) {
        const c = getComputedStyle(parent);
        if (c.opacity !== '1' || c.filter !== 'none') { eligible=false; break; }
        if (bg !== null) continue;
        if (c.backgroundImage !== 'none') { eligible=false; break; }
        if (c.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
        bg = levels(c.backgroundColor);
        if (bg === null) { eligible=false; break; }
      }
      if (!eligible || fg === null || bg === null) { excluded++; continue; }
      const ratio = (Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
      const large = parseFloat(style.fontSize)>=24 || (parseFloat(style.fontSize)>=18.67 && Number(style.fontWeight)>=700);
      measured++;
      minimum=Math.min(minimum,ratio);
      if (ratio < (large ? 3 : 4.5)) low.add(sample(el) + ' ' + style.color + ' ' + ratio.toFixed(2));
    }
    return { measured, excluded, minimum:measured ? Number(minimum.toFixed(2)) : null, low:[...low], nested:[...nested] };
  });
  const measurements = await page.evaluate((unnamedButtons) => ({
    client: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
    chars: document.body.innerText.trim().length,
    destination: location.pathname
      .replace(/(\/(?:sentencia|fallos|guardada|documents|colecciones|digesto|corpus))\/[^/]+/gu, '$1/:id')
      .replace(/(\/sentencias)\/\d+/gu, '$1/:id')
      .replace(/(\/spaces)\/[^/]+\/documents/gu, '$1/:id/documents'),
    unnamedButtons,
    clippedControls: [...document.querySelectorAll('button,a,label')].filter((element) =>
      element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 2 &&
      ['hidden', 'clip'].includes(getComputedStyle(element).overflowX)).length,
  }), unnamedButtons);
  writeFileSync(getE2eArtifactPath('screens', name + '.json'), JSON.stringify({...measurements,visual,unnamedForms:Object.fromEntries(unnamedForms)}));
  expect.soft(visual.low, key + ' text contrast').toEqual([]);
  expect.soft(visual.nested, key + ' nested links/buttons').toEqual([]);
  for (const [role, count] of unnamedForms) {
    expect.soft(count, key + ' unnamed ' + role).toBe(0);
  }
  expect.soft(measurements.unnamedButtons, key).toBe(0);
  expect.soft(measurements.clippedControls, key).toBe(0);
  expect.soft(measurements.chars, key).toBeGreaterThan(0);
  expect.soft(measurements.scroll, key).toBeLessThanOrEqual(measurements.client + 1);
}

test('judicial day creates folders, recovers an interrupted upload and reopens the exact original', async ({ baseURL, request }) => {
  const admin = await apiSession(request, 'admin');
  const created = await request.post('/api/workspaces', {
    headers: admin.headers, data: { code: 'UI-SALA-TEST', name: 'Sala TEST de jornada', type: 'SALA' },
  });
  await recordContract('ACL-day-create', 'POST', '/api/workspaces', 'ADMIN', 'administración', created, [201]);
  const { id } = await created.json() as { id: string };
  const target = '/spaces/manage?workspaceId=' + encodeURIComponent(id);
  const endpoint = '/api/workspaces/' + id;
  const failures: string[] = [];
  expect(baseURL).toBe('http://127.0.0.1:4619');
  const options = { baseURL, timezoneId: 'America/Argentina/Buenos_Aires', locale: 'es-AR' };
  // Keep the Playwright worker browser untouched. Both processes belong to this case.
  let browser = await chromium.launch();
  try {
    let page = await browser.newPage(options);
    page.on('pageerror', (error) => failures.push(error.name));
    await login(page, accounts.admin);
    await page.goto(target);
    const create = async (name: string, nested = false, duplicate = false) => {
      await page.getByLabel('Nombre de carpeta', { exact: true }).fill(name);
      const pending = page.waitForResponse((res) =>
        new URL(res.url()).pathname === endpoint + '/folders' && res.request().method() === 'POST');
      await page.getByRole('button', { name: nested ? 'Crear subcarpeta' : 'Crear carpeta', exact: true }).click();
      const response = await pending;
      await recordContract('ACL-day-folder-' + (duplicate ? 'duplicate' : nested ? 'child' : 'root'), 'POST',
        '/api/workspaces/{workspaceId}/folders', 'ADMIN', 'ADMIN', response, [duplicate ? 400 : 201]);
      if (duplicate) {
        await expect(page.getByRole('alert').filter({ hasText: 'Ya existe una carpeta' })).toBeVisible();
        return '';
      }
      await expect(page.getByText('Carpeta creada.', { exact: true })).toBeVisible();
      return (await response.json() as { id: string }).id;
    };
    const open = async (name: string) => {
      await page.getByTestId('workspace-folder-open').filter({ hasText: name }).click();
      const current = page.getByRole('navigation', { name: 'Ruta de carpetas' }).locator('[aria-current="page"]');
      await expect(current).toHaveText(name);
      await expect(page.getByRole('button', { name: 'Crear subcarpeta', exact: true })).toBeVisible();
    };
    await create('Expedientes');
    await create('Expedientes', false, true);
    await open('Expedientes');
    const folderId = await create('2026', true);
    await open('2026');
    const picker = page.getByLabel('Seleccionar documentos PDF, TXT, RTF, DOC, DOCX u ODT');
    const file = { name: 'Resolución Peña 2026.txt', mimeType: 'text/plain', buffer: Buffer.from('Prueba de la Sala. Responsabilidad civil por daños. Sinteticofrasejudicial.') };
    await page.route('**/api/workspaces/' + id + '/documents/upload*', (route) => route.abort('internetdisconnected'), { times: 1 });
    const disconnected = page.waitForEvent('requestfailed', (req) =>
      new URL(req.url()).pathname === endpoint + '/documents/upload' && req.method() === 'POST');
    await picker.setInputFiles(file);
    await expect(page.getByText(/Se perdió la conexión/)).toBeVisible();
    expect(new URL((await disconnected).url()).searchParams.get('folderId')).toBe(folderId);
    await expect(picker).toBeEnabled();
    const response = page.waitForResponse((res) => new URL(res.url()).pathname === endpoint + '/documents/upload');
    await picker.setInputFiles(file);
    const uploaded = await response;
    expect(new URL(uploaded.url()).searchParams.get('folderId')).toBe(folderId);
    await recordContract('ACL-day-upload', 'POST', '/api/workspaces/{workspaceId}/documents/upload',
      'ADMIN', 'ADMIN', uploaded, [201]);
    const { results: [{ documentId }] } = await uploaded.json() as { results: { documentId: string }[] };
    await expect(page.locator('article').filter({ hasText: file.name })).toHaveCount(1);
    await captureScreen(page, 'carpeta');
    await page.getByRole('button', { name: 'Cerrar sesión' }).click();
    await expect.poll(async () => (await page.request.get('/api/auth/me')).status()).toBe(401);
    await browser.close();
    expect(browser.isConnected()).toBe(false);
    browser = await chromium.launch();
    page = await browser.newPage(options);
    page.on('pageerror', (error) => failures.push(error.name));
    expect((await page.request.get('/api/auth/me')).status()).toBe(401);
    await login(page, accounts.admin);
    await page.goto(target);
    await open('Expedientes');
    await open('2026');
    await expect(page.locator('article').filter({ hasText: file.name })).toHaveCount(1);
    await page.goto('/spaces/' + id + '/documents/' + documentId);
    await expect(page.getByLabel('Texto extraído del documento')).toContainText('Responsabilidad civil');
    await page.getByLabel('Buscar en el documento').fill('Sinteticofrasejudicial');
    await page.getByRole('button', { name: 'Buscar', exact: true }).click();
    await expect(page.getByText(/1 coincidencia · página 1/)).toBeVisible();
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: /^Descargar / }).click();
    expect(readFileSync(await (await downloaded).path())).toEqual(file.buffer);
    await captureScreen(page, 'visor');
    expect(failures).toEqual([]);
  } finally {
    await browser.close();
  }
});

for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 768], [390, 844]]) {
  test('real viewport ' + width + ' checks public and authenticated navigation', async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.name));
    await login(page, accounts.admin, width < 768);
    for (const route of ['personal', 'spaces/manage', 'admin/usuarios', 'estadisticas', 'digesto', 'consulta']) {
      await page.goto('/' + route);
      await page.waitForLoadState('networkidle');
      expect.soft(new URL(page.url()).pathname, route).toBe('/' + route);
      if (route === 'consulta') {
        const sort = page.getByRole('combobox', { name: 'Ordenar resultados' });
        await expect(sort).toBeVisible();
        if (width <= 420) expect((await sort.boundingBox())?.width).toBeGreaterThanOrEqual(180);
      }
      await captureScreen(page, route.replace('/', '-'));
    }
    expect(errors).toEqual([]);
  });
}

const sections = [
  { account: 'admin', paths: ['admin/logs', 'admin/reportes-problemas', 'admin/jurisprudencia/ocr', 'dashboard', 'archivos', 'documentos'] },
  { account: 'operator', paths: ['busquedas-guardadas', 'favoritos', 'institutos-juridicos', 'normas', 'sentencias', 'sumarios'] },
  { account: 'jurisprudencia', paths: ['busqueda-avanzada', 'sentencias/carga-rapida', 'sentencias/nueva', 'sentencias/nueva-completa', 'jurisprudencia/ingreso'] },
  { account: 'reviewer', paths: ['revision', 'citas-pendientes', 'corpus', 'perfil', 'reportar-problema'] },
  { account: 'reader', paths: ['galilei', 'jurisprudencia', 'spaces', 'colecciones', 'busqueda'] },
  { account: null, paths: ['', 'login', 'comparar', 'evolucion', 'consulta/resultados', 'consulta/imprimir'] },
];
function reviewSections(width: number, height: number) {
  for (const section of sections) {
    test('review ' + (section.account ?? 'public') + ' routes at ' + width, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.name));
      page.on('response', (response) => {
        if (response.status() >= 500) errors.push('HTTP ' + response.status());
      });
      const summaries: number[] = [];
      page.on('response', (response) => {
        if (new URL(response.url()).pathname === '/api/corpus/documents/admin/summary') summaries.push(response.status());
      });
      if (section.account) await login(page, accounts[section.account], width < 768);
      for (const route of section.paths) {
        await page.goto('/' + route);
        await page.waitForLoadState('networkidle');
        const target = route === 'documentos' ? 'corpus' : route === 'jurisprudencia' ? 'busqueda' : route;
        expect.soft(new URL(page.url()).pathname, route).toBe('/' + target);
        if (route === 'admin/logs') {
          const row = page.getByRole('button', { name: /^Ver detalle del registro / }).first();
          await row.focus();
          await page.keyboard.press('Enter');
          const detail = page.getByRole('dialog', { name: 'Detalle de auditoría' });
          const close = detail.getByRole('button', { name: 'Cerrar', exact: true });
          await expect(close).toBeFocused();
          await expect(close).toBeInViewport();
          await expect(detail.locator('summary')).toBeVisible();
          await page.keyboard.press('Tab');
          await expect(detail.locator('summary')).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(detail).toHaveCount(0);
          await expect(row).toBeFocused();
        }
        if (route === 'comparar') {
          await expect(page.getByText('No se pudo completar la comparación')).toHaveCount(0);
          await expect(page.getByText('Seleccioná fallos públicos')).toBeVisible();
        }
        if (route === 'consulta/imprimir') {
          const back = page.getByRole('link', {name:'Volver a la consulta pública'});
          await expect(back).toHaveAttribute('href','/consulta');
          await expect(back.getByRole('button')).toHaveCount(0);
        }
        if (route === 'corpus' || route === 'documentos') {
          await expect(page.getByRole('heading', {name: 'Pendientes de revisión'})).toBeVisible();
          await expect(page.getByText('No tenes permisos para realizar esta accion')).toHaveCount(0);
          if (section.account === 'reviewer') {
            expect(summaries).toEqual([]);
            await expect(page.getByText('PDF físicos')).toHaveCount(0);
            await page.getByRole('button', {name:'Sin clasificación', exact:true}).click();
            await expect(page.getByRole('button', {name:'Sin clasificación', exact:true})).toHaveAttribute('aria-pressed', 'true');
            await expect(page.getByText('No hay documentos para este filtro.')).toBeVisible();
          } else {
            expect(summaries).toContain(200);
            await expect(page.getByText('PDF físicos')).toBeVisible();
          }
        }
        await captureScreen(page, route.replaceAll('/', '-') || 'inicio');
      }
      expect(errors).toEqual([]);
    });
  }
}

test.describe('connected case file', () => {
  let links: Record<string, string>;

  test.beforeAll(async ({ request }) => {
    const { headers } = await apiSession(request, 'admin');
    const checked = async <T,>(result: Promise<APIResponse>, expected = 201) => {
      const response = await result;
      expect(response.status(), new URL(response.url()).pathname).toBe(expected);
      return await response.json() as T;
    };
    const post = <T,>(url: string, data: Record<string, unknown>) =>
      checked<T>(request.post('/api/' + url, { headers, data }));
    const nonce = randomUUID().slice(0, 8);
    const ids: number[] = [];
    const slugs: string[] = [];
    for (const ordinal of [1, 2]) {
      const { data: { id } } = await post<{ data: { id: number } }>('sentencias', {
        numeroSentencia: 'T-' + nonce + '-' + ordinal, expediente: '2024/731',
        caratula: 'Responsabilidad civil de prueba ' + ordinal,
        fecha: ordinal === 1 ? '2024-03-01' : '2025-02-21',
        objeto: 'Daños y perjuicios', actor: 'Alfa TEST', demandado: 'Beta TEST',
      });
      if (ordinal === 1) {
        const source = readFileSync('../server/src/corpus/fixtures/sprint154a1-hybrid.pdf');
        const buffer = Buffer.concat([source, Buffer.from('\n% TEST ' + nonce + '\n')]);
        await checked(request.post('/api/archivos/upload/sentencia/' + id, {
          headers, multipart: { file: { name: 'Resolucion-TEST.pdf', mimeType: 'application/pdf', buffer } },
        }));
      }
      const published = await checked<{ data: { slugPublico: string } }>(
        request.patch('/api/sentencias/' + id + '/publicar', { headers, data: {} }), 200);
      ids.push(id);
      slugs.push(published.data.slugPublico);
    }
    const corpus = execFileSync(process.execPath, ['../server/scripts/dev/hosted-fixture-link.cjs', String(ids[0])],
      { encoding: 'utf8' });
    const { data: collection } = await post<{ data: { id: number } }>('research/collections',
      { nombre: 'Colección visual TEST ' + nonce });
    await post('research/collections/' + collection.id + '/items/' + ids[0], {});
    const { data: timeline } = await post<{ data: { id: number } }>('research/timelines',
      { name: 'Evolución visual TEST ' + nonce, slugs });
    const catalog = await post<{ id: string }>('corpus/curation/digesto/collections',
      { name: 'Digesto visual TEST ' + nonce });
    const space = await post<{ id: string }>('workspaces',
      { name: 'Sala visual TEST ' + nonce, type: 'SALA', code: 'T-' + nonce });
    const documents = await checked<{ results: { documentId: string }[] }>(
      request.post('/api/workspaces/' + space.id + '/documents/upload', {
        headers, multipart: { files: { name: 'Cuaderno-TEST.txt', mimeType: 'text/plain',
          buffer: Buffer.from('Notas de la resolución ficticia sobre responsabilidad civil ' + nonce) } },
      }));
    const internal = '/sentencias/' + ids[0];
    const external = '/consulta/sentencia/' + slugs[0];
    links = {
      'coleccion-detalle': '/colecciones/' + collection.id,
      'corpus-detalle': '/corpus/' + corpus,
      'digesto-detalle': '/digesto/' + catalog.id,
      'evolucion-guardada': '/evolucion/guardada/' + timeline.id,
      'sala-documento': '/spaces/' + space.id + '/documents/' + documents.results[0].documentId,
      'sentencia-detalle': internal,
      'sentencia-imprimir': internal + '/imprimir',
      'sentencia-documento': internal + '/documento',
      'busqueda-sentencia': '/busqueda/sentencia/' + slugs[0],
      'consulta-detalle': external,
      'consulta-ficha': external + '/ficha',
      'consulta-documento': external + '/documento',
      'fallo-publico': '/fallos/' + slugs[0],
    };
  });

  test('Jurisprudencia opens a ruling and copies its published reader without privileged requests',async ({page})=>{
    await login(page, accounts.jurisprudencia);
    const blocked:string[] = [];
    page.on('response',res=>{
      const path = new URL(res.url()).pathname;
      if(path.startsWith('/api/') && res.status() >= 400) blocked.push(path.split('/').slice(0,3).join('/'));
    });
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await page.goto(links['sentencia-detalle']);
    await expect(page.getByRole('button',{name:'Guardar reseña',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Publicar reseña',exact:true})).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Subir PDF',exact:true})).toHaveCount(0);
    await expect(page.getByText('Resolucion-TEST.pdf',{exact:true}).first()).toBeVisible();
    await page.getByRole('button',{name:'Copiar enlace público',exact:true}).click();
    expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe(new URL(links['fallo-publico'],page.url()).href);
    expect(blocked).toEqual([]);
  });

  test('PDF selection guards invalid input, retains provenance and clears files after a change',async ({page})=>{
    await login(page,accounts.admin);
    await page.goto('/archivos');
    const search = page.getByLabel('ID de sentencia',{exact:true});
    const submit = page.getByRole('button',{name:'Consultar archivos',exact:true});
    await search.fill('2.5');
    await expect(submit).toBeDisabled();
    await expect(search).toHaveAttribute('aria-invalid','true');
    await search.fill(links['sentencia-detalle'].split('/').at(-1)!);
    await submit.click();
    const file = page.getByText('Resolucion-TEST.pdf',{exact:true}).first();
    await expect(file).toBeVisible();
    await expect(page.getByRole('button',{name:'Eliminar',exact:true})).toHaveCount(0);
    await page.getByText('¿Por qué se conserva el PDF?',{exact:true}).click();
    await expect(page.getByText(/El original se conserva/u)).toBeVisible();
    await search.fill('2147483647');
    await expect(file).toHaveCount(0);
    const missing = page.waitForResponse(res=>new URL(res.url()).pathname==='/api/archivos/sentencia/2147483647');
    await submit.click();
    expect((await missing).status()).toBe(404);
    await expect(page.getByText(/Sentencia no encontrada/u)).toBeVisible();
    await expect(file).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Subir PDF',exact:true})).toBeDisabled();
  });

  for (const [width, height] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 768], [390, 844]]) {
    // Complete a viewport before switching devices. Back-to-back PDF suites
    // would exhaust the same eight-download TEST quota for all five screens.
    reviewSections(width, height);
    for (const [group, start, end] of [['context', 0, 5], ['internal', 5, 9], ['public', 9, 13]] as const) {
      test('resolved ' + group + ' views at ' + width, async ({ page }) => {
        const errors: string[] = [];
        let signedIn = false;
        const sessionChecks: number[] = [];
        page.on('pageerror', (error) => errors.push(error.name));
        page.on('response', (response) => {
          const path = new URL(response.url()).pathname;
          if (path === '/api/auth/me' && response.request().method() === 'GET') {
            // The login screen and public layout check whether an HttpOnly session already exists.
            sessionChecks.push(response.status());
            if (response.status() !== (signedIn ? 200 : 401)) errors.push('unexpected session check ' + response.status());
          } else if (path.startsWith('/api/') && response.status() >= 400) {
            errors.push(response.status() + ' ' + path.split('/').slice(0, 3).join('/'));
          }
        });
        await page.setViewportSize({ width, height });
        if (group !== 'public') {
          await login(page, accounts.admin, width < 768);
          signedIn = true;
        }
        for (const [name, url] of Object.entries(links).slice(start, end)) {
          const pending = new Set<import('@playwright/test').Request>();
          const calls = new Map<string, number>();
          const started = (request: import('@playwright/test').Request) => {
            const path = new URL(request.url()).pathname;
            if (!path.startsWith('/api/')) return;
            pending.add(request);
            calls.set(path, (calls.get(path) ?? 0) + 1);
          };
          const finished = (request: import('@playwright/test').Request) => pending.delete(request);
          page.on('request', started);
          page.on('requestfinished', finished);
          page.on('requestfailed', finished);
          await test.step('Render ' + name, async () => {
            await page.goto(url);
            if (name === 'corpus-detalle') {
              // PDF.js may retain a worker connection. Require actual raster and
              // text output, the loaded page count and completion of API calls.
              const ready = page.getByTestId('pdf-viewer-ready');
              expect(errors, 'Corpus API before rendering').toEqual([]);
              await expect(ready).toContainText('página 1');
              await expect(page.locator('canvas').first()).toBeVisible();
              await expect(page.locator('.react-pdf__Page__textContent')).toContainText('NATIVE PAGE ONE TEXT SOURCE');
              await expect(page.getByText('de 4',{exact:true})).toBeVisible();
              await expect.poll(() => pending.size).toBe(0);
              expect(calls.get('/api' + url.replace('/corpus/', '/corpus/documents/') + '/file')).toBe(1);
              expect(Math.max(...calls.values())).toBeLessThanOrEqual(2);
            } else {
              await page.waitForLoadState('networkidle');
            }
          });
          page.off('request', started);
          page.off('requestfinished', finished);
          page.off('requestfailed', finished);
          expect.soft(new URL(page.url()).pathname, name).toBe(url);
          await captureScreen(page, name);
          if (['consulta-detalle', 'sentencia-detalle', 'consulta-ficha'].includes(name)) {
            await expect.soft(page.locator('body')).toContainText(/1 mar.*2024/u);
          }
          if (name === 'consulta-ficha' || name === 'sentencia-imprimir') {
            await expect.soft(page.getByText('Sin sumarios disponibles en esta ficha.')).toBeVisible();
            await expect.soft(page.getByText('Sin citas disponibles en esta ficha.')).toBeVisible();
            await expect.soft(page.getByText('Sin archivos PDF disponibles en esta ficha.')).toHaveCount(0);
            await expect.soft(page.getByText('Resolucion-TEST.pdf')).toBeVisible();
          }
          if (name === 'consulta-detalle') {
            await expect.soft(page.getByText('Jurisprudencia · Ficha del fallo')).toBeVisible();
            await page.getByRole('button',{name:'Agregar a comparación',exact:true}).click();
            const tray = page.getByRole('complementary',{name:'Fallos seleccionados para comparar'});
            await expect(tray.getByRole('button',{name:'Comparar',exact:true})).toBeDisabled();
            await expect(tray.getByRole('link',{name:'Comparar',exact:true})).toHaveCount(0);
          }
          if (['consulta-ficha','consulta-documento','fallo-publico'].includes(name)) {
            await expect.soft(page.getByRole('complementary',{name:'Fallos seleccionados para comparar'})).toHaveCount(0);
            expect.soft(await page.evaluate(() => JSON.parse(sessionStorage.getItem('galilei.public-comparison-selection.v1') ?? '[]') as unknown[])).toHaveLength(1);
          }
          if (name === 'corpus-detalle') {
            await expect.soft(page.getByText('La revisión no está disponible para este documento.')).toBeVisible();
          }
          if (['consulta-documento', 'sentencia-documento', 'fallo-publico'].includes(name)) {
            const viewer = page.getByRole('region', { name: 'Visor del documento' });
            await expect.soft(viewer).toBeVisible();
            expect.soft((await viewer.boundingBox())?.height ?? 0).toBeGreaterThan(320);
            const panel = page.getByRole('button', { name: width <= 640 ? 'Mostrar panel' : 'Ocultar panel', exact: true });
            await expect.soft(panel).toHaveAttribute('aria-expanded', String(width > 640));
          }
          if (name === 'sala-documento') {
            await expect.soft(page.getByRole('complementary', { name: 'Fallos seleccionados para evolución' })).toHaveCount(0);
            expect.soft(await page.evaluate(() => JSON.parse(sessionStorage.getItem('galilei.public-evolution-selection.v1') ?? '[]') as unknown[])).toHaveLength(2);
            await expect.soft(page.getByLabel('Texto extraído del documento')).toContainText('responsabilidad civil');
          }
        }
        expect(sessionChecks).toContain(signedIn ? 200 : 401);
        expect((await page.request.get('/api/auth/me')).status()).toBe(signedIn ? 200 : 401);
        expect(errors).toEqual([]);
      });
    }
  }
});

test('saved search supports a nontechnical owner through rename and canceled deletion', async ({page}) => {
  const name = 'Expediente de ensayo ' + randomUUID().slice(0, 8);
  await login(page, accounts.operator);
  await page.goto('/busquedas-guardadas');
  const label = page.getByLabel('Nombre', { exact:true });
  const submit = page.getByRole('button', { name:'Guardar búsqueda', exact:true });
  await label.fill('   ');
  await submit.click();
  await expect(page.getByText('Ingresá un nombre para la búsqueda.')).toBeVisible();
  await label.fill(name);
  await page.getByLabel('Expediente',{exact:true}).fill('2024/731');
  const created = page.waitForResponse(r=>r.request().method()==='POST' &&
    new URL(r.url()).pathname==='/api/busquedas-guardadas');
  await submit.click();
  const response = await created;
  expect(response.status()).toBe(201);
  const { data: original } = await response.json() as {data:{id:number;queryJson:unknown;lastViewedAt:string}};
  expect(original.queryJson).toEqual({expediente:'2024/731'});
  const row = page.getByRole('row').filter({hasText:name});
  await row.getByRole('button',{name:'Editar',exact:true}).click();
  await label.fill(name+' editado');
  const url = '/api/busquedas-guardadas/' + original.id;
  const updated = page.waitForResponse(r=>r.request().method()==='PATCH' && new URL(r.url()).pathname===url);
  await page.getByRole('button',{name:'Guardar cambios',exact:true}).click();
  const patch = await updated;
  expect(patch.status()).toBe(200);
  expect(patch.request().postDataJSON()).toEqual({nombre:name+' editado'});
  expect(await patch.json()).toMatchObject({data:{lastViewedAt:original.lastViewedAt,queryJson:original.queryJson}});
  await expect(row).toContainText(name+' editado');
  page.once('dialog',d=>d.dismiss());
  const remove = row.getByRole('button',{name:'Eliminar',exact:true});
  await remove.click();
  expect((await page.request.get(url)).status()).toBe(200);
  page.once('dialog',d=>d.accept());
  await remove.click();
  await expect(page.getByText('Búsqueda eliminada.')).toBeVisible();
  await expect(row).toHaveCount(0);
  expect((await page.request.get(url)).status()).toBe(404);
});

test('cancel remaining files and resume the original Sala selection without duplicate documents', async ({page, request}) => {
  const admin = await apiSession(request, 'admin');
  const response = await request.post('/api/workspaces', {headers: admin.headers,
    data:{ code:'UI-RESUME', name:'Sala TEST reanudación', type:'SALA' }});
  expect(response.status()).toBe(201);
  const {id} = await response.json() as {id:string};
  const space = '/api/workspaces/' + id;
  const batch = 'Contratos de ensayo';
  const dir = getE2eArtifactPath('input',batch);
  mkdirSync(dir,{recursive:true});
  const names = Array.from({length:12},(_,i)=>'Revisión '+String(i+1)+'.txt');
  for (const name of names) writeFileSync(dir+'/'+name,'Contenido de prueba para el archivo '+name);
  await login(page,accounts.admin);
  await page.goto('/spaces/manage?workspaceId='+encodeURIComponent(id));
  await page.locator('input[webkitdirectory]').setInputFiles(dir);
  await expect(page.getByText(/12 archivos admitidos/u)).toBeVisible();
  // Hold the first in-flight transmissions until the user cancels pending work.
  // Each request still goes to the real service. No responses are substituted.
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {release = resolve;});
  let sent = 0;
  await page.route('**'+space+'/documents/upload**',async (route)=>{
    sent++;
    await promise;
    await route.continue();
  });
  const summary = () => page.waitForResponse((r)=>new URL(r.url()).pathname===space+'/folder-uploads/summary'
    && r.request().method()==='POST');
  const first = summary();
  try {
    await page.getByRole('button',{name:'Subir carpeta',exact:true}).click();
    await expect.poll(()=>sent).toBeGreaterThan(0);
    await expect(page.locator('progress').first()).toBeVisible();
    await page.getByRole('button',{name:'Cancelar archivos pendientes'}).click();
  } finally {
    release();
  }
  const stopped = await first;
  expect(stopped.status()).toBe(201);
  const partial = stopped.request().postDataJSON() as {addedFiles:number;notSentFiles:number};
  expect(partial.addedFiles).toBe(sent);
  expect(partial.notSentFiles).toBeGreaterThan(0);
  expect(partial.addedFiles+partial.notSentFiles).toBe(names.length);
  const second = summary();
  await page.getByRole('button',{name:'Reanudar no enviados'}).click();
  const resumed = await second;
  expect(resumed.status()).toBe(201);
  expect(resumed.request().postDataJSON()).toMatchObject({addedFiles:partial.notSentFiles,duplicateFiles:0,failedFiles:0,notSentFiles:0});
  expect(sent).toBe(names.length);
  await expect(page.getByText('12 archivos admitidos · 12 incorporados · 0 duplicados omitidos · 0 con error.', { exact: true })).toBeVisible();
  await page.reload();
  const folders = await page.request.get(space+'/folders');
  expect(folders.status()).toBe(200);
  const matches = (await folders.json() as {id:string;name:string}[]).filter((row)=>row.name===batch);
  expect(matches).toHaveLength(1);
  const docs = await page.request.get(space+'/documents',{params:{folderId:matches[0].id}});
  expect(docs.status()).toBe(200);
  const rows = await docs.json() as {documentId:string;document:{file:{filename:string}}}[];
  expect(rows.map((row)=>row.document.file.filename).sort()).toEqual(names.sort());
  expect(new Set(rows.map((row)=>row.documentId)).size).toBe(names.length);
});

for (const account of ['admin','operator','jurisprudencia','reviewer','reader','digesto']) {
  test('browser enforces editorial status and route access for ' + account, async ({page}) => {
    await login(page, accounts[account]);
    const admin = account === 'admin';
    const canPublish = admin || account === 'operator';
    const editorial = canPublish || account === 'jurisprudencia';
    const reviewer = editorial || account === 'reviewer';
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.name));
    page.on('response', r => {
      const pathname = new URL(r.url()).pathname;
      if (pathname.startsWith('/api/') && r.status() >= 400) errors.push(r.status() + ' ' + pathname.split('/')[2]);
    });
    for (const [url,allowed] of [
      ['/sumarios',editorial],['/dashboard',canPublish],['/archivos',canPublish],
      ['/admin/logs',admin],['/admin/jurisprudencia/ocr',reviewer],['/corpus',reviewer],
      ['/busqueda-avanzada',account === 'jurisprudencia'],
    ] as const) {
      const requests: string[] = [];
      const observe = (req: import('@playwright/test').Request) => requests.push(new URL(req.url()).pathname);
      page.on('request',observe);
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      page.off('request',observe);
      const redirect = !allowed && url === '/busqueda-avanzada';
      expect.soft(new URL(page.url()).pathname,url).toBe(redirect ? '/busqueda' : url);
      const denied = page.getByRole('alert').getByText('No autorizado',{exact:true});
      await expect.soft(denied,url).toHaveCount(allowed || redirect ? 0 : 1);
      if (url === '/sumarios') {
        await expect.soft(page.getByRole('checkbox',{name:'Publicado',exact:true})).toHaveCount(canPublish ? 1 : 0);
        await expect.soft(page.getByRole('checkbox',{name:'Activo',exact:true})).toHaveCount(admin ? 1 : 0);
        await expect.soft(page.getByRole('button',{name:'Crear sumario',exact:true})).toHaveCount(editorial ? 1 : 0);
        expect.soft(requests.includes('/api/sumarios')).toBe(editorial);
      }
      if (url === '/admin/jurisprudencia/ocr') {
        expect.soft(requests.includes('/api/ocr-human-review/queue')).toBe(reviewer);
        expect.soft(requests.includes('/api/ocr-human-review/runtime/diagnostics')).toBe(admin);
      }
    }
    expect(errors).toEqual([]);
  });
}

// Chromium can expose an empty DevTools body for a response read as a Blob.
async function checkOriginal(page: Page, response: Response, expected: Buffer) {
  expect(response.request().method()).toBe('GET');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect(Number(response.headers()['content-length'])).toBe(expected.length);
  await expect(page.getByTestId('pdf-viewer-ready')).toContainText('página 1');
  const file=await page.request.get(response.url());
  expect(file.status()).toBe(200);
  const actual=await file.body();
  const sha=(content:Buffer)=>createHash('sha256').update(content).digest('hex');
  expect(sha(actual)).toBe(sha(expected));
  expect(actual.equals(expected)).toBe(true);
}

function scannedCertificate(label: string) {
  return Buffer.concat([readFileSync('../server/src/corpus/fixtures/sprint154a1-image-only.pdf'), Buffer.from('\n% ' + label + '\n')]);
}

test('review a real image inside a Sala and revoke access to the corrected page', async ({ page, request }) => {
  const admin = await apiSession(request,'admin');
  const reader = await apiSession(request,'reader');
  const created = await request.post('/api/workspaces', { headers: admin.headers,
    data: { name: 'Sala de revisión', code: 'LECTURA-COTEJO', type: 'SALA' } });
  expect(created.status()).toBe(201);
  const { id } = await created.json() as { id: string };
  const endpoint = '/api/workspaces/' + id;
  const grant = async (active:boolean) => expect((await request.post(endpoint+'/members', {
    headers: admin.headers,data:{userId:reader.id,role:'VIEWER',active},
  })).status()).toBe(201);
  await grant(true);
  await login(page,accounts.admin);
  await page.goto('/spaces/manage?workspaceId='+id);
  await page.getByLabel('Nombre de carpeta',{exact:true}).fill('Expedientes para cotejar');
  await page.getByRole('button',{name:'Crear carpeta',exact:true}).click();
  await page.getByRole('button',{name:/^Expedientes para cotejar/}).first().click();
  await expect(page.getByRole('button',{name:'Crear subcarpeta',exact:true})).toBeVisible();
  const bytes=scannedCertificate('SALA BROWSER');
  const received=page.waitForResponse(r=>new URL(r.url()).pathname===endpoint+'/documents/upload');
  await page.getByLabel('Seleccionar documentos PDF, TXT, RTF, DOC, DOCX u ODT')
    .setInputFiles({name:'Actaescaneada.pdf',mimeType:'application/pdf',buffer:bytes});
  const {results:[file]}=await (await received).json() as {results:{documentId:string;status:string}[]};
  expect(file.status).toBe('OCR_REQUIRED');
  const resource=endpoint+'/documents/'+file.documentId;
  await page.goto('/spaces/'+id+'/documents/'+file.documentId+'?page=1');
  await page.getByRole('button',{name:'Reconocer texto (OCR)',exact:true}).click();
  await page.getByRole('button',{name:'Iniciar OCR',exact:true}).click();
  const summary=page.getByText(/Transcripción de la página 1/);
  await expect(summary).toBeVisible({timeout:12000});
  await page.goto('/spaces?workspaceId='+id);
  const search=page.getByLabel('Buscar documentos de la dependencia');
  await expect.poll(async()=>{
    const query=await page.request.get(endpoint+'/search',{params:{q:'OCRTESTTOKENXYZ'}});
    expect(query.status()).toBe(200);
    return (await query.json() as {results:{sourceId:string}[]}).results.some(r=>r.sourceId===file.documentId);
  },{timeout:8000,intervals:[300,600,1000]}).toBe(true);
  await search.fill('OCRTESTTOKENXYZ');
  await search.press('Enter');
  await page.getByRole('button',{name:/Vista previa de Actaescaneada/iu}).first().click();
  await page.getByRole('link',{name:'Abrir completo'}).first().click();
  await expect(page.locator('.react-pdf__Page__canvas').first()).toBeVisible();
  await summary.click();
  await page.getByRole('button',{name:'Revisar página'}).click();
  const editor=page.getByLabel('Texto de la transcripción');
  await expect(editor).toHaveValue(/OCRTESTTOKENXYZ/iu);
  await editor.fill((await editor.inputValue())+' Cotejosalaprivada');
  await page.getByRole('button',{name:'Aprobar transcripción',exact:true}).click();
  await expect(summary).toContainText('Aprobada · versión 1');
  await captureScreen(page,'revision-sala');
  const match=()=>request.get(endpoint+'/search',{headers:reader.headers,params:{q:'Cotejosalaprivada'}});
  await expect.poll(async()=>(await (await match()).json() as {results:{sourceId:string}[]}).results.some(r=>r.sourceId===file.documentId),{timeout:8000,intervals:[300,600,1000]}).toBe(true);
  expect(await (await request.get(resource+'/file',{headers:reader.headers})).body()).toEqual(bytes);
  await grant(false);
  expect((await match()).status()).toBe(404);
  expect((await request.get(resource+'?pageNumber=1',{headers:reader.headers})).status()).toBe(404);
  expect((await request.get(resource+'/file',{headers:reader.headers})).status()).toBe(404);
});

test('institutional intake renders a scanned original and indexes the human approval in V4', async ({page})=>{
  await login(page,accounts.jurisprudencia);
  await page.goto('/jurisprudencia/ingreso');
  const bytes=scannedCertificate('CORPUS BROWSER');
  await page.locator('#institutional-pdf').setInputFiles({name:'Recursolectura.pdf',mimeType:'application/pdf',buffer:bytes});
  const receive=page.waitForResponse(r=>r.url().endsWith('/api/corpus/institutional-ingestions/upload'));
  await page.getByRole('button',{name:'Recibir PDF',exact:true}).click();
  const {data}=await (await receive).json() as {data:{documentId:string;status:string}};
  expect(data.status).toBe('OCR_REQUIRED');
  await page.goto('/admin/jurisprudencia/ocr');
  const reading=page.waitForResponse(r=>/^\/api\/ocr-human-review\/[^/]+\/file$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:/Recursolectura/iu}).click();
  const original=await reading;
  await checkOriginal(page,original,bytes);
  await expect(page.locator('.react-pdf__Page__canvas').first()).toBeVisible();
  await page.getByRole('button',{name:'Generar OCR local'}).click();
  await expect(page.locator('pre').filter({hasText:/OCRTESTTOKENXYZ/iu})).toBeVisible({timeout:12000});
  const editor=page.getByLabel('Texto corregido');
  const findScan=()=>page.request.get('/api/busqueda/avanzada',{params:{q:'OCRTESTTOKENXYZ',fuenteDocumental:'CORPUS'}});
  const pending=await findScan();
  expect(pending.status()).toBe(200);
  const before=await pending.json() as {federated:{results:Array<{sourceId:string}>}};
  expect(before.federated.results.some(r=>r.sourceId===data.documentId)).toBe(false);
  await editor.fill((await page.locator('pre').filter({hasText:/OCRTESTTOKENXYZ/iu}).innerText())+' Constanciarevisadacorpus');
  await page.getByRole('button',{name:'Guardar cambios'}).click();
  await expect(page.getByText('Hay cambios sin guardar.')).toBeHidden();
  page.on('dialog',dialog=>void dialog.accept());
  await page.getByRole('button',{name:'Aprobar página',exact:true}).click();
  await page.getByRole('button',{name:'Aprobar documento completo',exact:true}).click();
  await expect(page.getByText(/Documento aprobado\. Search/)).toBeVisible();
  await captureScreen(page,'revision-corpus');
  await page.goto('/busqueda-avanzada');
  const query=page.getByLabel('Buscar jurisprudencia');
  await page.locator('#search-source').selectOption('CORPUS');
  const link=page.locator('a[href*="/corpus/'+data.documentId+'"]').first();
  for(const token of ['OCRTESTTOKENXYZ','Constanciarevisadacorpus']){
    await query.fill(token);
    await expect.poll(async()=>{
      const waiting=page.waitForResponse(r=>r.url().includes('/api/busqueda/avanzada'));
      await page.getByRole('button',{name:'Buscar',exact:true}).click();
      const response=await waiting;
      expect(response.status()).toBe(200);
      expect(new URL(response.url()).searchParams.get('fuenteDocumental')).toBe('CORPUS');
      const result=await response.json() as {federated?:{results?:Array<{sourceId:string}>}};
      return result.federated?.results?.some(r=>r.sourceId===data.documentId);
    },{timeout:8000,intervals:[300,600,1000]}).toBe(true);
    await expect(link).toBeVisible();
  }
  const viewed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/corpus/documents/'+data.documentId+'/file');
  await link.click();
  await expect(page.locator('.react-pdf__Page__canvas').first()).toBeVisible();
  await checkOriginal(page,await viewed,bytes);
  await expect(page.getByLabel('Página',{exact:true})).toHaveValue('1');
  expect((await page.request.get('/api/public/corpus/documents/'+data.documentId+'/file')).status()).toBe(404);
  await page.getByRole('button',{name:'Cerrar sesión'}).click();
  await expect.poll(async()=>(await page.request.get('/api/ocr-human-review/queue')).status()).toBe(401);
  expect((await findScan()).status()).toBe(401);
  expect((await page.request.get('/api/corpus/documents/'+data.documentId+'/file')).status()).toBe(401);
  expect((await page.request.get(original.url())).status()).toBe(401);
});

test('private organizer protects the original when a copy moves, is archived and returns after login',async({page})=>{
  await login(page, accounts.reader);
  await page.goto('/personal');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  const row=(name:string)=>page.getByRole('listitem').filter({hasText:name});
  const organize=async(name:string,action:string)=>{
    await row(name).getByRole('button',{name:'Organizar',exact:true}).click();
    await page.locator('#document-action').selectOption(action);
  };
  const renamed='Recursos de revisión';
  await page.locator('#personal-folder-name').fill('Mesa temporal');
  await button('Crear').click();
  await button('Renombrar carpeta Mesa temporal').click();
  await page.locator('#personal-new-name').fill(renamed);
  await button('Renombrar').click();
  await expect(button('Renombrar carpeta '+renamed)).toBeVisible();
  const original='Actaprivada.txt';
  const copy='Testimonio de Peña.txt';
  await page.locator('#personal-upload-files').setInputFiles({name:original,mimeType:'text/plain',buffer:Buffer.from('Recurso personal ante la Sala Ficticia. Testimoniopersonalunico.')});
  await button('Guardar en Mis documentos').click();
  await organize(original,'COPY');
  await page.locator('#personal-new-name').fill(copy);
  await button('Copiar').click();
  await organize(copy,'MOVE');
  await page.locator('#personal-target').selectOption({label:renamed});
  await button('Mover').click();
  await expect(row(copy)).toHaveCount(0);
  await expect(row(original)).toBeVisible();
  await page.getByRole('button',{name:/^Recursos de revisión/}).first().click();
  await organize(copy,'ARCHIVE');
  await button('Cancelar').click();
  await organize(copy,'ARCHIVE');
  await button('Archivar').click();
  await expect(row(copy)).toHaveCount(0);
  await button('Cerrar sesión').click();
  await login(page, accounts.reader);
  await page.goto('/personal');
  await button('Archivados').click();
  await button('Restaurar '+copy).click();
  await expect(page.locator('#personal-target option:checked')).toHaveText(renamed);
  await captureScreen(page,'restaurar-privado');
  await page.setViewportSize({width:390,height:844});
  await captureScreen(page,'restaurar-privado');
  await page.setViewportSize({width:1280,height:720});
  await button('Restaurar').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(row(original)).toBeVisible();
  await page.getByRole('button',{name:/^Recursos de revisión/}).first().click();
  await expect(row(copy)).toBeVisible();
});
