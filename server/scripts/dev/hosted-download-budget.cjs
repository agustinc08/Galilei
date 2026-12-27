'use strict';
const assert = require('node:assert/strict');
const { setTimeout: pause } = require('node:timers/promises');

// Schedule before the request. Never issue a retry or accept an unexpected status.
module.exports = function downloadBudget(classify, now = Date.now, sleep = pause) {
  const actors = new Map();
  return async (actor, method, path) => {
    if (!actor || classify({method, path}) !== 'download') return;
    const recent = actors.get(actor) ?? [];
    actors.set(actor, recent);
    while (recent.length >= 8) {
      const remaining = recent[0] + 60500 - now();
      if (remaining > 0) await sleep(remaining);
      else recent.shift();
    }
    recent.push(now());
  };
};

if (require.main === module) {
  const { classifyRequest } = require('../../dist/src/rate-limit.middleware');
  let time = 0;
  const wait = module.exports(classifyRequest, () => time, async ms => { time += ms; });
  const sample = ['/api/personal/documents/a/file','/api/workspaces/w/documents/b/file',
    '/api/corpus/documents/c/file','/api/sentencias/123/pdf'];
  (async () => {
    for (let i = 0; i < 8; i++) await wait(1, 'GET', sample[i % 4]);
    await wait(2, 'GET', sample[2]);
    await wait(1, 'GET', '/api/personal/documents');
    assert.equal(time,0);
    await wait(1,'GET',sample[0]);
    assert.equal(time,60500);
    console.log('DOWNLOAD_BUDGET=PASS independent_users=true paths=4');
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
