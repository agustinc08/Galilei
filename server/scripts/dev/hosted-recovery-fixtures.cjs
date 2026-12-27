'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync, realpathSync } = require('node:fs');
const path = require('node:path');
const { PrismaService } = require('../../dist/src/prisma/prisma.service');
const { CorpusDocumentAccessService } = require('../../dist/src/corpus/corpus-document-access.service');
const { WorkspaceDocumentService } = require('../../dist/src/corpus/workspace-document.service');
const { WorkspaceOcrWorkerService } = require('../../dist/src/corpus/workspace-ocr-worker.service');
const { CorpusOcrWorkerService } = require('../../dist/src/corpus/corpus-ocr-worker.service');
const { LocalPdfOcrProcessor } = require('../../dist/src/corpus/document-local-processors');
const { LocalDocumentStorageAdapter } = require('../../dist/src/corpus/document-storage.adapter');
const { OpenSearchRuntimeService } = require('../../dist/src/busqueda/opensearch/opensearch-runtime.service');

const workspaceCode = 'HOSTED-RECOVERY-JUZGADO';
const fixtures = [
  { filename: 'sprint154a1-image-only.pdf', snippets: ['ocrtesttokenxyz'], pages: [1] },
  { filename: 'sprint154a1-hybrid.pdf', snippets: ['daño moral', '9876'], pages: [2, 4] },
];

