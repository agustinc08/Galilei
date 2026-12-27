import { resolvedMock } from '../../test/resolved-mock';
import { describe, expect, it, jest } from '@jest/globals';
import { WorkspaceRole } from '../generated/prisma/client';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import type { PrismaService } from '../prisma/prisma.service';
import type { BusquedaService } from '../busqueda/busqueda.service';
import type { CorpusDocumentAccessService } from './corpus-document-access.service';
import type { DocumentStorageAdapter } from './document-storage.adapter';
import { WorkspaceDocumentService } from './workspace-document.service';

const editor: AuthenticatedUser = {
  id: 9131,
  nombre: 'Editor QA',
  apellido: null,
  email: 'editor-workspace-folder@example.invalid',
  activo: true,
  rol: { id: 1, nombre: 'JURISPRUDENCIA', descripcion: null },
  createdAt: new Date('2026-11-03T00:00:00.000Z'),
  updatedAt: new Date('2026-11-03T00:00:00.000Z'),
};

function makeService(role: WorkspaceRole | null) {
  const findFirst = resolvedMock(role ? { role } : null);
  const createLog = resolvedMock({ id: 1 });
  const prisma = {
    workspaceMembership: { findFirst },
    accionLog: { create: createLog },
  } as unknown as PrismaService;
  const service = new WorkspaceDocumentService(
    prisma,
    {} as BusquedaService,
    {} as CorpusDocumentAccessService,
    {} as DocumentStorageAdapter,
  );
  return { service, findFirst, createLog };
}

describe('Workspace folder upload membership and path security', () => {
  it('allows a dependency Editor through membership and rejects traversal folder names', async () => {
    const { service, findFirst } = makeService(WorkspaceRole.EDITOR);

    await expect(
      service.createFolder('sala-qa', editor, { name: '..' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.createFolder('sala-qa', editor, { name: 'sub\u0000folder' }),
    ).rejects.toMatchObject({ status: 400 });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        workspaceId: 'sala-qa',
        userId: editor.id,
        active: true,
        workspace: { active: true },
      },
      select: { role: true },
    });
  });

  it.each(['.', '..', 'informe\u0000sala', 'sub\u007ffolder'])(
    'rejects invalid names during personal creation and both rename flows (%j)',
    async (name) => {
      const { service } = makeService(WorkspaceRole.EDITOR);
      await expect(
        service.createPersonalFolder(editor, { name }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        service.renamePersonalFolder('folder', editor, { name }),
      ).rejects.toMatchObject({ status: 400 });
      await expect(
        service.renameFolder('sala-qa', 'folder', editor, { name }),
      ).rejects.toMatchObject({ status: 400 });
    },
  );

  it('serializes duplicate personal folder names and audits the successful write once', async () => {
    const rows: { id: string; name: string }[] = [];
    const log = jest.fn(() => Promise.resolve({}));
    let tail = Promise.resolve();
    const db = {
      $queryRaw: () => Promise.resolve([]),
      workspaceFolder: {
        findFirst: () => Promise.resolve(rows[0]),
        create: ({ data }: { data: { name: string } }) => {
          const row = { id: String(rows.length + 1), name: data.name };
          rows.push(row);
          return Promise.resolve(row);
        },
      },
      accionLog: { create: log },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        let release: (() => void) | undefined;
        try {
          return await fn({
            ...db,
            // The second transaction waits at the row lock, as in PostgreSQL.
            $queryRaw: async (sql: unknown) => {
              if (Array.isArray(sql) && String(sql).includes('FOR UPDATE')) {
                const prior = tail;
                tail = new Promise<void>((done) => {
                  release = done;
                });
                await prior;
                return [{ id: editor.id }];
              }
              return [];
            },
          });
        } finally {
          release?.();
        }
      },
    };
    const service = new WorkspaceDocumentService(
      db as unknown as PrismaService,
      {} as BusquedaService,
      {} as CorpusDocumentAccessService,
    );
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        service.createPersonalFolder(editor, { name: 'Expedientes' }),
      ),
    );
    expect(rows).toHaveLength(1);
    expect(log).toHaveBeenCalledTimes(1);
    expect(results.filter((result) => result.status === 'rejected')).toEqual([
      expect.objectContaining({
        reason: expect.objectContaining({ status: 400 }),
      }),
    ]);
  });

  it('denies upload and folder creation to a dependency Viewer', async () => {
    const { service } = makeService(WorkspaceRole.VIEWER);

    await expect(service.upload('sala-qa', editor, [])).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      service.createFolder('sala-qa', editor, { name: 'No autorizada' }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('denies a user without membership in the target dependency', async () => {
    const { service, findFirst } = makeService(null);

    await expect(
      service.upload('juzgado-qa', editor, []),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.createFolder('juzgado-qa', editor, { name: 'No accesible' }),
    ).rejects.toMatchObject({ status: 404 });
    expect(findFirst).toHaveBeenCalledTimes(2);
    const expectedQuery = {
      where: {
        workspaceId: 'juzgado-qa',
        userId: editor.id,
        active: true,
        workspace: { active: true },
      },
      select: { role: true },
    };
    expect(findFirst).toHaveBeenNthCalledWith(1, expectedQuery);
    expect(findFirst).toHaveBeenNthCalledWith(2, expectedQuery);
  });

  it('rejects a malformed root name list before writing the upload log', async () => {
    const { service, createLog } = makeService(WorkspaceRole.EDITOR);
    await expect(
      service.recordFolderUploadSummary('sala-qa', editor, {
        folderImportId: 'folder-123456789',
        rootFolderCount: 1,
        rootFolderNames: 'Expedientes 2026' as unknown as string[],
        folderCount: 1,
        totalFiles: 1,
        eligibleFiles: 1,
        omittedFiles: 0,
        preflightErrorFiles: 0,
        attemptedFiles: 1,
        addedFiles: 1,
        duplicateFiles: 0,
        failedFiles: 0,
        notSentFiles: 0,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(createLog).not.toHaveBeenCalled();
  });

  it('records a readable import summary with bounded counts and no local file paths', async () => {
    const { service, createLog } = makeService(WorkspaceRole.EDITOR);

    await expect(
      service.recordFolderUploadSummary('sala-qa', editor, {
        folderImportId: 'folder-123456789',
        rootFolderCount: 1,
        rootFolderNames: ['Expedientes 2026'],
        folderCount: 4,
        totalFiles: 3,
        eligibleFiles: 3,
        omittedFiles: 0,
        preflightErrorFiles: 0,
        attemptedFiles: 3,
        addedFiles: 1,
        duplicateFiles: 1,
        failedFiles: 1,
        notSentFiles: 0,
      }),
    ).resolves.toMatchObject({
      recorded: true,
      folderImportId: 'folder-123456789',
    });

    expect(createLog).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entidad: 'DocumentWorkspace',
        accion: 'FOLDER_UPLOAD_SUMMARY',
        descripcion: expect.stringContaining('3 archivos seleccionados'),
        datosDespues: expect.objectContaining({
          workspaceId: 'sala-qa',
          folderImportId: 'folder-123456789',
          addedFiles: 1,
          duplicateFiles: 1,
          failedFiles: 1,
        }),
      }),
    });
    expect(JSON.stringify(createLog.mock.calls[0])).not.toContain(
      'C:\\Users\\',
    );
  });
});

