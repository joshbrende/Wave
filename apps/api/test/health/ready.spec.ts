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
import { CircuitBreaker } from '../../src/common/resilience/circuit-breaker';
import { REDIS_CIRCUIT_BREAKER } from '../../src/common/resilience/redis-circuit-breaker';
import { HealthController } from '../../src/health/health.controller';
import { HealthService } from '../../src/health/health.service';
import { PrismaService } from '../../src/prisma/prisma.service';

const redisPing = vi.fn();
const redisQuit = vi.fn();
const redisDisconnect = vi.fn();
const redisConnect = vi.fn();

vi.mock('ioredis', () => ({
  default: vi.fn().mockImplementation(() => ({
    connect: redisConnect,
    ping: redisPing,
    quit: redisQuit,
    disconnect: redisDisconnect,
  })),
}));

describe('HealthService.checkReady', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.REDIS_URL;
    delete process.env.REQUIRE_REDIS;
    redisConnect.mockResolvedValue(undefined);
    redisQuit.mockResolvedValue(undefined);
    redisDisconnect.mockReturnValue(undefined);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  function service(prisma: { $queryRaw: ReturnType<typeof vi.fn> }) {
    return new HealthService(prisma as unknown as PrismaService);
  }

  it('is ready when postgres is ok and redis is skipped', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    await expect(service(prisma).checkReady()).resolves.toEqual({
      ready: true,
      checks: { postgres: 'ok', redis: 'skipped' },
    });
  });

  it('is not ready when postgres fails', async () => {
    const prisma = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('db down')),
    };

    await expect(service(prisma).checkReady()).resolves.toEqual({
      ready: false,
      checks: { postgres: 'fail', redis: 'skipped' },
    });
  });

  it('reports missing_url when REQUIRE_REDIS=true and REDIS_URL is unset', async () => {
    process.env.REQUIRE_REDIS = 'true';
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    await expect(service(prisma).checkReady()).resolves.toEqual({
      ready: false,
      checks: { postgres: 'ok', redis: 'missing_url' },
    });
  });

  it('pings redis when REDIS_URL is set and marks ok', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    redisPing.mockResolvedValue('PONG');
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    await expect(service(prisma).checkReady()).resolves.toEqual({
      ready: true,
      checks: { postgres: 'ok', redis: 'ok' },
    });
    expect(redisPing).toHaveBeenCalled();
  });

  it('is not ready when REDIS_URL is set and ping fails', async () => {
    process.env.REDIS_URL = 'redis://localhost:6379';
    redisPing.mockRejectedValue(new Error('ECONNREFUSED'));
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    await expect(service(prisma).checkReady()).resolves.toEqual({
      ready: false,
      checks: { postgres: 'ok', redis: 'fail' },
    });
  });
});

describe('GET /v1/ready', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  async function boot(checkReady: HealthService['checkReady']) {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: { checkReady },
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
    return app;
  }

  it('returns 200 when ready', async () => {
    await boot(async () => ({
      ready: true,
      checks: { postgres: 'ok', redis: 'skipped' },
    }));

    await request(app!.getHttpServer())
      .get('/v1/ready')
      .expect(200)
      .expect({
        ready: true,
        checks: { postgres: 'ok', redis: 'skipped' },
      });
  });

  it('returns 503 when not ready', async () => {
    await boot(async () => ({
      ready: false,
      checks: { postgres: 'fail', redis: 'skipped' },
    }));

    await request(app!.getHttpServer())
      .get('/v1/ready')
      .expect(503)
      .expect({
        ready: false,
        checks: { postgres: 'fail', redis: 'skipped' },
      });
  });
});
