'use strict';
const assert=require('node:assert/strict');
module.exports=async function lifecycle({get,post,patch,call,role,other,owner,file,folderId,bytes}){
  const doc='personal/documents/{id}', key='PATCH /api/'+doc;
  const archives=async as=>(await get('personal/archives',as,owner)).items;
  const list=async destination=>(await get('personal/documents',role,{...owner,query:{folderId:destination??'ROOT',page:1,pageSize:100}})).items;
  const row=async(id,destination)=>(await list(destination)).find(r=>r.documentId===id);
  const revision=async(id,destination)=>(await row(id,destination)).document.updatedAt;
  const change=(id,body)=>patch(doc,role,body,{id},owner);
  const indexState=async(id,title)=>{
    assert.equal(process.env.OPENSEARCH_NODE,'http://127.0.0.1:19239');
    assert.equal(process.env.OPENSEARCH_INDEX_ALIAS,'galilei-ci-browser-active');
    const until=performance.now()+10000;
    while(performance.now()<until){
      const r=await fetch('http://127.0.0.1:19239/galilei-ci-browser-active/_doc/'+encodeURIComponent(id),{signal:AbortSignal.timeout(3000)});
      const record=await r.json();
      if(title===null && r.status===404 && record.found===false)return;
      if(r.status===200 && record._source?.title===title){
        assert.equal(record._source.visibility,'RESTRICTED');
        assert.ok(record._source.ownerUserId);
        return;
      }
      await new Promise(resolve=>setTimeout(resolve,300));
    }
    assert.fail('Personal index transition missing');
  };
  const verify=async(id,name,download=false)=>{
    const details=await get(doc,role,{...owner,params:{id}});
    assert.equal(details.file.filename,name);
    if(download)await get(doc+'/file',role,{params:{id},...owner,check:r=>assert.deepEqual(Buffer.from(r.text??r.body),bytes)});
  };
  const initial=await revision(file.id,folderId);
  const rename={action:'RENAME',filename:'Alegato de Peña.txt',expectedVersion:initial};
  await call(key,other,404,{params:file,body:rename,deny:true,membership:'non-owner',state:'private'});
  await call(key,role,400,{params:file,body:{...rename,filename:'ilegítimo.pdf'}});
  await call('GET /api/personal/archives',role,400,{query:{page:'0'}});
  await change(file.id,rename);
  await call(key,role,409,{params:file,body:rename,state:'stale'});
  await verify(file.id,'Alegato de Peña.txt');
  const nameSearch=await get('personal/search/names',role,{...owner,query:{q:'Alegato',folderId}});
  assert.ok(nameSearch.results.some(r=>r.documentId===file.id));
  const originVersion=await revision(file.id,folderId);
  const copy={action:'COPY',expectedVersion:originVersion,folderId,filename:'Copia privada.txt'};
  const {documentId:id}=await change(file.id,copy);
  assert.notEqual(id,file.id);
  await call(key,role,409,{params:file,body:copy,state:'collision'});
  await verify(id,copy.filename,true);
  await indexState(id,'Copia privada');
  await call('GET /api/'+doc+'/file',other,404,{params:{id},deny:true,membership:'non-owner',state:'copy'});
  const target=await post('personal/folders',role,{name:'Versiones',parentId:folderId},{},owner);
  await change(id,{action:'MOVE',folderId:target.id,expectedVersion:await revision(id,folderId)});
  assert.equal(await row(id,folderId),undefined);
  await change(id,{action:'ARCHIVE',expectedVersion:await revision(id,target.id)});
  assert.equal(await row(id,target.id),undefined);
  const entry=(await archives(role)).find(e=>e.documentId===id);
  assert.ok(entry?.version);
  await indexState(id,null);
  assert.ok(!(await archives(other)).some(e=>e.documentId===id));
  for(const suffix of ['','/file'])await call('GET /api/'+doc+suffix,role,404,{params:{id},state:'archived'});
  await verify(file.id,'Alegato de Peña.txt');
  const restore={action:'RESTORE',expectedVersion:entry.version,folderId,filename:'Alegato de Peña.txt'};
  await call(key,role,409,{params:{id},body:restore,state:'conflict restoring'});
  await call(key,other,404,{params:{id},body:restore,deny:true,membership:'non-owner',state:'archived'});
  await change(id,{...restore,filename:'Anexo recuperado.txt'});
  await verify(id,'Anexo recuperado.txt',true);
  await indexState(id,'Anexo recuperado');
  await verify(file.id,'Alegato de Peña.txt');
  assert.ok(!(await archives(role)).some(e=>e.documentId===id));
  console.log('HOSTED_PERSONAL_LIFECYCLE=PASS',role,'copy=true restore=true isolated=true');
};
