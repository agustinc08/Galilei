'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { corpus } = require('./ocr-synthetic-corpus.cjs');
const { errorRate } = require('./hosted-ocr-quality.cjs');
const { BasicDocumentTextExtractor } = require('../../dist/src/corpus/document-text-extractor');
const sha = data => createHash('sha256').update(data).digest('hex');
const normalize = text => text.normalize('NFC').trim().toLowerCase().replace(/\s+/gu,' ');
const hz = process.platform === 'linux' ? Number(execFileSync('/usr/bin/getconf',['CLK_TCK'])) : null;
function childCpu() {
  if(!hz) return 0;
  const raw=fs.readFileSync('/proc/self/stat','utf8');
  const f=raw.slice(raw.lastIndexOf(')')+2).trim().split(/\s+/u);
  return (Number(f[13])+Number(f[14]))*1000/hz;
}
function sample(peak) {
  peak.nodeRss=Math.max(peak.nodeRss,process.memoryUsage.rss());
  let bytes=0;
  try {
    for(const f of fs.readdirSync(process.env.OCR_TEMP_DIR,{recursive:true,withFileTypes:true}))
      if(f.isFile()) bytes+=fs.statSync(path.join(f.parentPath,f.name),{throwIfNoEntry:false})?.size??0;
  } catch(e){ if(e.code!=='ENOENT') throw e; }
  peak.tempBytes=Math.max(peak.tempBytes,bytes);
  if(hz) {
    const pids=fs.readFileSync('/proc/self/task/'+process.pid+'/children','utf8').trim().split(/\s+/u);
    let rss=0;
    for(const pid of pids.filter(Boolean)) {
      try {rss+=1024*Number(/^VmRSS:\s+(\d+)/mu.exec(fs.readFileSync('/proc/'+pid+'/status','utf8'))?.[1]??0);}
      catch(e){if(!['ENOENT','ESRCH'].includes(e.code))throw e;}
    }
    peak.childRss=Math.max(peak.childRss,rss);
  }
}
function score(ref,raw){
  const expected=normalize(ref.lines.join(' ')),actual=normalize(raw);
  const positions=ref.lines.map(line=>actual.indexOf(normalize(line))).filter(n=>n>=0);
  let inversions=0;
  for(let i=0;i<positions.length;i++) for(let j=i+1;j<positions.length;j++) if(positions[j]<positions[i]) inversions++;
  const tokens=s=>s?s.split(' '):[];
  return {
    cer:errorRate([...expected],[...actual]),wer:errorRate(tokens(expected),tokens(actual)),
    chars:expected.length,words:tokens(expected).length, recognizedChars:actual.length,
    exactLines:positions.length, inversions, order:positions.length>=Math.ceil(ref.lines.length*0.6)&&!inversions,
    ...Object.fromEntries(['date','docket','name','phrase'].map(k=>[k,actual.includes(normalize(ref[k]))])),
  };
}
async function benchmark(partition,version,output){
  assert.ok(['development','reserved'].includes(partition));
  assert.ok(['baseline','candidate'].includes(version));
  const {LocalPdfOcrProcessor}=require('../../dist/src/corpus/document-local-processors'+
    (version==='baseline' && process.env.GITHUB_ACTIONS==='true'?'.reference':''));
  const processor=new LocalPdfOcrProcessor();
  const extractor=new BasicDocumentTextExtractor();
  const pages=[],documents=[];
  for(const doc of corpus(partition)){
    const hash=sha(doc.pdf);
    const docStart=performance.now();
    const extraction=await extractor.extract('test.pdf','application/pdf',doc.pdf);
    const extractionMs=performance.now()-docStart;
    assert.deepEqual(extraction.ocrRequiredPages,doc.refs.flatMap((r,i)=>r.kind==='native'?[]:[i+1]));
    for(const [i,ref] of doc.refs.entries()){
      const page=i+1, native=ref.kind==='native';
      const peak={nodeRss:0,tempBytes:0,childRss:hz?0:null};
      const start=performance.now(),cpu=process.cpuUsage(),children=childCpu();
      const interval=setInterval(()=>sample(peak),30);
      let result, rejected=null;
      try{
        result=native?extraction.pages[i]:(await processor.processPdf(doc.pdf,hash,[page],{languages:['spa'],dpi:250})).pages[0];
        assert.equal(result.pageNumber,page);
      } catch(e){
        if(e.code!=='OCR_LOW_QUALITY') throw e;
        rejected=e.code;
        result={ text:'', attempts:e.attempts };
      } finally {clearInterval(interval);}
      const durationMs=performance.now()-start;
      const usage=process.cpuUsage(cpu);
      const row={document:doc.id,page,sha256:hash,referenceSha256:sha(JSON.stringify(ref)),ref,
        ...score(ref,result.text),durationMs,nodeCpuMs:(usage.user+usage.system)/1000,
        childCpuMs:hz?childCpu()-children:null,...peak,confidence:result.confidence??null,
        attempts:result.attempts??(native?0:1),mode:result.mode??(native?'native':version==='baseline'?'4':null),
        rotation:result.rotation??null, review:Boolean(result.review||rejected),rejected, text:result.text};
      assert.equal(sha(doc.pdf),hash);
      pages.push(row);
      console.log('OCR_SAMPLE',version,doc.id,page,ref.kind,row.cer.toFixed(4),row.wer.toFixed(4),row.mode,row.rotation,row.review);
    }
    documents.push({id:doc.id,sha256:hash,bytes:doc.pdf.length,extractionMs,durationMs:performance.now()-docStart});
    assert.deepEqual(fs.readdirSync(process.env.OCR_TEMP_DIR),[]);
  }
  assert.equal(pages.length,40);
  fs.writeFileSync(path.join(output,partition+'-'+version+'.json'),JSON.stringify({
    sha:process.env.GITHUB_SHA??null,partition,version,platform:process.platform,engine:processor.identity(),pages,documents,
  },null,2));
}
if(require.main===module) benchmark(...process.argv.slice(2)).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={score,benchmark};