function sha(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

// This file is also exercised with the pinned legacy application. Use its
// read API and SQL to check the expanded schema before returning to the writer.
async function verifyPersonalRecovery(prisma, workspaces, mode, owner, other, storage) {
  const originalname = 'Minuta de resguardo.txt';
  const copy = 'Copia de resguardo.txt';
  const buffer = Buffer.from('Una sola copia física de la minuta privada sintética.');
  const version = async id => (await prisma.corpusDocument.findUniqueOrThrow({
    where: {id}, select: {updatedAt:true},
  })).updatedAt.toISOString();
  if (mode === 'seed') {
    const {results:[source]} = await workspaces.uploadPersonal(owner, [
      {originalname, buffer, size:buffer.length, mimetype:'text/plain'},
    ]);
    assert.ok(source.documentId);
    const result = await workspaces.changePersonal(source.documentId,owner,{
      action:'COPY',filename:copy,folderId:null,expectedVersion:await version(source.documentId),
    });
    await workspaces.changePersonal(result.documentId,owner,{
      action:'ARCHIVE',expectedVersion:await version(result.documentId),
    });
  }
  const files = await prisma.corpusDocumentFile.findMany({
    where:{originalFilename:{in:[originalname,copy]}},
    select:{documentId:true,sha256:true,originalFilename:true,storageKey:true},
  });
  assert.equal(files.length,2);
  const source = files.find(f=>f.originalFilename===originalname);
  const archived = files.find(f=>f.originalFilename===copy);
  assert.notEqual(source.documentId,archived.documentId);
  assert.equal(source.storageKey,archived.storageKey);
  assert.equal(sha(buffer),source.sha256);
  assert.equal(source.sha256,archived.sha256);
  assert.equal(sha(await storage.get(archived.storageKey)),source.sha256);
  assert.equal((await workspaces.personalFile(source.documentId,owner)).sha256,source.sha256);
  await assert.rejects(workspaces.personalFile(source.documentId,other),{status:404});
  for(const user of [owner,other]) await assert.rejects(workspaces.personalFile(archived.documentId,user),{status:404});
  const records = await prisma.$queryRaw`SELECT "ownerUserId" FROM "PersonalDocumentArchive" WHERE "documentId"=${archived.documentId}`;
  assert.deepEqual(records,[{ownerUserId:owner.id}]);
  if(mode==='rollback' && process.argv[3]==='return-to-candidate'){
    const {items}=await workspaces.personalArchives(owner,1);
    const item=items.find(r=>r.documentId===archived.documentId);
    assert.equal(item.version,await version(archived.documentId));
    await workspaces.changePersonal(archived.documentId,owner,{action:'RESTORE',expectedVersion:item.version});
    assert.equal((await workspaces.personalFile(archived.documentId,owner)).sha256,source.sha256);
    await assert.rejects(workspaces.personalFile(archived.documentId,other),{status:404});
    console.log('HOSTED_PRIVATE_RESTORED=PASS owner=true other=404 blob=shared');
  }
}

async function main() {
  const [mode, interruptedJobId] = process.argv.slice(2);
  assert.ok(['seed', 'restored', 'rollback', 'interrupt', 'interrupt-corpus'].includes(mode));
  const interrupt = mode === 'interrupt' || mode === 'interrupt-corpus';
  const originalCluster = mode === 'seed' || interrupt;
  const env = process.env;
  const target = new URL(env.DATABASE_URL);
  assert.equal(env.GITHUB_ACTIONS, 'true');
  assert.equal(env.RUNNER_ENVIRONMENT, 'github-hosted');
  assert.equal(target.hostname, '127.0.0.1');
  assert.equal(target.port, '55435');
  assert.equal(target.username, 'bjc_dev');
  assert.equal(target.pathname, originalCluster
    ? '/galilei_page_aware_suite9_fresh'
    : '/galilei_page_aware_suite9_from39');
  assert.equal(env.OPENSEARCH_NODE, 'http://127.0.0.1:19239');
  const root = realpathSync(env.BJC_QA_ROOT);
  const storage = new LocalDocumentStorageAdapter();
  assert.ok(root.startsWith(realpathSync(env.RUNNER_TEMP) + path.sep));
  const storagePath = realpathSync(storage.root);
  assert.ok(storagePath.startsWith(root + path.sep));
  const drillPath = path.dirname(storagePath);
  if (!originalCluster) {
    assert.equal(path.dirname(drillPath), root);
    assert.match(path.basename(drillPath), /^drill\.[a-z0-9]+$/iu);
    assert.equal(path.basename(storagePath), 'restored-storage');
  }

  const prisma = new PrismaService();
  const workspaces = new WorkspaceDocumentService(prisma, undefined, new CorpusDocumentAccessService(prisma));
  const worker = new WorkspaceOcrWorkerService(prisma);
  try {
    const [{ dataPath }] = await prisma.$queryRaw`SELECT current_setting('data_directory') AS "dataPath"`;
    assert.equal(realpathSync(dataPath), path.join(originalCluster ? root : drillPath, 'pgdata'));
    if (interrupt) {
      assert.ok(process.send && /^[a-z0-9]{20,36}$/u.test(interruptedJobId));
      const processor = new LocalPdfOcrProcessor();
      processor.processPdf = async () => {
        process.send('LEASE_CLAIMED');
        // Pause at the worker's native-processing boundary until the parent simulates a crash.
        await new Promise((resolve) => process.once('disconnect', resolve));
        throw new Error('OCR crash simulation did not stop the worker');
      };
      const Worker = mode === 'interrupt-corpus' ? CorpusOcrWorkerService : WorkspaceOcrWorkerService;
      await new Worker(prisma, processor).processNextForTest(interruptedJobId);
      throw new Error('OCR crash simulation did not reach the processing boundary');
    }
    const account = (key) => prisma.usuario.findUniqueOrThrow({
      where: { email: `hosted-${key}@example.invalid` },
      include: { rol: true },
    });
    const [admin, reader, reviewer] = await Promise.all(['admin', 'reader', 'reviewer'].map(account));
    await verifyPersonalRecovery(prisma,workspaces,mode,admin,reviewer,storage);
    if (mode === 'seed') {
      const { id } = await workspaces.createWorkspace(admin, {
        code: workspaceCode, name: 'Juzgado sintético de recuperación', type: 'JUZGADO',
      });
      const folder = await prisma.workspaceFolder.create({
        data: { workspaceId: id, name: 'Restringida', createdById: admin.id, visibilityScope: 'RESTRICTED' },
      });
      const members = await Promise.all([reader, reviewer].map((user) => prisma.workspaceMembership.create({
        data: { workspaceId: id, userId: user.id, role: 'VIEWER' },
      })));
      await prisma.workspaceFolderGrant.create({
        data: { folderId: folder.id, membershipId: members[0].id },
      });
      const files = fixtures.map(({ filename }) => {
        const buffer = readFileSync(path.join('src/corpus/fixtures', filename));
        return { originalname: filename, mimetype: 'application/pdf', buffer, size: buffer.length };
      });
      const upload = await workspaces.upload(id, admin, files, folder.id);
      assert.deepEqual(upload.results.map(({ status }) => status), ['OCR_REQUIRED', 'OCR_REQUIRED']);
      for (const { documentId } of upload.results) {
        assert.equal((await workspaces.startWorkspaceOcr(id, documentId, admin)).state, 'PENDING');
      }
      const completedFixture = await prisma.workspaceOcrJob.findFirstOrThrow({
        where: { workspaceId: id, file: { originalFilename: fixtures[0].filename } },
      });
      assert.equal(await worker.processNextForTest(completedFixture.id), true);
      const current = await prisma.workspaceOcrPage.findFirstOrThrow({where:{jobId:completedFixture.id}});
      const saved = await workspaces.approveDocumentOcr(id, current.documentId, admin, {
        pageId:current.id, pageNumber:current.pageNumber, revision:0, text:current.text+' Cotejoresguardado',
      });
      assert.equal(saved.revision,1);
    }

    const workspace = await prisma.documentWorkspace.findFirstOrThrow({
      where: { dependency: { code: workspaceCode, type: 'JUZGADO' } },
    });
    assert.equal(await prisma.workspaceOcrJob.count({ where: { workspaceId: workspace.id } }), 2);
    const index = new OpenSearchRuntimeService();
    try {
      assert.equal(await index.isReady(), true);
      for (const [position, fixture] of fixtures.entries()) {
        const job = await prisma.workspaceOcrJob.findFirstOrThrow({
          where: { workspaceId: workspace.id, file: { originalFilename: fixture.filename } },
          include: { file: true, document: true, pages: { orderBy: { pageNumber: 'asc' } } },
        });
        assert.equal(job.document.documentScope, 'PRIVATE_WORKSPACE');
        assert.equal(job.document.latestExtractionId, job.latestExtractionId);
        assert.equal(job.documentId, job.file.documentId);
        const bytes = await storage.get(job.file.storageKey);
        assert.equal(sha(bytes), job.fileSha256);
        assert.equal(job.file.sha256, job.fileSha256);
        assert.equal((await workspaces.file(workspace.id, job.documentId, reader)).filename, fixture.filename);
        await assert.rejects(workspaces.file(workspace.id, job.documentId, reviewer), { status: 404 });
        if (mode === 'seed') {
          await index.index.indexKey(`CORPUS:${job.documentId}`);
        }
        const hit = await index.client.get({ index: index.config.alias, id: job.documentId });
        assert.equal(hit.body._source.indexSchemaVersion, 4);
        assert.equal(hit.body._source.documentScope, 'PRIVATE_WORKSPACE');
        if (position === 0) {
          const [approved]=await prisma.$queryRaw`SELECT revision, "reviewedById", "machineText", text
            FROM "WorkspaceOcrPage" WHERE "jobId"=${job.id}`;
          assert.equal(approved.revision,1);
          assert.equal(approved.reviewedById,admin.id);
          assert.match(approved.machineText,/ocrtesttokenxyz/iu);
          assert.equal(approved.text,approved.machineText+' Cotejoresguardado');
          if(mode!=='rollback') assert.match(hit.body._source.canonicalSearchText,/Cotejoresguardado/iu);
          console.log('HOSTED_BACKUP_APPROVAL=PASS',mode,'revision=1');
        }
        if (position === 1 && mode !== 'rollback') {
          assert.equal(job.status, 'PENDING');
          assert.equal(job.attemptCount, 0);
          assert.equal(job.pages.length, 0);
          if (mode === 'seed') continue;
          assert.equal(await worker.processNextForTest(job.id), true);
        }
        const completed = await prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: job.id },
          include: { pages: { orderBy: { pageNumber: 'asc' } } },
        });
        assert.equal(completed.status, 'COMPLETE');
        assert.equal(completed.attemptCount, 1);
        assert.deepEqual(completed.pages.map(({ pageNumber }) => pageNumber), fixture.pages);
        completed.pages.forEach(({ text, fileSha256 }, i) => {
          assert.ok(text.normalize('NFC').toLowerCase().includes(fixture.snippets[i]));
          assert.equal(fileSha256, job.fileSha256);
        });
      }
    } finally {
      await index.onModuleDestroy();
    }
    console.log('HOSTED_RECOVERY_FIXTURES=%s PASS', mode);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Hosted recovery fixtures:', error.code ?? error.message);
  process.exitCode = 1;
});
