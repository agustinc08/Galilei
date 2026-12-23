'use strict';
const assert = require('node:assert/strict');
const { readFileSync, realpathSync } = require('node:fs');
const { join, sep } = require('node:path');
const { chromium, expect } = require('@playwright/test');

async function smoke() {
  assert.equal(process.env.GITHUB_ACTIONS, 'true');
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
  const root = realpathSync(process.env.BJC_QA_ROOT);
  assert.ok(root.startsWith(join(realpathSync(process.env.RUNNER_TEMP), 'galilei-test.')));
  const credentialsFile = realpathSync(process.env.SPRINT10_CREDENTIALS_PATH);
  assert.ok(credentialsFile.startsWith(root + sep));
  const { reader } = JSON.parse(readFileSync(credentialsFile, 'utf8')).accounts;
  const origin = 'http://127.0.0.1:4621';
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: origin });
    await page.goto('/login');
    await page.getByLabel('Correo electrónico').fill(reader.email);
    await page.getByLabel('Contraseña').fill(reader.password);
    const loginResponse = page.waitForResponse((response) =>
      response.url() === `${origin}/api/auth/login` && response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
    assert.equal((await loginResponse).status(), 201);
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
    await page.goto('/personal');
    await expect(page.getByRole('heading', { name: 'Mis documentos', exact: true })).toBeVisible();
    console.log('HOSTED_ROLLBACK_BROWSER=PASS');
  } finally {
    await browser.close();
  }
}

smoke().catch(() => {
  console.error('Hosted rollback browser smoke failed');
  process.exitCode = 1;
});
