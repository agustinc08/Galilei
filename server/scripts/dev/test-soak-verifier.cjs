'use strict';
const assert=require('node:assert/strict');
const {certify,summarize,safe}=require('./hosted-soak-metrics.cjs');
const actions=['logout','login','edit','download','status','ocr','upload','administration','folder','advanced','simple','metadata'];
const summary=summarize(Array.from({length:3000},(_,i)=>({name:actions[i%actions.length],ok:true,ms:100,concurrent:2,poolWait:0})),1800000);
const steady={heap:1e8,nodeRss:2e8,connections:8,freeDisk:4e9,freeRam:2e9,searchHeapPct:55,blocked:0,idle_tx:0,
  pending:0,failed:0,deadlocks:0,temporaryEntries:0,complete:30,pool:{max:10,waiting:0}};
const sample={summary,minutes:30,elapsedMs:1800000,initial:steady,idle:steady,series:[steady],early:summary,late:summary};
assert.ok(safe(steady));
assert.ok(!safe({...steady,pending:3}));
certify(sample);
const corruptions=[
  {elapsedMs:1799999},{idle:{...steady,heap:4e8}},{idle:{...steady,pending:1}},
  {idle:{...steady,temporaryEntries:1}},{idle:{...steady,pool:{max:10,waiting:1}}},
  {summary:{...summary,errors:1}},{summary:{...summary,p95:1050}},
  {summary:{...summary,byAction:{...summary.byAction,upload:undefined}}},
  {late:{byAction:{simple:{p95:300},advanced:{p95:100}}}},
];
for(const failure of corruptions)assert.throws(()=>certify({...sample,...failure}),assert.AssertionError);
console.log('SOAK_CONTROLS=PASS positive=1 negative='+corruptions.length);
