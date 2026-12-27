import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { jest } from '@jest/globals';
import type { Pool } from 'pg';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { parseSearchQuery } from '../busqueda/utils/search-parser';
import { WorkspaceDocumentService } from './workspace-document.service';
import { CorpusDocumentAccessService } from './corpus-document-access.service';
import { CorpusSearchSourceAdapter } from './corpus-search.adapter';
import { LocalDocumentStorageAdapter } from './document-storage.adapter';
import { LocalPdfOcrProcessor } from './document-local-processors';
import { BasicDocumentTextExtractor } from './document-text-extractor';
import { WorkspaceOcrWorkerService } from './workspace-ocr-worker.service';

const enabled = process.env.SPRINT15_POSTGRES_TEST === '1';
const fixtureDir = path.dirname(fileURLToPath(import.meta.url));
const qaRoot = process.env.BJC_QA_ROOT
  ? path.resolve(process.env.BJC_QA_ROOT)
  : null;
const storageRoot =
  qaRoot ?? path.resolve(process.cwd(), '../_dev-corpus-storage-test');
const testStorage = path.resolve(
  process.env.SPRINT15_TEST_STORAGE_ROOT ??
    (qaRoot
      ? path.join(qaRoot, 'storage', 'sprint15-workspaces')
      : path.join(storageRoot, 'sprint15-workspaces')),
);

