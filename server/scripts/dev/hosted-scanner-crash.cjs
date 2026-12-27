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
const {PrismaService}=require('../../dist/src/prisma/prisma.service');
const {CorpusDocumentAccessService}=require('../../dist/src/corpus/corpus-document-access.service');
const {WorkspaceDocumentService}=require('../../dist/src/corpus/workspace-document.service');
const {DocumentSourceService}=require('../../dist/src/corpus/document-source.service');
const {DocumentSourceScanner}=require('../../dist/src/corpus/document-source-scanner');
const {OpenSearchRuntimeService}=require('../../dist/src/busqueda/opensearch/opensearch-runtime.service');
const sha=b=>createHash('sha256').update(b).digest('hex');
async function main(){
  const env=process.env, mode=process.argv[2];
  assert.ok(['interrupt','victim','recover','worker'].includes(mode));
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
  const marker=path.join(drill,'interruption.json');
  const db=new PrismaService();
  const documents=new WorkspaceDocumentService(db,undefined,new CorpusDocumentAccessService(db));
  class Fixture extends DocumentSourceScanner{
    validateNetworkPath(input){assert.equal(input,fixture);assert.equal(fs.realpathSync(input),fixture);return input;}
    async hash(...args){
      const digest=await super.hash(...args);
      if(mode==='victim'){
        assert.ok(process.connected);
        process.send('IN_HASH');
        await sleep(20000);
        throw new Error('Interrupted worker should have exited');
      }
      return digest;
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
      fs.mkdirSync(fixture);
      const raw=Buffer.from('Testimonio de prueba. Recuperaciondocumental de la Sala ficticia.');
      fs.writeFileSync(path.join(fixture,'Acta.txt'),raw,{flag:'wx'});
      const {id:sourceId}=await scanner.create(workspaceId,actors.admin,{name:'Recuperación TEST',path:fixture});
      fs.writeFileSync(marker,JSON.stringify({sourceId}),{flag:'wx'});
      const victim=child('victim');
      const closed=once(victim,'exit');
      try{
        const [message]=await once(victim,'message',{signal:AbortSignal.timeout(20000)});
        assert.equal(message,'IN_HASH');
        const run=await db.sourceScanRun.findFirstOrThrow({where:{sourceId}});
        assert.equal(run.status,'RUNNING');
        assert.equal(run.attempt,1);
        assert.ok(run.leaseToken);
        fs.writeFileSync(marker,JSON.stringify({sourceId,id:run.id,expected:sha(raw),start:row.started,ms:Date.now()}));
        assert.ok(victim.kill('SIGKILL'));
        assert.deepEqual(await closed,[null,'SIGKILL']);
        assert.equal(await db.sourceFile.count({where:{sourceId}}),0);
        console.log('HOSTED_SCANNER_INTERRUPTED=PASS child=SIGKILL stage=hash');
      }finally{if(victim.exitCode===null && victim.signalCode===null)victim.kill();}
      return;
    }
    const state=JSON.parse(fs.readFileSync(marker,'utf8'));
    const {sourceId,id}=state;
    if(mode==='victim'){
      await scanner.scan(workspaceId,sourceId,actors.admin);
      await sleep(25000);
      throw new Error('Missing crash injection');
    }
    assert.ok(row.started.getTime()>Date.parse(state.start));
    const read=()=>db.sourceScanRun.findUniqueOrThrow({where:{id}});
    if(mode==='worker'){
      await scanner.onModuleInit();
      for(let count=0;count<180;count++){
        const current=await read();
        if(current.status==='COMPLETED')return;
        assert.equal(current.status,'RUNNING');
        await sleep(500);
      }
      throw new Error('Expired lease was not recovered');
    }
    const children=Array.from({length:3},()=>child('worker'));
    const results=await Promise.all(children.map(item=>once(item,'exit')));
    for(const result of results)assert.deepEqual(result,[0,null]);
    const run=await read();
    assert.equal(run.status,'COMPLETED');
    assert.equal(run.attempt,2);
    assert.equal(run.activeLockSourceId,null);
    assert.equal(run.leaseToken,null);
    assert.equal(run.newCount,1);
    const files=await db.sourceFile.findMany({where:{sourceId}});
    assert.equal(files.length,1);
    const {documentId,sha256}=files[0];
    assert.ok(documentId);
    assert.equal(state.expected,sha256);
    assert.equal(await db.workspaceDocument.count({where:{workspaceId,documentId}}),1);
    assert.equal(await db.corpusExtraction.count({where:{documentId}}),1);
    const link=await db.corpusDocumentFile.findFirstOrThrow({where:{documentId}});
    assert.equal(sha(fs.readFileSync(path.join(storage,link.storageKey))),sha256);
    assert.equal((await documents.file(workspaceId,documentId,actors.admin)).sha256,sha256);
    await assert.rejects(documents.file(workspaceId,documentId,actors.operator),{status:404});
    const index=new OpenSearchRuntimeService();
    try{
      assert.equal(await index.isReady(),true);
      await index.index.indexKey('CORPUS:'+documentId);
      const hit=(await index.client.get({index:index.config.alias,id:documentId})).body;
      assert.equal(hit._source.workspaceId,workspaceId);
      assert.equal(hit._source.visibility,'RESTRICTED');
      assert.match(hit._source.canonicalSearchText,/Recuperaciondocumental/iu);
    }finally{await index.onModuleDestroy();}
    const evidence={sha:env.GITHUB_SHA,workers:3,attempt:run.attempt,status:run.status,documents:files.length,postgresRestart:true,
      killedDuringHash:true,leaseExpiredNaturally:true,elapsedMs:Date.now()-state.ms,hash:sha256,serviceAcl:{adminRead:true,otherDenied:404},v4:true,documentId};
    fs.writeFileSync(path.join(env.RUNNER_TEMP,'galilei-measurements','scanner.json'),JSON.stringify(evidence));
    console.log('HOSTED_SCANNER_RECOVERED=PASS',evidence.elapsedMs);
  }finally{scanner.onModuleDestroy();await db.$disconnect();}
}
main().catch(error=>{
  console.error('SCANNER_FAILOVER_FAILED',process.argv[2],error.code??error.name,error.stack?.split('\n').find(s=>s.includes('hosted-scanner-crash')));
  process.exitCode=1;
});
