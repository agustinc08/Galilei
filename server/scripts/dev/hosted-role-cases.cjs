'use strict';

const assert = require('node:assert/strict');
const { pdf } = require('./hosted-ocr-quality.cjs');

// The global role and the relation to a Sala are independent dimensions.
// All IDs come from setup actions performed on this same synthetic API.
module.exports = async function roleCases({ identities, run, get, post, patch, call, id, slugs }) {
  const owner = { membership: 'owner', state: 'private' };
  const reason = 'Cierre de la prueba de propiedad TEST';
  for (const [role, userId] of identities) {
    const scope = { id };
    const label = 'Colección TEST ' + role;
    const other = role === 'ADMIN' ? 'OPERADOR' : 'ADMIN';
    const erase = (url, params, details = owner) => call('DELETE /api/' + url, role, 200, { params, ...details });
    await run('personal report ' + role, async () => {
      if (role !== 'LECTOR') {
        await post('reportes-problemas', role, { tipo: 'FUNCIONAMIENTO',
          descripcion: 'Informe de la cuenta de ensayo ' + role, ruta: '/personal' }, {}, owner);
      }
    });
    if (role !== 'OPERADOR' && ['ADMIN', 'JURISPRUDENCIA'].includes(role)) {
      await run('saved by ' + role, async () => {
        const root = 'busquedas-guardadas';
        const url = root + '/{id}';
        const {data} = await post(root, role, {nombre: label, queryJson:{q:'daños'}}, {}, owner);
        const params = { id: data.id };
        await get(url,role,{ params, ...owner });
        await patch(url,role,{nombre:label + ' revisada'},params,owner);
        const {meta} = await get(url + '/novedades',role,{params,...owner});
        await post(url + '/novedades/vistas',role,{viewedThrough:meta.evaluatedAt},params,owner);
        await erase(url,params);
      });
    }
    await run('collection and notes ' + role, async () => {
      const root = 'research/collections';
      const url = root + '/{id}';
      const {data} = await post(root, role, {nombre:label},{},owner);
      const params = {id:data.id};
      await patch(url,role,{nombre:label+' corregida'},params,owner);
      const {data:item} = await post(url+'/items/{sentenciaId}',role,{}, {...params,sentenciaId:id},owner);
      const detail = await get(url,role,{params,...owner});
      assert.equal(detail.data.id, data.id);
      await call('GET /api/'+url,other,404,{params,state:'private',membership:'non-owner',deny:true});
      const itemParams = {...params,itemId:item.id};
      await patch(url+'/items/{itemId}/note',role,{nota:'Anotación sintética ' + role},itemParams,owner);
      await post(url+'/export',role,{},params,owner);
      await erase(url+'/items/{itemId}',itemParams);
      await erase(url,params);
    });
    for (const type of ['comparisons', 'timelines']) {
      await run(type + ' by ' + role, async () => {
        const root = 'research/' + type;
        const url = root + '/{id}';
        const {data} = await post(root,role,{ name: label, slugs },{},owner);
        const params = { id:data.id };
        await get(url, role, { params, ...owner });
        await call('GET /api/'+url,other,404,{params,state:'private',membership:'non-owner',deny:true});
        await patch(url,role,{ name:'Investigación de ' + role },params,owner);
        if(type==='timelines') await post(url+'/export',role,{},params,owner);
        else await get(root+'/notes',role,{query:{slugs:slugs.join(',')},...owner});
        await erase(url,params);
      });
    }
    const directory = await post('workspaces','ADMIN',{
      name:'Sala de ejercicio ' + role, type:'SALA', code:'ROL-' + role,
    });
    const workspaceId = directory.id;
    const params = { workspaceId };
    const w = 'workspaces/{workspaceId}/';
    const members = w+'members';
    const asMember = {membership:'ADMIN',state:'active'};
    if(role!=='ADMIN') {
      await post(members,'ADMIN',{ userId, role:'ADMIN',active:true },params,asMember);
    }
    await run('Sala management ' + role, async () => {
      await post(members,role,{userId,role:'ADMIN',active:true},params,asMember);
      for (const path of ['members','membership-candidates','member-candidates','activity','sources','search/sources']) {
        await get(w+path,role,{params,query:{q:'test'},...asMember});
      }
      const url = w+'folders/{folderId}';
      const folder = await post(w+'folders',role,{name:'Carpeta por rol',visibilityScope:'RESTRICTED',userIds:[]},params,asMember);
      const info = {...params,folderId:folder.id};
      await patch(url,role,{name:'Revisada TEST'},info,asMember);
      await patch(url+'/access',role,{userIds:[],confirmAccessChange:true},info,asMember);
      await get(url+'/access',role,{params:info,...asMember});
      await erase(url,info,{...asMember,body:{reason}});
    });
    if (role !== 'ADMIN') {
      await run('source management ' + role, () =>
        require('./hosted-role-source.cjs')({workspaceId,role,post,patch,get,call}));
      await run('workspace OCR ' + role, async () => {
        const original = require('node:fs').readFileSync('src/corpus/fixtures/sprint154a1-image-only.pdf');
        const bytes = Buffer.concat([original, Buffer.from('\n% Scoped image TEST ' + role + '\n')]);
        const {results} = await post(w+'documents/upload',role,undefined,params,{
          ...asMember,multipart:req=>req.attach('files',bytes,'Resolución escaneada.pdf'),
        });
        assert.ok(results[0].documentId);
        const job = await post(w+'documents/{id}/ocr',role,{},{
          workspaceId,id:results[0].documentId,
        },asMember);
        assert.ok(job.state && job.state!=='NOT_REQUIRED');
      });
    }
    await run('personal scope ' + role, async () => {
      const folders = 'personal/folders';
      const folder = await post(folders,role,{name:'Trabajo de ' + role},{},owner);
      const folderId = folder.id;
      await patch(folders+'/{id}',role,{name:'Privada ' + role},{id:folderId},owner);
      const query = { folderId };
      const bytes = Buffer.from('Texto sintético de trabajo documental para el perfil ' + role);
      const doc = 'personal/documents/{id}';
      const created = await post('personal/documents/upload',role,undefined,{},{
        ...owner,query,multipart:q=>q.attach('files',bytes,'Expediente.txt'),
      });
      assert.ok(created.results[0].documentId);
      const file = {id:created.results[0].documentId};
      for (const suffix of ['','/structure','/matches']) {
        await get(doc+suffix,role,{params:file,query:{q:'documental'},...owner});
      }
      await get(doc+'/file',role,{params:file,...owner,check:r=>assert.deepEqual(Buffer.from(r.text??r.body),bytes)});
      await call('GET /api/'+doc,other,404,{params:file,deny:true,state:'private',membership:'non-owner'});
      const others = await get(folders,other,{membership:'non-owner',state:'private'});
      assert.ok(!others.some(f=>f.id===folderId));
      await run('personal lifecycle '+role,()=>require('./hosted-personal-lifecycle.cjs')({
        get,post,patch,call,role,other,owner,file,folderId,bytes,
      }));
      await erase(doc,file,{...owner,body:{reason}});
      const original = pdf('BT /F 12 Tf 54 682 Td (Sentencia de ensayo en carpeta de prueba ' + role +
        ' sobre documentos personales en sala) Tj ET','/Font << /F 5 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      const batch = await post('personal/documents/folder-upload',role,undefined,{},{
        ...owner,query,multipart:q=>q.attach('files',original,'Personal.pdf'),
      });
      assert.ok(batch.results[0].documentId);
      const moved = {id:batch.results[0].documentId};
      await patch(doc+'/share',role,{workspaceId,confirmAccessChange:true},moved,owner);
      await call('GET /api/'+doc,role,404,{params:moved,state:'moved to Sala',membership:'former owner'});
      await get(w+'documents/{id}',role,{params:{...params,...moved},...asMember});
    });
    await run('document lifecycle ' + role, async () => {
      const doc = w+'documents/{id}';
      const bytes = Buffer.from('Trabajo documental de la Sala de ensayo ' + role);
      const folder = await post(w+'folders',role,{name:'Trabajo de Sala'},params,asMember);
      const uploaded = await post(w+'documents/upload',role,undefined,params,{
        ...asMember,multipart:q=>q.attach('files',bytes,'Expediente de Sala.txt'),
      });
      assert.ok(uploaded.results[0].documentId);
      const loc = {...params,id:uploaded.results[0].documentId};
      await patch(doc+'/folder',role,{folderId:folder.id,confirmVisibilityChange:true},loc,asMember);
      await get(doc+'/file',role,{params:loc,...asMember,check:r=>assert.deepEqual(Buffer.from(r.text??r.body),bytes)});
      for(const suffix of ['','/structure','/matches']) {
        await get(doc+suffix,role,{params:loc,query:{q:'documental'},...asMember});
      }
      for(const path of ['folders','documents','search','search/names']) {
        await get(w+path,role,{params,query:{q:'documental',folderId:folder.id},...asMember});
      }
      await post(w+'folder-uploads/summary',role,{
        folderImportId:'folder-'+role.toLowerCase()+'-test-2026',rootFolderCount:1,rootFolderNames:['Trabajo de Sala'],
        folderCount:1,totalFiles:1,eligibleFiles:1,omittedFiles:0,preflightErrorFiles:0,attemptedFiles:1,
        addedFiles:1,duplicateFiles:0,failedFiles:0,notSentFiles:0,
      },params,asMember);
      await patch(doc+'/personal',role,{confirmAccessChange:true},loc,asMember);
      await call('GET /api/'+doc,role,404,{params:loc,membership:'ADMIN',state:'moved to personal'});
      await get('personal/documents/{id}',role,{params:loc,...owner});
      await patch('personal/documents/{id}/share',role,{workspaceId,confirmAccessChange:true},loc,owner);
      await erase(doc,loc,{...asMember,body:{reason}});
      await post(w+'jurisprudencia/{sentenceId}',role,{reason},{workspaceId,sentenceId:scope.id},asMember);
    });
  }
};
