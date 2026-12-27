import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { WorkspaceDocumentService } from './workspace-document.service';

it('does not pair the pre-OCR page with a job completed between two reads', async () => {
  let completed = false;
  const document = {
    status: 'OCR_REQUIRED',
    documentScope: 'PRIVATE_WORKSPACE',
    files: [{ id: 'file', mimeType: 'application/pdf', sha256: 'digest' }],
    latestExtraction: {
      id: 'extraction',
      fileId: 'file',
      status: 'OCR_REQUIRED',
      pages: [
        {
          pageNumber: 1,
          textKind: 'NONE',
          processingStatus: 'OCR_REQUIRED',
          text: '',
        },
      ],
    },
  };
  const client = (done: () => boolean) => ({
    workspaceMembership: { findFirst: () => ({ role: 'VIEWER' }) },
    corpusDocument: { findFirst: () => document },
    workspaceOcrJob: {
      findFirst: () => ({ status: done() ? 'COMPLETE' : 'PENDING' }),
    },
    workspaceOcrPage: {
      findFirst: () =>
        done() ? { text: 'Lectura', pageNumber: 1, revision: 0 } : null,
      findMany: () =>
        done() ? [{ pageNumber: 1, revision: 0, confidence: 99 }] : [],
    },
  });
  const db = {
    ...client(() => completed),
    $transaction: (
      read: (tx: ReturnType<typeof client>) => unknown,
      options: { isolationLevel: string },
    ) => {
      const snapshot = completed;
      return read(
        client(() =>
          options.isolationLevel === 'RepeatableRead' ? snapshot : completed,
        ),
      );
    },
  };
  const documents = {
    metadata: (
      _id: string,
      _visibility: string,
      _page: number,
      _workspaceId: string,
      _user: number,
      tx = db,
    ) => {
      const selectedPage = tx.workspaceOcrPage.findFirst() ?? {
        text: '',
        pageNumber: 1,
      };
      completed = true;
      return { selectedPage };
    },
  };
  const service = new WorkspaceDocumentService(
    db as never,
    {} as never,
    documents as never,
    {} as never,
  );
  const user = { id: 1 } as AuthenticatedUser;
  const read = () => service.metadata('sala', 'document', user, 1);
  await expect(read()).resolves.toMatchObject({
    workspaceOcr: { state: 'PENDING' },
    selectedPage: { text: '' },
  });
  await expect(read()).resolves.toMatchObject({
    workspaceOcr: { state: 'COMPLETED' },
    selectedPage: { text: 'Lectura' },
  });
});
