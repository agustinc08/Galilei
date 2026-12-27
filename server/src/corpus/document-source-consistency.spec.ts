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
      sourceScanRun: {
        findMany: () => [{ id: 'old', sourceId: 'source' }],
        updateManyAndReturn: interrupt,
      },
      documentSource: { updateMany: failSource },
      $transaction: async (fn: (db: unknown) => Promise<unknown>) => fn(prisma),
    };
    await service(prisma).onModuleInit();
    expect(interrupt).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['old'] }, status: { in: ['QUEUED', 'RUNNING'] } },
      }),
    );
    expect(failSource).not.toHaveBeenCalled();
  });
});
