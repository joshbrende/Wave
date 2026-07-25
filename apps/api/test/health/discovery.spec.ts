import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { HealthController } from '../../src/health/health.controller';
import { HealthService } from '../../src/health/health.service';

describe('GET /v1/discovery', () => {
  let app: INestApplication | undefined;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.DATABASE_URL;
    delete process.env.REDIS_URL;
    delete process.env.API_PUBLIC_URL;
    delete process.env.MEDIA_CDN_BASE_URL;
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    process.env = { ...originalEnv };
  });

  async function boot(checkReady: HealthService['checkReady']) {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: { checkReady },
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
    return app;
  }

  it('returns 200 with dependency summary when checks pass', async () => {
    process.env.DATABASE_URL = 'postgresql://user:secret@host/db';
    process.env.REDIS_URL = 'redis://localhost:6380';
    process.env.API_PUBLIC_URL = 'http://localhost:3000';
    process.env.MEDIA_CDN_BASE_URL = 'https://cdn.example.com';

    await boot(async () => ({
      ready: true,
      checks: { postgres: 'ok', redis: 'ok' },
    }));

    await request(app!.getHttpServer())
      .get('/v1/discovery')
      .expect(200)
      .expect({
        service: 'wavelength-api',
        dependencies: {
          postgres: { configured: true, status: 'ok' },
          redis: { configured: true, status: 'ok' },
          publicApi: { configured: true },
          mediaCdn: { configured: true },
        },
      });
  });

  it('returns 200 even when dependency checks fail', async () => {
    await boot(async () => ({
      ready: false,
      checks: { postgres: 'fail', redis: 'fail' },
    }));

    await request(app!.getHttpServer())
      .get('/v1/discovery')
      .expect(200)
      .expect({
        service: 'wavelength-api',
        dependencies: {
          postgres: { configured: false, status: 'fail' },
          redis: { configured: false, status: 'fail' },
          publicApi: { configured: false },
          mediaCdn: { configured: false },
        },
      });
  });

  it('never leaks connection strings or credentials in JSON', async () => {
    process.env.DATABASE_URL = 'postgresql://user:s3cret@host/db';
    process.env.REDIS_URL = 'redis://:password@localhost:6379';

    await boot(async () => ({
      ready: true,
      checks: { postgres: 'ok', redis: 'ok' },
    }));

    const res = await request(app!.getHttpServer()).get('/v1/discovery').expect(200);
    const body = JSON.stringify(res.body);

    expect(body).not.toContain('s3cret');
    expect(body).not.toContain('postgresql://');
    expect(body).not.toContain('password');
  });
});
