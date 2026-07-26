import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CircuitBreaker } from '../../src/common/resilience/circuit-breaker';
import { FreezeStore } from '../../src/charts/freeze-store.service';

async function openRedisCircuit(): Promise<CircuitBreaker> {
  const breaker = new CircuitBreaker({
    name: 'redis',
    failureThreshold: 1,
    openMs: 30_000,
    now: () => 0,
  });
  await expect(breaker.exec(() => Promise.reject(new Error('trip')))).rejects.toThrow(
    'trip',
  );
  return breaker;
}

const redisSet = vi.fn();
const redisGet = vi.fn();
const redisQuit = vi.fn();

vi.mock('ioredis', () => ({
  default: vi.fn().mockImplementation(() => ({
    set: redisSet,
    get: redisGet,
    quit: redisQuit,
  })),
}));

describe('FreezeStore', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.REDIS_URL;
    delete process.env.REQUIRE_REDIS;
    redisQuit.mockResolvedValue('OK');
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('falls back to local memory when Redis fails and REQUIRE_REDIS is unset', async () => {
    const config = {
      get: (key: string) => (key === 'REDIS_URL' ? 'redis://localhost:6379' : undefined),
    } as ConfigService;
    redisSet.mockRejectedValue(new Error('ECONNREFUSED'));
    redisGet.mockRejectedValue(new Error('ECONNREFUSED'));

    const store = new FreezeStore(config);
    await expect(store.freeze('chart-a')).resolves.toBeUndefined();
    await expect(store.isFrozen('chart-a')).resolves.toBe(true);
  });

  it('returns 503 when circuit is open and REQUIRE_REDIS=true without calling Redis', async () => {
    const config = {
      get: (key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'REQUIRE_REDIS') return 'true';
        return undefined;
      },
    } as ConfigService;
    const breaker = await openRedisCircuit();

    const store = new FreezeStore(config, breaker);
    await expect(store.freeze('chart-circuit')).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Freeze store unavailable',
    });
    await expect(store.isFrozen('chart-circuit')).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Freeze store unavailable',
    });
    expect(redisSet).not.toHaveBeenCalled();
    expect(redisGet).not.toHaveBeenCalled();
  });

  it('falls back to local memory when circuit is open and REQUIRE_REDIS is unset', async () => {
    const config = {
      get: (key: string) => (key === 'REDIS_URL' ? 'redis://localhost:6379' : undefined),
    } as ConfigService;
    const breaker = await openRedisCircuit();

    const store = new FreezeStore(config, breaker);
    await expect(store.freeze('chart-circuit-local')).resolves.toBeUndefined();
    await expect(store.isFrozen('chart-circuit-local')).resolves.toBe(true);
    expect(redisSet).not.toHaveBeenCalled();
    expect(redisGet).not.toHaveBeenCalled();
  });

  it('returns 503 when Redis fails and REQUIRE_REDIS=true', async () => {
    const config = {
      get: (key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'REQUIRE_REDIS') return 'true';
        return undefined;
      },
    } as ConfigService;
    redisSet.mockRejectedValue(new Error('ECONNREFUSED'));
    redisGet.mockRejectedValue(new Error('ECONNREFUSED'));

    const store = new FreezeStore(config);
    await expect(store.freeze('chart-b')).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Freeze store unavailable',
    });
    await expect(store.isFrozen('chart-b')).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Freeze store unavailable',
    });
  });
});
