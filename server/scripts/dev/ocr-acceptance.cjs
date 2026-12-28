'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const [partition,out]=process.argv.slice(2);
const read=version=>JSON.parse(fs.readFileSync(path.join(out,partition+'-'+version+'.json'),'utf8'));
const before=read('baseline'),after=read('candidate');
const mean=(rows,field)=>rows.reduce((total,row)=>total+row[field],0)/rows.length;
assert.equal(before.pages.length,40);
assert.equal(after.pages.length,before.pages.length);
for(const [i,current] of after.pages.entries()){
  const prior=before.pages[i];
  for(const key of ['document','page','sha256','referenceSha256'])assert.equal(current[key],prior[key]);
  assert.ok(current.attempts<=2);
  if(current.ref.kind==='native')assert.equal(current.attempts,0);
  if(current.ref.kind==='illegible')assert.ok(current.review,'unflagged illegible page');
  if(current.wer>=0.2||current.cer>=0.1)assert.ok(current.review,'high error rate without warning');
  if(/^(clean|high|low|rotate|columns)/u.test(current.ref.kind)){
    assert.ok(current.order,current.ref.kind);
    assert.ok(current.cer < (current.ref.kind==='clean'?0.02:0.1),current.ref.kind);
  }
}
for(const field of ['cer','wer']){
  const baseline=mean(before.pages,field),candidate=mean(after.pages,field);
  console.log('OCR_COMPARISON',partition,field,baseline,candidate);
  assert.ok(candidate<baseline*0.6,'insufficient relative improvement');
}
if(partition==='reserved'&&process.platform==='linux'){
  const {verifyReservedLinux}=require('./ocr-maintenance-gate.cjs');
  console.log('OCR_CERTIFIED_RESERVE',JSON.stringify(verifyReservedLinux(after)));
}
