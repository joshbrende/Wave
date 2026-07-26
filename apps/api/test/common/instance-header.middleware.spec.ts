import 'reflect-metadata';
import { INestApplication, MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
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

const { hostname } = vi.hoisted(() => ({
  hostname: vi.fn(() => 'wave-test-host'),
}));

vi.mock('os', () => ({
  hostname,
}));
import { CircuitBreaker } from '../../src/common/resilience/circuit-breaker';
import { REDIS_CIRCUIT_BREAKER } from '../../src/common/resilience/redis-circuit-breaker';
import { HealthController } from '../../src/health/health.controller';
import { HealthService } from '../../src/health/health.service';
import { InstanceHeaderMiddleware } from '../../src/common/middleware/instance-header.middleware';

describe('InstanceHeaderMiddleware', () => {
  const originalEnv = { ...process.env };
  let next: ReturnType<typeof vi.fn>;
  let res: { setHeader: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.WAVE_INSTANCE_HEADER;
    delete process.env.NODE_ENV;
    next = vi.fn();
    res = { setHeader: vi.fn() };
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  function runMiddleware() {
    new InstanceHeaderMiddleware().use({} as never, res as never, next);
  }

  it('sets X-Wave-Instance when NODE_ENV is not production', () => {
    process.env.NODE_ENV = 'development';

    runMiddleware();

    expect(res.setHeader).toHaveBeenCalledWith(
      'X-Wave-Instance',
      'wave-test-host',
    );
    expect(next).toHaveBeenCalled();
  });

  it('sets X-Wave-Instance when WAVE_INSTANCE_HEADER=true in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.WAVE_INSTANCE_HEADER = 'true';

    runMiddleware();

    expect(res.setHeader).toHaveBeenCalledWith(
      'X-Wave-Instance',
      'wave-test-host',
    );
  });

  it('does not set header in production without WAVE_INSTANCE_HEADER', () => {
    process.env.NODE_ENV = 'production';

    runMiddleware();

    expect(res.setHeader).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalled();
  });
});

@Module({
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
})
class TestAppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(InstanceHeaderMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}

describe('InstanceHeaderMiddleware via AppModule', () => {
  const originalEnv = { ...process.env };
  let app: INestApplication | undefined;

  beforeEach(() => {
    delete process.env.WAVE_INSTANCE_HEADER;
    process.env.NODE_ENV = 'development';
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    process.env = { ...originalEnv };
  });

  it('adds X-Wave-Instance on HTTP responses when enabled', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestAppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('v1');
    await app.init();

    const response = await request(app.getHttpServer()).get('/v1/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-wave-instance']).toBe('wave-test-host');
  });
});
