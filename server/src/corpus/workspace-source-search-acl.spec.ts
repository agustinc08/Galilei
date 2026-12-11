import { jest } from '@jest/globals';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { WorkspaceDocumentService } from './workspace-document.service';

describe('Workspace source discovery ACL', () => {
  function fixture(readableIds: string[], membership = true) {
    const findSources = jest.fn().mockResolvedValue([
      {
        id: 'source-1',
        name: 'Synthetic source',
        type: 'NETWORK_FOLDER',
        status: 'CONNECTED',
        enabled: true,
        _count: { files: 1 },
      },
    ]);
    const findFiles = jest
      .fn()
      .mockResolvedValue([{ relativePath: 'visible/document.txt' }]);
    const prisma = {
      workspaceMembership: {
        findFirst: jest
          .fn()
          .mockResolvedValue(membership ? { role: 'VIEWER' } : null),
      },
      $queryRaw: jest.fn().mockResolvedValue(readableIds.map((id) => ({ id }))),
      documentSource: {
        findMany: findSources,
        findFirst: jest.fn().mockResolvedValue({ id: 'source-1' }),
      },
      sourceFile: { findMany: findFiles },
      workspaceDocument: { count: jest.fn().mockResolvedValue(0) },
    };
    const service = new WorkspaceDocumentService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const user = { id: 7, rol: { nombre: 'VIEWER' } } as AuthenticatedUser;
    const scope = {
      document: {
        documentScope: 'PRIVATE_WORKSPACE',
        workspaceDocuments: {
          some: {
            workspaceId: 'workspace-1',
            ownerUserId: null,
            OR: [{ folderId: null }, { folderId: { in: readableIds } }],
          },
        },
      },
    };
    return { service, user, findSources, findFiles, scope };
  }

  it('counts only source files with a readable private workspace association', async () => {
    const { service, user, findSources, scope } = fixture(['allowed-folder']);
    await expect(service.searchSources('workspace-1', user)).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'source-1', fileCount: 1 }),
      ]),
    );
    expect(findSources).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { workspaceId: 'workspace-1' },
        select: expect.objectContaining({
          _count: { select: { files: { where: scope } } },
        }),
      }),
    );
  });

  it('uses the same association filter for paths, including root-only access', async () => {
    const { service, user, findFiles, scope } = fixture([]);
    await expect(
      service.searchSourceFolders('workspace-1', 'source-1', user),
    ).resolves.toEqual({
      folders: [
        expect.objectContaining({ name: 'visible', fileCount: 1 }),
      ],
      truncated: false,
    });
    expect(findFiles).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sourceId: 'source-1', ...scope } }),
    );
  });

  it('does not query source metadata for a nonmember', async () => {
    const { service, user, findSources, findFiles } = fixture([], false);
    await expect(
      service.searchSources('workspace-1', user),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.searchSourceFolders('workspace-1', 'source-1', user),
    ).rejects.toMatchObject({ status: 404 });
    expect(findSources).not.toHaveBeenCalled();
    expect(findFiles).not.toHaveBeenCalled();
  });
});
