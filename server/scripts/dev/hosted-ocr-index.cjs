'use strict';
// A disposable V4 index isolates recognition recall from the application's
// document eligibility and human-review policies. Never bind it to an alias.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {SEARCH_INDEX_DEFINITION_V4,phraseSequence,lexicalTokens}=require('../../dist/src/busqueda/opensearch/opensearch-mapping');
const {normalizeSearchText}=require('../../dist/src/busqueda/utils/search-normalizer');

module.exports=async function evaluate(client,suite,version){
  assert.equal(process.env.GITHUB_ACTIONS,'true');
  assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
  assert.equal(process.env.OPENSEARCH_NODE,'http://127.0.0.1:19239');
  assert.ok(['development','reserved'].includes(suite));
  assert.ok(['baseline','candidate'].includes(version));
  assert.equal((await client.info()).body.cluster_name,'galilei-hosted-test');
  const dir=path.join(process.env.RUNNER_TEMP,'galilei-recognition');
  const data=JSON.parse(fs.readFileSync(path.join(dir,suite+'-'+version+'.json'),'utf8'));
  assert.equal(data.sha,process.env.GITHUB_SHA);
  assert.equal(data.pages.length,40);
  const index='galilei-ci-recall-v004-'+randomUUID();
  await client.indices.create({index,body:structuredClone(SEARCH_INDEX_DEFINITION_V4)});
  const rows=[];
  for(const row of data.pages){
    const item={document:row.document,page:row.page,id:row.document+'-'+row.page,review:row.review,
      indexed:false,phraseHit:false,rejection:row.rejected};
    rows.push(item);
    if(row.rejected){
      assert.equal(row.text,'');
      assert.ok(row.review);
      continue;
    }
    const content=normalizeSearchText(row.text);
    assert.ok(content);
    await client.index({index,id:item.id,op_type:'create',body:{
      id:item.id,title:'Página sintética',sourceSystem:'CORPUS',visibility:'RESTRICTED',
      documentScope:'PRIVATE_WORKSPACE',workspaceId:'RECALL-ONLY',status:'INDEXED',active:true,indexSchemaVersion:4,
      canonicalSearchText:content,lexicalTokens:lexicalTokens(content),phraseSequence:phraseSequence(content),
    }});
    item.indexed=true;
  }
  await client.indices.refresh({index});
  const indexed=(await client.count({index})).body.count;
  assert.equal(indexed,rows.filter(r=>r.indexed).length);
  for(const [i,row] of data.pages.entries()){
    const record=rows[i];
    const seek=async workspaceId=>{
      const {body}=await client.search({index,request_cache:false,body:{size:1,_source:false,
        query:{bool:{filter:[{ids:{values:[record.id]}},{term:{workspaceId}}],
          must:[{match_phrase:{phraseSequence:phraseSequence(normalizeSearchText(row.ref.phrase))}}]}}}});
      assert.equal(body.timed_out,false);
      assert.equal(body._shards.failed,0);
      return body.hits.hits.length===1;
    };
    record.phraseHit=await seek('RECALL-ONLY');
    assert.equal(await seek('OTHER'),false);
    if(row.phrase)assert.equal(record.phraseHit,true);
    if(row.rejected)assert.equal(record.phraseHit,false);
  }
  const hits=rows.filter(r=>r.phraseHit).length;
  console.log('HOSTED_OCR_INDEX',suite,version,indexed,hits,'/40');
  if (suite==='reserved' && version==='candidate') {
    assert.equal(indexed,38,'the certified reservation indexes exactly 38 legible pages');
    assert.ok(hits>=37,'phrase recall fell below the certified 37/40');
  }
  return {suite,version,indexed,hits,pages:rows};
};
