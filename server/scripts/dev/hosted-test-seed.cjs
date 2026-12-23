'use strict';
const { Client } = require('pg');
async function seed() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(`INSERT INTO "Rol" (nombre, "updatedAt")
      SELECT unnest($1::text[]), CURRENT_TIMESTAMP ON CONFLICT (nombre) DO NOTHING`,
    [['ADMIN', 'LECTOR', 'REVISOR', 'OPERADOR', 'JURISPRUDENCIA', 'DIGESTO']]);
  } finally {
    await client.end();
  }
}
seed().catch(() => {
  console.error('Synthetic role seed failed');
  process.exitCode = 1;
});
