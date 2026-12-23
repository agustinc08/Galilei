'use strict';
const { Client } = require('pg');
const { randomUUID } = require('node:crypto');
const { writeFileSync } = require('node:fs');
const bcrypt = require('bcrypt');
async function seed() {
  if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RUNNER_ENVIRONMENT !== 'github-hosted') throw new Error('Hosted TEST required');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(`INSERT INTO "Rol" (nombre, "updatedAt")
      SELECT unnest($1::text[]), CURRENT_TIMESTAMP ON CONFLICT (nombre) DO NOTHING`,
    [['ADMIN', 'LECTOR', 'REVISOR', 'OPERADOR', 'JURISPRUDENCIA', 'DIGESTO']]);
    const accounts = {};
    for (const [key, role] of Object.entries({ admin: 'ADMIN', operator: 'OPERADOR', reader: 'LECTOR', reviewer: 'REVISOR', jurisprudencia: 'JURISPRUDENCIA', digesto: 'DIGESTO' })) {
      const email = `hosted-${key}@example.invalid`;
      const password = randomUUID();
      accounts[key] = { email, password };
      await client.query(`INSERT INTO "Usuario" (nombre, email, "passwordHash", "rolId", "updatedAt")
        SELECT $1, $2, $3, id, CURRENT_TIMESTAMP FROM "Rol" WHERE nombre = $4`,
      [key, email, await bcrypt.hash(password, 10), role]);
    }
    writeFileSync(process.env.SPRINT10_CREDENTIALS_PATH, JSON.stringify({ accounts }), { mode: 0o600, flag: 'wx' });
  } finally {
    await client.end();
  }
}
seed().catch(() => {
  console.error('Synthetic role seed failed');
  process.exitCode = 1;
});
