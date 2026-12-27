import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from '../../test/http-contract-request';
import {
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_QUERY_TOO_LONG_MESSAGE,
} from './search-query-constraints';
import { BusquedaService } from './busqueda.service';
import {
  BusquedaController,
  PublicBusquedaController,
} from './busqueda.controller';

describe('Public Search query validation boundary', () => {
  it('returns a stable 400 before calling Search for a query over the limit', async () => {
    const search = jest.fn();
    const moduleRef = await Test.createTestingModule({
      controllers: [PublicBusquedaController],
      providers: [
        {
          provide: BusquedaService,
          useValue: { federatedSearch: search },
        },
      ],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    try {
      const response = await request(app.getHttpServer() as Server)
        .get('/public/busqueda')
        .query({ q: 'x'.repeat(SEARCH_QUERY_MAX_LENGTH + 1) })
        .expect(400);

      expect(response.status).toBe(400);
      const payload = response.body as { message: string[] };
      expect(payload.message).toContain(SEARCH_QUERY_TOO_LONG_MESSAGE);
      expect(search).not.toHaveBeenCalled();
    } finally {
      await app.close();
      await moduleRef.close();
    }
  });
});

it('rejects ambiguous and oversized internal searches before dispatch', async () => {
  const search = jest.fn();
  const ref = await Test.createTestingModule({
    controllers: [BusquedaController],
    providers: [
      {
        provide: BusquedaService,
        useValue: { federatedSearch: search, interpretar: search },
      },
    ],
  }).compile();
  const app = ref.createNestApplication({ logger: false });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use(
    (
      req: { user?: { id: number; rol: { nombre: string } } },
      _res: unknown,
      next: () => void,
    ) => {
      req.user = { id: 1, rol: { nombre: 'JURISPRUDENCIA' } };
      next();
    },
  );
  try {
    await app.init();
    const http = request(app.getHttpServer() as Server);
    for (const path of ['interpretar', 'simple', 'cita']) {
      for (const term of [
        'x'.repeat(SEARCH_QUERY_MAX_LENGTH + 1),
        ['daños', 'contratos'],
      ]) {
        await http
          .get('/busqueda/' + path)
          .query({ [path === 'simple' ? 'query' : 'q']: term })
          .expect(400);
      }
    }
    await http
      .get('/busqueda/interpretar')
      .query({ q: 'daños', operador: 'X' })
      .expect(400);
    expect(search).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});
