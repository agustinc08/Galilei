import { ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from '../../test/http-contract-request';
import { PrismaService } from '../prisma/prisma.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { EstadisticasController } from './estadisticas.controller';
import { EstadisticasService } from './estadisticas.service';
import { EventosConsultaService } from './eventos-consulta.service';

it('validates annual report filters and preserves its JSON and PDF contracts', async () => {
  const findMany = jest.fn(() => Promise.resolve([]));
  const records = { findMany };
  const module = await Test.createTestingModule({
    controllers: [EstadisticasController],
    providers: [
      EstadisticasService,
      { provide: EventosConsultaService, useValue: {} },
      {
        provide: PrismaService,
        useValue: {
          sentencia: records,
          sumario: records,
          archivoPdf: records,
          referenciaNormativa: records,
          referenciaJurisprudencial: records,
          referenciaDoctrinaria: records,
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
  try {
    await app.init();
    const http = request(app.getHttpServer() as Server);
    const annual = '/api/estadisticas/anual';
    for (const anio of ['dos mil', '', '2026.5', '10000']) {
      await http.get(annual).query({ anio }).expect(400);
    }
    await http.get(`${annual}/exportar`).query({ formato: 'csv' }).expect(400);
    expect(findMany).not.toHaveBeenCalled();

    const report = await http.get(annual).query({ anio: '2026' }).expect(200);
    expect(report.body).toMatchObject({ data: { anio: 2026 } });
    const download = await http
      .get(`${annual}/exportar`)
      .query({ anio: '2026' })
      .expect(200)
      .expect('Content-Type', /application\/pdf/u);
    expect(download.headers['content-disposition']).toContain(
      'informe-anual-2026.pdf',
    );
    await http
      .get(`${annual}/exportar`)
      .query({ anio: '2026', formato: 'docx' })
      .expect(501);
  } finally {
    await app.close();
  }
});

it('accepts the declared public share event while keeping statistics restricted', async () => {
  const trackSafe = jest.fn();
  const module = await Test.createTestingModule({
    controllers: [EstadisticasController],
    providers: [
      { provide: EstadisticasService, useValue: {} },
      { provide: EventosConsultaService, useValue: { trackSafe } },
      { provide: APP_GUARD, useClass: RolesGuard },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.setGlobalPrefix('api');
  try {
    await app.init();
    const http = request(app.getHttpServer() as Server);
    await http
      .post('/api/estadisticas/eventos/share-link')
      .send({})
      .expect(201, {
        data: { tracked: true },
      });
    expect(trackSafe).toHaveBeenCalledWith({
      tipoEvento: 'share_link',
      usuarioId: undefined,
      sentenciaId: undefined,
      metadata: { source: 'public' },
    });
    await http.get('/api/estadisticas/anual').expect(403);
  } finally {
    await app.close();
  }
});
