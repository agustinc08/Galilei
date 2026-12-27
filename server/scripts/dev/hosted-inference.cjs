'use strict';

const assert = require('node:assert/strict');
const { execFile, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');

const release = '0.40.26';
const digest = 'af4d3fd9162092b20626fcf1c28903d45fffe4b32a58a10343121467122a802d';
const models = {
  'smollm2:135m': '9077fe9d2ae1a4a41a868836b56b8163731a8fe16621397028c2c76f838c6907',
  'all-minilm:22m': '1b226e2802dbb772b5fc32a58f103ca1804ef7501331012de126ab22f67475ef',
};

// Isolated local model runtime. No host installation, home directory, repository
// checkout, application environment, password or API key is passed to the model.
module.exports = async function inference(test) {
  const env = process.env;
  assert.equal(process.platform, 'linux');
  assert.equal(process.arch, 'x64');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.BJC_DEPLOYMENT_ENV, 'development');
  assert.equal(env.OLLAMA_BASE_URL, 'http://127.0.0.1:11434');
  assert.equal(env.OLLAMA_GENERATION_MODEL, 'galilei-test');
  assert.equal(env.OLLAMA_EMBEDDING_MODEL, 'all-minilm:22m');
  const root = fs.realpathSync(env.BJC_QA_ROOT);
  assert.equal(path.dirname(root), fs.realpathSync(env.RUNNER_TEMP));
  assert.match(path.basename(root), /^galilei-test\.[a-z0-9]+$/iu);
  const cwd = fs.mkdtempSync(path.join(root, 'inference-'));
  const disk = fs.statfsSync(cwd);
  assert.ok(disk.bavail * disk.bsize > 10 * 1024 ** 3);
  const executable = path.join(cwd, 'bin', 'ollama');
  const options = { cwd, env: {
    HOME: cwd, TMPDIR: cwd, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', OLLAMA_NO_CLOUD: '1',
    OLLAMA_HOST: '127.0.0.1:11434', OLLAMA_MODELS: path.join(cwd, 'models'), OLLAMA_NUM_PARALLEL: '1',
    OLLAMA_MAX_LOADED_MODELS: '2', OLLAMA_KEEP_ALIVE: '30s',
  } };
  const run = (tool, args, timeout = 180000) => promisify(execFile)(tool, args, {
    ...options, timeout, maxBuffer: 4 * 1024 ** 2,
  });
  const archive = path.join(cwd, 'runtime.tar.zst');
  await run('/usr/bin/curl', ['--fail', '--silent', '--location', '--proto', '=https', '--max-time', '165',
    'https://github.com/ollama/ollama/releases/download/v' + release + '/ollama-linux-amd64.tar.zst', '-o', archive]);
  const sum = createHash('sha256');
  for await (const part of fs.createReadStream(archive)) sum.update(part);
  assert.equal(sum.digest('hex'), digest);
  await run('/usr/bin/tar', ['--zstd', '--no-same-owner', '-xf', archive]);
  assert.equal(fs.realpathSync(executable), executable);
  const service = spawn(executable, ['serve'], { ...options, stdio: 'ignore' });
  try {
    await run('/usr/bin/curl', ['-fsS', '--noproxy', '*', '--retry', '10', '--retry-delay', '1', '--retry-connrefused',
      '--max-time', '2', env.OLLAMA_BASE_URL + '/api/version'], 30000);
    assert.equal(service.exitCode, null);
    for (const [model, expected] of Object.entries(models)) {
      await run(executable, ['pull', model]);
      const res = await fetch(env.OLLAMA_BASE_URL + '/api/tags', { signal: AbortSignal.timeout(4000) });
      const data = await res.json();
      assert.equal(data.models.find((item) => item.name === model)?.digest, expected);
    }
    fs.writeFileSync(path.join(cwd, 'Modelfile'), 'FROM smollm2:135m\nPARAMETER num_predict 128\nPARAMETER seed 42\n');
    await run(executable, ['create', 'galilei-test', '-f', 'Modelfile']);
    console.log('HOSTED_MODEL_READY', release, Object.keys(models).join(','), 'inference=local');
    await test();
  } finally {
    if (service.exitCode === null && service.signalCode === null) {
      const exited = once(service, 'exit');
      service.kill('SIGTERM');
      await exited;
    }
  }
};
