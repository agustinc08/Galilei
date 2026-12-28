import { Logger } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import type { WorkspaceDocumentService } from './workspace-document.service';
import { DocumentSourceScanner } from './document-source-scanner';
import { DocumentSourceService } from './document-source.service';

function service(prisma: unknown) {
  return new DocumentSourceService(
    prisma as PrismaService,
    {} as WorkspaceDocumentService,
    new DocumentSourceScanner(),
  );
}

describe('document source run consistency', () => {
  it.each(['interrupted', 'skipped', 'complete'])(
    'requires a complete inventory to infer a rename (%s)',
    async (mode) => {
      const file = {
        absolutePath: 'copy.txt',
        relativePath: 'copy.txt',
        normalizedPath: 'copy.txt',
        fileName: 'copy.txt',
        extension: '.txt',
        sizeBytes: 7,
        modifiedAt: new Date(0),
      };
      const sha256 = 'a'.repeat(64);
      class PartialScanner extends DocumentSourceScanner {
        override validateNetworkPath(value: string) {
          return value;
        }
        override async *enumerate(
          ...[, issue]: Parameters<DocumentSourceScanner['enumerate']>
        ) {
          yield await Promise.resolve(file);
          if (mode === 'interrupted')
            throw Object.assign(new Error(), { code: 'ENETDOWN' });
          if (mode === 'skipped')
            issue({ code: 'REPARSE_POINT', relativePath: 'sub' });
        }
        override hash() {
          return Promise.resolve(sha256);
        }
      }
      const rename = jest.fn(() => Promise.resolve({}));
      const upsert = jest.fn(() => Promise.resolve({}));
      const finish = jest.fn<(args: unknown) => Promise<object>>(() =>
        Promise.resolve({}),
      );
      const db = {
        $queryRaw: () => Promise.resolve([{ attempt: 1, authorized: true }]),
        $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
        documentSource: {
          findUnique: () => ({
            enabled: true,
            path: 'fixture',
            workspaceId: 'workspace',
          }),
          update: () => Promise.resolve({}),
        },
        sourceFile: {
          findMany: () => [
            {
              id: 'prior',
              documentId: 'doc',
              normalizedPath: 'original.txt',
              status: 'INDEXED',
              sha256,
            },
          ],
          update: rename,
          upsert,
          count: () => Promise.resolve(1),
        },
        sourceScanRun: { update: finish },
        accionLog: { create: () => Promise.resolve({}) },
      };
      const api = new DocumentSourceService(
        db as unknown as PrismaService,
        {} as WorkspaceDocumentService,
        new PartialScanner(),
      );
      await api.executeScan('run', 'source', 'workspace', 1);
      const complete = mode === 'complete';
      expect(rename).toHaveBeenCalledTimes(complete ? 1 : 0);
      expect(upsert).not.toHaveBeenCalled();
      expect(finish.mock.calls.at(-1)?.[0]).toMatchObject({
        data: {
          status: complete ? 'COMPLETED' : 'PARTIAL',
          scanComplete: complete,
          renamedCount: complete ? 1 : 0,
          missingCount: 0,
        },
      });
    },
  );

  it('rolls back the active lock if source metadata cannot be persisted', async () => {
    const active: string[] = [];
    const prisma = {
      workspaceMembership: { findFirst: () => ({ id: 'admin' }) },
      sourceScanRun: {
        findFirst: () => active[0],
        create: () => {
          active.push('run');
          return { id: 'run', createdAt: new Date() };
        },
      },
      documentSource: {
        findFirst: () => ({ id: 'source', enabled: true }),
        update: () => {
          throw new Error('metadata unavailable');
        },
      },
      $transaction: async (fn: (db: unknown) => Promise<unknown>) => {
        const before = active.length;
        try {
          return await fn(prisma);
        } catch (error) {
          active.length = before;
          throw error;
        }
      },
    };
    const api = service(prisma);
    for (let i = 0; i < 2; i++) {
      await expect(
        api.scan('workspace', 'source', { id: 1 } as AuthenticatedUser),
      ).rejects.toThrow('metadata unavailable');
      expect(active).toHaveLength(0);
    }
  });

  it('does not label a source failed when its run finished during recovery', async () => {
    const interrupt = jest.fn(() => Promise.resolve([]));
    const failSource = jest.fn(() => ({ count: 1 }));
    const prisma = {
      $queryRaw: () => Promise.resolve([]),
      sourceScanRun: {
        findMany: () => [{ id: 'old', sourceId: 'source' }],
        updateManyAndReturn: interrupt,
      },
      documentSource: { updateMany: failSource },
      $transaction: async (fn: (db: unknown) => Promise<unknown>) => fn(prisma),
    };
    const worker = service(prisma);
    await worker.onModuleInit();
    worker.onModuleDestroy();
    expect(interrupt).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          requestedById: null,
          id: { in: ['old'] },
          status: { in: ['QUEUED', 'RUNNING'] },
        },
      }),
    );
    expect(failSource).not.toHaveBeenCalled();
  });

  it('does not overwrite source metadata when the failing run has already released its lock', async () => {
    const overwrite = jest.fn(() => Promise.resolve({}));
    const finish = jest.fn(() => Promise.resolve({ count: 0 }));
    const prisma = {
      $queryRaw: () => Promise.resolve([{ attempt: 1, authorized: true }]),
      documentSource: { findUnique: () => null, update: overwrite },
      sourceScanRun: { update: () => Promise.resolve({}), updateMany: finish },
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
    };
    await service(prisma).executeScan('run', 'source', 'workspace', 1);
    expect(overwrite).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'run', activeLockSourceId: 'source' },
      }),
    );
  });

  it('records the failure of the current scan and frees its lock in the same transaction', async () => {
    const finish = jest.fn(() => Promise.resolve({ count: 1 }));
    const update = jest.fn(() => Promise.resolve({}));
    const tx = {
      $queryRaw: () => Promise.resolve([{ authorized: true }]),
      sourceScanRun: { updateMany: finish },
      documentSource: { update },
    };
    await service({
      $queryRaw: () => Promise.resolve([{ attempt: 1 }]),
      documentSource: { findUnique: () => null },
      $transaction: (fn: (db: unknown) => Promise<unknown>) => fn(tx),
    }).executeScan('run', 'source', 'workspace', 1);
    expect(finish.mock.calls).toMatchObject([
      [
        {
          where: { id: 'run', activeLockSourceId: 'source' },
          data: {
            status: 'FAILED',
            activeLockSourceId: null,
            scanComplete: false,
          },
        },
      ],
    ]);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'source' } }),
    );
  });

  it('reports an unavailable database during failure cleanup without logging private errors', async () => {
    const report = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const unavailable = () => Promise.reject(new Error('private path'));
    try {
      await service({
        $queryRaw: () => Promise.resolve([{ attempt: 1 }]),
        documentSource: { findUnique: unavailable, update: unavailable },
        sourceScanRun: { update: unavailable },
        $transaction: unavailable,
      }).executeScan('run', 'source', 'workspace', 1);
      expect(report.mock.calls).toEqual([['SOURCE_SCAN_RECOVERY_REQUIRED']]);
    } finally {
      report.mockRestore();
    }
  });
});