describe('document names', () => {
  it('does not silently truncate the extension or split Unicode when the name exceeds 255 characters', async () => {
    const put = jest.fn();
    const service = new WorkspaceDocumentService(
      { $queryRaw: resolvedMock([]) } as unknown as PrismaService,
      {} as BusquedaService,
      {} as CorpusDocumentAccessService,
      { put } as unknown as DocumentStorageAdapter,
    );
    const buffer = Buffer.from('Contenido de prueba');
    const result = await service.uploadPersonal(editor, [
      {
        originalname: 'a'.repeat(252) + '.txt',
        mimetype: 'text/plain',
        size: buffer.length,
        buffer,
      },
      {
        originalname: 'a'.repeat(251) + '📁' + '.txt',
        mimetype: 'text/plain',
        size: buffer.length,
        buffer,
      },
    ]);
    expect(result.results.map((r) => r.status)).toEqual(['ERROR', 'ERROR']);
    expect(result.results.every((r) => r.message?.includes('255'))).toBe(true);
    expect(put).not.toHaveBeenCalled();
  });
});

describe('Workspace move revalidates the association at write time', () => {
  it.each(['personal', 'revoked'])(
    'stops a stale move after a concurrent change to %s',
    async (change) => {
      let changed = false;
      const update = jest.fn(() => Promise.resolve({}));
      const log = jest.fn(() => Promise.resolve({}));
      const db = {
        $queryRaw: () => Promise.resolve([]),
        workspaceMembership: {
          findFirst: () =>
            Promise.resolve(
              changed && change === 'revoked'
                ? null
                : { role: WorkspaceRole.ADMIN },
            ),
        },
        workspaceDocument: {
          findFirst: () =>
            Promise.resolve(
              changed && change === 'personal'
                ? null
                : {
                    id: 'association',
                    folderId: null,
                    document: { sourceFiles: [] },
                  },
            ),
          update,
        },
        accionLog: { create: log },
        $transaction: (fn: (tx: unknown) => Promise<unknown>) => {
          changed = true;
          return fn(db);
        },
      };
      const service = new WorkspaceDocumentService(
        db as unknown as PrismaService,
        {} as BusquedaService,
        {} as CorpusDocumentAccessService,
        {} as DocumentStorageAdapter,
      );
      await expect(
        service.moveDocument('space', 'doc', editor, null),
      ).rejects.toMatchObject({ status: 404 });
      expect(update).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
    },
  );
});

describe('Workspace document list query budget', () => {
  it('resolves inherited labels for a full page with a single ACL query', async () => {
    const folders = [
      { id: 'private-child', scope: 'RESTRICTED' },
      { id: 'shared-child', scope: 'DEPENDENCY_SHARED' },
    ];
    const raw = jest.fn(() => Promise.resolve(folders));
    const db = {
      $queryRaw: raw,
      workspaceMembership: {
        findFirst: resolvedMock({ role: WorkspaceRole.EDITOR }),
      },
      workspaceDocument: {
        count: resolvedMock(100),
        findMany: resolvedMock(
          Array.from({ length: 100 }, (_, i) => ({
            id: String(i),
            uploadedById: editor.id,
            document: { files: [], sourceFiles: [], latestExtraction: null },
            folder: { id: folders[i % 2].id, name: 'Carpeta ' + i },
          })),
        ),
      },
    };
    const service = new WorkspaceDocumentService(
      db as unknown as PrismaService,
      {} as BusquedaService,
      {} as CorpusDocumentAccessService,
      {} as DocumentStorageAdapter,
    );
    const page = await service.documentsInWorkspace(
      'sala-qa',
      editor,
      undefined,
      1,
      100,
    );
    expect(raw).toHaveBeenCalledTimes(1);
    if (Array.isArray(page)) throw new Error('Expected a paginated response');
    expect(page.results).toHaveLength(100);
    for (const [i, row] of page.results.entries()) {
      expect(row.visibilityLabel).toBe(i % 2 ? 'Compartido' : 'Restringido');
      expect(row.folder).toMatchObject({
        visibilityLabel: row.visibilityLabel,
      });
    }
  });
});
