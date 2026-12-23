'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const sqlite = require('sqlite');
const sqlite3 = require('sqlite3');

function manifestFor(resolveFrom, name) {
  let directory = path.dirname(resolveFrom.resolve(name));
  for (;;) {
    const packagePath = path.join(directory, 'package.json');
    if (existsSync(packagePath)) {
      const manifest = JSON.parse(readFileSync(packagePath, 'utf8'));
      if (manifest.name === name) return { manifest, packagePath };
    }
    const parent = path.dirname(directory);
    if (parent === directory) throw new Error(`Could not resolve package metadata: ${name}`);
    directory = parent;
  }
}

async function certify() {
  assert.equal(process.env.GITHUB_ACTIONS, 'true');
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
  const mode = process.argv[2];
  assert.ok(['prebuilt', 'source'].includes(mode));
  const sqliteManifest = require.resolve('sqlite3/package.json');
  const sqliteRoot = path.dirname(sqliteManifest);
  const sqliteRequire = createRequire(sqliteManifest);
  const { manifest: gyp, packagePath: gypManifest } = manifestFor(sqliteRequire, 'node-gyp');
  const sqliteTar = manifestFor(sqliteRequire, 'tar').manifest.version;
  const compilerTar = manifestFor(createRequire(gypManifest), 'tar').manifest.version;

  assert.equal(gyp.version, '13.2.0');
  assert.equal(sqliteTar, '8.1.12');
  assert.equal(compilerTar, sqliteTar);
  assert.equal(
    existsSync(path.join(sqliteRoot, 'build', 'config.gypi')), mode === 'source',
    'Only the source build should have a node-gyp configuration',
  );
  const binding = Object.keys(require.cache).find((entry) =>
    entry.endsWith(path.sep + 'node_sqlite3.node'),
  );
  assert.ok(binding && path.relative(sqliteRoot, binding).startsWith(`build${path.sep}`));

  const directory = mkdtempSync(path.join(process.env.RUNNER_TEMP, 'galilei-native-sqlite-'));
  try {
    // The upstream build uses this exact script on its bundled SQLite source archive.
    const deps = path.join(sqliteRoot, 'deps');
    const archive = 'sqlite-autoconf-3520000';
    execFileSync(process.execPath, [
      path.join(deps, 'extract.js'),
      path.join(deps, `${archive}.tar.gz`),
      directory,
    ]);
    assert.ok(existsSync(path.join(directory, archive, 'sqlite3.c')), 'SQLite source archive was not extracted');
    assert.equal(
      existsSync(path.join(directory, archive, 'VERSION')), false,
      'The upstream extractor must remove the conflicting VERSION file after extraction',
    );

    const dbPath = path.join(directory, 'synthetic.sqlite');
    const writer = await sqlite.open({ filename: dbPath, driver: sqlite3.Database });
    try {
      await writer.exec('CREATE TABLE documents (id INTEGER PRIMARY KEY, title TEXT NOT NULL)');
      await writer.run('INSERT INTO documents VALUES (?, ?), (?, ?)', 1, 'daños', 2, 'niñez');
    } finally {
      await writer.close();
    }
    const reader = await sqlite.open({
      filename: dbPath, driver: sqlite3.Database, mode: sqlite3.OPEN_READONLY,
    });
    try {
      const rows = await reader.all('SELECT title FROM documents ORDER BY id LIMIT ? OFFSET ?', 1, 1);
      assert.deepEqual(rows, [{ title: 'niñez' }]);
      assert.deepEqual(await reader.all('SELECT id FROM documents WHERE title = ?', 'daños'), [{ id: 1 }]);
      assert.deepEqual(await reader.all('SELECT id FROM documents WHERE title = ?', '%'), []);
    } finally {
      await reader.close();
    }
    console.log('NATIVE_SQLITE=PASS', JSON.stringify({
      platform: process.platform, mode, sqlite: sqlite3.VERSION, nodeGyp: gyp.version, tar: sqliteTar,
    }));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

certify().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