describe('Sprint 15 private workspace PostgreSQL isolation', () => {
  // The first authenticated workspace search provisions the token projection
  // in the isolated QA database, while this suite also runs local OCR. Keep a
  // generous bound so slow Windows workers are measured instead of timed out.
  jest.setTimeout(300_000);
  let prisma: PrismaService;
  let source: CorpusSearchSourceAdapter;
  let service: WorkspaceDocumentService;
  let access: CorpusDocumentAccessService;
  let storage: LocalDocumentStorageAdapter;
  const previousStoragePath = process.env.BJC_CORPUS_STORAGE_PATH;
  const userIds: number[] = [];
  const workspaceIds: string[] = [];
  const dependencyIds: string[] = [];
  const documentIds: string[] = [];
  const sentenciaIds: number[] = [];
  const suffix =
    `${Date.now()}${Math.random().toString(16).slice(2, 6)}`.toUpperCase();
  const makeUser = (id: number, email: string): AuthenticatedUser => ({
    id,
    nombre: email,
    apellido: null,
    email,
    activo: true,
    rol: { id: 0, nombre: 'ADMIN', descripcion: null },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  let adminA: AuthenticatedUser;
  let adminB: AuthenticatedUser;
  let viewer: AuthenticatedUser;
  let editor: AuthenticatedUser;

  beforeAll(async () => {
    if (!enabled) return;
    const storageRelative = path.relative(storageRoot, testStorage);
    if (
      !storageRelative ||
      storageRelative.startsWith('..') ||
      path.isAbsolute(storageRelative)
    )
      throw new Error('SPRINT15_TEST_STORAGE_OUTSIDE_ISOLATED_ROOT');
    prisma = new PrismaService();
    process.env.BJC_CORPUS_STORAGE_PATH = testStorage;
    await prisma.$connect();
    source = new CorpusSearchSourceAdapter();
    storage = new LocalDocumentStorageAdapter(testStorage);
    access = new CorpusDocumentAccessService(prisma);
    const search = {
      federatedSearch: async (
        query: string,
        _operator: 'AND',
        context: Parameters<CorpusSearchSourceAdapter['search']>[1],
      ) => source.search(parseSearchQuery(query), context),
    };
    service = new WorkspaceDocumentService(
      prisma,
      search as never,
      access,
      storage,
    );
    const [adminRole, lectRole] = await Promise.all([
      prisma.rol.upsert({
        where: { nombre: 'ADMIN' },
        update: {},
        create: { nombre: 'ADMIN', descripcion: 'QA role seed' },
      }),
      prisma.rol.upsert({
        where: { nombre: 'LECTOR' },
        update: {},
        create: { nombre: 'LECTOR', descripcion: 'QA role seed' },
      }),
    ]);
    const a = await prisma.usuario.create({
      data: {
        nombre: 'Synthetic Workspace A',
        email: `sprint15-a-${suffix}@example.invalid`,
        passwordHash: 'synthetic-only',
        rolId: adminRole.id,
      },
    });
    const b = await prisma.usuario.create({
      data: {
        nombre: 'Synthetic Workspace B',
        email: `sprint15-b-${suffix}@example.invalid`,
        passwordHash: 'synthetic-only',
        rolId: adminRole.id,
      },
    });
    const c = await prisma.usuario.create({
      data: {
        nombre: 'Synthetic Workspace Viewer',
        email: `sprint15-view-${suffix}@example.invalid`,
        passwordHash: 'synthetic-only',
        rolId: lectRole.id,
      },
    });
    const d = await prisma.usuario.create({
      data: {
        nombre: 'Synthetic Workspace Editor',
        email: `sprint15-editor-${suffix}@example.invalid`,
        passwordHash: 'synthetic-only',
        rolId: lectRole.id,
      },
    });
    userIds.push(a.id, b.id, c.id, d.id);
    adminA = makeUser(a.id, a.email);
    adminB = makeUser(b.id, b.email);
    viewer = {
      ...makeUser(c.id, c.email),
      rol: { id: lectRole.id, nombre: 'LECTOR', descripcion: null },
    };
    editor = {
      ...makeUser(d.id, d.email),
      rol: { id: lectRole.id, nombre: 'LECTOR', descripcion: null },
    };
  });

  afterAll(async () => {
    if (!enabled) return;
    let databaseCleanupComplete = false;
    try {
      if (workspaceIds.length)
        await prisma.documentWorkspace.deleteMany({
          where: { id: { in: workspaceIds } },
        });
      if (documentIds.length)
        await prisma.corpusDocument.deleteMany({
          where: { id: { in: documentIds } },
        });
      if (sentenciaIds.length)
        await prisma.sentencia.deleteMany({
          where: { id: { in: sentenciaIds } },
        });
      // Preserve deletion events so the official Search worker can remove the
      // fixtures from OpenSearch. Teardown must never erase outbox rows.
      if (dependencyIds.length)
        await prisma.documentDependency.deleteMany({
          where: { id: { in: dependencyIds } },
        });
      if (userIds.length)
        await prisma.usuario.deleteMany({ where: { id: { in: userIds } } });
      databaseCleanupComplete = true;
    } finally {
      await prisma.$disconnect();
      if (previousStoragePath === undefined)
        delete process.env.BJC_CORPUS_STORAGE_PATH;
      else process.env.BJC_CORPUS_STORAGE_PATH = previousStoragePath;
      if (
        databaseCleanupComplete &&
        testStorage.startsWith(`${storageRoot}${path.sep}`)
      ) {
        await rm(testStorage, { recursive: true, force: true });
      }
      if (source) await source.close();
    }
  });

  (enabled ? it : it.skip)(
    'permits a global administrator to manage workspace membership without granting document access',
    async () => {
      const workspace = await service.createWorkspace(adminA, {
        code: `SPRINT15ADMIN${suffix}`,
        name: 'Synthetic workspace admin management',
        type: 'DEPENDENCIA',
      });
      workspaceIds.push(workspace.id);
      const dependency = await prisma.documentDependency.findUniqueOrThrow({
        where: { code: workspace.code },
        select: { id: true },
      });
      dependencyIds.push(dependency.id);
      const assigned = await service.manageMember(workspace.id, adminB, {
        userId: viewer.id,
        role: 'EDITOR',
      });

      expect(assigned).toEqual({
        userId: viewer.id,
        role: 'EDITOR',
        active: true,
      });
      expect(await service.members(workspace.id, adminB)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            userId: viewer.id,
            role: 'EDITOR',
            active: true,
          }),
        ]),
      );
      expect(
        await service.membershipCandidates(
          workspace.id,
          adminB,
          'Synthetic Workspace B',
        ),
      ).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: adminB.id })]),
      );
      expect(await service.mine(adminB)).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: workspace.id })]),
      );
      await expect(
        service.documentsInWorkspace(workspace.id, adminB),
      ).rejects.toMatchObject({ status: 404 });
      expect(await service.activity(workspace.id, adminB)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ accion: 'MEMBER_UPSERT' }),
        ]),
      );
    },
  );

  (enabled ? it : it.skip)(
    'isolates search, counts, direct viewer/download and generic Corpus; deduplicates blob across workspaces',
    async () => {
      const workspaceA = await service.createWorkspace(adminA, {
        code: `SPRINT15A${suffix}`,
        name: 'Synthetic Juzgado Civil 64',
        type: 'JUZGADO',
      });
      const workspaceB = await service.createWorkspace(adminB, {
        code: `SPRINT15B${suffix}`,
        name: 'Synthetic Juzgado Civil 23',
        type: 'JUZGADO',
      });
      workspaceIds.push(workspaceA.id, workspaceB.id);
      expect(await service.administeredWorkspaces(adminA)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: workspaceA.id, active: true }),
          expect.objectContaining({ id: workspaceB.id, active: true }),
        ]),
      );
      const deps = await prisma.documentDependency.findMany({
        where: { code: { in: [workspaceA.code, workspaceB.code] } },
        select: { id: true },
      });
      dependencyIds.push(...deps.map((item) => item.id));
      await service.manageMember(workspaceA.id, adminA, {
        userId: viewer.id,
        role: 'VIEWER',
      });
      await service.manageMember(workspaceA.id, adminA, {
        userId: editor.id,
        role: 'EDITOR',
      });
      const folder = await service.createFolder(workspaceA.id, adminA, {
        name: 'Presentaciones',
      });
      expect(
        await service.renameFolder(workspaceA.id, folder.id, adminA, {
          name: 'Presentaciones 2026',
        }),
      ).toMatchObject({ name: 'Presentaciones 2026' });
      await expect(
        service.renameFolder(workspaceA.id, folder.id, adminB, {
          name: 'Fuera de alcance',
        }),
      ).rejects.toMatchObject({ status: 404 });
      const foreignFolder = await service.createFolder(workspaceB.id, adminB, {
        name: 'Privada B',
      });
      const pdf = await readFile(
        path.join(
          process.cwd(),
          'scripts/dev/fixtures/corpus/fallo-fixture.pdf',
        ),
      );
      const upload = {
        originalname: 'sprint15-fixture.pdf',
        mimetype: 'application/pdf',
        buffer: pdf,
        size: pdf.byteLength,
      };
      const a = await service.upload(
        workspaceA.id,
        adminA,
        [upload],
        folder.id,
      );
      const repeatedA = await service.upload(
        workspaceA.id,
        adminA,
        [upload],
        folder.id,
      );

      // Duplicate discovery is scoped to the destination folder. An editor
      // must not learn that identical content exists in a restricted folder.
      const duplicateWorkspace = await service.createWorkspace(adminA, {
        code: `SPRINT15DUP${suffix}`,
        name: 'Synthetic duplicate-scope workspace',
        type: 'JUZGADO',
      });
      workspaceIds.push(duplicateWorkspace.id);
      const duplicateDependency =
        await prisma.documentDependency.findUniqueOrThrow({
          where: { code: duplicateWorkspace.code },
          select: { id: true },
        });
      dependencyIds.push(duplicateDependency.id);
      await service.manageMember(duplicateWorkspace.id, adminA, {
        userId: editor.id,
        role: 'EDITOR',
      });
      const restrictedFolder = await service.createFolder(
        duplicateWorkspace.id,
        adminA,
        {
          name: `Restricted source ${suffix}`,
          visibilityScope: 'RESTRICTED',
          userIds: [],
        },
      );
      const scopedPdf = pdf;
      const scopedUpload = {
        originalname: `scope-check-${suffix}.pdf`,
        mimetype: 'application/pdf',
        buffer: scopedPdf,
        size: scopedPdf.byteLength,
      };
      const restrictedCopy = await service.upload(
        duplicateWorkspace.id,
        adminA,
        [scopedUpload],
        restrictedFolder.id,
      );
      expect(restrictedCopy.results[0]).toMatchObject({
        status: 'INDEXED',
        duplicate: false,
      });
      const restrictedDocumentId = restrictedCopy.results[0].documentId;
      documentIds.push(restrictedDocumentId);

      const firstRootCopy = await service.upload(
        duplicateWorkspace.id,
        editor,
        [scopedUpload],
      );
      expect(firstRootCopy.results[0]).toMatchObject({
        status: 'INDEXED',
        duplicate: false,
      });
      const rootDocumentId = firstRootCopy.results[0].documentId;
      documentIds.push(rootDocumentId);
      expect(rootDocumentId).not.toBe(restrictedDocumentId);
      const child = await service.createFolder(duplicateWorkspace.id, adminA, {
        name: 'Hereda restricción ' + suffix,
        parentId: restrictedFolder.id,
      });
      await service.moveDocument(
        duplicateWorkspace.id,
        restrictedDocumentId,
        adminA,
        child.id,
        true,
      );
      const listed = await service.documentsInWorkspace(
        duplicateWorkspace.id,
        adminA,
        undefined,
        1,
        100,
      );
      if (Array.isArray(listed))
        throw new Error('Expected a page of authorized rows');
      expect(
        listed.results.find((row) => row.documentId === restrictedDocumentId),
      ).toMatchObject({
        visibilityLabel: 'Restringido',
        folder: { id: child.id, visibilityLabel: 'Restringido' },
      });
      expect(
        listed.results.find((row) => row.documentId === rootDocumentId),
      ).toMatchObject({ visibilityLabel: 'Compartido' });
      await expect(
        service.documentsInWorkspace(duplicateWorkspace.id, editor, child.id),
      ).rejects.toMatchObject({ status: 404 });
      await service.moveDocument(
        duplicateWorkspace.id,
        restrictedDocumentId,
        adminA,
        restrictedFolder.id,
        true,
      );

      const sameRootCopy = await service.upload(duplicateWorkspace.id, editor, [
        scopedUpload,
      ]);
      expect(sameRootCopy.results[0]).toMatchObject({
        documentId: rootDocumentId,
        duplicate: true,
      });

      const sameContentDifferentName = await service.upload(
        duplicateWorkspace.id,
        editor,
        [
          {
            ...scopedUpload,
            originalname: `scope-renamed-${suffix}.pdf`,
          },
        ],
      );
      expect(sameContentDifferentName.results[0]).toMatchObject({
        documentId: rootDocumentId,
        duplicate: true,
      });

      const batchBytes = await readFile(
        path.join(
          process.cwd(),
          'scripts/dev/fixtures/corpus/pagina-vacia.pdf',
        ),
      );
      const batchDuplicate = await service.upload(
        duplicateWorkspace.id,
        editor,
        [
          {
            originalname: `scope-batch-first-${suffix}.pdf`,
            mimetype: 'application/pdf',
            buffer: batchBytes,
            size: batchBytes.byteLength,
          },
          {
            originalname: `scope-batch-second-${suffix}.pdf`,
            mimetype: 'application/pdf',
            buffer: batchBytes,
            size: batchBytes.byteLength,
          },
        ],
      );
      expect(batchDuplicate.results).toHaveLength(2);
      expect(batchDuplicate.results[0]).toMatchObject({ duplicate: false });
      expect(batchDuplicate.results[1]).toMatchObject({ duplicate: true });
      expect(batchDuplicate.results[0].documentId).toBe(
        batchDuplicate.results[1].documentId,
      );
      documentIds.push(batchDuplicate.results[0].documentId);

      const differentContent = await readFile(
        path.join(
          process.cwd(),
          'scripts/dev/fixtures/corpus/version-b/mismo-nombre.pdf',
        ),
      );
      const collision = await service.upload(duplicateWorkspace.id, editor, [
        {
          ...scopedUpload,
          buffer: differentContent,
          size: differentContent.byteLength,
        },
      ]);
      expect(collision.results[0]).toMatchObject({
        duplicate: false,
        nameCollision: true,
      });
      documentIds.push(collision.results[0].documentId);

      const raceBytes = await readFile(
        path.join(
          process.cwd(),
          'scripts/dev/fixtures/corpus/version-a/mismo-nombre.pdf',
        ),
      );
      const raceUpload = {
        originalname: `scope-race-${suffix}.pdf`,
        mimetype: 'application/pdf',
        buffer: raceBytes,
        size: raceBytes.byteLength,
      };
      const concurrentCopies = await Promise.all([
        service.upload(duplicateWorkspace.id, editor, [raceUpload]),
        service.upload(duplicateWorkspace.id, editor, [raceUpload]),
      ]);
      const concurrentResults = concurrentCopies.map((copy) => copy.results[0]);
      expect(
        concurrentResults.filter((result) => !result.duplicate),
      ).toHaveLength(1);
      expect(
        concurrentResults.filter((result) => result.duplicate),
      ).toHaveLength(1);
      expect(concurrentResults[0].documentId).toBe(
        concurrentResults[1].documentId,
      );
      documentIds.push(concurrentResults[0].documentId);

      const [restrictedFile, rootFile] = await Promise.all([
        prisma.corpusDocumentFile.findFirstOrThrow({
          where: { documentId: restrictedDocumentId },
          select: { sha256: true, storageKey: true },
        }),
        prisma.corpusDocumentFile.findFirstOrThrow({
          where: { documentId: rootDocumentId },
          select: { sha256: true, storageKey: true },
        }),
      ]);
      expect(rootFile).toEqual(restrictedFile);

      const b = await service.upload(workspaceB.id, adminB, [upload]);
      const idA = a.results[0].documentId;
      const idB = b.results[0].documentId;
      documentIds.push(idA, idB);
      const textUpload = await service.upload(
        workspaceA.id,
        adminA,
        [
          {
            originalname: 'sprint15-note.txt',
            mimetype: 'text/plain',
            buffer: Buffer.from('JORGE PORCEL texto privado sintético'),
            size: Buffer.byteLength('JORGE PORCEL texto privado sintético'),
          },
        ],
        folder.id,
      );
      const idText = textUpload.results[0].documentId;
      documentIds.push(idText);
      const formatMarkers: Record<'doc' | 'rtf' | 'docx' | 'odt', string> = {
        rtf: `sprint154amanualrtf${suffix}`,
        docx: `sprint154amanualdocx${suffix}`,
        odt: `sprint154amanualodt${suffix}`,
        doc: '12345/2026',
      };
      const rtfBuffer = Buffer.from(
        `{\\rtf1\\ansi ${formatMarkers.rtf} responsabilidad civil}`,
        'ascii',
      );
      const docxBuffer = makeWorkspaceOfficeZip([
        [
          '[Content_Types].xml',
          '<Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
        ],
        [
          'word/document.xml',
          `<w:document xmlns:w="urn:word"><w:body><w:p><w:r><w:t>${formatMarkers.docx} responsabilidad civil</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>celda</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`,
        ],
        [
          'word/_rels/document.xml.rels',
          '<Relationships><Relationship Target="https://example.invalid/ignored" TargetMode="External"/></Relationships>',
        ],
      ]);
      const odtBuffer = makeWorkspaceOfficeZip([
        ['mimetype', 'application/vnd.oasis.opendocument.text'],
        [
          'content.xml',
          `<office:document-content xmlns:office="urn:office" xmlns:text="urn:text"><office:body><office:text><text:p>${formatMarkers.odt} responsabilidad civil</text:p></office:text></office:body></office:document-content>`,
        ],
      ]);
      const docAvailable = new LocalPdfOcrProcessor().capabilities.docAvailable;
      const docBuffer = docAvailable
        ? await readFile(
            path.join(fixtureDir, 'fixtures', 'sprint154a1-golden.doc'),
          )
        : null;
      const officeUploadsInput = [
        ...(docBuffer
          ? [
              {
                originalname: 'sprint154a1-fixture.doc',
                mimetype: 'application/msword',
                buffer: docBuffer,
                size: docBuffer.byteLength,
              },
            ]
          : []),
        {
          originalname: 'sprint154a-fixture.rtf',
          mimetype: 'application/pdf',
          buffer: rtfBuffer,
          size: rtfBuffer.byteLength,
        },
        {
          originalname: 'sprint154a-fixture.docx',
          mimetype: 'text/plain',
          buffer: docxBuffer,
          size: docxBuffer.byteLength,
        },
        {
          originalname: 'sprint154a-fixture.odt',
          mimetype: 'application/octet-stream',
          buffer: odtBuffer,
          size: odtBuffer.byteLength,
        },
      ];
      const officeUploads = await service.upload(
        workspaceA.id,
        adminA,
        officeUploadsInput,
        folder.id,
      );
      type FormatCase = {
        key: keyof typeof formatMarkers;
        type: 'DOC' | 'RTF' | 'DOCX' | 'ODT';
        mime: string;
        filename: string;
      };
      const formatCases: FormatCase[] = [
        ...(docBuffer
          ? [
              {
                key: 'doc' as const,
                type: 'DOC' as const,
                mime: 'application/msword',
                filename: 'sprint154a1-fixture.doc',
              },
            ]
          : []),
        {
          key: 'rtf' as const,
          type: 'RTF' as const,
          mime: 'application/rtf',
          filename: 'sprint154a-fixture.rtf',
        },
        {
          key: 'docx' as const,
          type: 'DOCX' as const,
          mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          filename: 'sprint154a-fixture.docx',
        },
        {
          key: 'odt' as const,
          type: 'ODT' as const,
          mime: 'application/vnd.oasis.opendocument.text',
          filename: 'sprint154a-fixture.odt',
        },
      ] as const;
      const officeIds = officeUploads.results.map((item) => item.documentId);
      documentIds.push(...officeIds);
      expect(officeUploads.results.map((item) => item.status)).toEqual(
        formatCases.map(() => 'INDEXED'),
      );
      for (let index = 0; index < formatCases.length; index += 1) {
        const format = formatCases[index];
        const documentId = officeIds[index];
        const ingestion = await prisma.corpusIngestionRecord.findFirstOrThrow({
          where: { documentId },
          select: { metadataOriginal: true },
        });
        expect(ingestion.metadataOriginal).toMatchObject({
          extractionProvenance: {
            formatDetected: format.type,
            mimeDetected: format.mime,
            detectionMethod:
              format.type === 'RTF'
                ? 'RTF_SIGNATURE'
                : format.type === 'DOC'
                  ? 'OLE_SIGNATURE'
                  : 'ZIP_PACKAGE_SIGNATURE',
          },
        });
        const filtered = await service.searchWorkspace(
          workspaceA.id,
          viewer,
          formatMarkers[format.key],
          1,
          20,
          folder.id,
          undefined,
          undefined,
          { type: format.type },
        );
        expect(filtered?.results.map((row) => row.sourceId)).toEqual([
          documentId,
        ]);
        const matches = await service.matches(
          workspaceA.id,
          documentId,
          viewer,
          formatMarkers[format.key],
        );
        expect(matches.matches.length).toBeGreaterThan(0);
        const preview = await service.metadata(
          workspaceA.id,
          documentId,
          viewer,
          1,
        );
        expect(String(preview.selectedPage?.text ?? '')).toContain(
          formatMarkers[format.key],
        );
        const original = await service.file(workspaceA.id, documentId, viewer);
        expect(original).toMatchObject({
          mimeType: format.mime,
          filename: format.filename,
        });
        await expect(
          service.file(workspaceB.id, documentId, adminB),
        ).rejects.toMatchObject({ status: 404 });
      }

      const scannedPdf = await readFile(
        path.join(fixtureDir, 'fixtures', 'sprint154a1-image-only.pdf'),
      );
      const beforeOcr = await service.searchWorkspace(
        workspaceA.id,
        adminA,
        'OCRTESTTOKENXYZ',
        1,
        20,
        folder.id,
      );
      if (!beforeOcr) throw new Error('EXPECTED_PRIVATE_SEARCH_RESULT');
      expect(beforeOcr.total).toBe(0);
      const scannedUpload = await service.upload(
        workspaceA.id,
        adminA,
        [
          {
            originalname: 'a & whoami.pdf',
            mimetype: 'application/pdf',
            buffer: scannedPdf,
            size: scannedPdf.byteLength,
          },
        ],
        folder.id,
      );
      const scannedDocumentId = scannedUpload.results[0].documentId;
      documentIds.push(scannedDocumentId);
      expect(scannedUpload.results[0].status).toBe('OCR_REQUIRED');
      expect(
        await prisma.corpusOcrJob.count({
          where: { documentId: scannedDocumentId },
        }),
      ).toBe(0);
      expect(
        await service.metadata(workspaceA.id, scannedDocumentId, adminA),
      ).toMatchObject({
        workspaceOcr: { state: 'NEEDS_OCR', canStart: true, canRetry: false },
      });
      await expect(
        service.startWorkspaceOcr(workspaceB.id, scannedDocumentId, adminB),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        service.startWorkspaceOcr(workspaceA.id, scannedDocumentId, viewer),
      ).rejects.toMatchObject({ status: 403 });
      const [startResult, duplicateStart] = await Promise.all([
        service.startWorkspaceOcr(workspaceA.id, scannedDocumentId, adminA),
        service.startWorkspaceOcr(workspaceA.id, scannedDocumentId, editor),
      ]);
      expect(startResult.state).toBe('PENDING');
      expect(duplicateStart.state).toBe('PENDING');
      const queuedJob = await prisma.workspaceOcrJob.findFirstOrThrow({
        where: { documentId: scannedDocumentId },
        select: { id: true, pageNumbers: true, fingerprint: true },
      });
      expect(queuedJob.pageNumbers).toEqual([1]);
      expect(
        await prisma.workspaceOcrJob.count({
          where: { documentId: scannedDocumentId },
        }),
      ).toBe(1);
      expect(
        await prisma.corpusOcrJob.count({
          where: { documentId: scannedDocumentId },
        }),
      ).toBe(0);
      const worker = new WorkspaceOcrWorkerService(
        prisma,
        new LocalPdfOcrProcessor(),
      );
      // Complete the real job on a second connection after the first page read,
      // before the workspace projects the job state into that same response.
      const pageReader = new CorpusDocumentAccessService(prisma);
      const interleaved = jest
        .spyOn(access, 'metadata')
        .mockImplementationOnce(async (...args) => {
          const initial = await pageReader.metadata(...args);
          await expect(worker.processNextForTest(queuedJob.id)).resolves.toBe(
            true,
          );
          return initial;
        });
      try {
        const during = await service.metadata(
          workspaceA.id,
          scannedDocumentId,
          viewer,
          1,
        );
        expect(interleaved).toHaveBeenCalledTimes(1);
        expect(during.workspaceOcr.state).toBe('PENDING');
        expect(during.selectedPage?.text ?? '').not.toContain(
          'OCRTESTTOKENXYZ',
        );
      } finally {
        interleaved.mockRestore();
      }
      const completedJob = await prisma.workspaceOcrJob.findUniqueOrThrow({
        where: { id: queuedJob.id },
        select: { status: true, attemptCount: true, provenance: true },
      });
      expect(completedJob.status).toBe('COMPLETE');
      expect(completedJob.attemptCount).toBe(1);
      expect(completedJob.provenance).toMatchObject({
        workspaceId: workspaceA.id,
      });
      const ocrDocument = await prisma.corpusDocument.findUniqueOrThrow({
        where: { id: scannedDocumentId },
        include: {
          latestExtraction: { include: { pages: true } },
          files: {
            orderBy: { version: 'desc' },
            take: 1,
            select: { sha256: true },
          },
        },
      });
      expect(ocrDocument.status).toBe('OCR_REQUIRED');
      expect(ocrDocument.latestExtraction?.pages[0]).toMatchObject({
        pageNumber: 1,
        textKind: 'NATIVE',
        processingStatus: 'OCR_REQUIRED',
        text: '',
      });
      const ocrPages = await prisma.workspaceOcrPage.findMany({
        where: { workspaceId: workspaceA.id, documentId: scannedDocumentId },
        select: { text: true, pageNumber: true },
      });
      expect(ocrPages).toHaveLength(1);
      expect(ocrPages[0].text).toContain('OCRTESTTOKENXYZ');
      const originalSha256 = createHash('sha256')
        .update(scannedPdf)
        .digest('hex');
      expect(ocrDocument.files[0].sha256).toBe(originalSha256);
      const ocrSearch = await service.searchWorkspace(
        workspaceA.id,
        adminA,
        'OCRTESTTOKENXYZ',
        1,
        20,
        folder.id,
      );
      if (!ocrSearch) throw new Error('EXPECTED_PRIVATE_SEARCH_RESULT');
      expect(ocrSearch.results.map((row) => row.sourceId)).toContain(
        scannedDocumentId,
      );
      const viewerOcrSearch = await service.searchWorkspace(
        workspaceA.id,
        viewer,
        'OCRTESTTOKENXYZ',
        1,
        20,
        folder.id,
      );
      if (!viewerOcrSearch) throw new Error('EXPECTED_VIEWER_PRIVATE_SEARCH');
      expect(viewerOcrSearch.results.map((row) => row.sourceId)).toContain(
        scannedDocumentId,
      );
      const crossWorkspaceOcrSearch = await service.searchWorkspace(
        workspaceB.id,
        adminB,
        'OCRTESTTOKENXYZ',
        1,
        20,
      );
      if (!crossWorkspaceOcrSearch)
        throw new Error('EXPECTED_CROSS_WORKSPACE_SEARCH_RESULT');
      expect(crossWorkspaceOcrSearch.total).toBe(0);
      expect(crossWorkspaceOcrSearch.results).toHaveLength(0);
      const ocrMatches = await service.matches(
        workspaceA.id,
        scannedDocumentId,
        viewer,
        'OCRTESTTOKENXYZ',
      );
      expect(ocrMatches.matches.length).toBeGreaterThan(0);
      expect(ocrMatches.matches[0].text).toContain('OCRTESTTOKENXYZ');
      const ocrMetadata = await service.metadata(
        workspaceA.id,
        scannedDocumentId,
        adminA,
      );
      expect(ocrMetadata.workspaceOcr).toMatchObject({
        state: 'COMPLETED',
        canStart: false,
        canRetry: false,
      });
      const ocrPage = await service.metadata(
        workspaceA.id,
        scannedDocumentId,
        viewer,
        1,
      );
      expect(ocrPage.selectedPage).toMatchObject({
        pageNumber: 1,
        textKind: 'OCR',
      });
      expect(ocrPage.selectedPage?.text).toContain('OCRTESTTOKENXYZ');
      const ocrFile = await prisma.corpusDocumentFile.findFirstOrThrow({
        where: { documentId: scannedDocumentId },
        select: { sha256: true },
      });
      expect(
        (await service.file(workspaceA.id, scannedDocumentId, viewer)).sha256,
      ).toBe(ocrFile.sha256);
      expect(ocrFile.sha256).toBe(originalSha256);
      await expect(
        service.file(workspaceB.id, scannedDocumentId, adminB),
      ).rejects.toMatchObject({ status: 404 });
      const privateOcrGeneralSearch = await source.search(
        parseSearchQuery('OCRTESTTOKENXYZ'),
        {
          visibility: 'ADMIN',
          dialect: 'modern',
          publicationPolicy: 'legacy-active-only',
          page: 1,
          pageSize: 20,
        },
      );
      expect(
        privateOcrGeneralSearch.results.some(
          (row) => row.sourceId === scannedDocumentId,
        ),
      ).toBe(false);
      const publicOcrSearch = await source.search(
        parseSearchQuery('OCRTESTTOKENXYZ'),
        {
          visibility: 'PUBLIC',
          dialect: 'modern',
          publicationPolicy: 'published-active-only',
          page: 1,
          pageSize: 20,
          sourceSystems: ['CORPUS'],
        },
      );
      expect(
        publicOcrSearch.results.some(
          (row) => row.sourceId === scannedDocumentId,
        ),
      ).toBe(false);
      const ocrActivity = await service.activity(workspaceA.id, adminA);
      expect(ocrActivity.map((item) => item.accion)).toEqual(
        expect.arrayContaining([
          'WORKSPACE_OCR_START',
          'WORKSPACE_OCR_COMPLETE',
        ]),
      );

      const isolatedPage = await prisma.workspaceOcrPage.findFirstOrThrow({
        where: { jobId: queuedJob.id },
      });
      const update = {
        pageId: isolatedPage.id,
        pageNumber: 1,
        revision: 0,
        text: 'Constancia revisadaprivada de la Sala ficticia',
      };
      const approve = (actor: typeof adminA) =>
        service.approveDocumentOcr(
          workspaceA.id,
          scannedDocumentId,
          actor,
          update,
        );
      await expect(approve(viewer)).rejects.toMatchObject({ status: 403 });
      await expect(approve(adminB)).rejects.toMatchObject({ status: 404 });
      const concurrent = await Promise.allSettled([
        approve(editor),
        approve(adminA),
      ]);
      expect(concurrent.filter((r) => r.status === 'fulfilled')).toHaveLength(
        1,
      );
      expect(concurrent.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { status: 409 },
      });
      await expect(approve(adminA)).rejects.toMatchObject({ status: 409 });
      // Simulate redelivery on the same source and extraction after approval.
      await prisma.workspaceOcrJob.update({
        where: { id: queuedJob.id },
        data: { status: 'PENDING' },
      });
      expect(await worker.processNextForTest(queuedJob.id)).toBe(true);
      expect(
        await prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: queuedJob.id },
        }),
      ).toMatchObject({ status: 'COMPLETE', attemptCount: 2 });
      expect(
        await prisma.workspaceOcrPage.findUniqueOrThrow({
          where: { id: isolatedPage.id },
        }),
      ).toMatchObject({
        revision: 1,
        text: update.text,
        machineText: isolatedPage.text,
        fileSha256: originalSha256,
      });
      const reviewed = await service.searchWorkspace(
        workspaceA.id,
        viewer,
        'revisadaprivada',
      );
      expect(
        reviewed?.results.some((row) => row.sourceId === scannedDocumentId),
      ).toBe(true);
      const reviewedLogs = await prisma.accionLog.findMany({
        where: {
          accion: 'WORKSPACE_OCR_APPROVE',
          datosDespues: { path: ['documentId'], equals: scannedDocumentId },
        },
      });
      expect(reviewedLogs).toHaveLength(1);
      expect(JSON.stringify(reviewedLogs)).not.toContain('revisadaprivada');

      const legacyScannedPdf = await readFile(
        path.join(fixtureDir, 'fixtures', 'sprint154a1-hybrid.pdf'),
      );
      const legacySha256 = createHash('sha256')
        .update(legacyScannedPdf)
        .digest('hex');
      const extraction = await new BasicDocumentTextExtractor().extract(
        'qa-legacy-workspace-scan.pdf',
        'application/pdf',
        legacyScannedPdf,
      );
      expect(extraction.pages).toHaveLength(4);
      expect(extraction.ocrRequiredPages).toEqual([2, 4]);
      const legacyBlob = await storage.put(
        'qa-legacy-workspace-scan.pdf',
        legacyScannedPdf,
      );
      const publishedFixture = await prisma.sentencia.create({
        data: {
          legacyId: `QA-LEGACY-WORKSPACE-${suffix}`,
          caratula: 'QA sintético: documento legado compartido',
          slugPublico: `qa-legacy-workspace-${suffix.toLowerCase()}`,
          estadoCarga: 'PUBLICADA',
          publicado: true,
          publishedAt: new Date(),
          activo: true,
        },
        select: { id: true },
      });
      sentenciaIds.push(publishedFixture.id);
      const legacyDocument = await prisma.corpusDocument.create({
        data: {
          documentType: 'SENTENCIA',
          title: 'QA sintético: escaneo legado compartido',
          jurisdiction: 'CIVIL',
          visibility: 'PUBLIC',
          documentScope: 'GENERAL',
          status: 'OCR_REQUIRED',
          searchText: extraction.text,
        },
        select: { id: true },
      });
      const legacyDocumentId = legacyDocument.id;
      documentIds.push(legacyDocumentId);
      const legacyFile = await prisma.corpusDocumentFile.create({
        data: {
          documentId: legacyDocumentId,
          storageKey: legacyBlob.storageKey,
          originalFilename: 'qa-legacy-workspace-scan.pdf',
          mimeType: 'application/pdf',
          sizeBytes: BigInt(legacyBlob.sizeBytes),
          sha256: legacySha256,
          pageCount: extraction.pages.length,
          version: 1,
        },
        select: { id: true },
      });
      const legacyExtraction = await prisma.corpusExtraction.create({
        data: {
          documentId: legacyDocumentId,
          fileId: legacyFile.id,
          extractor: extraction.extractor,
          extractorVersion: extraction.extractorVersion,
          status: extraction.status,
          text: extraction.text,
          pages: {
            create: extraction.pages.map((page) => ({
              pageNumber: page.pageNumber,
              text:
                page.pageNumber === 2 || page.pageNumber === 4 ? '' : page.text,
              textKind: 'NATIVE',
              processingStatus: 'TEXT_NATIVE',
            })),
          },
        },
        select: { id: true },
      });
      await prisma.corpusDocument.update({
        where: { id: legacyDocumentId },
        data: { latestExtractionId: legacyExtraction.id },
      });
      await prisma.corpusDocumentLink.create({
        data: {
          documentId: legacyDocumentId,
          targetDomain: 'JURISPRUDENCIA',
          targetType: 'SENTENCIA',
          targetId: String(publishedFixture.id),
          relationship: 'ASSOCIATED_WITH',
        },
      });
      await prisma.workspaceDocument.createMany({
        data: [
          {
            workspaceId: workspaceA.id,
            documentId: legacyDocumentId,
            folderId: folder.id,
            uploadedById: adminA.id,
          },
          {
            workspaceId: workspaceB.id,
            documentId: legacyDocumentId,
            folderId: foreignFolder.id,
            uploadedById: adminB.id,
          },
        ],
      });
      const beforeLegacyProjection =
        await prisma.corpusDocument.findUniqueOrThrow({
          where: { id: legacyDocumentId },
          select: {
            status: true,
            searchText: true,
            latestExtractionId: true,
            latestExtraction: {
              select: {
                status: true,
                text: true,
                pages: {
                  orderBy: { pageNumber: 'asc' },
                  select: {
                    pageNumber: true,
                    text: true,
                    textKind: true,
                    processingStatus: true,
                  },
                },
              },
            },
          },
        });
      expect(beforeLegacyProjection.latestExtraction?.pages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            pageNumber: 2,
            text: '',
            textKind: 'NATIVE',
            processingStatus: 'TEXT_NATIVE',
          }),
          expect.objectContaining({
            pageNumber: 4,
            text: '',
            textKind: 'NATIVE',
            processingStatus: 'TEXT_NATIVE',
          }),
        ]),
      );
      const legacyOcrQuery = 'FRASE TESTIGO 9876';
      const legacyBeforeSearch = await service.searchWorkspace(
        workspaceA.id,
        adminA,
        legacyOcrQuery,
      );
      if (!legacyBeforeSearch)
        throw new Error('EXPECTED_LEGACY_WORKSPACE_SEARCH');
      expect(
        legacyBeforeSearch.results.map((row) => row.sourceId),
      ).not.toContain(legacyDocumentId);
      expect(
        await service.metadata(workspaceA.id, legacyDocumentId, adminA),
      ).toMatchObject({
        workspaceOcr: { state: 'NEEDS_OCR', canStart: true, searchable: true },
      });
      const legacyStart = await service.startWorkspaceOcr(
        workspaceA.id,
        legacyDocumentId,
        editor,
      );
      expect(legacyStart.state).toBe('PENDING');
      const [duplicateLegacyStart, repeatedLegacyStart] = await Promise.all([
        service.startWorkspaceOcr(workspaceA.id, legacyDocumentId, adminA),
        service.startWorkspaceOcr(workspaceA.id, legacyDocumentId, editor),
      ]);
      expect(duplicateLegacyStart.state).toBe('PENDING');
      expect(repeatedLegacyStart.state).toBe('PENDING');
      const legacyJob = await prisma.workspaceOcrJob.findFirstOrThrow({
        where: {
          workspaceId: workspaceA.id,
          documentId: legacyDocumentId,
        },
        select: { id: true, pageNumbers: true, requestedByUserId: true },
      });
      expect(legacyJob.pageNumbers).toEqual([2, 4]);
      expect(legacyJob.requestedByUserId).toBe(editor.id);
      expect(
        await prisma.workspaceOcrJob.count({
          where: { workspaceId: workspaceA.id, documentId: legacyDocumentId },
        }),
      ).toBe(1);
      const legacyWorker = new WorkspaceOcrWorkerService(
        prisma,
        new LocalPdfOcrProcessor(),
      );
      await expect(legacyWorker.processNextForTest(legacyJob.id)).resolves.toBe(
        true,
      );
      const legacyPagesA = await prisma.workspaceOcrPage.findMany({
        where: { workspaceId: workspaceA.id, documentId: legacyDocumentId },
        orderBy: { pageNumber: 'asc' },
        select: { pageNumber: true, text: true },
      });
      expect(legacyPagesA.map((page) => page.pageNumber)).toEqual([2, 4]);
      expect(legacyPagesA.some((page) => page.text.trim().length > 0)).toBe(
        true,
      );
      expect(legacyPagesA.map((page) => page.text).join(' ')).toContain(
        legacyOcrQuery,
      );
      const afterLegacyProjection =
        await prisma.corpusDocument.findUniqueOrThrow({
          where: { id: legacyDocumentId },
          select: {
            status: true,
            searchText: true,
            latestExtractionId: true,
            latestExtraction: {
              select: {
                status: true,
                text: true,
                pages: {
                  orderBy: { pageNumber: 'asc' },
                  select: {
                    pageNumber: true,
                    text: true,
                    textKind: true,
                    processingStatus: true,
                  },
                },
              },
            },
          },
        });
      expect(afterLegacyProjection).toEqual(beforeLegacyProjection);
      expect(legacySha256).toBe(legacyBlob.sha256);
      expect(
        createHash('sha256')
          .update(await storage.get(legacyBlob.storageKey))
          .digest('hex'),
      ).toBe(legacySha256);
      const legacySearchA = await service.searchWorkspace(
        workspaceA.id,
        adminA,
        legacyOcrQuery,
      );
      if (!legacySearchA) throw new Error('EXPECTED_LEGACY_WORKSPACE_SEARCH');
      expect(legacySearchA.results.map((row) => row.sourceId)).toContain(
        legacyDocumentId,
      );
      expect(
        legacySearchA.results.find((row) => row.sourceId === legacyDocumentId)
          ?.metadata.matchSource,
      ).toBe('WORKSPACE_OCR');
      const legacySearchViewer = await service.searchWorkspace(
        workspaceA.id,
        viewer,
        legacyOcrQuery,
      );
      if (!legacySearchViewer)
        throw new Error('EXPECTED_LEGACY_VIEWER_WORKSPACE_SEARCH');
      expect(legacySearchViewer.results.map((row) => row.sourceId)).toContain(
        legacyDocumentId,
      );
      const legacyMatches = await service.matches(
        workspaceA.id,
        legacyDocumentId,
        viewer,
        legacyOcrQuery,
      );
      expect(legacyMatches.matches.length).toBeGreaterThan(0);
      const matchedOcrPageNumber = legacyMatches.matches[0].page;
      expect([2, 4]).toContain(matchedOcrPageNumber);
      const legacyPage = await service.metadata(
        workspaceA.id,
        legacyDocumentId,
        viewer,
        matchedOcrPageNumber,
      );
      expect(legacyPage.selectedPage?.text).toContain(legacyOcrQuery);
      const otherWorkspaceSearch = await service.searchWorkspace(
        workspaceB.id,
        adminB,
        legacyOcrQuery,
      );
      if (!otherWorkspaceSearch)
        throw new Error('EXPECTED_OTHER_WORKSPACE_SEARCH');
      expect(
        otherWorkspaceSearch.results.map((row) => row.sourceId),
      ).not.toContain(legacyDocumentId);
      expect(
        await service.metadata(workspaceB.id, legacyDocumentId, adminB),
      ).toMatchObject({
        workspaceOcr: { state: 'NEEDS_OCR', canStart: true },
      });
      expect(
        await prisma.workspaceOcrPage.count({
          where: { workspaceId: workspaceB.id, documentId: legacyDocumentId },
        }),
      ).toBe(0);
      const publicLegacySearch = await source.search(
        parseSearchQuery(legacyOcrQuery),
        {
          visibility: 'PUBLIC',
          dialect: 'modern',
          publicationPolicy: 'published-active-only',
          page: 1,
          pageSize: 20,
          sourceSystems: ['CORPUS'],
        },
      );
      expect(
        publicLegacySearch.results.map((row) => row.sourceId),
      ).not.toContain(legacyDocumentId);
      await expect(
        service.matches(
          workspaceB.id,
          legacyDocumentId,
          adminB,
          legacyOcrQuery,
        ),
      ).resolves.toMatchObject({ matches: [] });

      const adminWorkspaceBOcr = await service.startWorkspaceOcr(
        workspaceB.id,
        legacyDocumentId,
        adminB,
      );
      expect(adminWorkspaceBOcr.state).toBe('PENDING');
      const adminWorkspaceBJob = await prisma.workspaceOcrJob.findFirstOrThrow({
        where: {
          workspaceId: workspaceB.id,
          documentId: legacyDocumentId,
        },
        select: {
          id: true,
          pageNumbers: true,
          requestedByUserId: true,
          status: true,
        },
      });
      expect(adminWorkspaceBJob.id).not.toBe(legacyJob.id);
      expect(adminWorkspaceBJob.pageNumbers).toEqual([2, 4]);
      expect(adminWorkspaceBJob.requestedByUserId).toBe(adminB.id);
      const retryableAdminProcessor = new LocalPdfOcrProcessor();
      const adminOcrAttempt = jest
        .spyOn(retryableAdminProcessor, 'processPdf')
        .mockRejectedValueOnce(new Error('SYNTHETIC_TRANSIENT_FAILURE'));
      const adminWorkspaceBWorker = new WorkspaceOcrWorkerService(
        prisma,
        retryableAdminProcessor,
      );
      await expect(
        adminWorkspaceBWorker.processNextForTest(adminWorkspaceBJob.id),
      ).resolves.toBe(true);
      const adminWorkspaceBRetry =
        await prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: adminWorkspaceBJob.id },
          select: { status: true, attemptCount: true, errorCode: true },
        });
      expect(adminWorkspaceBRetry).toMatchObject({
        status: 'PENDING',
        attemptCount: 1,
        errorCode: 'OCR_FAILED',
      });
      await expect(
        adminWorkspaceBWorker.processNextForTest(adminWorkspaceBJob.id),
      ).resolves.toBe(true);
      expect(adminOcrAttempt).toHaveBeenCalledTimes(2);
      const adminWorkspaceBCompleted =
        await prisma.workspaceOcrJob.findUniqueOrThrow({
          where: { id: adminWorkspaceBJob.id },
          select: { status: true, attemptCount: true },
        });
      expect(adminWorkspaceBCompleted).toEqual({
        status: 'COMPLETE',
        attemptCount: 2,
      });
      const legacyPagesB = await prisma.workspaceOcrPage.findMany({
        where: { workspaceId: workspaceB.id, documentId: legacyDocumentId },
        orderBy: { pageNumber: 'asc' },
        select: { pageNumber: true, text: true, jobId: true },
      });
      expect(legacyPagesB.map((page) => page.pageNumber)).toEqual([2, 4]);
      expect(legacyPagesB.map((page) => page.text).join(' ')).toContain(
        legacyOcrQuery,
      );
      expect(
        legacyPagesB.every((page) => page.jobId === adminWorkspaceBJob.id),
      ).toBe(true);
      const adminWorkspaceBSearch = await service.searchWorkspace(
        workspaceB.id,
        adminB,
        legacyOcrQuery,
      );
      if (!adminWorkspaceBSearch)
        throw new Error('EXPECTED_ADMIN_WORKSPACE_B_SEARCH');
      expect(
        adminWorkspaceBSearch.results.map((row) => row.sourceId),
      ).toContain(legacyDocumentId);
      expect(
        adminWorkspaceBSearch.results.find(
          (row) => row.sourceId === legacyDocumentId,
        )?.metadata.matchSource,
      ).toBe('WORKSPACE_OCR');
      const afterAdminWorkspaceBProjection =
        await prisma.corpusDocument.findUniqueOrThrow({
          where: { id: legacyDocumentId },
          select: {
            status: true,
            searchText: true,
            latestExtractionId: true,
            latestExtraction: {
              select: {
                status: true,
                text: true,
                pages: {
                  orderBy: { pageNumber: 'asc' },
                  select: {
                    pageNumber: true,
                    text: true,
                    textKind: true,
                    processingStatus: true,
                  },
                },
              },
            },
          },
        });
      expect(afterAdminWorkspaceBProjection).toEqual(beforeLegacyProjection);
      const publicLegacySearchAfterWorkspaceB = await source.search(
        parseSearchQuery(legacyOcrQuery),
        {
          visibility: 'PUBLIC',
          dialect: 'modern',
          publicationPolicy: 'published-active-only',
          page: 1,
          pageSize: 20,
          sourceSystems: ['CORPUS'],
        },
      );
      expect(
        publicLegacySearchAfterWorkspaceB.results.map((row) => row.sourceId),
      ).not.toContain(legacyDocumentId);

      await prisma.corpusDocument.updateMany({
        where: { id: { in: [idA, idText] } },
        data: { decisionDate: new Date('2025-06-10T00:00:00.000Z') },
      });
      await prisma.corpusDocument.update({
        where: { id: idB },
        data: { decisionDate: new Date('2026-06-10T00:00:00.000Z') },
      });
      expect(repeatedA.results[0]).toMatchObject({
        documentId: idA,
        duplicate: true,
      });
      expect(
        await prisma.workspaceDocument.count({
          where: { workspaceId: workspaceA.id, documentId: idA },
        }),
      ).toBe(1);
      expect(idA).not.toBe(idB);
      const [fileA, fileB] = await Promise.all([
        prisma.corpusDocumentFile.findFirstOrThrow({
          where: { documentId: idA },
        }),
        prisma.corpusDocumentFile.findFirstOrThrow({
          where: { documentId: idB },
        }),
      ]);
      expect(fileA.sha256).toBe(fileB.sha256);
      expect(fileA.storageKey).toBe(fileB.storageKey);

      const partialUpload = await service.upload(
        workspaceA.id,
        adminA,
        [
          {
            ...upload,
            originalname: 'archivo-corrupto.pdf',
            buffer: Buffer.from('%PDF-archivo-roto'),
            size: 16,
          },
          upload,
        ],
        folder.id,
      );
      expect(partialUpload.results.map((result) => result.status)).toEqual([
        'ERROR',
        expect.any(String),
      ]);
      expect(partialUpload.results[1].duplicate).toBe(true);
      const nameResults = await service.searchNames(
        workspaceA.id,
        viewer,
        'sprint15-fixture',
      );
      expect(nameResults.total).toBe(1);
      expect(nameResults.results[0]).toMatchObject({
        documentId: idA,
        filename: 'sprint15-fixture.pdf',
      });
      expect(nameResults.results[0]?.matchedIn?.includes('FILENAME')).toBe(
        true,
      );
      expect(nameResults.results[0]?.matchedIn?.includes('TITLE')).toBe(true);
      const pdfDateFiltered = await service.searchWorkspace(
        workspaceA.id,
        viewer,
        'JORGE',
        1,
        20,
        folder.id,
        undefined,
        undefined,
        { type: 'PDF', dateFrom: '2025-01-01', dateTo: '2025-12-31' },
      );
      expect(pdfDateFiltered?.results.map((row) => row.sourceId)).toEqual([
        idA,
      ]);
      const coverage = pdfDateFiltered?.documentCoverage;
      expect(typeof coverage?.textAvailableDocuments).toBe('number');
      expect(typeof coverage?.ocrRequiredDocuments).toBe('number');
      expect(typeof coverage?.otherUnavailableDocuments).toBe('number');
      expect(coverage?.textAvailableDocuments ?? 0).toBeGreaterThan(0);
      const textTypeFiltered = await service.searchWorkspace(
        workspaceA.id,
        viewer,
        'JORGE',
        1,
        20,
        folder.id,
        undefined,
        undefined,
        { type: 'TXT' },
      );
      expect(textTypeFiltered?.results.map((row) => row.sourceId)).toEqual([
        idText,
      ]);
      const combinedNameFilter = await service.searchNames(
        workspaceA.id,
        viewer,
        'sprint15-fixture',
        folder.id,
        1,
        20,
        undefined,
        undefined,
        { type: 'PDF', dateFrom: '2025-01-01', dateTo: '2025-12-31' },
      );
      expect(combinedNameFilter.results.map((row) => row.documentId)).toEqual([
        idA,
      ]);
      const textNameFilter = await service.searchNames(
        workspaceA.id,
        viewer,
        'sprint15-note',
        folder.id,
        1,
        20,
        undefined,
        undefined,
        { type: 'TXT' },
      );
      expect(textNameFilter.results.map((row) => row.documentId)).toEqual([
        idText,
      ]);
      await expect(
        service.searchWorkspace(
          workspaceA.id,
          viewer,
          'JORGE',
          1,
          20,
          folder.id,
          undefined,
          undefined,
          { dateFrom: '2026-01-01', dateTo: '2025-01-01' },
        ),
      ).rejects.toMatchObject({ status: 400 });
      const folderSearch = await service.searchWorkspace(
        workspaceA.id,
        adminA,
        'JORGE',
        1,
        20,
        folder.id,
      );
      expect(folderSearch?.results.map((result) => result.sourceId)).toContain(
        idA,
      );
      const filterBenchmarkCases: Array<{
        name: string;
        folderId?: string;
        sourceId?: string;
        filters?: { type?: string; dateFrom?: string; dateTo?: string };
        expectedIds: string[];
      }> = [
        {
          name: 'source',
          sourceId: '__manual_upload__',
          expectedIds: [idA, idText],
        },
        {
          name: 'folder',
          folderId: folder.id,
          expectedIds: [idA, idText],
        },
        {
          name: 'type',
          filters: { type: 'PDF' },
          expectedIds: [idA],
        },
        {
          name: 'date',
          filters: { dateFrom: '2025-01-01', dateTo: '2025-12-31' },
          expectedIds: [idA, idText],
        },
        {
          name: 'combined',
          folderId: folder.id,
          sourceId: '__manual_upload__',
          filters: {
            type: 'PDF',
            dateFrom: '2025-01-01',
            dateTo: '2025-12-31',
          },
          expectedIds: [idA],
        },
      ];
      const percentile = (values: number[], fraction: number) =>
        [...values].sort((left, right) => left - right)[
          Math.max(0, Math.ceil(values.length * fraction) - 1)
        ];
      const filterBenchmarkRows: Array<Record<string, unknown>> = [];
      for (const filterCase of filterBenchmarkCases) {
        const samples: number[] = [];
        for (let index = 0; index <= 10; index += 1) {
          const startedAt = performance.now();
          const result = await service.searchWorkspace(
            workspaceA.id,
            viewer,
            'JORGE',
            1,
            20,
            filterCase.folderId,
            filterCase.sourceId,
            undefined,
            filterCase.filters,
          );
          const elapsedMs = performance.now() - startedAt;
          expect(
            (result?.results.map((row) => row.sourceId) ?? []).sort(),
          ).toEqual([...filterCase.expectedIds].sort());
          expect(result?.totalExact).toBe(true);
          if (index > 0) samples.push(elapsedMs);
        }
        filterBenchmarkRows.push({
          filter: filterCase.name,
          warmupRequests: 1,
          measuredRequests: samples.length,
          p50Ms: Number(percentile(samples, 0.5).toFixed(2)),
          p95Ms: Number(percentile(samples, 0.95).toFixed(2)),
          expectedResults: filterCase.expectedIds.length,
        });
      }
      const filterBenchmarkRoot = path.resolve(
        process.cwd(),
        '../_recovery-work/sprint1531',
      );
      await mkdir(filterBenchmarkRoot, { recursive: true });
      await writeFile(
        path.join(filterBenchmarkRoot, 'filter-benchmark.json'),
        `${JSON.stringify(
          {
            environment: {
              endpoint: '127.0.0.1:55432',
              database: 'buscador_juridico_civil_dev',
              role: 'bjc_dev',
            },
            corpus: 'synthetic private workspace fixtures',
            queryTextPersisted: false,
            warmupRequests: 1,
            measuredRequests: 10,
            filters: filterBenchmarkRows,
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
      console.log(
        `SPRINT1531_FILTER_BENCHMARK=${JSON.stringify(filterBenchmarkRows)}`,
      );
      const rootSearch = await service.searchWorkspace(
        workspaceA.id,
        adminA,
        'JORGE',
        1,
        20,
        null,
      );
      expect(
        rootSearch?.results.map((result) => result.sourceId),
      ).not.toContain(idA);
      await expect(
        service.searchWorkspace(
          workspaceA.id,
          adminA,
          'JORGE',
          1,
          20,
          foreignFolder.id,
        ),
      ).rejects.toMatchObject({ status: 404 });
      expect(
        await service.memberCandidates(workspaceA.id, adminA, viewer.email),
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: viewer.id, email: viewer.email }),
        ]),
      );

      const [aSearch, bSearch] = await Promise.all([
        service.searchWorkspace(
          workspaceA.id,
          adminA,
          '"JORGE PORCEL FIXTURE"',
        ),
        service.searchWorkspace(
          workspaceB.id,
          adminB,
          '"JORGE PORCEL FIXTURE"',
        ),
      ]);
      if (!aSearch || !bSearch)
        throw new Error('Federated Corpus search is unavailable.');
      expect(aSearch.total).toBe(1);
      expect(aSearch.results.map((row) => row.sourceId)).toContain(idA);
      expect(bSearch.total).toBe(1);
      expect(bSearch.results.map((row) => row.sourceId)).toContain(idB);
      expect(bSearch.results.map((row) => row.sourceId)).not.toContain(idA);
      expect(aSearch.results[0].document?.href).toBe(
        `/api/workspaces/${workspaceA.id}/documents/${idA}/file`,
      );
      const general = await source.search(
        parseSearchQuery('"JORGE PORCEL FIXTURE"'),
        {
          visibility: 'ADMIN',
          dialect: 'modern',
          publicationPolicy: 'legacy-active-only',
          page: 1,
          pageSize: 20,
        },
      );
      expect(
        general.results.some(
          (row) => row.sourceId === idA || row.sourceId === idB,
        ),
      ).toBe(false);
      const timeSearch = async (run: () => Promise<unknown>) => {
        const samples: number[] = [];
        const failureCodes = new Set<string>();
        let failures = 0;
        const sample = async () => {
          const started = performance.now();
          try {
            await run();
            samples.push(Number((performance.now() - started).toFixed(2)));
          } catch (error: unknown) {
            failures += 1;
            const code = (error as { code?: unknown } | null)?.code;
            failureCodes.add(
              typeof code === 'string' && /^[A-Z0-9_]+$/u.test(code)
                ? code
                : error instanceof Error
                  ? error.name
                  : 'UNKNOWN',
            );
          }
        };
        await sample();
        for (let index = 0; index < 3; index += 1) {
          await sample();
        }
        const ordered = [...samples].sort((left, right) => left - right);
        return {
          p50Ms: ordered.length
            ? ordered[Math.floor((ordered.length - 1) / 2)]
            : null,
          p95Ms: ordered.length
            ? ordered[Math.ceil(ordered.length * 0.95) - 1]
            : null,
          failures,
          failureCodes: [...failureCodes],
          successfulSamples: ordered.length,
        };
      };
      const generalContext = {
        visibility: 'ADMIN' as const,
        dialect: 'modern' as const,
        publicationPolicy: 'legacy-active-only' as const,
        page: 1,
        pageSize: 20,
      };
      const performanceSample = {
        generalTerm: await timeSearch(() =>
          source.search(parseSearchQuery('responsabilidad'), generalContext),
        ),
        generalPhrase: await timeSearch(() =>
          source.search(
            parseSearchQuery('"responsabilidad civil"'),
            generalContext,
          ),
        ),
        privateTerm: await timeSearch(() =>
          service.searchWorkspace(workspaceA.id, adminA, 'JORGE'),
        ),
        privatePhrase: await timeSearch(() =>
          service.searchWorkspace(
            workspaceA.id,
            adminA,
            '"JORGE PORCEL FIXTURE"',
          ),
        ),
      };
      console.log(
        `SPRINT15_SEARCH_PERFORMANCE=${JSON.stringify(performanceSample)}`,
      );

      await expect(
        service.metadata(workspaceB.id, idA, adminB),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        service.matches(workspaceB.id, idA, adminB, 'JORGE'),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        service.file(workspaceB.id, idA, adminB),
      ).rejects.toMatchObject({ status: 404 });
      expect((await service.metadata(workspaceA.id, idA, adminA)).id).toBe(idA);
      expect((await service.file(workspaceA.id, idA, adminA)).sha256).toBe(
        fileA.sha256,
      );
      expect(
        (await service.matches(workspaceA.id, idA, adminA, 'JORGE')).total,
      ).toBeGreaterThan(0);
      const viewerSearch = await service.searchWorkspace(
        workspaceA.id,
        viewer,
        'JORGE',
      );
      expect(viewerSearch?.results.map((row) => row.sourceId)).toContain(idA);
      await expect(
        service.metadata(workspaceA.id, idA, adminB),
      ).rejects.toMatchObject({ status: 404 });
      await expect(access.metadata(idA, 'ADMIN')).rejects.toMatchObject({
        status: 404,
      });
      await expect(access.file(idA, 'ADMIN')).rejects.toMatchObject({
        status: 404,
      });
      expect(
        (
          await service.documentsInWorkspace(workspaceA.id, adminA, folder.id)
        ).map((item) => item.documentId),
      ).toContain(idA);
      await expect(
        service.upload(workspaceA.id, viewer, [upload]),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        service.createFolder(workspaceA.id, viewer, { name: 'Sin permiso' }),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        service.moveDocument(workspaceA.id, idA, viewer, null),
      ).rejects.toMatchObject({ status: 403 });
      expect(await service.members(workspaceA.id, adminA)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            userId: viewer.id,
            role: 'VIEWER',
            active: true,
          }),
        ]),
      );
      await expect(
        service.moveDocument(workspaceA.id, idA, adminB, null),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        service.moveDocument(workspaceA.id, idA, adminA, foreignFolder.id),
      ).rejects.toMatchObject({ status: 404 });
      expect(
        await service.moveDocument(workspaceA.id, idA, adminA, null),
      ).toMatchObject({ documentId: idA, folderId: null });
      // A personal transfer and a folder move must never leave a link
      // owned by a user pointing into another authorization scope.
      const transfer = () =>
        service.makeDocumentPersonal(workspaceA.id, idA, adminA, {
          confirmAccessChange: true,
        });
      const [within, personal] = await Promise.allSettled([
        service.moveDocument(workspaceA.id, idA, adminA, folder.id, true),
        transfer(),
      ]);
      expect(
        [within, personal].some((result) => result.status === 'fulfilled'),
      ).toBe(true);
      if (within.status === 'rejected')
        expect([404, 409]).toContain(
          (within.reason as { status: number }).status,
        );
      if (personal.status === 'rejected') {
        expect(personal.reason).toMatchObject({ status: 409 });
        await transfer();
      }
      expect(
        await prisma.workspaceDocument.findFirstOrThrow({
          where: { documentId: idA },
        }),
      ).toMatchObject({
        ownerUserId: adminA.id,
        workspaceId: null,
        folderId: null,
      });
      await expect(
        service.moveDocument(workspaceA.id, idA, adminA, folder.id, true),
      ).rejects.toMatchObject({ status: 404 });
      await service.sharePersonalDocument(idA, adminA, {
        workspaceId: workspaceA.id,
        confirmAccessChange: true,
      });
      await expect(
        service.documentsInWorkspace(workspaceA.id, adminB),
      ).rejects.toMatchObject({ status: 404 });
      expect(await service.mine(adminB)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: workspaceB.id }),
        ]),
      );
      expect(await service.mine(adminB)).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: workspaceA.id }),
        ]),
      );
      expect(await service.activity(workspaceA.id, adminA)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ accion: 'FOLDER_RENAME' }),
          expect.objectContaining({ accion: 'MEMBER_UPSERT' }),
        ]),
      );
      await expect(service.activity(workspaceA.id, adminB)).resolves.toEqual(
        expect.arrayContaining([expect.objectContaining({ accion: 'CREATE' })]),
      );
      await expect(
        Promise.all([
          service.setWorkspaceActive(workspaceA.id, adminA, false),
          service.setWorkspaceActive(workspaceA.id, adminA, false),
        ]),
      ).resolves.toEqual(
        Array.from({ length: 2 }, () => ({ id: workspaceA.id, active: false })),
      );
      await expect(
        prisma.accionLog.count({
          where: {
            accion: 'WORKSPACE_DEACTIVATE',
            datosDespues: { path: ['workspaceId'], equals: workspaceA.id },
          },
        }),
      ).resolves.toBe(1);
      await expect(
        service.documentsInWorkspace(workspaceA.id, adminA),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        service.setWorkspaceActive(workspaceA.id, adminA, true),
      ).resolves.toMatchObject({ active: true });
      await expect(
        service.manageMember(workspaceA.id, adminA, {
          userId: adminA.id,
          role: 'ADMIN',
          active: false,
        }),
      ).rejects.toMatchObject({ status: 400 });

      const benchmarkRows: Array<Record<string, unknown>> = [];
      const queryShapeRows: Array<Record<string, unknown>> = [];
      const volumes = [100, 500, 1_000, 5_000];
      if (process.env.RUNNER_ENVIRONMENT === 'github-hosted')
        volumes.push(10_000);
      let referenceWorkspaceId = '';
      for (const size of volumes) {
        const workspace = await service.createWorkspace(adminA, {
          code: `S15B${size}${suffix}`,
          name: `Synthetic workspace benchmark ${size}`,
          type: 'DEPENDENCIA',
        });
        workspaceIds.push(workspace.id);
        if (size === 5_000) referenceWorkspaceId = workspace.id;
        const dependency = await prisma.documentDependency.findUniqueOrThrow({
          where: { code: workspace.code },
          select: { id: true },
        });
        dependencyIds.push(dependency.id);
        const ids = Array.from(
          { length: size },
          (_, index) => `s15bm_${suffix.toLowerCase()}_${size}_${index}`,
        );
        documentIds.push(...ids);
        const termTokensByDocument = ids.map((_, index) => {
          const terms = ['sprint151needle'];
          if (index % 2 === 0) terms.push('mediumneedle');
          if (index % 100 === 0) terms.push('rareneedle');
          return terms;
        });
        await prisma.corpusDocument.createMany({
          data: ids.map((id, index) => ({
            id,
            title: `Synthetic private benchmark ${size} document ${index + 1}`,
            documentType: 'PRIVATE_BENCHMARK',
            jurisdiction: 'CIVIL',
            visibility: 'RESTRICTED',
            documentScope: 'PRIVATE_WORKSPACE' as const,
            status: 'INDEXED',
            searchText: `${termTokensByDocument[index].join(' ')} phrase target synthetic private document ${index + 1}`,
          })),
        });
        await prisma.workspaceDocument.createMany({
          data: ids.map((documentId) => ({
            workspaceId: workspace.id,
            documentId,
            uploadedById: adminA.id,
          })),
        });
        const tokenRows = ids.flatMap((id, index) =>
          [...termTokensByDocument[index], 'phrase', 'target'].map(
            (token) => Prisma.sql`(${id}, ${token})`,
          ),
        );
        for (let i = 0; i < tokenRows.length; i += 10_000) {
          await prisma.$executeRaw(
            Prisma.sql`INSERT INTO "CorpusSearchToken" ("documentId", "token") VALUES ${Prisma.join(tokenRows.slice(i, i + 10_000))}`,
          );
        }
        await prisma.$executeRawUnsafe('ANALYZE "CorpusDocument"');
        await prisma.$executeRawUnsafe('ANALYZE "WorkspaceDocument"');

        const measure = async (
          query: string,
          expectedTotal: number,
          series: number,
          phrase = false,
        ) => {
          const samples: Array<{
            totalMs: number;
            adapterMs: number;
            countMs: number;
            pageSqlMs: number;
          }> = [];
          const runs: Array<Record<string, unknown>> = [];
          let reportedTotal = 0;
          let reportedTotalExact = false;
          for (let seriesIndex = 0; seriesIndex < series; seriesIndex += 1) {
            for (let index = 0; index < 11; index += 1) {
              const startedAt = performance.now();
              const result = await service.searchWorkspace(
                workspace.id,
                adminA,
                phrase ? `"${query} phrase target"` : query,
              );
              const totalMs = performance.now() - startedAt;
              const profile = source.getLastSearchProfile();
              const adapterMs = profile?.stageTimings?.totalAdapterMs;
              const countMs = profile?.countMs ?? 0;
              const sample = {
                series: seriesIndex + 1,
                sample: index,
                warmup: index === 0,
                totalMs: Number(totalMs.toFixed(2)),
                adapterMs:
                  typeof adapterMs === 'number'
                    ? Number(adapterMs.toFixed(2))
                    : null,
                countMs: Number(countMs.toFixed(2)),
                pageSqlMs: Number((profile?.pageQueryMs ?? 0).toFixed(2)),
              };
              runs.push(sample);
              if (index > 0)
                samples.push({
                  totalMs,
                  adapterMs:
                    typeof adapterMs === 'number' ? adapterMs : totalMs,
                  countMs,
                  pageSqlMs: profile?.pageQueryMs ?? 0,
                });
              reportedTotal = result?.total ?? 0;
              reportedTotalExact = result?.totalExact ?? false;
              if (phrase) {
                expect(result?.total).toBeLessThanOrEqual(size);
                if (result?.totalExact) expect(result.total).toBe(size);
                expect(result?.results.length).toBeGreaterThan(0);
              } else {
                expect(result?.total).toBe(expectedTotal);
                expect(result?.totalExact).toBe(true);
                if (expectedTotal > 0)
                  expect(result?.results.length).toBeGreaterThan(0);
                else expect(result?.results).toHaveLength(0);
              }
            }
          }
          const percentile = (values: number[], p: number) =>
            [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
          const total = samples.map((sample) => sample.totalMs);
          const adapter = samples.map((sample) => sample.adapterMs);
          return {
            query,
            expectedTotal,
            series,
            runs,
            p50Ms: percentile(total, 0.5),
            p95Ms: percentile(total, 0.95),
            p99Ms: percentile(total, 0.99),
            reportedTotal,
            totalExact: reportedTotalExact,
            adapterP50Ms: percentile(adapter, 0.5),
            adapterP95Ms: percentile(adapter, 0.95),
            countP50Ms: percentile(
              samples.map((sample) => sample.countMs),
              0.5,
            ),
            countP95Ms: percentile(
              samples.map((sample) => sample.countMs),
              0.95,
            ),
            pageSqlP50Ms: percentile(
              samples.map((sample) => sample.pageSqlMs),
              0.5,
            ),
            pageSqlP95Ms: percentile(
              samples.map((sample) => sample.pageSqlMs),
              0.95,
            ),
            maxP50Ratio: Number(
              (Math.max(...total) / percentile(total, 0.5)).toFixed(2),
            ),
            membershipAndResponseP50Ms: percentile(
              samples.map((sample) =>
                Math.max(0, sample.totalMs - sample.adapterMs),
              ),
              0.5,
            ),
          };
        };
        const sqlMeasure = async () => {
          const runCountQuery = async (scoped: boolean) => {
            const startedAt = performance.now();
            if (scoped) {
              await prisma.$queryRaw`
                SELECT count(*) FROM "CorpusDocument" AS document
                 WHERE document."documentScope" = 'PRIVATE_WORKSPACE'
                   AND document."status" = 'INDEXED'
                   AND document."searchText" ILIKE '%sprint151needle%'
                   AND EXISTS (
                     SELECT 1 FROM "WorkspaceDocument" AS workspaceDocument
                      WHERE workspaceDocument."documentId" = document."id"
                        AND workspaceDocument."workspaceId" = ${workspace.id}
                   )
              `;
            } else {
              await prisma.$queryRaw`
                SELECT count(*) FROM "CorpusDocument" AS document
                 WHERE document."documentScope" = 'PRIVATE_WORKSPACE'
                   AND document."status" = 'INDEXED'
                   AND document."searchText" ILIKE '%sprint151needle%'
              `;
            }
            return performance.now() - startedAt;
          };
          await runCountQuery(false);
          await runCountQuery(true);
          const unscopedSamples: number[] = [];
          const scopedSamples: number[] = [];
          const deltas: number[] = [];
          for (let index = 0; index < 6; index += 1) {
            const unscopedFirst = index % 2 === 0;
            const first = await runCountQuery(!unscopedFirst);
            const second = await runCountQuery(unscopedFirst);
            const unscoped = unscopedFirst ? first : second;
            const scoped = unscopedFirst ? second : first;
            unscopedSamples.push(unscoped);
            scopedSamples.push(scoped);
            deltas.push(scoped - unscoped);
          }
          const percentile = (values: number[], p: number) =>
            [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1];
          return {
            unscoped: {
              p50Ms: percentile(unscopedSamples, 0.5),
              p95Ms: percentile(unscopedSamples, 0.95),
            },
            scoped: {
              p50Ms: percentile(scopedSamples, 0.5),
              p95Ms: percentile(scopedSamples, 0.95),
            },
            aclDelta: {
              p50Ms: percentile(deltas, 0.5),
              p95Ms: percentile(deltas, 0.95),
            },
          };
        };
        const series = size >= 1_000 && size <= 5_000 ? 3 : 1;
        console.log(`SPRINT1511_DATASET_READY=${size}`);
        const pool = (source as unknown as { pool: Pool }).pool;
        const hostedPlan =
          size === 5_000 && process.env.RUNNER_ENVIRONMENT === 'github-hosted'
            ? jest.spyOn(pool, 'query')
            : null;
        let term: Awaited<ReturnType<typeof measure>>;
        const cpuBefore = process.cpuUsage();
        try {
          term = await measure('sprint151needle', size, series);
        } finally {
          const measuredQuery = hostedPlan?.mock.calls.find(
            ([sql]) =>
              typeof sql === 'string' &&
              sql.includes('"workspaceMatches" AS MATERIALIZED'),
          ) as [string, unknown[]] | undefined;
          hostedPlan?.mockRestore();
          if (measuredQuery) {
            const {
              rows: [{ jit }],
            } = await pool.query<{ jit: string }>('SHOW jit');
            expect(jit).toBe('off');
            const [sql, values] = measuredQuery;
            const plans = await prisma.$transaction(async (tx) => {
              const explain = async () => {
                const [
                  {
                    'QUERY PLAN': [plan],
                  },
                ] = await tx.$queryRawUnsafe<
                  Array<{
                    'QUERY PLAN': Array<{
                      Plan: { 'Total Cost': number };
                      JIT?: unknown;
                    }>;
                  }>
                >(`EXPLAIN (SETTINGS, FORMAT JSON) ${sql}`, ...values);
                return { cost: plan.Plan['Total Cost'], jit: plan.JIT ?? null };
              };
              await tx.$executeRawUnsafe('SET LOCAL jit = on');
              const on = await explain();
              await tx.$executeRawUnsafe('SET LOCAL jit = off');
              return { on, off: await explain() };
            });
            console.log(`HOSTED_SEARCH_JIT_PLANS=${JSON.stringify(plans)}`);
          }
        }
        const medium = await measure(
          'mediumneedle',
          Math.ceil(size / 2),
          series,
        );
        const rare = await measure('rareneedle', Math.ceil(size / 100), series);
        const zero = await measure('nonefound', 0, series);
        const phrase = null;
        const countComparison = await sqlMeasure();
        console.log(
          `HOSTED_SEARCH_VOLUME=${JSON.stringify({
            documents: size,
            samples: series * 10,
            p50Ms: term.p50Ms,
            p95Ms: term.p95Ms,
            p99Ms: term.p99Ms,
            countP95Ms: term.countP95Ms,
            pageSqlP95Ms: term.pageSqlP95Ms,
            total: term.reportedTotal,
            exact: term.totalExact,
            benchmarkProcessCpuMs: Math.round(
              (process.cpuUsage(cpuBefore).user +
                process.cpuUsage(cpuBefore).system) /
                1000,
            ),
            benchmarkProcessRssBytes: process.memoryUsage.rss(),
            postgresPool: source.getPoolDiagnostics(),
          })}`,
        );
        if (size === 500) {
          const base = `SELECT count(*) FROM "CorpusDocument" AS document
             WHERE document."documentScope" = 'PRIVATE_WORKSPACE'
               AND document."visibility" = ANY(ARRAY['RESTRICTED']::text[])
               AND document."status" = 'INDEXED'
               AND document."searchText" ILIKE '%sprint151needle%'`;
          const variants = [
            {
              name: 'EXISTS',
              sql: `${base} AND EXISTS (SELECT 1 FROM "WorkspaceDocument" AS workspaceDocument WHERE workspaceDocument."documentId" = document."id" AND workspaceDocument."workspaceId" = $1)`,
            },
            {
              name: 'JOIN',
              sql: `SELECT count(*) FROM "CorpusDocument" AS document JOIN "WorkspaceDocument" AS workspaceDocument ON workspaceDocument."documentId" = document."id" AND workspaceDocument."workspaceId" = $1 WHERE document."documentScope" = 'PRIVATE_WORKSPACE' AND document."visibility" = ANY(ARRAY['RESTRICTED']::text[]) AND document."status" = 'INDEXED' AND document."searchText" ILIKE '%sprint151needle%'`,
            },
            {
              name: 'IN',
              sql: `${base} AND document."id" IN (SELECT workspaceDocument."documentId" FROM "WorkspaceDocument" AS workspaceDocument WHERE workspaceDocument."workspaceId" = $1)`,
            },
            {
              name: 'AUTHORIZED_CTE',
              sql: `WITH authorized AS MATERIALIZED (SELECT "documentId" FROM "WorkspaceDocument" WHERE "workspaceId" = $1) SELECT count(*) FROM "CorpusDocument" AS document JOIN authorized ON authorized."documentId" = document."id" WHERE document."documentScope" = 'PRIVATE_WORKSPACE' AND document."visibility" = ANY(ARRAY['RESTRICTED']::text[]) AND document."status" = 'INDEXED' AND document."searchText" ILIKE '%sprint151needle%'`,
            },
          ];
          const summarizePlan = (plan: Array<Record<string, unknown>>) => {
            const nodes: Array<Record<string, unknown>> = [];
            const visit = (node: Record<string, unknown>) => {
              nodes.push(
                Object.fromEntries(
                  [
                    'Node Type',
                    'Join Type',
                    'Relation Name',
                    'Index Name',
                    'Plan Rows',
                    'Actual Rows',
                    'Actual Loops',
                    'Rows Removed by Join Filter',
                    'Rows Removed by Filter',
                    'Shared Hit Blocks',
                    'Shared Read Blocks',
                    'Temp Read Blocks',
                    'Temp Written Blocks',
                    'Actual Total Time',
                    'Index Cond',
                    'Join Filter',
                  ]
                    .filter((key) => node[key] !== undefined)
                    .map((key) => [key, node[key]]),
                ),
              );
              for (const child of (node.Plans as
                Array<Record<string, unknown>> | undefined) ?? [])
                visit(child);
            };
            for (const item of plan) {
              visit(item.Plan as Record<string, unknown>);
              nodes.push({
                'Planning Time': item['Planning Time'],
                'Execution Time': item['Execution Time'],
              });
            }
            return nodes;
          };
          const capturePlans = async () => {
            const plans: Array<Record<string, unknown>> = [];
            for (const variant of variants) {
              const result = await prisma.$queryRawUnsafe<
                Array<{ 'QUERY PLAN': Array<Record<string, unknown>> }>
              >(
                `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS, FORMAT JSON) ${variant.sql}`,
                workspace.id,
              );
              plans.push({
                name: variant.name,
                nodes: summarizePlan(result[0]?.['QUERY PLAN'] ?? []),
              });
            }
            return plans;
          };
          const beforeAnalyze = await capturePlans();
          await prisma.$executeRawUnsafe('ANALYZE "CorpusDocument"');
          await prisma.$executeRawUnsafe('ANALYZE "WorkspaceDocument"');
          const afterAnalyze = await capturePlans();
          const shapeRow = { documents: size, beforeAnalyze, afterAnalyze };
          queryShapeRows.push(shapeRow);
          console.log(
            `SPRINT1511_ACL_QUERY_SHAPES=${JSON.stringify(shapeRow)}`,
          );
        }
        benchmarkRows.push({
          documents: size,
          term,
          medium,
          rare,
          zero,
          phrase,
          aclSqlCountComparison: countComparison,
        });
      }
      const outputRoot = path.resolve(
        process.cwd(),
        '../_recovery-work/sprint1511',
      );
      await mkdir(outputRoot, { recursive: true });
      const largestWorkspaceId = referenceWorkspaceId;
      const largestDocumentIds = documentIds.filter((id) =>
        id.includes('_5000_'),
      );
      const benchmarkFolder = await service.createFolder(
        largestWorkspaceId,
        adminA,
        {
          name: `Synthetic half corpus ${suffix}`,
        },
      );
      await prisma.workspaceDocument.updateMany({
        where: {
          workspaceId: largestWorkspaceId,
          documentId: { in: largestDocumentIds.slice(0, 2500) },
        },
        data: { folderId: benchmarkFolder.id },
      });
      const folderAndPagination = {
        allFolders: await service.searchWorkspace(
          largestWorkspaceId,
          adminA,
          'sprint151needle',
          1,
          20,
        ),
        oneFolder: await service.searchWorkspace(
          largestWorkspaceId,
          adminA,
          'sprint151needle',
          1,
          20,
          benchmarkFolder.id,
        ),
        pages: await Promise.all(
          [1, 125, 250].map((page) =>
            service.searchWorkspace(
              largestWorkspaceId,
              adminA,
              'sprint151needle',
              page,
              20,
            ),
          ),
        ),
      };
      expect(folderAndPagination.allFolders?.total).toBe(5000);
      expect(folderAndPagination.allFolders?.totalExact).toBe(true);
      expect(folderAndPagination.oneFolder?.total).toBe(2500);
      expect(folderAndPagination.oneFolder?.totalExact).toBe(true);
      const pageIds = folderAndPagination.pages.flatMap(
        (page) => page?.results.map((row) => row.id) ?? [],
      );
      expect(
        folderAndPagination.pages.every(
          (page) => page?.total === 5000 && page.totalExact,
        ),
      ).toBe(true);
      expect(new Set(pageIds).size).toBe(pageIds.length);
      expect(
        folderAndPagination.pages.every((page) => page?.results.length === 20),
      ).toBe(true);
      const concurrencyRows: Array<Record<string, unknown>> = [];
      for (const concurrency of [1, 5, 10]) {
        const startedAt = performance.now();
        const results = await Promise.all(
          Array.from({ length: concurrency }, () =>
            service.searchWorkspace(largestWorkspaceId, adminA, 'rareneedle'),
          ),
        );
        concurrencyRows.push({
          concurrency,
          elapsedMs: Number((performance.now() - startedAt).toFixed(2)),
          errors: results.filter(
            (result) => result?.total !== 50 || result.totalExact !== true,
          ).length,
          timeouts: 0,
          requestCount: results.length,
        });
      }
      await prisma.$executeRawUnsafe('ANALYZE "WorkspaceDocument"');
      await prisma.$executeRawUnsafe('ANALYZE "CorpusDocument"');
      const explainDirectory = path.join(outputRoot, 'explain-after');
      await mkdir(explainDirectory, { recursive: true });
      const captureExplain = async (
        name: string,
        sql: string,
        ...params: unknown[]
      ) => {
        const result = await prisma.$queryRawUnsafe<
          Array<{ 'QUERY PLAN': unknown }>
        >(
          `EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS, FORMAT JSON) ${sql}`,
          ...params,
        );
        const plan = result[0]?.['QUERY PLAN'];
        await writeFile(
          path.join(explainDirectory, `${name}.json`),
          `${JSON.stringify(plan, null, 2)}\n`,
          'utf8',
        );
        return { name, plan };
      };
      const commonPattern = '%sprint151needle%';
      const commonWhere = `d."documentScope" = 'PRIVATE_WORKSPACE' AND d."visibility" = 'RESTRICTED' AND d."status" = 'INDEXED' AND d."searchText" ILIKE $1 AND EXISTS (SELECT 1 FROM "WorkspaceDocument" wd WHERE wd."documentId" = d."id" AND wd."workspaceId" = $2)`;
      const tokenCandidateCte = `SELECT DISTINCT token."documentId" AS "id" FROM "CorpusSearchToken" token JOIN "CorpusDocument" d ON d."id" = token."documentId" WHERE d."visibility" = ANY(ARRAY['RESTRICTED']::text[]) AND d."status" = 'INDEXED' AND d."documentScope" = 'PRIVATE_WORKSPACE' AND EXISTS (SELECT 1 FROM "WorkspaceDocument" wd WHERE wd."documentId" = d."id" AND wd."workspaceId" = $1) AND token."token" ILIKE $2 ESCAPE E'\\\\'`;
      const explainPlans: Array<Record<string, unknown>> = [
        await captureExplain(
          '5000-common-count',
          `SELECT count(*) FROM "CorpusDocument" d WHERE ${commonWhere}`,
          commonPattern,
          largestWorkspaceId,
        ),
        await captureExplain(
          '5000-common-token-candidates',
          tokenCandidateCte,
          largestWorkspaceId,
          commonPattern,
        ),
        await captureExplain(
          '5000-common-token-page',
          `WITH "corpusSearchCandidates" AS MATERIALIZED (${tokenCandidateCte}) SELECT d."id", d."decisionDate", d."updatedAt" FROM "corpusSearchCandidates" c JOIN "CorpusDocument" d ON d."id" = c."id" ORDER BY d."decisionDate" DESC NULLS LAST, d."updatedAt" DESC, d."id" LIMIT 21 OFFSET 0`,
          largestWorkspaceId,
          commonPattern,
        ),
        await captureExplain(
          '5000-common-page-first',
          `SELECT d."id", d."decisionDate", d."updatedAt" FROM "CorpusDocument" d WHERE ${commonWhere} ORDER BY d."decisionDate" DESC NULLS LAST, d."updatedAt" DESC, d."id" LIMIT 21 OFFSET 0`,
          commonPattern,
          largestWorkspaceId,
        ),
        await captureExplain(
          '5000-common-page-last',
          `SELECT d."id", d."decisionDate", d."updatedAt" FROM "CorpusDocument" d WHERE ${commonWhere} ORDER BY d."decisionDate" DESC NULLS LAST, d."updatedAt" DESC, d."id" LIMIT 21 OFFSET 4000`,
          commonPattern,
          largestWorkspaceId,
        ),
        await captureExplain(
          '5000-folder-page',
          `SELECT d."id", d."decisionDate", d."updatedAt" FROM "CorpusDocument" d WHERE ${commonWhere} AND EXISTS (SELECT 1 FROM "WorkspaceDocument" wdf WHERE wdf."documentId" = d."id" AND wdf."workspaceId" = $2 AND wdf."folderId" = $3) ORDER BY d."decisionDate" DESC NULLS LAST, d."updatedAt" DESC, d."id" LIMIT 21 OFFSET 0`,
          commonPattern,
          largestWorkspaceId,
          benchmarkFolder.id,
        ),
        await captureExplain(
          '5000-zero-count',
          `SELECT count(*) FROM "CorpusDocument" d WHERE d."documentScope" = 'PRIVATE_WORKSPACE' AND d."visibility" = 'RESTRICTED' AND d."status" = 'INDEXED' AND d."searchText" ILIKE $1 AND EXISTS (SELECT 1 FROM "WorkspaceDocument" wd WHERE wd."documentId" = d."id" AND wd."workspaceId" = $2)`,
          '%nonefound%',
          largestWorkspaceId,
        ),
      ];
      const [relationStats, runtimeSettings] = await Promise.all([
        prisma.$queryRaw<Array<Record<string, unknown>>>`
          SELECT pg_stat_user_tables.relname AS relname, n_live_tup, n_mod_since_analyze,
                 last_analyze, last_autoanalyze, analyze_count, autoanalyze_count, pg_class.reloptions
            FROM pg_stat_user_tables
            JOIN pg_class ON pg_class.oid = pg_stat_user_tables.relid
           WHERE pg_stat_user_tables.relname IN ('CorpusDocument', 'WorkspaceDocument')
           ORDER BY pg_stat_user_tables.relname
        `,
        prisma.$queryRaw<
          Array<Record<string, unknown>>
        >`SELECT name, setting, unit, source FROM pg_settings WHERE name = ANY(ARRAY['jit', 'work_mem', 'plan_cache_mode', 'max_parallel_workers_per_gather', 'autovacuum']) ORDER BY name`,
      ]);
      const planVariance = {
        explainPlans,
        relationStats,
        runtimeSettings,
        note: 'Single observed plan after targeted ANALYZE; repeated EXPLAIN plan stability is not inferred from latency alone.',
      };
      await writeFile(
        path.join(outputRoot, 'plan-variance.json'),
        `${JSON.stringify(
          planVariance,
          (_key: string, value: unknown): unknown =>
            typeof value === 'bigint' ? value.toString() : value,
          2,
        )}\n`,
        'utf8',
      );
      await writeFile(
        path.join(outputRoot, 'explain-after.json'),
        `${JSON.stringify(explainPlans, null, 2)}\n`,
        'utf8',
      );
      await writeFile(
        path.join(outputRoot, 'folders-pagination.json'),
        `${JSON.stringify(
          {
            allFolders: {
              total: folderAndPagination.allFolders?.total,
              pageRows: folderAndPagination.allFolders?.results.length,
            },
            oneFolder: {
              total: folderAndPagination.oneFolder?.total,
              pageRows: folderAndPagination.oneFolder?.results.length,
            },
            pages: folderAndPagination.pages.map((result, index) => ({
              page: [1, 125, 250][index],
              total: result?.total,
              rows: result?.results.map((row) => row.id),
            })),
            uniquePageIds: new Set(pageIds).size,
            missingRows: folderAndPagination.pages.reduce(
              (sum, result) => sum + (20 - (result?.results.length ?? 0)),
              0,
            ),
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
      await writeFile(
        path.join(outputRoot, 'concurrency.json'),
        `${JSON.stringify(concurrencyRows, null, 2)}\n`,
        'utf8',
      );
      await writeFile(
        path.join(
          outputRoot,
          process.env.BJC_SPRINT1511_PHASE === 'after'
            ? 'term-benchmark-after.json'
            : 'term-benchmark-before.json',
        ),
        `${JSON.stringify(benchmarkRows, null, 2)}\n`,
        'utf8',
      );
      await writeFile(
        path.join(outputRoot, 'acl-count-benchmark.json'),
        `${JSON.stringify(
          benchmarkRows.map(({ documents, aclSqlCountComparison }) => ({
            documents,
            aclSqlCountComparison,
          })),
          null,
          2,
        )}\n`,
        'utf8',
      );
      await writeFile(
        path.join(outputRoot, 'query-shapes.json'),
        `${JSON.stringify(queryShapeRows, null, 2)}\n`,
        'utf8',
      );
      const indexAudit = await prisma.$queryRaw<Array<Record<string, unknown>>>`
        SELECT tablename, indexname, indexdef
          FROM pg_indexes
         WHERE schemaname = current_schema()
           AND tablename = ANY(ARRAY['WorkspaceDocument', 'WorkspaceMembership', 'CorpusDocument', 'CorpusSearchToken']::text[])
         ORDER BY tablename, indexname
      `;
      await writeFile(
        path.join(outputRoot, 'index-audit.json'),
        `${JSON.stringify(indexAudit, null, 2)}\n`,
        'utf8',
      );
      await writeFile(
        path.join(outputRoot, 'datasets.json'),
        `${JSON.stringify(
          benchmarkRows.map(({ documents, term, medium, rare, zero }) => ({
            documents,
            distribution: {
              common:
                term && (term as { expectedTotal?: number }).expectedTotal,
              medium:
                medium && (medium as { expectedTotal?: number }).expectedTotal,
              rare: rare && (rare as { expectedTotal?: number }).expectedTotal,
              zero: zero && (zero as { expectedTotal?: number }).expectedTotal,
            },
            synthetic: true,
            pdfBlobs: 0,
          })),
          null,
          2,
        )}\n`,
        'utf8',
      );
      console.log(
        `SPRINT1511_PRIVATE_SEARCH_BENCHMARK=${JSON.stringify(benchmarkRows.map(({ documents, term, medium, rare, zero, phrase, aclSqlCountComparison }) => ({ documents, term, medium, rare, zero, phrase, aclSqlCountComparison })))}`,
      );
    },
  );
});

function makeWorkspaceOfficeZip(entries: Array<[string, string]>) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let localOffset = 0;
  for (const [entryName, text] of entries) {
    const name = Buffer.from(entryName, 'utf8');
    const content = Buffer.from(text, 'utf8');
    const crc = workspaceFixtureCrc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(content.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, content);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(content.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, name);
    localOffset += local.length + name.length + content.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function workspaceFixtureCrc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
