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
import { FreezeStore } from '../../src/charts/freeze-store.service';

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
