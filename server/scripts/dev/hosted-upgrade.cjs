'use strict';

// Called only after run-hosted-integration has verified the PostgreSQL data
// directory, identity and loopback port of the disposable runner.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');

module.exports = async function verifyUpgrade(root) {
  const env = process.env;
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.BJC_DEPLOYMENT_ENV, 'development');
  assert.equal(fs.realpathSync(env.BJC_QA_ROOT), root);
  assert.equal(path.dirname(root), fs.realpathSync(env.RUNNER_TEMP));
  assert.match(path.basename(root), /^galilei-test\.[\w-]+$/u);
  assert.match(env.DATABASE_URL, /^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_fresh$/u);

  const name = 'galilei_page_aware_suite9_from37';
  const database = new URL(env.DATABASE_URL);
  database.pathname = '/' + name;
  const source = new Client({ connectionString: env.DATABASE_URL });
  const check = async (pg, target) => {
    const [info] = (await pg.query("SELECT current_setting('data_directory') AS dir, current_user AS role, current_database() AS db, inet_server_port() AS port")).rows;
    assert.equal(fs.realpathSync(info.dir), path.join(root, 'pgdata'));
    assert.equal(info.db, target);
    assert.equal(info.port, 55435);
    assert.equal(info.role, 'bjc_dev');
  };
  await source.connect();
  try {
    await check(source, 'galilei_page_aware_suite9_fresh');
    // Fail on any preexisting database. Never drop or reset a database.
    await source.query('CREATE DATABASE galilei_page_aware_suite9_from37 TEMPLATE template0');
  } finally {
    await source.end();
  }
  const pg = new Client({ connectionString: database.toString() });
  const history = path.resolve('prisma/migrations');
  const names = fs.readdirSync(history, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  assert.match(names[36], /jurisprudential_evolution_workspace$/u);
  assert.match(names[42], /user_session_version$/u);
  const stage = fs.mkdtempSync(path.join(root, 'upgrade-'));
  fs.copyFileSync(path.join(history, 'migration_lock.toml'), path.join(stage, 'migration_lock.toml'));
  const config = path.resolve('.prisma.hosted-' + randomUUID() + '.config.ts');
  fs.writeFileSync(config, [
    'import { defineConfig } from "prisma/config";',
    'export default defineConfig({',
    '  schema: ' + JSON.stringify(path.resolve('prisma/schema.prisma')) + ',',
    '  migrations: { path: ' + JSON.stringify(stage) + ' },',
    '  datasource: { url: process.env.DATABASE_URL }',
    '});',
  ].join('\n'), { flag: 'wx', mode: 0o600 });
  let count = 0;
  const measurements = [];
  await pg.connect();
  try {
    await check(pg, name);
    const rows = async (statement) => (await pg.query(statement)).rows;
    assert.equal((await rows("SELECT 1 FROM pg_tables WHERE schemaname='public'")).length, 0);
    for (const next of [37, 38, 39, 42, 43, names.length, names.length]) {
      for (const entry of names.slice(count, next)) {
        fs.mkdirSync(path.join(stage, entry));
        fs.copyFileSync(path.join(history, entry, 'migration.sql'), path.join(stage, entry, 'migration.sql'));
      }
      const start = Date.now();
      const child = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--config', config], {
        env: { ...env, DATABASE_URL: database.toString(), BJC_SPRINT9_PAGE_AWARE_DATABASE: name },
        encoding: 'utf8', timeout: 90000, windowsHide: true,
      });
      if (child.status !== 0) throw new Error('Migration ' + next + ' failed ' + (child.stderr?.match(/P\d{4}/u)?.[0] ?? 'unknown'));
      const applied = await rows('SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name');
      assert.deepEqual(applied.map((item) => item.migration_name), names.slice(0, next));
      for (const item of applied) {
        assert.equal(item.checksum, createHash('sha256').update(fs.readFileSync(path.join(history,item.migration_name,'migration.sql'))).digest('hex'));
      }
      if (next === 37) {
        await pg.query(`
          INSERT INTO "Rol"(nombre,"updatedAt") VALUES ('UPGRADE_TEST',now());
          INSERT INTO "Usuario"(nombre,email,"passwordHash",activo,"rolId","updatedAt")
            SELECT 'Usuario de ensayo','upgrade@example.invalid','disabled-test',false,id,now() FROM "Rol" WHERE nombre='UPGRADE_TEST';
          INSERT INTO "BusquedaGuardada"("usuarioId",nombre,"queryJson","updatedAt")
            SELECT id,'Consulta original','{"q":"daños"}',now() FROM "Usuario" WHERE email='upgrade@example.invalid';
          INSERT INTO "InstitutoJuridico"(nombre,"updatedAt") VALUES ('Instituto de prueba',now());`);
      }
      const preserved = await rows(`SELECT b."queryJson"->>'q' AS term, u.activo FROM "BusquedaGuardada" b
        JOIN "Usuario" u ON u.id=b."usuarioId" JOIN "Rol" r ON u."rolId"=r.id
        WHERE r.nombre='UPGRADE_TEST' AND b.nombre='Consulta original'`);
      assert.deepEqual(preserved, [{term:'daños',activo:false}]);
      if (next >= 42) {
        assert.deepEqual(await rows('SELECT "lastNewCount","alertasActivas","lastViewedAt" FROM "BusquedaGuardada"'),
          [{ lastNewCount:0,alertasActivas:true,lastViewedAt:null }]);
        assert.deepEqual(await rows('SELECT "estadoValidacion" FROM "InstitutoJuridico"'), [{estadoValidacion:'PENDIENTE_REVISION'}]);
      }
      if (next >= 43) assert.deepEqual(await rows('SELECT "sessionVersion" FROM "Usuario"'), [{sessionVersion:0}]);
      if (next >= 44) {
        const state=await rows(`SELECT table_name,column_name FROM information_schema.columns
          WHERE table_schema='public' AND
           ((table_name='WorkspaceOcrPage' AND column_name IN ('reviewedById','reviewedAt','machineText','revision'))
             OR (table_name='SourceScanRun' AND column_name IN ('requestedById','attempt','leaseToken','leaseExpiresAt'))
             OR (table_name='PersonalDocumentArchive' AND column_name IN ('ownerUserId','documentId','folderId','archivedAt','uploadedById')))`);
        assert.equal(state.length,13);
      }
      measurements.push({from:count,to:next,elapsed:Date.now()-start,checksums:applied.length,fixturePreserved:true});
      count = next;
    }
    fs.writeFileSync(path.join(env.RUNNER_TEMP,'galilei-measurements','upgrade.json'),
      JSON.stringify({sha:env.GITHUB_SHA,measurements},null,2));
    console.log('HOSTED_MIGRATION_CHECKS', JSON.stringify(measurements));
  } finally {
    await pg.end();
    fs.unlinkSync(config);
  }
};
