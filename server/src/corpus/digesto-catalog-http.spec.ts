import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from '../../test/http-contract-request';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CorpusCurationController } from './corpus-curation.controller';
import { CorpusCurationService } from './corpus-curation.service';

it('rejects malformed Digesto catalog inputs before persistence', async () => {
  const create = jest.fn();
  const module = await Test.createTestingModule({
    controllers: [CorpusCurationController],
    providers: [
      CorpusCurationService,
      {
        provide: PrismaService,
        useValue: {
          digestoCollection: { create },
          digestoTopic: { create },
          digestoTag: { create },
        },
      },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use((req: { user?: { id: number } }, _res: unknown, next: () => void) => {
    req.user = { id: 1 };
    next();
  });
  try {
    await app.init();
    const http = request(app.getHttpServer() as Server);
    for (const resource of ['collections', 'topics', 'tags']) {
      const route = `/api/corpus/curation/digesto/${resource}`;
      for (const data of [
        {},
        { name: null },
        { name: 123 },
        { name: '  ' },
        { name: 'Nombre', extra: true },
      ]) {
        await http.post(route).send(data).expect(400);
      }
    }
    await http
      .post('/api/corpus/curation/digesto/collections')
      .send({ name: 'Nombre', description: 123 })
      .expect(400);
    expect(create).not.toHaveBeenCalled();
    create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'Synthetic conflict on the Digesto normalized name',
        {
          code: 'P2002',
          clientVersion: 'test',
          meta: { target: ['normalized'] },
        },
      ),
    );
    for (const resource of ['collections', 'topics', 'tags']) {
      await http
        .post(`/api/corpus/curation/digesto/${resource}`)
        .send({ name: 'Nombre sintético existente' })
        .expect(409);
    }
  } finally {
    await app.close();
  }
});
