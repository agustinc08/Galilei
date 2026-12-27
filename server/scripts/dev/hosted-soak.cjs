'use strict';
const assert=require('node:assert/strict');
const {randomUUID,createHash}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {setTimeout:sleep}=require('node:timers/promises');
const {Client}=require('pg');
const Search=require('@opensearch-project/opensearch').Client;
const request=require('supertest');
const {getPrismaPoolDiagnostics}=require('../../dist/src/prisma/create-prisma-client');
const {observe,summarize,safe,limits,certify}=require('./hosted-soak-metrics.cjs');
const hash=b=>createHash('sha256').update(b).digest('hex');
const credentials=()=>({email:'trial-'+randomUUID()+'@example.invalid',password:randomUUID()});
const profileSize=12;

async function main(){
  const env=process.env;
  assert.equal(env.GITHUB_ACTIONS,'true');
  assert.equal(env.GITHUB_REF,'refs/heads/feature/galilei-final-stability-certification');
  assert.equal(env.RUNNER_ENVIRONMENT,'github-hosted');
  assert.equal(env.BJC_DEPLOYMENT_ENV,'development');
  assert.match(env.DATABASE_URL,/^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_fresh$/u);
  assert.equal(env.OPENSEARCH_NODE,'http://127.0.0.1:19239');
  assert.equal(env.OPENSEARCH_INDEX_ALIAS,'galilei-ci-active');
  assert.equal(env.JWT_EXPIRES_IN,'10m');
  assert.equal(env.OPENSEARCH_SEARCH_SCHEMA_VERSION,'4');
  assert.ok(['pilot','soak'].includes(env.GALILEI_TEST_PROFILE));
  const minutes=env.GALILEI_TEST_PROFILE==='pilot'?2:30;
  const root=fs.realpathSync(env.BJC_QA_ROOT);
  assert.equal(path.dirname(root),fs.realpathSync(env.RUNNER_TEMP));
  assert.match(path.basename(root),/^galilei-test\./u);
  for(const [variable,key] of [['BJC_CORPUS_STORAGE_PATH','storage'],['OCR_TEMP_DIR','ocr'],['SPRINT10_CREDENTIALS_PATH','pilot-credentials.json']])
    assert.equal(fs.realpathSync(env[variable]),path.join(root,key));
  const db=new Client({connectionString:env.DATABASE_URL}),search=new Search({node:env.OPENSEARCH_NODE});
  const index=env.OPENSEARCH_INDEX_ALIAS;
  const report={sha:env.GITHUB_SHA,minutes,profileSize,limits,cpu:os.cpus()[0].model,cores:os.availableParallelism(),
    ram:os.totalmem(),series:[],windows:[],state:'INCOMPLETE'};
  const out=path.join(env.RUNNER_TEMP,'galilei-soak');
  fs.mkdirSync(out);
  const persist=()=>fs.writeFileSync(path.join(out,'trial.json'),JSON.stringify(report,null,2));
  const observeResources=observe(root,db,search);
  const samples=[];
  let app,active=0,collect=false,phase='setup';
  await db.connect();
  try {
    assert.equal(fs.realpathSync((await db.query("SELECT current_setting('data_directory') AS dir")).rows[0].dir),path.join(root,'pgdata'));
    assert.equal((await search.info()).body.cluster_name,'galilei-hosted-test');
    const nodes=Object.values((await search.nodes.info({metric:'process'})).body.nodes);
    assert.equal(nodes.length,1);
    assert.equal(nodes[0].process.id,Number(env.GALILEI_HOSTED_SEARCH_PID));
    const parity=async()=>{
      await search.indices.refresh({index});
      const visible=(await search.count({index})).body.count;
      const result=await search.get({index,id:'soak-control'});
      assert.ok(result.body.found);
      const {rows:[{title}]}=await db.query('SELECT title FROM "CorpusDocument" WHERE id=$1',['soak-control']);
      assert.equal(result.body._source.title,title);
      const {rows}=await db.query('SELECT id,title,visibility,"documentScope" FROM "CorpusDocument" ORDER BY id');
      assert.equal(visible,rows.length);
      const docs=(await search.mget({index,body:{ids:rows.map(r=>r.id)}})).body.docs;
      for(const [i,row] of rows.entries()){
        assert.ok(docs[i].found);
        const source=docs[i]._source;
        for(const key of ['title','visibility','documentScope'])assert.equal(source[key],row[key]);
        if(row.documentScope==='PRIVATE_WORKSPACE'){
          assert.equal(source.visibility,'RESTRICTED');
          if(row.title.startsWith('Lectura ')){
            assert.ok(source.workspaceId);
            assert.equal(source.ownerUserId,null);
            assert.match(source.canonicalSearchText,/ocrtesttokenxyz/iu);
          } else assert.doesNotMatch(source.canonicalSearchText,/ocrtesttokenxyz/iu);
        }
      }
      return {visible,title,matchingMetadata:rows.length};
    };
    report.recognition=[];
    for(const suite of ['development','reserved']){
      const evaluate=require('./hosted-ocr-index.cjs');
      const prior=await evaluate(search,suite,'baseline');
      const current=await evaluate(search,suite,'candidate');
      report.recognition.push(prior,current);
      persist();
      assert.ok(current.hits>=prior.hits,'OCR phrase recall regressed');
    }
    persist();
    report.before=await parity();
    app=await require('./hosted-test-app.cjs')();
    const server=app.getHttpServer();
    assert.equal(server.address().address,'127.0.0.1');
    const client=request(server);
    const call=async(name,actor,route,body,file,method=body||file?'post':'get')=>{
      const started=performance.now(),concurrent=++active;
      let status=0,timeout=false;
      const expected=method==='post'?201:200;
      try{
        const req=client[method]('/api/'+route).timeout(15000);
        if(actor)req.set('Authorization','Bearer '+actor.token);
        if(body)req.send(body);
        if(file)req.attach('files',file.buffer,file.name);
        const res=await req;
        status=res.status;
        assert.equal(status,expected);
        return res.body;
      }catch(error){
        timeout=Boolean(error.timeout);
        console.error('SOAK_REQUEST_FAILED',name,status,error.code);
        throw error;
      }finally{
        active--;
        if(collect)samples.push({name,ms:performance.now()-started,at:started,ok:status===expected,timeout,concurrent,
          poolWait:getPrismaPoolDiagnostics()?.waiting??0});
      }
    };
    const login=async user=>{
      const result=await call('login',null,'auth/login',user.account);
      if(user.id)assert.equal(user.id,result.user.id);
      user.id=result.user.id;
      user.token=result.accessToken;

    };
    const logout=user=>call('logout',user,'auth/logout',{});
    const admin={account:JSON.parse(fs.readFileSync(env.SPRINT10_CREDENTIALS_PATH)).accounts.admin};
    await login(admin);
    const actors=[admin];
    const team=await call('create',admin,'workspaces',{name:'Sala de estabilidad',type:'SALA',code:'SOAK-TEST'});
    const space='workspaces/'+team.id;
    const {id:rolId}=(await call('administration',admin,'roles')).data.find(r=>r.nombre==='JURISPRUDENCIA');
    for(let i=1;i<profileSize;i++){
      const account=credentials();
      const {data:{id}}=await call('create',admin,'usuarios',{...account,nombre:'Prueba sostenida',rolId});
      await call('membership',admin,space+'/members',{role:'EDITOR',userId:id,active:true});
      const actor={account,id};
      await login(actor);
      actors.push(actor);
    }
    const pdf=fs.readFileSync('src/corpus/fixtures/sprint154a1-ten-pages.pdf');
    const picture=fs.readFileSync('src/corpus/fixtures/sprint154a1-image-only.pdf');
    const sent=new Map();
    const send=async(actor,where,buffer,name)=>{
      const {results:[row]}=await call('upload',actor,where+'/documents/upload',null,{buffer,name});
      assert.ok(row.documentId);
      assert.ok(!sent.has(row.documentId));
      sent.set(row.documentId,hash(buffer));
      return row.documentId;
    };
    const doc=space+'/documents/'+await send(admin,space,pdf,'Testimonio.pdf');
    const privateId=await send(admin,'personal',Buffer.from('Borrador de trabajo propio'),'Personal.txt');
    const pages=[
      ['simple','busqueda/simple?query=responsabilidad'],
      ['metadata',doc+'?pageNumber=1'],
      ['advanced','busqueda/avanzada?q=controljudicial&operador=AND&page=1&pageSize=10'],
      ['folder',space+'/documents?page=1&pageSize=20'],
      ['workspaces','workspaces/mine'],['download',doc+'/file?download=true'],
      ['names',space+'/search/names?q=Testimonio'],['activity',space+'/activity'],
      ['matches',doc+'/matches?q=NATIVE'],['session','auth/me'],
      ['folder',space+'/documents?page=1&pageSize=20'],['metadata',doc+'?pageNumber=2'],
      ['simple','busqueda/simple?query=civil'],['advanced','busqueda/avanzada?q=controljudicial&page=1&pageSize=10'],
    ];
    const inspect=async(actor,i)=>{
      const [name,url]=pages[i%pages.length];
      // The two jurisprudence searches require the exact global role.
      if(actor===admin && (name==='simple'||name==='advanced')){
        await call('administration',actor,'roles');
        return;
      }
      const result=await call(name,actor,url);
      if(name==='download')assert.ok(pdf.equals(result));
      if(name==='metadata')assert.equal(doc,space+'/documents/'+result.id);
      if(name==='session')assert.ok(result);
    };
    const cycle=async(index)=>{
      const actor=actors[1+index%(actors.length-1)];
      await call('administration',admin,'roles');
      const list=await call('private',admin,'personal/documents?folderId=ROOT&page=1&pageSize=20');
      const current=list.items.find(r=>r.documentId===privateId);
      const change={action:'RENAME',expectedVersion:current.document.updatedAt,filename:'Minuta '+(index+1)+'.txt'};
      await call('edit',admin,'personal/documents/'+privateId,change,null,'patch');
      const scan=Buffer.concat([picture,Buffer.from('\n% synthetic run '+index+'\n')]);
      const id=await send(actor,space,scan,'Lectura '+index+'.pdf');
      const url=space+'/documents/'+id;
      await call('ocr',actor,url+'/ocr',{});
      const start=performance.now();
      let status;
      do {
        await sleep(1000);
        status=await call('status',actor,url+'?pageNumber=1');
        assert.notEqual(status.workspaceOcr.state,'ERROR');
      }while(status.workspaceOcr.state!=='COMPLETED' && performance.now()-start<15000);
      assert.equal(status.workspaceOcr.state,'COMPLETED');
      assert.match(status.selectedPage.text,/OCRTESTTOKENXYZ/iu);
      assert.ok(scan.equals(await call('download',actor,url+'/file')));
      return Math.round(performance.now()-start);
    };
    report.initial=await observeResources();
    assert.ok(safe(report.initial));
    let stopped=false, rotating=false;
    const start=performance.now(),until=start+minutes*60000;
    const at=async ms=>{while(!stopped && performance.now()<ms)await sleep(Math.min(500,Math.ceil(ms-performance.now())));};
    phase='workload';
    collect=true;
    const workload=async()=>{
      for(let i=0;i<minutes&&!stopped;i++){
        const offset=samples.length;
        const ocrMs=await cycle(i);
        for(let j=1;j<=6&&!stopped;j++){
          await at(start+i*60000+j*10000);
          if(stopped)return;
          if(j===3 && (i===0 || i%7===0)){
            rotating=true;
            while(active>0 && !stopped)await sleep(10);
            for(const user of actors){
              if(stopped)return;
              await logout(user);
              await login(user);
            }
            rotating=false;
          }
          const sample=await observeResources();
          report.series.push(sample);
          assert.ok(safe(sample),'resource guard');
        }
        if(i===0){
          report.firstMinute=await parity();
          assert.equal(report.firstMinute.visible,report.before.visible+sent.size);
        }
        const window=summarize(samples.slice(offset),60000);
        report.windows.push({minute:i+1,ocrMs,...window});
        console.log('SOAK_MINUTE',i+1,window.samples,window.p95,window.errors,ocrMs);
        persist();
      }
    };
    const worker=async(actor,i)=>{
      let version=0;
      await at(start+300*i);
      while(performance.now()<until&&!stopped){
        if(rotating){await sleep(50);continue;}
        const deadline=performance.now()+4000+((version*127+i*457)%3000);
        await inspect(actor,i*5+version++);
        await at(Math.min(deadline,until));
      }
    };
    const tasks=[workload(),...actors.map(worker)];
    try{await Promise.all(tasks);}
    finally{stopped=true;await Promise.allSettled(tasks);collect=false;}
    report.elapsedMs=Math.round(performance.now()-start);
    report.summary=summarize(samples,report.elapsedMs);
    const section=Math.min(300000,report.elapsedMs/2);
    report.early=summarize(samples.filter(r=>r.at<start+section),section);
    report.late=summarize(samples.filter(r=>r.at>=until-section),section);
    phase='integrity';
    report.after=await parity();
    assert.equal(report.after.visible,report.before.visible+sent.size);
    const {rows}=await db.query('SELECT "documentId","storageKey",sha256 FROM "CorpusDocumentFile" WHERE "documentId"=ANY($1::text[])',[Array.from(sent.keys())]);
    assert.equal(rows.length,sent.size);
    for(const row of rows){
      const physical=fs.realpathSync(path.resolve(root,'storage',row.storageKey));
      assert.ok(physical.startsWith(path.join(root,'storage')+path.sep));
      assert.equal(row.sha256,sent.get(row.documentId));
      assert.equal(hash(fs.readFileSync(physical)),row.sha256);
    }
    report.verifiedBlobs=rows.length;
    const result=await call('private',admin,'personal/documents?folderId=ROOT&page=1&pageSize=20');
    assert.equal(result.items.find(r=>r.documentId===privateId).document.title,'Minuta '+minutes);
    for(const user of actors)await logout(user);
    phase='idle';
    persist();
    const rest=performance.now();
    await sleep(60000);
    report.idle=await observeResources();
    report.idleMs=Math.round(performance.now()-rest);
    phase='acceptance';
    certify(report);
    report.state='PASS';
    console.log('HOSTED_SOAK_PASS',minutes,report.summary.samples,report.summary.p95,report.verifiedBlobs);
  }catch(error){
    report.failure={phase,code:error.code??error.name,at:error.stack?.split('\n').find(s=>s.includes('hosted-soak'))};
    report.summary=summarize(samples,Math.max(1,samples.at(-1)?.at-samples[0]?.at));
    console.error('SOAK_FAILED',report.failure);
    throw error;
  }finally{
    persist();
    await app?.close();
    await search.close();
    await db.end();
  }
}
main().catch(error=>{
  console.error('Hosted TEST activity failed',error.code??error.name,error.stack?.split('\n').find(s=>s.includes('hosted-soak')));
  process.exitCode=1;
});
