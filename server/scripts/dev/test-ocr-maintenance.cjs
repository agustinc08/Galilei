'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {certifiedDocuments,verifyReservedLinux}=require('./ocr-maintenance-gate.cjs');

// In-memory unit vectors for the acceptance rules only. No process, OCR
// result, service or runner is substituted in the hosted benchmark.
function sample(){
  const pages=[];
  for(const [document,sha256] of certifiedDocuments()){
    for(let page=1;page<=4;page++){
      const unreadable=document.endsWith('-4')&&page===4;
      pages.push({document,sha256,page,ref:{kind:unreadable?'illegible':'clean'},
        review:unreadable,rejected:unreadable?'OCR_LOW_QUALITY':null,
        text:unreadable?'':'unit',cer:Number(unreadable),wer:Number(unreadable),
        date:!unreadable,docket:!unreadable,name:!unreadable,
        order:!unreadable,phrase:!unreadable,inversions:0});
    }
  }
  return {platform:'linux',partition:'reserved',version:'candidate',pages};
}
test('the ten Linux fixture digests cover 40 distinct positions',()=>{
  assert.equal(verifyReservedLinux(sample()).rejected,2);
});
for(const [name,mutate] of [
  ['omission',d=>d.pages.pop()],
  ['duplicate',d=>d.pages[1]=d.pages[0]],
  ['changed document',d=>d.pages[0].sha256='0'.repeat(64)],
  ['illegible with invented text',d=>d.pages.at(-1).text='unit'],
  ['unflagged rejection',d=>d.pages.at(-1).review=false],
  ['lost field',d=>d.pages[0].name=false],
  ['CER regression',d=>d.pages[0].cer=0.04],
  ['WER regression',d=>d.pages[0].wer=0.21],
  ['invalid distance',d=>d.pages[0].cer=NaN],
  ['inversion',d=>d.pages[0].inversions=1],
  ['lost phrases',d=>{d.pages[0].phrase=false;d.pages[1].phrase=false;}],
]){
  test('rejects '+name,()=>{
    const d=sample();
    mutate(d);
    assert.throws(()=>verifyReservedLinux(d),assert.AssertionError);
  });
}
