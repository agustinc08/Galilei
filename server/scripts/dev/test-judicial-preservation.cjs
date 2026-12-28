'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createRequire}=require('node:module'), {randomBytes,createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=fs.realpathSync(path.resolve(__dirname,'../../..'));
const sha=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.match(sha,/^[0-9a-f]{40}$/u);
const dest=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'galilei-custodia-'));
for(const k of Object.keys(process.env))if(!/^(path|systemroot|windir|pathext|systemdrive|comspec)$/i.test(k))delete process.env[k];
Object.assign(process.env,{NODE_ENV:'test',HOME:dest,TEMP:dest,TMP:dest,BJC_CORPUS_STORAGE_PATH:dest});
process.chdir(dest);
const fromServer=createRequire(path.join(root,'server/package.json'));
fromServer('reflect-metadata');
const priv=fromServer('@nestjs/common');
const {NestFactory,Reflector}=fromServer('@nestjs/core');
const {JwtService}=fromServer('@nestjs/jwt');
const {SwaggerModule,DocumentBuilder}=fromServer('@nestjs/swagger');
const appCode=rel=>fromServer('./dist/src/'+rel);
const {ArchivosController}=appCode('archivos/archivos.controller');
const {ArchivosService}=appCode('archivos/archivos.service');
const {JwtStrategy}=appCode('auth/strategies/jwt.strategy');
const {JwtAuthGuard}=appCode('auth/guards/jwt-auth.guard');
const {RolesGuard}=appCode('auth/guards/roles.guard');
const {ROLES}=appCode('auth/constants');
const hash=x=>createHash('sha256').update(x).digest('hex');
const file=path.join(dest,'sintetico.pdf');
const pdf=fs.readFileSync(path.join(root,'server/src/corpus/fixtures/sprint154a1-ten-pages.pdf'));
fs.writeFileSync(file,pdf,{flag:'wx'});
const roles=Object.values(ROLES);
assert.equal(roles.length,6);
const users=roles.map((nombre,i)=>({id:i+1,activo:true,rol:{nombre,id:i+1},sessionVersion:1}));
const testStore={archivo:[{id:101,nombre:'sintetico.pdf',sha256:hash(pdf)}],references:[{archivoId:101,sentenciaId:33}],logs:[{action:'upload',archivoId:101}]};
let touches=0;
const forbidden=new Proxy({},{get(){touches++;throw Error('Acceso a datos inesperado');}});
const snapshot=()=>({bytes:fs.statSync(file).size,pdf:hash(fs.readFileSync(file)),metadata:hash(JSON.stringify(testStore.archivo)),
 references:hash(JSON.stringify(testStore.references)),audit:hash(JSON.stringify(testStore.logs)),
 fileCount:testStore.archivo.length,linkCount:testStore.references.length,uploadCount:testStore.logs.length});
const service=new ArchivosService(forbidden,forbidden,forbidden);
class TestModule {}
priv.Module({controllers:[ArchivosController],providers:[{provide:ArchivosService,useValue:service}]})(TestModule);
const secret=randomBytes(48).toString('hex');
const jwt=new JwtService({secret});
new JwtStrategy({usuario:{findUnique:async({where})=>users.find(x=>x.id===where.id)}},{getOrThrow:()=>secret});
async function main(){
 const app=await NestFactory.create(TestModule,{logger:false,abortOnError:false});
 try {
  app.setGlobalPrefix('api');
  const reflector=app.get(Reflector);
  app.useGlobalGuards(new JwtAuthGuard(reflector),new RolesGuard(reflector));
  const doc=SwaggerModule.createDocument(app,new DocumentBuilder().setTitle('TEST').setVersion('1').build());
  const policy=doc.paths['/api/archivos/{id}'].delete['x-galilei-contract'];
  assert.equal(policy,'judicial-preservation-v1');
  await app.listen(0,'127.0.0.1');
  const {address,port}=app.getHttpServer().address();
  assert.equal(address,'127.0.0.1');
  const before=snapshot(), observations=[];
  async function check(type,user,id,expected,signed){
   const headers={};
   if(user)headers.authorization='Bearer '+(signed||jwt.sign({sub:user.id,rol:user.rol.nombre,sessionVersion:user.sessionVersion},{expiresIn:'10m'}));
   const r=await fetch('http://127.0.0.1:'+port+'/api/archivos/'+id,{method:'DELETE',headers,redirect:'error',signal:AbortSignal.timeout(4000)});
   await r.arrayBuffer();assert.equal(r.status,expected,type);
   assert.deepEqual(snapshot(),before);assert.equal(touches,0);
   observations.push({type,status:r.status,conserved:true});
  }
  await check('ANONYMOUS',null,101,401);
  for(const user of users.filter(u=>u.rol.nombre!=='ADMIN'))await check(user.rol.nombre,user,101,403);
  const admin=users.find(u=>u.rol.nombre==='ADMIN');
  await check('ADMIN invalid',admin,'invalido',400);
  await check('ADMIN existing',admin,101,409);
  await check('ADMIN absent',admin,102,409);
  const token=jwt.sign({sub:admin.id,rol:'ADMIN',sessionVersion:1},{expiresIn:'10m'});
  admin.sessionVersion++;await check('ADMIN revoked',admin,101,401,token);
  admin.activo=false;await check('ADMIN disabled',admin,101,401);
  const record={sha,scope:'HTTP Nest loopback / JWT + RBAC + controller + service / synthetic data, no DB',policy,before,after:snapshot(),observations,touches,
    successes2xx:observations.filter(x=>x.status>=200&&x.status<300).length};
  assert.equal(observations.length,11);
  assert.equal(record.successes2xx,0);
  console.log('PRESERVATION_EVIDENCE',JSON.stringify(record));
  console.log(JSON.stringify({status:'PASS',cases:observations.length,policy,touches}));
 }finally{await app.close();}
}
main().catch(err=>{console.error(err.name,err.message.split('\n')[0]);process.exitCode=1;});
