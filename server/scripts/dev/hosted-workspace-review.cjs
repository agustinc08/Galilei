'use strict';
const assert=require('node:assert/strict');
const request=require('supertest');
const fs=require('node:fs');
module.exports=async function review({get,post,patch,call,server,tokens,identities,scope}){
  const resource='workspaces/{workspaceId}/documents/{id}', route=resource+'/ocr';
  const {workspaceId,id}=scope;
  const grant=(role,level,active)=>post('workspaces/{workspaceId}/members','ADMIN',
    {userId:identities.get(role),role:level,active},{workspaceId});
  const read=(role='ADMIN')=>get(resource,role,{params:scope,query:{pageNumber:1}});
  const until=Date.now()+15000;
  let page;
  do{
    const info=await read();
    assert.notEqual(info.workspaceOcr.state,'ERROR');
    if(info.workspaceOcr.state==='COMPLETED'){page=info.selectedPage;break;}
    await new Promise(resolve=>setTimeout(resolve,250));
  }while(Date.now()<until);
  assert.match(page.text,/OCRTESTTOKENXYZ/iu);
  const waitForHit=async(role,q)=>{
    const deadline=performance.now()+8000;
    do{
      const search=await get('workspaces/{workspaceId}/search',role,{params:scope,query:{q}});
      if(search.results.some(r=>r.sourceId===id))return;
      await new Promise(resolve=>setTimeout(resolve,500));
    }while(performance.now()<deadline);
    assert.fail('Workspace search did not return the expected OCR document for '+q);
  };
  await waitForHit('ADMIN','ocrtesttokenxyz');
  const reopened=(await read()).selectedPage;
  assert.equal(reopened.pageNumber,1);
  assert.equal(reopened.ocrRevision,0);
  assert.equal(reopened.processingStatus,'WORKSPACE_OCR_COMPLETE');
  assert.equal(reopened.text,page.text);
  const original=fs.readFileSync('src/corpus/fixtures/sprint154a1-image-only.pdf');
  const verifyFile=()=>get(resource+'/file','ADMIN',{params:scope,check:r=>assert.ok(original.equals(r.body))});
  await verifyFile();
  const payload={pageId:page.ocrPageId,pageNumber:1,revision:0,text:page.text.replace(/OCRTESTTOKENXYZ/iu,'constanciaoriginal')};
  assert.ok(payload.pageId);
  const deny=(role,status,body,membership)=>call('PATCH /api/'+route,role,status,{body,params:scope,deny:true,membership,state:'readable OCR'});
  await deny('LECTOR',404,payload,'revoked');
  await grant('LECTOR','VIEWER',true);
  await deny('LECTOR',403,payload,'VIEWER');
  await grant('LECTOR','EDITOR',true);
  const race=await Promise.all(['ADMIN','LECTOR'].map(role=>
    request(server).patch('/api/workspaces/'+workspaceId+'/documents/'+id+'/ocr')
      .set('Authorization','Bearer '+tokens.get(role)).send(payload).timeout(10000)));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  await call('PATCH /api/'+route,'ADMIN',409,{body:payload,params:scope,state:'stale'});
  await waitForHit('ADMIN','constanciaoriginal');
  const approved=(await read()).selectedPage;
  assert.equal(approved.ocrRevision,1);
  assert.equal(approved.processingStatus,'WORKSPACE_OCR_APPROVED');
  assert.equal(approved.text,payload.text.trim());
  assert.ok(approved.reviewedAt);
  const old=await get('workspaces/{workspaceId}/search','ADMIN',{params:scope,query:{q:'ocrtesttokenxyz'}});
  assert.ok(!old.results.some(r=>r.sourceId===id),'obsolete machine reading remained searchable');
  let revision=1;
  for(const role of identities.keys()){
    if(!['ADMIN','LECTOR'].includes(role))await grant(role,'EDITOR',true);
    const before=await read(role);
    assert.equal(before.selectedPage.ocrRevision,revision);
    const updated=await patch(route,role,{...payload,revision,text:payload.text+' cotejoprivado '+revision},scope,
      {membership:role==='ADMIN'?'ADMIN':'EDITOR',state:'reviewed'});
    assert.equal(updated.revision,++revision);
    await waitForHit(role,'cotejoprivado');
    const general=await get('busqueda/avanzada','JURISPRUDENCIA',{query:{q:'cotejoprivado',fuenteDocumental:'CORPUS'}});
    assert.ok(!general.federated.results.some(r=>r.sourceId===id));
    if(role!=='ADMIN'){
      await grant(role,'EDITOR',false);
      await deny(role,404,payload,'revoked');
      await call('GET /api/'+resource, role,404,{params:scope,query:{pageNumber:1},deny:true,membership:'revoked',state:'approved'});
    }
  }
  const after=await read();
  assert.equal(after.selectedPage.ocrRevision,revision);
  assert.equal(after.selectedPage.processingStatus,'WORKSPACE_OCR_APPROVED');
  assert.equal(after.selectedPage.text,(payload.text+' cotejoprivado '+(revision-1)).trim());
  assert.ok(!JSON.stringify(after).includes('machineText'));
  await verifyFile();
  console.log('HOSTED_WORKSPACE_REVIEW=PASS revisions='+revision+' race=200,409 revoked=404 original=equal search=machine,approved staleHit=false');
};
