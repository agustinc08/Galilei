'use strict';

// No URL, credentials, rate or target can be supplied by a caller. Only used
// after hosted-contracts has checked the Nest server, cluster and storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Client } = require('@opensearch-project/opensearch');
const pg = require('pg');
const request = require('supertest');
const { distribution } = require('./hosted-capacity.cjs');

module.exports = async function measureSessions({ server, tokens, root, authStart }) {
  const env = process.env;
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.BJC_DEPLOYMENT_ENV, 'development');
  assert.equal(server.address().address, '127.0.0.1');
  assert.equal(env.OPENSEARCH_NODE, 'http://127.0.0.1:19239');
  assert.equal(env.OPENSEARCH_INDEX_ALIAS, 'galilei-ci-browser-active');
  assert.equal(path.dirname(root), fs.realpathSync(env.RUNNER_TEMP));
  assert.equal(fs.realpathSync(env.BJC_CORPUS_STORAGE_PATH), path.join(root, 'browser-storage'));
  assert.ok(/^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_from38$/u.test(env.DATABASE_URL));
  const db = new pg.Client({ connectionString: env.DATABASE_URL });
  const search = new Client({ node: env.OPENSEARCH_NODE });
  const report = {
    sha: env.GITHUB_SHA, cpuCount: os.availableParallelism(), totalRam: os.totalmem(),
    model: os.cpus()[0].model, runs: [], stopped: null,
  };
  const persist = () => fs.writeFileSync(path.join(env.RUNNER_TEMP, 'galilei-measurements', 'sessions.json'),
    JSON.stringify(report, null, 2));
  await db.connect();
  try {
    assert.equal(fs.realpathSync((await db.query("SELECT current_setting('data_directory') AS dir")).rows[0].dir), path.join(root, 'pgdata'));
    assert.equal((await search.info()).body.cluster_name, 'galilei-hosted-test');
    const client = request(server);
    const sessions = [];
    const auth = (req, token) => req.set('Authorization', 'Bearer ' + token).timeout(15000);
    const admin = async (url, body, multipart) => {
      const req = body || multipart ? client.post('/api/' + url) : client.get('/api/' + url);
      if (multipart) multipart(req);
      if (body) req.send(body);
      const res = await auth(req, tokens.get('ADMIN'));
      assert.equal(res.status, body || multipart ? 201 : 200);
      return res.body;
    };
    const { id } = await admin('workspaces', { name: 'Carga de sesiones TEST', code: 'CAPACITY-TEST', type: 'SALA' });
    const space = 'workspaces/' + id;
    const pdf = fs.readFileSync('src/corpus/fixtures/sprint154a1-ten-pages.pdf');
    const upload = await admin(space + '/documents/upload', null, (q) => q.attach('files', pdf, 'Tomo TEST.pdf'));
    const docId = upload.results[0].documentId;
    assert.ok(docId);
    const doc = space + '/documents/' + docId;
    const rolId = (await admin('roles')).data.find((r) => r.nombre === 'JURISPRUDENCIA').id;
    const prepare = async (n) => {
      while (sessions.length < n) {
        const account = { email: 'capacity-' + sessions.length + '@example.invalid', password: randomUUID() };
        const user = await admin('usuarios', { ...account, nombre: 'Perfil sintético', rolId });
        await admin(space + '/members', { role: 'EDITOR', userId: user.data.id, active: true });
        const session = await client.post('/api/auth/login').send(account).timeout(20000);
        assert.equal(session.status, 201);
        assert.equal(session.body.user.id, user.data.id);
        sessions.push(session.body.accessToken);
      }
      assert.equal(new Set(sessions).size, n);
    };
    const { getPrismaPoolDiagnostics } = require('../../dist/src/prisma/create-prisma-client');
    const sample = async () => {
      const row = (await db.query(`SELECT
        (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS connections,
        (SELECT count(*)::int FROM "WorkspaceOcrJob" WHERE status IN ('PENDING','PROCESSING')) AS pending,
        (SELECT coalesce(round(extract(epoch FROM max(now()-"createdAt"))),0)::int FROM "WorkspaceOcrJob" WHERE status='PENDING') AS oldest,
        deadlocks, temp_bytes FROM pg_stat_database WHERE datname=current_database()`)).rows[0];
      const { body } = await search.nodes.stats({ metric: 'jvm,process,fs' });
      const node = Object.values(body.nodes)[0];
      const drive = fs.statfsSync(root);
      return { ...row, pool:getPrismaPoolDiagnostics(), freeDisk: drive.bavail * drive.bsize, freeRam: os.freemem(),
        node: process.memoryUsage(), cpu: process.cpuUsage(), searchHeapPct: node.jvm.mem.heap_used_percent,
        searchCpuMs: node.process.cpu.total_in_millis, io: node.fs.io_stats?.total,
        pgSizeBytes: +(await db.query('SELECT pg_database_size(current_database()) AS bytes')).rows[0].bytes };
    };
    const profiles = [
      ['simple', 'busqueda/simple?query=responsabilidad'],
      ['metadata', doc + '?pageNumber=1'],
      ['folder', space + '/documents?page=1&pageSize=20'],
      ['advanced', 'busqueda/avanzada?q=civil&operador=AND&page=1&pageSize=10'],
      ['workspace', space + '/search/names?q=Tomo'],
      ['session', 'auth/me'],
      ['activity', space + '/activity'],
      ['pdf', doc + '/file?download=true'],
      ['memberships', 'workspaces/mine'],
      ['matches', doc + '/matches?q=NATIVE'],
      ['advanced', 'busqueda/avanzada?q=contratos&page=1&pageSize=10'],
      ['metadata', doc + '?pageNumber=2'],
      ['folders', space + '/folders'],
    ];
    const pressure = (s) => s.freeRam < 512 * 1024 ** 2 || s.freeDisk < 2 * 1024 ** 3 || s.searchHeapPct >= 90;
    const trial = async (mode, n, count) => {
      const before = await sample();
      if (pressure(before)) { report.stopped = 'resource guard'; persist(); return false; }
      const values = [], statuses = {}, times = {};
      let inFlight = 0, peak = 0;
      const poolPeak = {active:0,waiting:0,total:0};
      const observePool = () => {
        const pool = getPrismaPoolDiagnostics();
        if(pool) for(const key of Object.keys(poolPeak)) poolPeak[key] = Math.max(poolPeak[key],pool[key]);
      };
      const started = performance.now();
      const one = async (i) => {
        const [name, url] = profiles[i % profiles.length];
        const time = performance.now();
        inFlight++;
        peak = Math.max(inFlight, peak);
        try {
          const res = await auth(client.get('/api/' + url), sessions[i % n]);
          statuses[res.status] = (statuses[res.status] || 0) + 1;
          if (res.status === 200 && name === 'pdf') assert.ok(pdf.equals(res.body));
          if (res.status === 200 && name === 'metadata') assert.equal(res.body.id, docId);
        } finally {
          observePool();
          const ms = performance.now() - time;
          inFlight--;
          values.push(ms);
          (times[name] ??= []).push(ms);
        }
      };
      let missed = 0;
      if (mode === 'burst') {
        for (let start = 0; start < count; start += n) {
          await Promise.all(Array.from({ length: Math.min(n, count - start) }, (_, i) => one(start + i)));
          if (values.some((ms) => ms > 5000) || statuses[200] !== values.length) break;
        }
      } else {
        // Fixed offered load of 20 requests/s. Account for backpressure instead of adding unbounded requests.
        await new Promise((resolve, reject) => {
          const active = new Map();
          let next = 0, failed;
          const timer = setInterval(() => {
            if (next === count || failed || missed > 0) {
              clearInterval(timer);
              Promise.allSettled(active.values()).then(() => failed ? reject(failed) : resolve());
              return;
            }
            const session = next % n;
            if (active.has(session)) { missed++; return; }
            active.set(session, one(next++).catch((err) => { failed = err; }).finally(() => active.delete(session)));
          }, 50);
        });
      }
      const elapsed = performance.now() - started;
      const after = await sample();
      const errors = values.length - (statuses[200] ?? 0);
      const row = { mode, n, peak, poolPeak, missed, elapsedMs: Math.round(elapsed), errors, statuses,
        ...distribution(values, elapsed), before, after, byProfile: Object.fromEntries(Object.entries(times)
          .map(([name, samples]) => [name, distribution(samples, elapsed)])) };
      report.runs.push(row);
      const accepted = row.p95 <= 1000 && row.max < 5000 && !errors && !missed && values.length === count &&
        !pressure(after) && after.deadlocks === before.deadlocks;
      if (!accepted) {
        report.stopped = 'limit at ' + mode + '/' + n;
        report.reasons = { p95: row.p95, max: row.max, errors, missed, samples: values.length, expected: count,
          pressure: pressure(after), newDeadlocks: after.deadlocks - before.deadlocks };
      }
      console.log('HOSTED_USER_TRIAL', JSON.stringify({ mode, n, peak, samples: row.samples, errors, missed,
        p95: row.p95, accepted }));
      persist();
      if (errors) throw new Error('Unexpected application response in hosted session test');
      return accepted;
    };
    for (const n of [1, 5, 10, 25]) {
      await prepare(n);
      if (!await trial('burst', n, Math.max(26, n * 4))) return;
    }
    for (let block = 0; block < 4; block++) {
      if (!await trial('steady', 25, 600)) return;
    }
    await prepare(50);
    if (!await trial('burst', 50, 200)) return;
    // A full minute with 50 sessions measures a sustained load after the
    // burst, including the next login window without changing throttles.
    if (!await trial('steady', 50, 1200)) return;
    const headroom = await sample();
    if (headroom.freeRam < 2 * 1024 ** 3 || headroom.searchHeapPct >= 80 ||
        headroom.freeDisk < 4 * 1024 ** 3 || headroom.pending > 0) {
      report.stopped = 'insufficient headroom for 100';
      persist();
      return;
    }
    await prepare(100);
    if (!await trial('burst', 100, 400)) return;
    // 50 additional accounts per full steady-state window keeps all login
    // quotas in force. The 15% latency reserve is a stop rule, not an SLA.
    assert.equal(env.JWT_EXPIRES_IN, '10m');
    assert.ok(Number.isFinite(authStart));
    for (const n of [150, 200, 250, 300, 350, 400, 450, 500]) {
      const last = report.runs.at(-1);
      // Preserve the original ten-minute login, including the final logout checks.
      // Budget a minute of real traffic, setup and 45 s for the remaining checks.
      if (performance.now() - authStart > 480000) {
        report.stopped = 'session lifetime reserve before ' + n;
        persist();
        return;
      }
      if (n > 250 && (!last.poolPeak.total || last.poolPeak.waiting >= last.poolPeak.total)) {
        report.stopped = 'pool pressure before ' + n;
        persist();
        return;
      }
      if (last.p95 * n / last.n > 850 || last.after.node.rss > 1.5 * 1024 ** 3) {
        report.stopped = 'latency or memory reserve before ' + n;
        persist();
        return;
      }
      if (!await trial('steady', n - 50, 1200)) return;
      const state = await sample();
      if (state.freeRam < 2 * 1024 ** 3 || state.freeDisk < 4 * 1024 ** 3 ||
          state.searchHeapPct >= 80 || state.pending || state.pool?.waiting) {
        report.stopped = 'resource reserve before ' + n;
        persist();
        return;
      }
      await prepare(n);
      if (!await trial('burst',n,4*n)) return;
    }
    report.stopped = '500-session ceiling of the isolated 4-vCPU trial';
    persist();
  } finally {
    await db.end();
    await search.close();
  }
};
