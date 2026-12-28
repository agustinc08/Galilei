'use strict';
// This exercise runs after the rollback clients have stopped. Only the
// independent restore and its own synthetic fixture directory are accepted.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {fork}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:sleep}=require('node:timers/promises');
const {createHash}=require('node:crypto');
const instrument = ['victim','victim-read'].includes(process.argv[2])
  ? require('./hosted-scanner-stream.cjs')() : null;
const {PrismaService}=require('../../dist/src/prisma/prisma.service');
const {CorpusDocumentAccessService}=require('../../dist/src/corpus/corpus-document-access.service');
const {WorkspaceDocumentService}=require('../../dist/src/corpus/workspace-document.service');
const {DocumentSourceService}=require('../../dist/src/corpus/document-source.service');
const {DocumentSourceScanner}=require('../../dist/src/corpus/document-source-scanner');
const {OpenSearchRuntimeService}=require('../../dist/src/busqueda/opensearch/opensearch-runtime.service');
const sha=b=>createHash('sha256').update(b).digest('hex');
async function main(){
  const env=process.env, mode=process.argv[2];
  assert.ok(['interrupt','victim','victim-read','recover','worker'].includes(mode));
  assert.equal(env.GITHUB_ACTIONS,'true');
  assert.equal(env.RUNNER_ENVIRONMENT,'github-hosted');
  assert.equal(env.BJC_DEPLOYMENT_ENV,'development');
  assert.equal(env.OPENSEARCH_NODE,'http://127.0.0.1:19239');
  assert.equal(env.OPENSEARCH_INDEX_ALIAS,'galilei-ci-restore-active');
  const url=new URL(env.DATABASE_URL);
  assert.equal(url.hostname,'127.0.0.1');
  assert.equal(url.port,'55435');
  assert.equal(url.username,'bjc_dev');
  assert.equal(url.pathname,'/galilei_page_aware_suite9_from39');
  const root=fs.realpathSync(env.BJC_QA_ROOT), storage=fs.realpathSync(env.BJC_CORPUS_STORAGE_PATH);
  const drill=path.dirname(storage);
  assert.equal(path.dirname(root),fs.realpathSync(env.RUNNER_TEMP));
  assert.equal(path.dirname(drill),root);
  assert.match(path.basename(drill),/^drill\./u);
  assert.equal(path.basename(storage),'restored-storage');
  const fixture=path.join(drill,'scan-test');
  const readFixture=path.join(drill,'scan-test-read');
  const stages=[
    {kind:'victim',stage:'hash',dir:fixture,name:'Acta.txt',text:'Testimonio de prueba. Recuperaciondocumental de la Sala ficticia.'},
    {kind:'victim-read',stage:'read',dir:readFixture,name:'Lectura.txt',text:'Lectura de prueba. Recuperaciondocumental de otra pieza ficticia.'},
  ];
  const marker=path.join(drill,'interruption.json');
  const db=new PrismaService();
  const documents=new WorkspaceDocumentService(db,undefined,new CorpusDocumentAccessService(db));
  let partial=false;
  function interruptAt(stage,snapshot,read){
    const expected=stages.find(item=>item.kind===mode);
    if(expected?.stage!==stage)return read();
    const name=path.join(expected.dir,expected.name);
    assert.equal(snapshot.absolutePath,name);
    return instrument(name,read,async bytes=>{
      assert.ok(process.connected && bytes>0 && bytes<snapshot.sizeBytes);
      process.send({stage,bytes});
      await sleep(20000);
    });
  }
  class Fixture extends DocumentSourceScanner{
    validateNetworkPath(input){
      assert.ok(stages.some(item=>item.dir===input));
      assert.equal(fs.realpathSync(input),input);
      return input;
    }
    hash(snapshot,root){return interruptAt('hash',snapshot,()=>super.hash(snapshot,root));}
    readVerified(snapshot,root,hash){return interruptAt('read',snapshot,()=>super.readVerified(snapshot,root,hash));}
    async *enumerate(root,onIssue){
      if(!partial){yield* super.enumerate(root,onIssue);return;}
      assert.equal(root,fixture);
      // Deliver only the real copy. An unfinished inventory cannot establish
      // that the still-present original disappeared, regardless of directory order.
      for await(const item of super.enumerate(root,onIssue)){
        if(item.fileName!=='Copia.txt')continue;
        yield item;
        throw Object.assign(new Error('TEST interruption'),{code:'ENETDOWN'});
      }
      throw new Error('Missing duplicate fixture');
    }
  }
  const scanner=new DocumentSourceService(db,documents,new Fixture());
  const actors={};
  const child=kind=>fork(__filename,[kind],{stdio:['ignore','inherit','inherit','ipc']});
  try{
    const [row]=await db.$queryRaw`SELECT current_setting('data_directory') AS dir, pg_postmaster_start_time() AS started`;
    assert.equal(fs.realpathSync(row.dir),path.join(drill,'pgdata'));
    for(const kind of ['admin','operator'])actors[kind]=await db.usuario.findUniqueOrThrow({where:{email:'hosted-'+kind+'@example.invalid'},include:{rol:true}});
    const {id:workspaceId}=await db.documentWorkspace.findFirstOrThrow({where:{dependency:{code:'HOSTED-RECOVERY-JUZGADO'}}});
    if(mode==='interrupt'){
      const jobs=[];
      const baseline=await db.workspaceDocument.count({where:{workspaceId}});
      for(const item of stages){
        fs.mkdirSync(item.dir);
        const raw=Buffer.from(item.text);
        fs.writeFileSync(path.join(item.dir,item.name),raw,{flag:'wx'});
        const {id:sourceId}=await scanner.create(workspaceId,actors.admin,{name:'Recuperación TEST '+item.stage,path:item.dir});
        jobs.push({sourceId,expected:sha(raw),stage:item.stage});
      }
      const state={jobs,baseline,start:row.started,ms:Date.now()};
      fs.writeFileSync(marker,JSON.stringify(state),{flag:'wx'});
      for(const item of stages){
        const job=jobs.find(candidate=>candidate.stage===item.stage);
        const {sourceId}=job;
        const victim=child(item.kind);
        const closed=once(victim,'exit');
        try{
          const [signal]=await once(victim,'message',{signal:AbortSignal.timeout(20000)});
          assert.equal(signal.stage,item.stage);
          assert.equal(signal.bytes,16);
          const run=await db.sourceScanRun.findFirstOrThrow({where:{sourceId}});
          assert.equal(run.status,'RUNNING');
          assert.equal(run.attempt,1);
          assert.ok(run.leaseToken);
          job.id=run.id;
          job.bytesProcessed=signal.bytes;
          assert.ok(victim.kill('SIGKILL'));
          assert.deepEqual(await closed,[null,'SIGKILL']);
          const pending=await db.sourceFile.findMany({where:{sourceId}});
          assert.equal(pending.length,item.stage==='hash'?0:1);
          if(pending.length){
            assert.equal(pending[0].status,'PROCESSING');
            assert.equal(pending[0].documentId,null);
            job.pendingId=pending[0].id;
          }
          assert.equal(await db.workspaceDocument.count({where:{workspaceId}}),baseline);
          console.log('HOSTED_SCANNER_INTERRUPTED=PASS child=SIGKILL stage='+item.stage);
        }finally{if(victim.exitCode===null && victim.signalCode===null)victim.kill();}
      }
      fs.writeFileSync(marker,JSON.stringify(state));
      return;
    }
    const state=JSON.parse(fs.readFileSync(marker,'utf8'));
    const {jobs,baseline}=state;
    assert.equal(jobs.length,2);
    if(instrument){
      const item=stages.find(candidate=>candidate.kind===mode);
      const job=jobs.find(candidate=>candidate.stage===item.stage);
      await scanner.scan(workspaceId,job.sourceId,actors.admin);
      await sleep(25000);
      throw new Error('Missing crash injection');
    }
    assert.ok(row.started.getTime()>Date.parse(state.start));
    const read=id=>db.sourceScanRun.findUniqueOrThrow({where:{id}});
    if(mode==='worker'){
      await scanner.onModuleInit();
      for(let count=0;count<180;count++){
        const current=await Promise.all(jobs.map(job=>read(job.id)));
        if(current.every(run=>run.status==='COMPLETED'))return;
        for(const run of current)assert.ok(['RUNNING','COMPLETED'].includes(run.status));
        await sleep(500);
      }
      throw new Error('Expired leases were not recovered');
    }
    const children=Array.from({length:3},()=>child('worker'));
    const results=await Promise.all(children.map(item=>once(item,'exit')));
    for(const result of results)assert.deepEqual(result,[0,null]);
    const recovered=[];
    for(const job of jobs){
      const run=await read(job.id);
      assert.equal(run.status,'COMPLETED');
      assert.equal(run.attempt,2);
      assert.equal(run.activeLockSourceId,null);
      assert.equal(run.leaseToken,null);
      assert.equal(run.leaseExpiresAt,null);
      assert.equal(run.newCount,1);
      assert.equal(run.errorCount,0);
      const files=await db.sourceFile.findMany({where:{sourceId:job.sourceId}});
      assert.equal(files.length,1);
      assert.ok(files[0].documentId);
      assert.equal(job.expected,files[0].sha256);
      if(job.pendingId)assert.equal(files[0].id,job.pendingId);
      recovered.push(files[0]);
    }
    const recoveryMs=Date.now()-state.ms;
    const checks=await require('./hosted-scanner-reconcile.cjs')({
      db,workspaceId,actors,scanner,documents,jobs,baseline,stages,recovered,storage,
      setPartial:value=>{partial=value;},OpenSearchRuntimeService,
    });
    const evidence={sha:env.GITHUB_SHA,workers:3,attempt:2,status:'COMPLETED',documents:recovered.length,postgresRestart:true,
      killedDuringHash:true,killedDuringRead:true,leaseExpiredNaturally:true,elapsedMs:recoveryMs,
      interrupted:jobs.map(({stage,bytesProcessed})=>({stage,bytesProcessed})),
      hash:recovered[0].sha256,serviceAcl:{adminRead:true,otherDenied:404},v4:true,documentId:recovered[0].documentId,checks};
    fs.writeFileSync(path.join(env.RUNNER_TEMP,'galilei-measurements','scanner.json'),JSON.stringify(evidence));
    console.log('HOSTED_SCANNER_RECOVERED=PASS',evidence.elapsedMs);
  }finally{scanner.onModuleDestroy();await db.$disconnect();}
}
main().catch(error=>{
  const frames = error.stack?.split('\n').filter(line => /hosted-scanner-(crash|reconcile|stream)\.cjs:\d+/u.test(line));
  console.error('SCANNER_FAILOVER_FAILED',process.argv[2],error.code??error.name,frames?.slice(0,3));
  process.exitCode=1;
});
