import { resolvedMock } from '../../test/resolved-mock';
import { PersonalDocumentController } from './personal-document.controller';
import { WorkspaceDocumentService } from './workspace-document.service';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from '../../test/http-contract-request';
import { CorpusDocumentController } from './corpus-document.controller';
import { CorpusDocumentAccessService } from './corpus-document-access.service';
import { OcrHumanReviewController } from './ocr-human-review.controller';
import { OcrHumanReviewService } from './ocr-human-review.service';
import { DocumentSourceController } from './document-source.controller';
import { DocumentSourceService } from './document-source.service';

it('rejects invalid pagination instead of silently returning the first page', async () => {
  const list = jest.fn(() => ({ ok: true }));
  const module = await Test.createTestingModule({
    controllers: [
      PersonalDocumentController,
      CorpusDocumentController,
      OcrHumanReviewController,
      DocumentSourceController,
    ],
    providers: [
      {
        provide: WorkspaceDocumentService,
        useValue: { searchPersonal: list, searchPersonalNames: list },
      },
      {
        provide: CorpusDocumentAccessService,
        useValue: { institutionalReviewQueue: list },
      },
      { provide: OcrHumanReviewService, useValue: { queue: list } },
      { provide: DocumentSourceService, useValue: { files: list } },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.use(
    (
      req: { user?: { id: number; rol: { nombre: string } } },
      _res: unknown,
      next: () => void,
    ) => {
      req.user = { id: 1, rol: { nombre: 'REVISOR' } };
      next();
    },
  );
  try {
    await app.init();
    const http = request(app.getHttpServer() as Server);
    for (const path of [
      'corpus/documents/admin/review',
      'ocr-human-review/queue',
      'personal/search',
      'personal/search/names',
      'workspaces/synthetic/sources/test/files',
    ]) {
      const route = '/api/' + path;
      for (const invalid of [
        '0',
        '-3',
        '1.1',
        '1e2',
        '2147483648',
        '1&page=2',
        '',
      ]) {
        await http.get(route + '?page=' + invalid).expect(400);
      }
      if (!path.endsWith('/files')) {
        await http.get(route + '?pageSize=0').expect(400);
      }
      await http.get(route).expect(200);
      await http.get(route + '?page=2').expect(200);
    }
    expect(list).toHaveBeenCalledTimes(10);
  } finally {
    await app.close();
  }
});

it('rejects unsupported review queues before reading records', async () => {
  const service = new CorpusDocumentAccessService({} as never);
  await expect(
    service.institutionalReviewQueue('not-a-filter'),
  ).rejects.toMatchObject({ status: 400 });
});

it('applies general document visibility to review results and their counts', async () => {
  const count = resolvedMock(0);
  const findMany = resolvedMock([]);
  const service = new CorpusDocumentAccessService({
    corpusDocument: { count, findMany },
  } as never);
  await service.institutionalReviewQueue();
  for (const read of [count, findMany]) {
    expect(read.mock.calls[0]?.[0]).toMatchObject({
      where: {
        documentScope: 'GENERAL',
        visibility: { in: ['PUBLIC', 'INTERNAL'] },
      },
    });
  }
});
