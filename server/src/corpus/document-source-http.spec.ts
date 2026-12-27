import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';
import { DocumentSourceController } from './document-source.controller';
import { DocumentSourceService } from './document-source.service';

describe('document source form validation', () => {
  it('checks name, folder and activation types before calling the scanner or writing', async () => {
    const service = {
      create: jest.fn(),
      update: jest.fn(),
      testAccess: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      controllers: [DocumentSourceController],
      providers: [{ provide: DocumentSourceService, useValue: service }],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    try {
      const http = request(app.getHttpServer() as Server);
      const url = '/workspaces/test/sources';
      await http.post(url).send({ name: 42, path: 'TEST' }).expect(400);
      await http
        .post(url + '/test-access')
        .send({ path: [] })
        .expect(400);
      await http
        .patch(url + '/sample')
        .send({ name: null })
        .expect(400);
      await http
        .patch(url + '/sample')
        .send({ enabled: 'false' })
        .expect(400);
      for (const fn of Object.values(service))
        expect(fn).not.toHaveBeenCalled();
      await http
        .patch(url + '/sample')
        .send({ enabled: false })
        .expect(200);
      expect(service.update).toHaveBeenCalledTimes(1);
    } finally {
      await app.close();
    }
  });
});
