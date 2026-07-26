import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { CircuitBreaker } from '../../src/common/resilience/circuit-breaker';
import { RATE_LIMIT, RateLimitGuard } from '../../src/trust/rate-limit.guard';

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

const redisIncr = vi.fn();
const redisExpire = vi.fn();
const redisQuit = vi.fn();

vi.mock('ioredis', () => ({
  default: vi.fn().mockImplementation(() => ({
    incr: redisIncr,
    expire: redisExpire,
    quit: redisQuit,
  })),
}));

function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => httpContext,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function reflectorFor(metadata: {
  limit: number;
  windowSec: number;
  keyPrefix: string;
}): Reflector {
  return {
    getAllAndOverride: (key: string) =>
      key === RATE_LIMIT ? metadata : undefined,
  } as Reflector;
}

describe('RateLimitGuard', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.REDIS_URL;
    delete process.env.REQUIRE_REDIS;
    redisExpire.mockResolvedValue(1);
    redisQuit.mockResolvedValue('OK');
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('limits requests by metadata key prefix and authenticated user id', async () => {
    const guard = new RateLimitGuard(
      reflectorFor({ limit: 2, windowSec: 60, keyPrefix: 'playback:events' }),
    );
    const context = httpContext({
      user: { id: 'user-1' },
      ip: '203.0.113.10',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
  });

  it('uses partner id when a partner-authenticated request is present', async () => {
    const guard = new RateLimitGuard(
      reflectorFor({ limit: 1, windowSec: 60, keyPrefix: 'partner:ingest' }),
    );
    const context = httpContext({
      partner: { id: 'partner-1' },
      ip: '203.0.113.10',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
  });

  it('falls back to local counters when Redis fails and REQUIRE_REDIS is unset', async () => {
    const config = {
      get: (key: string) => (key === 'REDIS_URL' ? 'redis://localhost:6379' : undefined),
    } as ConfigService;
    redisIncr.mockRejectedValue(new Error('ECONNREFUSED'));

    const guard = new RateLimitGuard(
      reflectorFor({ limit: 1, windowSec: 60, keyPrefix: 'fallback:local' }),
      config,
    );
    const context = httpContext({ user: { id: 'user-fallback' } });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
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

    const guard = new RateLimitGuard(
      reflectorFor({ limit: 10, windowSec: 60, keyPrefix: 'failclosed:circuit' }),
      config,
      breaker,
    );
    const context = httpContext({ user: { id: 'user-circuit' } });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Rate limit store unavailable',
    });
    expect(redisIncr).not.toHaveBeenCalled();
  });

  it('falls back to local counters when circuit is open and REQUIRE_REDIS is unset', async () => {
    const config = {
      get: (key: string) => (key === 'REDIS_URL' ? 'redis://localhost:6379' : undefined),
    } as ConfigService;
    const breaker = await openRedisCircuit();

    const guard = new RateLimitGuard(
      reflectorFor({ limit: 1, windowSec: 60, keyPrefix: 'fallback:circuit' }),
      config,
      breaker,
    );
    const context = httpContext({ user: { id: 'user-circuit-fallback' } });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
    expect(redisIncr).not.toHaveBeenCalled();
  });

  it('returns 503 when Redis fails and REQUIRE_REDIS=true', async () => {
    const config = {
      get: (key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'REQUIRE_REDIS') return 'true';
        return undefined;
      },
    } as ConfigService;
    redisIncr.mockRejectedValue(new Error('ECONNREFUSED'));

    const guard = new RateLimitGuard(
      reflectorFor({ limit: 10, windowSec: 60, keyPrefix: 'failclosed:redis' }),
      config,
    );
    const context = httpContext({ user: { id: 'user-fail' } });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: 'Rate limit store unavailable',
    } satisfies Partial<HttpException>);
  });
});
