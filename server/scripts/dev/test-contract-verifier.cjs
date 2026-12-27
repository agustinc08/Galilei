'use strict';
// Negative controls for the verifier, never written to the live evidence directory.
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'verifier-'));
const script = path.join(__dirname,'http-contract-inventory.cjs');
const options = { env:{...process.env,GITHUB_SHA:'synthetic-check'}, encoding:'utf8',maxBuffer:32*1024*1024 };
const read = (...args) => JSON.parse(execFileSync(process.execPath,[script,...args],options));
const fixture = (name, text) => {
  const file = path.join(temp,name);
  fs.writeFileSync(file,text);
  return file;
};
const { policy } = require('./preservation-contract.cjs');
const roles = Object.values(require('../../dist/src/auth/constants').ROLES);
const paths = {}, items = [];
const hash = require('node:crypto').createHash('sha256').update('test').digest('hex');
const image = {pdf:hash,metadata:hash,references:hash,audit:hash,fileCount:1,linkCount:1,uploadCount:1};
function materialize() {
  const file = fixture('input.ndjson',items.map(i=>JSON.stringify(i)).join('\n'));
  return read('--jest',file,'--openapi',fixture('api.json',JSON.stringify({paths})));
}
function check(name, inventory, ok = false) {
  const file = fixture('inventory.json',JSON.stringify(inventory));
  const result = spawnSync(process.execPath,[script,'--check-coverage',file],options);
  assert.equal(result.status,ok ? 0 : 1,result.stderr);
  assert.match(ok ? result.stdout : result.stderr,ok ? /HTTP_ACL_GATE=PASS/u : /HTTP_ACL_GATE=FAIL/u);
  console.log('VERIFIER_CONTROL_PASS',name);
}
try {
  for (const r of read().routes) {
    (paths[r.url] ??= {})[r.method.toLowerCase()] = r.policy ?
      {'x-galilei-contract':policy,responses:{400:{},401:{},403:{},409:{}}} : {responses:{200:{}}};
    const add = (code, role = null, permission = null, preservation = undefined) => items.push({
      id:(permission ? 'ACL-' : '')+items.length, method:r.method, route:r.url, expected:[code],
      observed:code, role, permission, preservation, resourceState:'retained',
      kind:'http-integration', suite:'scripts/dev/hosted-contracts.cjs',
      environment:'hosted-nest-appmodule-postgresql-v4', test:'synthetic control',
    });
    if (r.inputs.length) add(400,r.policy?'ADMIN':null);
    if (r.public) add(200);
    else {
      add(401,'ANONYMOUS','DENY');
      for (const role of roles) {
        if (r.roles.length && !r.roles.includes('ROLES.'+role)) add(403,role,'DENY');
        else if (r.policy) add(409,role,'REACH_POLICY',{policy,reason:'provenance',before:image,after:image});
        else add(200,role,'ALLOW');
      }
    }
  }
  const good = materialize();
  check('full',good,true);
  assert.equal(good.summary.withoutPositiveHttp,1);
  const normal = items.find(i=>!i.role && i.observed===200);
  for (const code of [409,404]) {
    Object.assign(normal,{observed:code,expected:[code]});
    check('ordinary with only '+code,materialize());
  }
  Object.assign(normal,{observed:200,expected:[200]});
  const proof = items.find(i=>i.preservation);
  const saved = proof.preservation;
  delete proof.preservation;
  check('unproved conflict',materialize());
  proof.preservation = saved;
  const index = items.findIndex(i=>i.permission==='ALLOW');
  const [allow] = items.splice(index,1);
  check('missing admitted role',materialize());
  items.splice(index,0,allow);
  for (const [label,change] of [
    ['missing route',r=>r.routes.pop()],
    ['missing exclusion',(_,r)=>r.executedCases.splice(r.executedCases.findIndex(e=>e.observed===403),1)],
    ['missing runtime declaration',(_,r)=>delete r.runtimePolicy],
    ['false positive summary',r=>r.summary.withoutPositiveHttp=0],
    ['different PDF',(_,r)=>r.executedCases.find(e=>e.preservation).preservation.after.pdf='0'.repeat(64)],
    ['lost link',(_,r)=>r.executedCases.find(e=>e.preservation).preservation.after.linkCount=0],
  ]) {
    const copy = structuredClone(good);
    change(copy,copy.routes.find(r=>r.policy));
    check(label,copy);
  }
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
