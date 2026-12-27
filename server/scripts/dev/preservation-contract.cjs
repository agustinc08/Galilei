'use strict';
const { isDeepStrictEqual } = require('node:util');

// This contract has no successful mutation. Adding another policy requires a
// separate proof and a deliberate change to the verifier and its tests.
const policy = 'judicial-preservation-v1';
const method = 'DELETE';
const handler = 'ArchivosController.remove';
const validDigest = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/u.test(s);
function preserved(route, cases) {
  if (route.policy !== policy || route.runtimePolicy !== policy ||
      route.method !== method || route.handler !== handler ||
      route.source !== 'src/archivos/archivos.controller.ts' || route.public ||
      !isDeepStrictEqual(route.roles, ['ROLES.ADMIN']) ||
      !isDeepStrictEqual(route.declaredResponses, ['400','401','403','409'])) return false;
  const conflicts = cases.filter(e => e.observed === 409);
  if (!conflicts.length || !cases.every(e =>
    e.role === 'ADMIN' ? [400,409].includes(e.observed) :
      e.permission === 'DENY' && e.observed === (e.role === 'ANONYMOUS' ? 401 : 403))) return false;
  return conflicts.every(e => {
    const p = e.preservation;
    return e.permission === 'REACH_POLICY' && e.scenario === 'preservation-policy' &&
      e.kind === 'http-integration' && e.role === 'ADMIN' && e.resourceState === 'retained' &&
      isDeepStrictEqual(e.expected,[409]) && p?.policy === policy &&
      p.reason === 'provenance' && isDeepStrictEqual(p.before,p.after) &&
      validDigest(p.before?.pdf) && validDigest(p.before?.metadata) &&
      validDigest(p.before?.references) && validDigest(p.before?.audit) &&
      p.before.fileCount === 1 && p.before.linkCount === 1 && p.before.uploadCount === 1;
  });
}
module.exports = { policy, preserved };
