import { createHash, randomUUID } from 'node:crypto';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import {
  BadRequestException,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { type Server } from 'node:http';
import request from '../../test/http-contract-request';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from '../auth/auth.controller';
import { AuthService } from '../auth/auth.service';
import { ROLES } from '../auth/constants';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { RolesController } from '../roles/roles.controller';
import { RolesService } from '../roles/roles.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { EventosConsultaService } from '../estadisticas/eventos-consulta.service';
import {
  previewTelemetryRetention,
  telemetryRetentionFilter,
} from '../estadisticas/telemetry-retention';
import { WorkspaceDocumentService } from './workspace-document.service';
import { CorpusDocumentAccessService } from './corpus-document-access.service';
import { WorkspaceDocumentController } from './workspace-document.controller';
import { Client } from '@opensearch-project/opensearch';
import { OpenSearchIndexService } from '../busqueda/opensearch/opensearch-index.service';
import { SEARCH_INDEX_SCHEMA_VERSION_V4 } from '../busqueda/opensearch/opensearch-mapping';
import { OpenSearchDocumentRepository } from '../busqueda/opensearch/opensearch-document.repository';
import { OpenSearchSearchSourceAdapter } from '../busqueda/opensearch/opensearch-search-source.adapter';
import { CorpusSearchSourceAdapter } from './corpus-search.adapter';
import { LocalDocumentStorageAdapter } from './document-storage.adapter';
import { LocalPdfOcrProcessor } from './document-local-processors';
import { WorkspaceOcrWorkerService } from './workspace-ocr-worker.service';
import { CorpusOcrWorkerService } from './corpus-ocr-worker.service';
import { enqueueLocalOcrJob } from './ocr-job-queue';
import {
  lockLiveOcrAttempt,
  OCR_HEARTBEAT_INTERVAL_MS,
  renewOcrLease,
} from './ocr-attempt-lease';
import { parseSearchQuery } from '../busqueda/utils/search-parser';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';

describe('Final stability · native isolated PostgreSQL', () => {
  const prisma = new PrismaService();
  const marker = randomUUID();
  const password = randomUUID();
  let id: number;
  let editor: AuthenticatedUser;
  let administrator: AuthenticatedUser;
  let workspaceId: string;
  let dependencyId: string;
  let folderId: string;
  let memberId: string;
  const documentIds: string[] = [];
  let authApp: INestApplication;
  let users: UsuariosService;
  let documents: WorkspaceDocumentService;
  let events: EventosConsultaService;

  beforeAll(async () => {
    const target = new URL(process.env.DATABASE_URL ?? '');
    if (
      process.env.BJC_SPRINT9_PAGE_AWARE_ALLOW_ISOLATED_DATABASE !== 'true' ||
      target.hostname !== '127.0.0.1' ||
      target.port !== '55435' ||
      target.pathname !== '/galilei_page_aware_suite9_fresh' ||
      target.username !== 'bjc_dev'
    )
      throw new Error('Isolated TEST database required.');
    await prisma.$connect();
    const secret = randomUUID() + randomUUID();
    const module = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret, signOptions: { expiresIn: '5m' } }),
      ],
      controllers: [
        AuthController,
        WorkspaceDocumentController,
        RolesController,
      ],
      providers: [
        AuthService,
        JwtStrategy,
        LogsService,
        RolesService,
        UsuariosService,
        {
          provide: ConfigService,
          useValue: new ConfigService({ JWT_SECRET: secret }),
        },
        { provide: PrismaService, useValue: prisma },
        CorpusDocumentAccessService,
        {
          provide: WorkspaceDocumentService,
          useFactory: (
            client: PrismaService,
            access: CorpusDocumentAccessService,
          ) => new WorkspaceDocumentService(client, {} as never, access),
          inject: [PrismaService, CorpusDocumentAccessService],
        },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    users = module.get(UsuariosService);
    authApp = module.createNestApplication();
    authApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await authApp.init();
    const role = await prisma.rol.upsert({
      where: { nombre: 'LECTOR' },
      create: { nombre: 'LECTOR' },
      update: {},
    });
    const adminRole = await prisma.rol.upsert({
      where: { nombre: 'ADMIN' },
      create: { nombre: 'ADMIN' },
      update: {},
    });
    const passwordHash = await module.get(AuthService).hashContraseña(password);
    const user = await prisma.usuario.create({
      data: {
        nombre: 'Synthetic editor',
        email: `${marker}@example.invalid`,
        passwordHash,
        rolId: role.id,
      },
    });
    const admin = await prisma.usuario.create({
      data: {
        nombre: 'Synthetic administrator',
        email: `admin-${marker}@example.invalid`,
        passwordHash,
        rolId: adminRole.id,
      },
    });
    id = user.id;
    editor = { ...user, rol: { ...role, nombre: 'LECTOR' } };
    administrator = { ...admin, rol: { ...adminRole, nombre: 'ADMIN' } };
    const workspace = await prisma.documentWorkspace.create({
      data: {
        dependency: {
          create: { name: 'Synthetic Sala', code: marker, type: 'SALA' },
        },
      },
    });
    workspaceId = workspace.id;
    dependencyId = workspace.dependencyId;
    const member = await prisma.workspaceMembership.create({
      data: { workspaceId, userId: editor.id, role: 'EDITOR' },
    });
    memberId = member.id;
    const folder = await prisma.workspaceFolder.create({
      data: {
        workspaceId,
        name: 'Synthetic restricted',
        visibilityScope: 'RESTRICTED',
        createdById: administrator.id,
      },
    });
    folderId = folder.id;
    documents = new WorkspaceDocumentService(prisma, {} as never, {} as never);
    events = new EventosConsultaService(prisma);
  });

  const hostedUpload =
    process.env.RUNNER_ENVIRONMENT === 'github-hosted' ? it : it.skip;
  hostedUpload(
    'drops a real OpenSearch hit immediately after folder ACL revocation',
    async () => {
      if (process.env.OPENSEARCH_NODE !== 'http://127.0.0.1:19239')
        throw new Error('Hosted TEST Search target required.');
      const client = new Client({ node: process.env.OPENSEARCH_NODE });
      const repository = new OpenSearchDocumentRepository();
      const index = new OpenSearchIndexService(
        client,
        repository,
        'galilei-ci-active',
        'galilei-ci',
        SEARCH_INDEX_SCHEMA_VERSION_V4,
        false,
        'galilei-ci-active',
        false,
        true,
      );
      const sql = new CorpusSearchSourceAdapter();
      const search = new OpenSearchSearchSourceAdapter(
        client,
        'galilei-ci-active',
        'CORPUS',
        (query, context, ids) => sql.search(query, context, ids),
        undefined,
        SEARCH_INDEX_SCHEMA_VERSION_V4,
      );
      const term = 'galileifinalcertificationfixture';
      const bytes = Buffer.from(`${term}\nSynthetic ACL verification.\n`);
      const storage = new LocalDocumentStorageAdapter();
      const stored = await storage.put('acl-fixture.txt', bytes);
      const document = await prisma.corpusDocument.create({
        data: {
          title: term,
          searchText: term,
          status: 'INDEXED',
          documentScope: 'PRIVATE_WORKSPACE',
          visibility: 'RESTRICTED',
          files: {
            create: {
              storageKey: stored.storageKey,
              sha256: stored.sha256,
              sizeBytes: BigInt(bytes.length),
              originalFilename: 'acl-fixture.txt',
              mimeType: 'text/plain',
            },
          },
          workspaceDocuments: {
            create: { workspaceId, folderId, uploadedById: administrator.id },
          },
        },
      });
      documentIds.push(document.id);
      const grant = await prisma.workspaceFolderGrant.create({
        data: { folderId, membershipId: memberId },
      });
      try {
        await index.indexKey(`CORPUS:${document.id}`);
        await client.indices.refresh({ index: 'galilei-ci-active' });
        const indexed = await client.get({
          index: 'galilei-ci-active',
          id: document.id,
        });
        expect(indexed.body.found).toBe(true);
        expect(indexed.body._index).toMatch(/-v004-/u);
        const context = {
          visibility: 'ADMIN' as const,
          dialect: 'modern' as const,
          publicationPolicy: 'legacy-active-only' as const,
          sourceSystems: ['CORPUS' as const],
          documentScope: {
            kind: 'WORKSPACE' as const,
            workspaceId,
            userId: editor.id,
          },
          page: 1,
          pageSize: 10,
        };
        const parsed = parseSearchQuery(term);
        const allowed = await search.search(parsed, context);
        expect(allowed.total).toBe(1);
        expect(allowed.results.map((result) => result.sourceId)).toEqual([
          document.id,
        ]);
        const api = request(authApp.getHttpServer() as Server);
        const login = async (user: AuthenticatedUser) => {
          const response = await api
            .post('/auth/login')
            .send({ email: user.email, password })
            .expect(201);
          return (response.body as { accessToken: string }).accessToken;
        };
        const token = await login(editor);
        const adminToken = await login(administrator);
        const path = `/workspaces/${workspaceId}/documents/${document.id}`;
        const metadata = () => api.get(path).auth(token, { type: 'bearer' });
        const download = () =>
          api
            .get(`${path}/file?download=true`)
            .auth(token, { type: 'bearer' })
            .set('Range', 'bytes=0-5');
        await metadata().expect(200);
        await download()
          .expect(206)
          .expect('Content-Range', `bytes 0-5/${bytes.length}`);
        await api.get(path).auth(adminToken, { type: 'bearer' }).expect(404);
        await api
          .get(`${path}/file`)
          .auth(adminToken, { type: 'bearer' })
          .expect(404);
        await prisma.workspaceFolderGrant.delete({ where: { id: grant.id } });
        const revoked = await search.search(parsed, context);
        expect(revoked.total).toBe(0);
        expect(revoked.results).toEqual([]);
        await metadata().expect(404);
        await download().expect(404);
        expect(
          (
            await client.get({
              index: 'galilei-ci-active',
              id: document.id,
            })
          ).body.found,
        ).toBe(true);
      } finally {
        await prisma.workspaceFolderGrant.deleteMany({
          where: { id: grant.id },
        });
        await prisma.corpusDocument.delete({ where: { id: document.id } });
        await index.indexKey(`CORPUS:${document.id}`);
        await sql.close();
        await repository.close();
        await client.close();
      }
    },
  );

  hostedUpload(
    'runs independent real OCR workers for scanned and hybrid PDFs and recovers an expired lease',
    async () => {
      const service = authApp.get(WorkspaceDocumentService);
      const specs = [
        {
          file: 'sprint154a1-image-only.pdf',
          pages: [1],
          snippets: ['ocrtesttokenxyz'],
        },
        {
          file: 'sprint154a1-hybrid.pdf',
          pages: [2, 4],
          snippets: ['daño moral', '9876'],
        },
      ];
      const files = await Promise.all(
        specs.map(async ({ file }) => {
          const buffer = await readFile(
            new URL(`./fixtures/${file}`, import.meta.url),
          );
          return {
            originalname: file,
            mimetype: 'application/pdf',
            buffer,
            size: buffer.length,
          };
        }),
      );
      const upload = await service.upload(workspaceId, editor, files);
      const ids = upload.results.flatMap(({ documentId }) =>
        documentId ? [documentId] : [],
      );
      documentIds.push(...ids);
      expect(ids).toHaveLength(2);
      expect(upload.results.map(({ status }) => status)).toEqual([
        'OCR_REQUIRED',
        'OCR_REQUIRED',
      ]);
      await Promise.all([
        ...ids.map((documentId) =>
          service.startWorkspaceOcr(workspaceId, documentId, editor),
        ),
        service.startWorkspaceOcr(workspaceId, ids[0], editor),
      ]);
      const jobs = await Promise.all(
        ids.map((documentId) =>
          prisma.workspaceOcrJob.findFirstOrThrow({
            where: { workspaceId, documentId },
          }),
        ),
      );
      expect(
        await prisma.workspaceOcrJob.count({
          where: { workspaceId, documentId: { in: ids } },
        }),
      ).toBe(2);
      const victim = fork(
        'scripts/dev/hosted-recovery-fixtures.cjs',
        ['interrupt', jobs[1].id],
        {
          stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
        },
      );
      const exited = once(victim, 'exit');
      try {
        await expect(
          once(victim, 'message', {
            signal: AbortSignal.timeout(15_000),
          }),
        ).resolves.toEqual(['LEASE_CLAIMED']);
      } finally {
        victim.kill('SIGKILL');
        await expect(exited).resolves.toEqual([null, 'SIGKILL']);
      }
      const expired = await prisma.workspaceOcrJob.findUniqueOrThrow({
        where: { id: jobs[1].id },
      });
      expect(expired).toMatchObject({ status: 'RUNNING', attemptCount: 1 });
      if (!expired.leaseExpiresAt)
        throw new Error('OCR lease was not persisted');
      const workers = [0, 1, 2, 3].map(
        () => new WorkspaceOcrWorkerService(prisma, new LocalPdfOcrProcessor()),
      );
      const recovery = await workers[1].recoverStaleJobs(
        new Date(expired.leaseExpiresAt.getTime() + 1),
      );
      expect(recovery).toMatchObject({ requeued: 1 });
      const processor = new LocalPdfOcrProcessor();
      const nativeProcessor = new LocalPdfOcrProcessor();
      let markEntered!: () => void;
      const entered = new Promise<void>((resolve) => {
        markEntered = resolve;
      });
      let resumeOcr!: () => void;
      const continueOcr = new Promise<void>((resolve) => {
        resumeOcr = resolve;
      });
      processor.processPdf = async (...args) => {
        markEntered();
        await continueOcr;
        return nativeProcessor.processPdf(...args);
      };
      const firstAttempt = new WorkspaceOcrWorkerService(
        prisma,
        processor,
      ).processNextForTest(jobs[0].id);
      const competing = Promise.all(
        workers
          .slice(0, 2)
          .map((worker) => worker.processNextForTest(jobs[1].id)),
      );
      try {
        await Promise.race([
          entered,
          delay(15_000, undefined, { ref: false }).then(() => {
            throw new Error('Worker failed to claim the scanned PDF.');
          }),
        ]);
        const initial = await prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: jobs[0].id },
        });
        expect(initial.status).toBe('RUNNING');
        if (!initial.leaseExpiresAt)
          throw new Error('Missing initial OCR lease');
        const deadline = Date.now() + OCR_HEARTBEAT_INTERVAL_MS + 10_000;
        let renewed = initial;
        while (
          Date.now() < deadline &&
          renewed.leaseExpiresAt?.getTime() === initial.leaseExpiresAt.getTime()
        ) {
          await delay(250);
          renewed = await prisma.workspaceOcrJob.findUniqueOrThrow({
            where: { id: jobs[0].id },
          });
        }
        expect(renewed.leaseExpiresAt!.getTime()).toBeGreaterThan(
          initial.leaseExpiresAt.getTime(),
        );
        expect(renewed.attemptCount).toBe(1);
        expect((await competing).filter(Boolean)).toHaveLength(1);
        await prisma.$transaction(async (tx) => {
          await expect(
            lockLiveOcrAttempt(tx, 'workspace', renewed),
          ).resolves.toBe(true);
          await expect(
            renewOcrLease(prisma, 'workspace', renewed),
          ).resolves.toBe(0);
        });
        await prisma.workspaceOcrJob.update({
          where: { id: jobs[0].id },
          data: { leaseExpiresAt: new Date(0) },
        });
        await expect(renewOcrLease(prisma, 'workspace', renewed)).resolves.toBe(
          0,
        );
      } finally {
        resumeOcr();
        await Promise.all([firstAttempt, competing]);
      }
      await expect(
        prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: jobs[0].id },
          include: { pages: true },
        }),
      ).resolves.toMatchObject({
        status: 'RUNNING',
        attemptCount: 1,
        pages: [],
      });
      await expect(workers[2].recoverStaleJobs()).resolves.toMatchObject({
        requeued: 1,
      });
      const attempts = await Promise.all(
        workers.slice(2).map((worker) => worker.processNextForTest(jobs[0].id)),
      );
      expect(attempts.filter(Boolean)).toHaveLength(1);
      for (const [position, job] of jobs.entries()) {
        const result = await prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: job.id },
          include: { pages: { orderBy: { pageNumber: 'asc' } } },
        });
        expect(result).toMatchObject({
          status: 'COMPLETE',
          attemptCount: 2,
        });
        expect(result.pages.map(({ pageNumber }) => pageNumber)).toEqual(
          specs[position].pages,
        );
        result.pages.forEach(({ text, fileSha256 }, page) => {
          expect(text.normalize('NFC').toLowerCase()).toContain(
            specs[position].snippets[page],
          );
          expect(fileSha256).toBe(
            createHash('sha256').update(files[position].buffer).digest('hex'),
          );
        });
      }
    },
  );
  hostedUpload(
    'certifies native Corpus OCR, heartbeat, expired attempts, timeout and human revision preservation',
    async () => {
      const nativeProcessor = new LocalPdfOcrProcessor();
      const storage = new LocalDocumentStorageAdapter();
      const makeJob = async (
        label: string,
        filename: string,
        pageCount: number,
        scannedPages: number[],
      ) => {
        const bytes = await readFile(
          new URL(`./fixtures/${filename}`, import.meta.url),
        );
        const stored = await storage.put(filename, bytes);
        const doc = await prisma.corpusDocument.create({
          data: {
            title: `Corpus OCR sintético ${label}`,
            status: 'OCR_PROCESSING',
            files: {
              create: {
                originalFilename: filename,
                mimeType: 'application/pdf',
                storageKey: stored.storageKey,
                sha256: stored.sha256,
                sizeBytes: BigInt(stored.sizeBytes),
              },
            },
          },
          include: { files: true },
        });
        documentIds.push(doc.id);
        const file = doc.files[0];
        const extraction = await prisma.corpusExtraction.create({
          data: {
            documentId: doc.id,
            fileId: file.id,
            extractor: 'fixture',
            extractorVersion: '1',
            status: 'OCR_REQUIRED',
            pages: {
              create: Array.from({ length: pageCount }, (_, index) => ({
                pageNumber: index + 1,
                text: scannedPages.includes(index + 1)
                  ? ''
                  : `Texto nativo sintético de la página ${index + 1}`,
                processingStatus: scannedPages.includes(index + 1)
                  ? 'OCR_REQUIRED'
                  : 'TEXT_NATIVE',
              })),
            },
          },
        });
        await prisma.corpusDocument.update({
          where: { id: doc.id },
          data: { latestExtractionId: extraction.id },
        });
        const input = {
          documentId: doc.id,
          fileId: file.id,
          fileSha256: stored.sha256,
          pageNumbers: scannedPages,
        };
        const queued = await prisma.$transaction((tx) =>
          enqueueLocalOcrJob(tx, nativeProcessor, input),
        );
        if (!queued?.created)
          throw new Error('Corpus OCR fixture was not queued.');
        return { id: queued.id, doc, file, extraction, stored, input };
      };
      const long = await makeJob('lease', 'sprint154a1-hybrid.pdf', 4, [2, 4]);
      const interrupted = await makeJob(
        'interrupt',
        'sprint154a1-image-only.pdf',
        1,
        [1],
      );
      const timeout = await makeJob(
        'timeout',
        'sprint154a1-image-only.pdf',
        1,
        [1],
      );
      const cancelled = await makeJob(
        'cancelled',
        'sprint154a1-image-only.pdf',
        1,
        [1],
      );
      const review = await prisma.ocrHumanReview.create({
        data: {
          documentId: long.doc.id,
          fileId: long.file.id,
          createdById: administrator.id,
          status: 'IN_REVIEW',
          revisions: {
            create: {
              actorId: administrator.id,
              action: 'EDIT_TEXT',
              textSnapshot: 'Corrección humana sintética conservada',
            },
          },
        },
        include: { revisions: true },
      });
      const workers = [0, 1].map(
        () => new CorpusOcrWorkerService(prisma, nativeProcessor),
      );
      try {
        const victim = fork(
          'scripts/dev/hosted-recovery-fixtures.cjs',
          ['interrupt-corpus', interrupted.id],
          {
            stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
          },
        );
        const exited = once(victim, 'exit');
        try {
          await expect(
            once(victim, 'message', { signal: AbortSignal.timeout(15_000) }),
          ).resolves.toEqual(['LEASE_CLAIMED']);
        } finally {
          victim.kill('SIGKILL');
          await expect(exited).resolves.toEqual([null, 'SIGKILL']);
        }
        const interruptedAttempt = await prisma.corpusOcrJob.findUniqueOrThrow({
          where: { id: interrupted.id },
        });
        expect(interruptedAttempt).toMatchObject({
          status: 'RUNNING',
          attemptCount: 1,
        });
        await prisma.$executeRaw`UPDATE "CorpusOcrJob" SET "leaseExpiresAt" = clock_timestamp() - INTERVAL '1 second' WHERE "id" = ${interrupted.id}`;
        await expect(workers[0].recoverStaleJobs()).resolves.toMatchObject({
          requeued: 1,
        });

        const blocked = new LocalPdfOcrProcessor();
        let release!: () => void;
        let notifyRendered!: () => void;
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        const rendered = new Promise<void>((resolve) => {
          notifyRendered = resolve;
        });
        blocked.processPdf = async (...args) => {
          const result = await nativeProcessor.processPdf(...args);
          notifyRendered();
          await gate;
          return result;
        };
        const oldWorker = new CorpusOcrWorkerService(prisma, blocked);
        const oldAttempt = oldWorker.processNextForTest(long.id);
        try {
          await Promise.race([
            rendered,
            delay(15_000, undefined, { ref: false }).then(() => {
              throw new Error('Corpus OCR did not render the hybrid fixture.');
            }),
          ]);
          const first = await prisma.corpusOcrJob.findUniqueOrThrow({
            where: { id: long.id },
          });
          expect(first).toMatchObject({ status: 'RUNNING', attemptCount: 1 });
          if (!first.leaseExpiresAt)
            throw new Error('Initial Corpus lease missing.');
          await expect(workers[0].processNextForTest(long.id)).resolves.toBe(
            false,
          );
          const deadline = Date.now() + OCR_HEARTBEAT_INTERVAL_MS + 10_000;
          let current = first;
          while (
            Date.now() < deadline &&
            current.leaseExpiresAt?.getTime() === first.leaseExpiresAt.getTime()
          ) {
            await delay(200);
            current = await prisma.corpusOcrJob.findUniqueOrThrow({
              where: { id: long.id },
            });
          }
          expect(current.leaseExpiresAt?.getTime()).toBeGreaterThan(
            first.leaseExpiresAt.getTime(),
          );
          expect(current.attemptCount).toBe(1);
          await prisma.$executeRaw`UPDATE "CorpusOcrJob" SET "leaseExpiresAt" = clock_timestamp() - INTERVAL '1 second' WHERE "id" = ${long.id}`;
          await expect(renewOcrLease(prisma, 'corpus', current)).resolves.toBe(
            0,
          );
          await expect(workers[0].recoverStaleJobs()).resolves.toMatchObject({
            requeued: 1,
          });
          const contenders = await Promise.all(
            workers.map((worker) => worker.processNextForTest(long.id)),
          );
          expect(contenders.filter(Boolean)).toHaveLength(1);
        } finally {
          release();
          await oldAttempt;
        }
        await expect(
          workers[1].processNextForTest(interrupted.id),
        ).resolves.toBe(true);

        const faultDir = await mkdtemp(
          join(nativeProcessor.config.tempDir, 'corpus-ocr-fault-'),
        );
        const rendererPath = join(faultDir, 'pdftoppm-stalled');
        await writeFile(
          rendererPath,
          '#!/bin/sh\nif [ "$1" = "-v" ]; then exec pdftoppm -v; fi\nexec sleep 5\n',
          { flag: 'wx', mode: 0o700 },
        );
        try {
          await prisma.corpusOcrJob.update({
            where: { id: timeout.id },
            data: { timeoutMs: 1000 },
          });
          const stalledProcessor = new LocalPdfOcrProcessor({
            ...nativeProcessor.config,
            rendererPath,
          });
          expect(stalledProcessor.identity()).toBe(nativeProcessor.identity());
          const stalledWorker = new CorpusOcrWorkerService(
            prisma,
            stalledProcessor,
          );
          await expect(
            stalledWorker.processNextForTest(timeout.id),
          ).resolves.toBe(true);
        } finally {
          await unlink(rendererPath);
          await rmdir(faultDir);
        }
        await expect(
          prisma.corpusOcrJob.findUniqueOrThrow({ where: { id: timeout.id } }),
        ).resolves.toMatchObject({
          status: 'PENDING',
          attemptCount: 1,
          errorCode: 'OCR_TIMEOUT',
        });
        await prisma.corpusOcrJob.update({
          where: { id: timeout.id },
          data: { timeoutMs: nativeProcessor.config.timeoutMs },
        });
        await expect(workers[1].processNextForTest(timeout.id)).resolves.toBe(
          true,
        );

        await prisma.corpusDocument.update({
          where: { id: cancelled.doc.id },
          data: { latestExtractionId: null },
        });
        await expect(workers[0].processNextForTest(cancelled.id)).resolves.toBe(
          true,
        );
        await expect(
          prisma.corpusOcrJob.findUniqueOrThrow({
            where: { id: cancelled.id },
          }),
        ).resolves.toMatchObject({
          status: 'CANCELLED',
          errorCode: 'SOURCE_REPLACED',
          attemptCount: 1,
        });
        await expect(
          prisma.corpusExtraction.count({
            where: { documentId: cancelled.doc.id },
          }),
        ).resolves.toBe(1);

        for (const fixture of [long, interrupted, timeout]) {
          const result = await prisma.corpusOcrJob.findUniqueOrThrow({
            where: { id: fixture.id },
          });
          expect(result).toMatchObject({
            status: 'COMPLETE',
            attemptCount: 2,
            leaseExpiresAt: null,
            fileSha256: fixture.stored.sha256,
          });
          const extraction = await prisma.corpusExtraction.findFirstOrThrow({
            where: { documentId: fixture.doc.id, status: 'OCR_COMPLETE' },
            include: { pages: { orderBy: { pageNumber: 'asc' } } },
          });
          expect(result.provenance).toMatchObject({
            resultExtractionId: extraction.id,
          });
          expect(extraction.pages.length).toBe(fixture === long ? 4 : 1);
          expect(extraction.text.normalize('NFC').toLowerCase()).toContain(
            fixture === long ? 'daño moral' : 'ocrtesttokenxyz',
          );
          if (fixture === long) {
            expect(extraction.pages[0].text).toBe(
              'Texto nativo sintético de la página 1',
            );
            expect(extraction.pages[3].text).toContain('9876');
          }
          await expect(
            prisma.corpusExtraction.count({
              where: { documentId: fixture.doc.id },
            }),
          ).resolves.toBe(2);
          const original = await storage.get(fixture.stored.storageKey);
          expect(createHash('sha256').update(original).digest('hex')).toBe(
            fixture.stored.sha256,
          );
        }
        await expect(
          prisma.ocrHumanReview.findUniqueOrThrow({
            where: { id: review.id },
            include: { revisions: true },
          }),
        ).resolves.toEqual(review);
        await expect(workers[0].recoverStaleJobs()).resolves.toEqual({
          requeued: 0,
          failed: 0,
        });
        console.log(
          'HOSTED_CORPUS_OCR=PASS heartbeat recovery stale-write native-timeout native-retry cancellation human-revision',
        );
      } finally {
        await prisma.ocrHumanReview.delete({ where: { id: review.id } });
      }
    },
  );

  hostedUpload(
    'imports and deduplicates 1, 20, 100 and 500 synthetic files over authenticated HTTP',
    async () => {
      const existing = await prisma.workspaceDocument.count({
        where: { workspaceId, folderId: null },
      });
      const api = request(authApp.getHttpServer() as Server);
      const principal = await api
        .post('/auth/login')
        .send({ email: editor.email, password })
        .expect(201);
      const token = (principal.body as { accessToken: string }).accessToken;
      const upload = (count: number, start: number, length: number) => {
        let call = api
          .post(`/workspaces/${workspaceId}/documents/upload`)
          .auth(token, { type: 'bearer' });
        for (let i = start; i < start + length; i += 1) {
          const bytes = Buffer.from(
            `Galilei synthetic fixture ${count}-${i} ` +
              'texto de prueba reproducible. '.repeat(128),
          );
          call = call.attach('files', bytes, `synthetic-${count}-${i}.txt`);
        }
        return call.expect(201);
      };
      for (const count of [1, 20, 100, 500]) {
        for (let start = 0; start < count; start += 20) {
          const result = await upload(
            count,
            start,
            Math.min(20, count - start),
          );
          const files = (
            result.body as {
              results: {
                documentId?: string;
                duplicate: boolean;
                status: string;
              }[];
            }
          ).results;
          documentIds.push(
            ...files.flatMap(({ documentId }) =>
              documentId ? [documentId] : [],
            ),
          );
          expect(files).toHaveLength(Math.min(20, count - start));
          expect(
            files.every(
              (file) =>
                file.documentId && !file.duplicate && file.status !== 'ERROR',
            ),
          ).toBe(true);
        }
        const repeated = await upload(count, 0, 1);
        expect(repeated.body).toMatchObject({ results: [{ duplicate: true }] });
      }
      await expect(
        prisma.workspaceDocument.count({
          where: { workspaceId, folderId: null },
        }),
      ).resolves.toBe(existing + 621);
    },
  );

  it('uses an HttpOnly same-origin cookie without giving browser JavaScript a token', async () => {
    const browser = request.agent(authApp.getHttpServer() as Server);
    const login = await browser
      .post('/auth/login')
      .set('X-Galilei-Session', 'cookie')
      .set('Sec-Fetch-Site', 'same-origin')
      .send({ email: editor.email, password })
      .expect(201);
    expect(login.body).not.toHaveProperty('accessToken');
    expect(String(login.headers['set-cookie'])).toMatch(
      /HttpOnly; SameSite=Strict/u,
    );
    await browser.get('/auth/me').expect(200);
    await browser
      .post('/auth/logout')
      .set('Sec-Fetch-Site', 'same-site')
      .expect(403);
    await browser
      .post('/auth/logout')
      .set('Authorization', 'Basic ignored')
      .set('Sec-Fetch-Site', 'same-site')
      .expect(403);
    await browser.get('/auth/me').expect(200);
    await browser
      .post('/auth/logout')
      .set('Sec-Fetch-Site', 'same-origin')
      .expect(201);
    await browser.get('/auth/me').expect(401);
    await request(authApp.getHttpServer() as Server)
      .post('/auth/login')
      .set('X-Galilei-Session', 'cookie')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ email: editor.email, password })
      .expect(403);
  });

  afterAll(async () => {
    if (id) {
      await prisma.eventoConsulta.deleteMany({ where: { usuarioId: id } });
      await prisma.corpusDocument.deleteMany({
        where: { id: { in: documentIds } },
      });
      if (workspaceId)
        await prisma.documentWorkspace.deleteMany({
          where: { id: workspaceId },
        });
      if (dependencyId)
        await prisma.documentDependency.deleteMany({
          where: { id: dependencyId },
        });
      await prisma.usuario.deleteMany({
        where: {
          id: { in: [id, ...(administrator ? [administrator.id] : [])] },
        },
      });
    }
    await authApp?.close();
    await prisma.$disconnect();
  });

  hostedUpload(
    'keeps global roles stable and preserves an administrator under concurrent changes',
    async () => {
      const api = request(authApp.getHttpServer() as Server);
      const login = await api
        .post('/auth/login')
        .send({ email: administrator.email, password })
        .expect(201);
      const { accessToken } = login.body as { accessToken: string };
      const adminRoleId = administrator.rol.id;
      const readerRoleId = editor.rol.id;
      const rolePath = `/roles/${adminRoleId}`;
      await api
        .patch(rolePath)
        .auth(accessToken, { type: 'bearer' })
        .send({ nombre: 'SYNTHETIC-ROLE-CHANGE' })
        .expect(409);
      await api
        .delete(rolePath)
        .auth(accessToken, { type: 'bearer' })
        .expect(409);

      const adminScope = { activo: true, rol: { nombre: ROLES.ADMIN } };
      const others = await prisma.usuario.findMany({
        where: { ...adminScope, id: { not: administrator.id } },
        select: { id: true },
      });
      const otherIds = others.map(({ id }) => id);
      const changedUsers = [administrator.id, editor.id];
      await prisma.$transaction([
        prisma.usuario.updateMany({
          where: { id: { in: otherIds } },
          data: { activo: false },
        }),
        prisma.usuario.update({
          where: { id: editor.id },
          data: { rolId: adminRoleId },
        }),
      ]);
      const audit = {
        accion: 'USER_ROLE_CHANGE',
        entidad: 'Usuario',
        entidadId: { in: changedUsers },
      };
      try {
        const auditCount = await prisma.accionLog.count({ where: audit });
        const results = await Promise.allSettled(
          changedUsers.map((id) =>
            users.update(id, { rolId: readerRoleId }, administrator.id),
          ),
        );
        expect(
          results.filter(({ status }) => status === 'fulfilled'),
        ).toHaveLength(1);
        expect(
          results.find(({ status }) => status === 'rejected'),
        ).toMatchObject({
          reason: expect.any(BadRequestException) as unknown,
        });
        await expect(prisma.usuario.count({ where: adminScope })).resolves.toBe(
          1,
        );
        await expect(prisma.accionLog.count({ where: audit })).resolves.toBe(
          auditCount + 1,
        );
      } finally {
        await prisma.$transaction([
          prisma.usuario.update({
            where: { id: editor.id },
            data: { rolId: readerRoleId },
          }),
          prisma.usuario.update({
            where: { id: administrator.id },
            data: { rolId: adminRoleId },
          }),
          prisma.usuario.updateMany({
            where: { id: { in: otherIds } },
            data: { activo: true },
          }),
        ]);
      }
    },
  );

  it('denies an uploader after grant revocation, and permits only one concurrent conversion after restoration', async () => {
    const doc = await prisma.corpusDocument.create({
      data: {
        title: 'Synthetic restricted PDF',
        documentScope: 'PRIVATE_WORKSPACE',
      },
    });
    documentIds.push(doc.id);
    const link = await prisma.workspaceDocument.create({
      data: {
        workspaceId,
        folderId,
        uploadedById: editor.id,
        documentId: doc.id,
      },
    });
    const grant = await prisma.workspaceFolderGrant.create({
      data: { folderId, membershipId: memberId },
    });
    const source = await prisma.documentSource.create({
      data: {
        workspaceId,
        name: 'Synthetic source',
        path: 'synthetic',
        createdById: administrator.id,
      },
    });
    const sourceFile = await prisma.sourceFile.create({
      data: {
        sourceId: source.id,
        relativePath: 'restricted/fixture.pdf',
        normalizedPath: 'restricted\\fixture.pdf',
        fileName: 'fixture.pdf',
        extension: '.pdf',
        sizeBytes: 1n,
        modifiedAt: new Date(),
        documentId: doc.id,
      },
    });
    await expect(
      documents.searchSourceFolders(workspaceId, source.id, editor),
    ).resolves.toMatchObject({
      folders: [{ name: 'restricted', fileCount: 1 }],
    });
    await expect(documents.folders(workspaceId, editor)).resolves.toEqual([
      expect.objectContaining({ id: folderId, authorizedCount: 1 }),
    ]);
    await prisma.workspaceFolderGrant.delete({ where: { id: grant.id } });
    await expect(
      documents.searchSourceFolders(workspaceId, source.id, editor),
    ).resolves.toMatchObject({ folders: [] });
    await expect(
      documents.searchSources(workspaceId, editor),
    ).resolves.toContainEqual(
      expect.objectContaining({ id: source.id, fileCount: 0 }),
    );
    await expect(documents.folders(workspaceId, editor)).resolves.toEqual([]);
    const convert = () =>
      documents.makeDocumentPersonal(workspaceId, doc.id, editor, {
        confirmAccessChange: true,
      });
    await expect(convert()).rejects.toMatchObject({ status: 404 });
    await expect(
      documents.makeDocumentPersonal(workspaceId, doc.id, administrator, {
        confirmAccessChange: true,
      }),
    ).rejects.toMatchObject({ status: 404 });
    await prisma.sourceFile.delete({ where: { id: sourceFile.id } });
    await prisma.workspaceFolderGrant.create({
      data: { folderId, membershipId: memberId },
    });
    const results = await Promise.allSettled([convert(), convert()]);
    expect(results.map(({ status }) => status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ]);
    expect(
      await prisma.workspaceDocument.findUnique({ where: { id: link.id } }),
    ).toMatchObject({ workspaceId: null, ownerUserId: editor.id });
  });

  it('validates workspace HTTP contracts and preserves the last administrator under concurrent edits', async () => {
    const api = request(authApp.getHttpServer() as Server);
    const login = await api
      .post('/auth/login')
      .send({ email: administrator.email, password })
      .expect(201);
    const token = (login.body as { accessToken: string }).accessToken;
    const base = `/workspaces/${workspaceId}`;
    const change = (userId: number) =>
      api
        .post(`${base}/members`)
        .auth(token, { type: 'bearer' })
        .send({ userId, role: 'VIEWER', active: false });
    for (const body of [
      {},
      { userId: String(editor.id), role: 'VIEWER' },
      { userId: editor.id, role: 'VIEWER', active: 'false' },
      { userId: editor.id, role: 'VIEWER', active: null },
      { userId: editor.id, role: 'NOT_A_ROLE' },
      { userId: editor.id, role: 'VIEWER', unexpected: true },
    ]) {
      await api
        .post(`${base}/members`)
        .auth(token, { type: 'bearer' })
        .send(body)
        .expect(400);
    }
    await api
      .patch(`${base}/folders/${folderId}/access`)
      .auth(token, { type: 'bearer' })
      .send({ userIds: editor.id })
      .expect(400);
    await api
      .get(`${base}/documents?page=0`)
      .auth(token, { type: 'bearer' })
      .expect(400);
    await api
      .get(`${base}/documents?page=1.5`)
      .auth(token, { type: 'bearer' })
      .expect(400);
    await api.get(`${base}/documents?page=1&pageSize=25`).expect(401);

    const adminMembership = await prisma.workspaceMembership.create({
      data: { workspaceId, userId: administrator.id, role: 'ADMIN' },
    });
    try {
      await prisma.workspaceMembership.update({
        where: { id: memberId },
        data: { role: 'ADMIN' },
      });
      const results = await Promise.all([
        change(editor.id),
        change(administrator.id),
      ]);
      expect(results.map(({ status }) => status).sort()).toEqual([201, 400]);
      await expect(
        prisma.workspaceMembership.count({
          where: { workspaceId, active: true, role: 'ADMIN' },
        }),
      ).resolves.toBe(1);
      await expect(
        prisma.accionLog.count({
          where: { usuarioId: administrator.id, accion: 'MEMBER_UPSERT' },
        }),
      ).resolves.toBe(1);
    } finally {
      await prisma.workspaceMembership.update({
        where: { id: memberId },
        data: { role: 'EDITOR', active: true },
      });
      await prisma.workspaceMembership.delete({
        where: { id: adminMembership.id },
      });
    }
  });

  it('paginates a personal folder without overlaps above 500, with no access for a different user', async () => {
    const folder = await prisma.workspaceFolder.create({
      data: {
        name: 'Synthetic personal',
        visibilityScope: 'PERSONAL',
        createdById: id,
        ownerUserId: id,
      },
    });
    const before = documentIds.length;
    try {
      for (const target of [0, 1, 100, 101, 501]) {
        const start = documentIds.length - before;
        const ids = await prisma.corpusDocument.createManyAndReturn({
          data: Array.from({ length: target - start }, () => ({
            title: 'Synthetic document',
            documentScope: 'PRIVATE_WORKSPACE',
          })),
          select: { id: true },
        });
        documentIds.push(...ids.map(({ id: docId }) => docId));
        await prisma.workspaceDocument.createMany({
          data: ids.map(({ id: documentId }) => ({
            documentId,
            folderId: folder.id,
            ownerUserId: id,
            uploadedById: id,
          })),
        });
        const first = await documents.personalDocuments(editor, folder.id, {
          page: 1,
          pageSize: 100,
        });
        if (Array.isArray(first))
          throw new Error('Expected a paginated result.');
        expect(first.total).toBe(target);
        expect(first.items).toHaveLength(Math.min(100, target));
      }
      const ids = new Set<string>();
      for (let page = 1; page <= 6; page += 1) {
        const result = await documents.personalDocuments(editor, folder.id, {
          page,
          pageSize: 100,
        });
        if (Array.isArray(result))
          throw new Error('Expected a paginated result.');
        result.items.forEach(({ documentId }) => ids.add(documentId));
      }
      expect(ids.size).toBe(501);
      await expect(
        documents.personalDocuments(administrator, folder.id, {
          page: 1,
          pageSize: 100,
        }),
      ).rejects.toMatchObject({ status: 404 });
    } finally {
      await prisma.workspaceFolder.delete({ where: { id: folder.id } });
    }
  });

  it('aggregates 5,101 events and omits user text from new telemetry', async () => {
    const sampleDate = new Date('2025-05-13T10:00:00.000Z');
    await prisma.eventoConsulta.createMany({
      data: Array.from({ length: 5100 }, () => ({
        usuarioId: id,
        tipoEvento: 'search_internal',
        createdAt: sampleDate,
        metadata: { filtrosUsados: { sala: true }, cantidadResultados: 0 },
      })),
    });
    const event = await events.track({
      usuarioId: id,
      tipoEvento: 'search_internal',
      metadata: {
        query: marker,
        filtrosUsados: { q: marker, unexpected: marker },
        cantidadResultados: 0,
      },
    });
    expect(event.metadata).toEqual({
      filtrosUsados: { q: true },
      cantidadResultados: 0,
    });
    await prisma.eventoConsulta.update({
      where: { id: event.id },
      data: { createdAt: sampleDate },
    });
    const query = {
      tipoEvento: 'search_internal',
      fechaDesde: sampleDate,
      fechaHasta: sampleDate,
    };
    expect(await events.countEmptySearches(query)).toBe(5101);
    expect(await events.filterUsage(query)).toEqual([
      { filtro: 'sala', total: 5100 },
      { filtro: 'q', total: 1 },
    ]);
    expect(
      (await events.activityByDay(query)).reduce(
        (sum, row) => sum + row.total,
        0,
      ),
    ).toBe(5101);
  });

  it('simulates the telemetry cutoff in an isolated rolled-back transaction', async () => {
    const cutoff = new Date('2026-09-24T00:00:00.000Z');
    const telemetry = { usuarioId: id, tipoEvento: 'search_internal_cita' };
    const rollback = new Error('Synthetic retention rehearsal complete');
    await expect(
      prisma.$transaction(async (tx) => {
        const existingBefore = await tx.eventoConsulta.count({
          where: telemetry,
        });
        expect(existingBefore).toBe(0);
        const held = await tx.eventoConsulta.create({
          data: { ...telemetry, createdAt: new Date(0) },
        });
        const excluded = await tx.eventoConsulta.create({
          data: {
            ...telemetry,
            tipoEvento: 'hosted_retention_test',
            createdAt: new Date(0),
          },
        });
        await tx.eventoConsulta.createMany({
          data: [
            { ...telemetry, createdAt: new Date(cutoff.getTime() - 1) },
            { ...telemetry, createdAt: cutoff },
            { ...telemetry, createdAt: new Date(cutoff.getTime() + 1) },
          ],
        });
        const search = await tx.busquedaGuardada.create({
          data: {
            usuarioId: id,
            nombre: 'Synthetic saved search',
            queryJson: { q: 'synthetic' },
          },
        });
        const audit = await tx.accionLog.create({
          data: {
            usuarioId: id,
            entidad: 'TEST',
            accion: 'RETENTION',
            createdAt: new Date(0),
          },
        });
        const policy = {
          cutoffUtc: cutoff.toISOString(),
          eventTypes: [telemetry.tipoEvento],
          protectedEventIds: [held.id],
          subjectUserIds: [id],
        };
        const preview = await previewTelemetryRetention(tx, policy);
        await expect(previewTelemetryRetention(tx, policy)).resolves.toEqual(
          preview,
        );
        expect(preview).toMatchObject({ mode: 'preview', total: 1 });
        await expect(
          previewTelemetryRetention(tx, {
            ...policy,
            cutoffUtc: '2026-09-24',
          }),
        ).rejects.toThrow('UTC');
        const eligible = telemetryRetentionFilter(policy);
        await expect(
          tx.eventoConsulta.count({ where: eligible }),
        ).resolves.toBe(1);
        await expect(
          tx.eventoConsulta.deleteMany({ where: eligible }),
        ).resolves.toEqual({ count: 1 });
        await expect(
          tx.eventoConsulta.deleteMany({ where: eligible }),
        ).resolves.toEqual({ count: 0 });
        await expect(
          tx.eventoConsulta.findMany({
            where: telemetry,
            orderBy: { createdAt: 'asc' },
            select: { createdAt: true },
          }),
        ).resolves.toEqual([
          { createdAt: new Date(0) },
          { createdAt: cutoff },
          { createdAt: new Date(cutoff.getTime() + 1) },
        ]);
        await expect(
          tx.busquedaGuardada.count({ where: { id: search.id } }),
        ).resolves.toBe(1);
        await expect(
          tx.accionLog.count({ where: { id: audit.id } }),
        ).resolves.toBe(1);
        await expect(
          tx.eventoConsulta.count({ where: { id: excluded.id } }),
        ).resolves.toBe(1);
        throw rollback;
      }),
    ).rejects.toBe(rollback);
    await expect(
      prisma.eventoConsulta.count({ where: telemetry }),
    ).resolves.toBe(0);
  });

  it('authenticates with a real JWT and revokes it for every tab after logout', async () => {
    const api = request(authApp.getHttpServer() as Server);
    const login = await api
      .post('/auth/login')
      .send({ email: editor.email, password })
      .expect(201);
    const token = (login.body as { accessToken: string }).accessToken;
    await api.get('/auth/me').auth(token, { type: 'bearer' }).expect(200);
    await api.post('/auth/logout').auth(token, { type: 'bearer' }).expect(201);
    await api.get('/auth/me').auth(token, { type: 'bearer' }).expect(401);
    await api
      .post('/auth/login')
      .send({ email: editor.email, password })
      .expect(201);
  });
});
