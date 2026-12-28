'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// The paired comparison uses a much older processor. Also compare the
// reserved partition with the Linux measurements shipped with 3b23815.
function certifiedDocuments() {
  const file = path.join(__dirname, '../../../docs/integracion/final-maintenance/ocr-linux-documentos.csv');
  const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/u);
  const byId = new Map();
  for (const line of lines.slice(1)) {
    if (!line.startsWith('"reserved","candidate",')) continue;
    const columns = line.slice(1,-1).split('","');
    assert.equal(columns.length,21);
    const id = columns[2], digest = columns.at(-1);
    assert.match(digest,/^[0-9a-f]{64}$/u);
    assert(!byId.has(id));
    byId.set(id,digest);
  }
  assert.equal(byId.size,10);
  return byId;
}

function verifyReservedLinux(candidate) {
  assert.equal(candidate.platform,'linux');
  assert.equal(candidate.version,'candidate');
  assert.equal(candidate.partition,'reserved');
  assert.equal(candidate.pages.length,40);
  const byId=certifiedDocuments();
  const seen=new Set();
  for(const row of candidate.pages) {
    assert.ok(byId.has(row.document));
    assert.equal(row.sha256,byId.get(row.document),'different Linux OCR original '+row.document);
    assert.ok(Number.isInteger(row.page)&&row.page>=1&&row.page<=4);
    const key=row.document+'-'+row.page;
    assert(!seen.has(key),'duplicate page '+key);
    seen.add(key);
    for(const field of ['cer','wer'])assert(Number.isFinite(row[field])&&row[field]>=0);
    if(row.ref.kind==='illegible') {
      assert.equal(row.rejected,'OCR_LOW_QUALITY');
      assert.equal(row.text,'');
      assert.equal(row.review,true);
    } else {
      assert.equal(row.rejected,null);
      assert(row.text.trim().length);
    }
  }
  const count=key=>candidate.pages.filter(row=>row[key]).length;
  const pct=key=>Number((100*candidate.pages.reduce((n,row)=>n+row[key],0)/40).toFixed(3));
  const scores={cer:pct('cer'),wer:pct('wer'),date:count('date'),docket:count('docket'),
    name:count('name'),phrase:count('phrase'),order:count('order'),rejected:count('rejected')};
  assert.equal(scores.rejected,2);
  assert.ok(scores.cer<=5.077,'CER above certified Linux reserve '+scores.cer);
  assert.ok(scores.wer<=5.497,'WER above certified Linux reserve '+scores.wer);
  for(const key of ['date','docket','name','order'])assert.ok(scores[key]>=38,key+' below 38/40');
  assert.ok(scores.phrase>=37,'phrase below 37/40');
  assert.equal(candidate.pages.reduce((n,row)=>n+row.inversions,0),0);
  return scores;
}
module.exports={certifiedDocuments,verifyReservedLinux};
