import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { CircuitBreaker } from '../../src/common/resilience/circuit-breaker';
import { REDIS_CIRCUIT_BREAKER } from '../../src/common/resilience/redis-circuit-breaker';
import { HealthController } from '../../src/health/health.controller';
import { HealthService } from '../../src/health/health.service';

describe('health smoke test', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  async function bootApp() {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: {
            checkReady: async () => ({
              ready: true,
              checks: { postgres: 'ok', redis: 'skipped' },
            }),
          },
        },
        {
          provide: REDIS_CIRCUIT_BREAKER,
          useValue: new CircuitBreaker({ name: 'redis' }),
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();
  }

  it('serves GET /v1/health', async () => {
    await bootApp();

    await request(app!.getHttpServer())
      .get('/v1/health')
      .expect(200)
      .expect({
        ok: true,
        service: 'wavelength-api',
      });
  });

  it('serves GET /v1/ready', async () => {
    await bootApp();

    await request(app!.getHttpServer())
      .get('/v1/ready')
      .expect(200)
      .expect({
        ready: true,
        checks: { postgres: 'ok', redis: 'skipped' },
      });
  });
});
