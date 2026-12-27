import { describe, expect, it } from '@jest/globals';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { httpJsonValue } from '../http-json-value';
import { ArchivosController } from './archivos.controller';
import { ArchivosService } from './archivos.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { EventosConsultaService } from '../estadisticas/eventos-consulta.service';
import type { LogsService } from '../logs/logs.service';

describe('PDF metadata on the HTTP boundary', () => {
  it('also covers nested records while preserving controlled downloads', () => {
    const fields = {
      absolutePath: 'synthetic',
      storageKey: 'synthetic',
      passwordHash: 'synthetic',
      id: 1,
    };
    expect(JSON.stringify({ data: [fields] }, httpJsonValue)).toBe(
      '{"data":[{"id":1}]}',
    );
    expect(fields.storageKey).toBe('synthetic');
  });

  it('describes the preservation conflict without promising a deletion', async () => {
    const module = await Test.createTestingModule({
      controllers: [ArchivosController],
      providers: [{ provide: ArchivosService, useValue: {} }],
    }).compile();
    const app = module.createNestApplication<NestExpressApplication>();
    await app.init();
    try {
      const doc = SwaggerModule.createDocument(
        app,
        new DocumentBuilder().build(),
      );
      const contract = doc.paths['/archivos/{id}'].delete;
      expect(contract?.responses).toHaveProperty('409');
      expect(contract?.responses).not.toHaveProperty('200');
      expect(contract?.summary).toContain('conservación');
    } finally {
      await app.close();
    }
  });

  it('keeps the original locator internal on detail and listing', async () => {
    const original = {
      id: 17,
      sentenciaId: 4,
      nombreOriginal: 'Fallo de ensayo.pdf',
      rutaArchivo: 'synthetic-location',
      legacyPath: 'synthetic-old-location',
    };
    const service = new ArchivosService(
      {
        sentencia: { findUnique: () => Promise.resolve({ id: 4 }) },
        archivoPdf: {
          findMany: () => Promise.resolve([original]),
          findUnique: () => Promise.resolve(original),
        },
      } as unknown as PrismaService,
      {} as EventosConsultaService,
      {} as LogsService,
    );
    const module = await Test.createTestingModule({
      controllers: [ArchivosController],
      providers: [{ provide: ArchivosService, useValue: service }],
    }).compile();
    const app = module.createNestApplication<NestExpressApplication>();
    app.set('json replacer', httpJsonValue);
    await app.init();
    try {
      for (const route of ['/archivos/17', '/archivos/sentencia/4']) {
        const response = await request(app.getHttpServer())
          .get(route)
          .expect(200);
        expect(response.text).toContain('Fallo de ensayo.pdf');
        expect(response.text).not.toMatch(
          /rutaArchivo|legacyPath|synthetic-location|synthetic-old-location/u,
        );
      }
      expect((await service.findOne(17)).data.rutaArchivo).toBe(
        'synthetic-location',
      );
    } finally {
      await app.close();
    }
  });
});
