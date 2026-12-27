'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { distribution } = require('./hosted-capacity.cjs');
const { getPrismaPoolDiagnostics } = require('../../dist/src/prisma/create-prisma-client');
const GiB = 1024 ** 3;
function counters(){
  const rows=fs.readFileSync('/proc/diskstats','utf8').trim().split('\n').map(r=>r.trim().split(/\s+/u))
    .filter(r=>/^(sd[a-z]+|vd[a-z]+|nvme\d+n\d+)$/u.test(r[2]));
  return rows.reduce((s,r)=>({count:s.count+Number(r[3])+Number(r[7]),ms:s.ms+Number(r[6])+Number(r[10])}),{count:0,ms:0});
}
function observe(root,db,search){
  let previous=counters();
  const start=performance.now();
  return async function snapshot(){
    const {rows:[row]}=await db.query(`SELECT
      (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database()) connections,
      (SELECT count(*)::int FROM pg_stat_activity WHERE datname=current_database() AND state='idle in transaction') idle_tx,
      (SELECT count(*)::int FROM pg_locks WHERE NOT granted) blocked,
      (SELECT count(*)::int FROM "WorkspaceOcrJob" WHERE status IN ('PENDING','RUNNING')) pending,
      (SELECT count(*)::int FROM "WorkspaceOcrJob" WHERE status='COMPLETE') complete,
      (SELECT count(*)::int FROM "WorkspaceOcrJob" WHERE status='FAILED') failed,
      deadlocks::int FROM pg_stat_database WHERE datname=current_database()`);
    const {body}=await search.nodes.stats({metric:'process,jvm'});
    assert.equal(body.cluster_name,'galilei-hosted-test');
    const node=Object.values(body.nodes)[0];
    const status=fs.readFileSync('/proc/'+Number(process.env.GALILEI_HOSTED_SEARCH_PID)+'/status','utf8');
    const rss=Number(/^VmRSS:\s+(\d+)/mu.exec(status)[1])*1024;
    const memory=process.memoryUsage(),drive=fs.statfsSync(root),disk=counters();
    const wait=disk.count>previous.count?(disk.ms-previous.ms)/(disk.count-previous.count):null;
    previous=disk;
    const temp=fs.readdirSync(path.join(root,'ocr'),{recursive:true,withFileTypes:true});
    const bytes=temp.reduce((s,f)=>s+(f.isFile()?fs.statSync(path.join(f.parentPath,f.name),{throwIfNoEntry:false})?.size??0:0),0);
    const cpu=process.cpuUsage();
    return {...row,ms:Math.round(performance.now()-start),processCpuMs:(cpu.user+cpu.system)/1000,
      pool:getPrismaPoolDiagnostics(),nodeRss:memory.rss,heap:memory.heapUsed,freeRam:os.freemem(),
      freeDisk:drive.bavail*drive.bsize,temporaryBytes:bytes,temporaryEntries:temp.length,diskAwaitMs:wait,
      searchRss:rss,searchCpuMs:node.process.cpu.total_in_millis,searchHeap:node.jvm.mem.heap_used_in_bytes,
      searchHeapPct:node.jvm.mem.heap_used_percent};
  };
}
function summarize(rows,ms){
  if(!rows.length) return null;
  const stats=distribution(rows.map(r=>r.ms),ms);
  return {...stats,errors:rows.filter(r=>!r.ok).length,timeouts:rows.filter(r=>r.timeout).length,
    peak:Math.max(...rows.map(r=>r.concurrent)),maxPoolWait:Math.max(...rows.map(r=>r.poolWait)),
    byAction:Object.fromEntries([...new Set(rows.map(r=>r.name))].map(k=>[k,
      distribution(rows.filter(r=>r.name===k).map(r=>r.ms),ms)]))};
}
const limits={p95:1000,max:5000,availableRam:GiB/2,availableDisk:2*GiB,heapPercent:90,
  rssDrift:256*1024**2,heapDrift:96*1024**2,searchP95Floor:200,searchRatio:2,
  errors:0,timeouts:0,deadlocks:0,stuckJobs:0,temporaryFilesAfterIdle:0};
function safe(s){
  return s.freeRam>limits.availableRam && s.freeDisk>limits.availableDisk && s.searchHeapPct<limits.heapPercent &&
    !s.deadlocks && !s.failed && s.pending<=2 && s.nodeRss<1.5*GiB;
}
function certify(report){
  const {summary,initial,idle,early,late,minutes,series}=report;
  assert.ok(summary && summary.samples>=minutes*90);
  assert.ok(report.elapsedMs>=minutes*60000);
  assert.equal(summary.errors,0);
  assert.equal(summary.timeouts,0);
  assert.ok(summary.p95<=limits.p95 && summary.max<limits.max);
  const from=series[Math.floor(series.length/6)];
  assert.ok(idle.heap-from.heap<=limits.heapDrift && idle.nodeRss-from.nodeRss<=limits.rssDrift);
  for(const key of ['simple','advanced'])assert.ok(late.byAction[key].p95<=Math.max(limits.searchP95Floor,early.byAction[key].p95*limits.searchRatio));
  for(const key of ['logout','login','edit','download','status','ocr','upload','administration','folder','advanced','simple','metadata'])
    assert.ok(summary.byAction[key]?.samples>0,'Missing workload: '+key);
  assert.equal(idle.pending+idle.failed+idle.deadlocks+idle.blocked+idle.idle_tx+idle.temporaryEntries,0);
  assert.equal(idle.complete,minutes);
  assert.equal(idle.pool.waiting,0);
  assert.ok(idle.connections<=initial.connections+idle.pool.max);
}
module.exports={summarize,observe,safe,certify,limits};
