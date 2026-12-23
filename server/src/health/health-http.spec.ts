import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from '../../test/http-contract-request';
import { OpenSearchRuntimeService } from '../busqueda/opensearch/opensearch-runtime.service';
import { CorpusDocumentAccessService } from '../corpus/corpus-document-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { SafeExceptionFilter } from '../safe-exception.filter';
import { UsuariosController } from '../usuarios/usuarios.controller';
import { UsuariosService } from '../usuarios/usuarios.service';
import { HealthController } from './health.controller';

it('returns controlled readiness and internal HTTP failures at the transport boundary', async () => {
  const searchReady = jest.fn<() => Promise<boolean>>();
  searchReady.mockRejectedValueOnce(new Error('synthetic-search-diagnostic'));
  searchReady.mockResolvedValue(true);
  const module = await Test.createTestingModule({
    controllers: [HealthController, UsuariosController],
    providers: [
      {
        provide: PrismaService,
        useValue: { $queryRawUnsafe: () => Promise.resolve([{ ok: 1 }]) },
      },
      {
        provide: CorpusDocumentAccessService,
        useValue: { storageReady: () => Promise.resolve(true) },
      },
      { provide: OpenSearchRuntimeService, useValue: { isReady: searchReady } },
      {
        provide: UsuariosService,
        useValue: {
          findAll: () => {
            throw new Error('synthetic-user-diagnostic');
          },
        },
      },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new SafeExceptionFilter());
  try {
    await app.init();
    const http = request(app.getHttpServer() as Server);
    await http
      .get('/api/health/ready')
      .expect(503)
      .expect({
        status: 'not_ready',
        service: 'jurisprudencia-back',
        checks: { api: 'ok', database: 'ok', storage: 'ok', search: 'error' },
      });
    await http.get('/api/health/ready').expect(200);
    const failed = await http.get('/api/usuarios').expect(500);
    expect(failed.body).toMatchObject({
      statusCode: 500,
      requestId: 'unknown',
    });
    expect(failed.text).not.toMatch(/synthetic-user-diagnostic|stack/iu);
  } finally {
    await app.close();
  }
});
