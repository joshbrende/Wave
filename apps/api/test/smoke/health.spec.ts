import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { HealthController } from '../../src/health/health.controller';

describe('health smoke test', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('serves GET /v1/health', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();

    await request(app.getHttpServer())
      .get('/v1/health')
      .expect(200)
      .expect({
        ok: true,
        service: 'wavelength-api',
      });
  });
});
