import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { RATE_LIMIT, RateLimitGuard, SKIP_RATE_LIMIT } from '../../src/trust/rate-limit.guard';
import { RateLimitService } from '../../src/trust/rate-limit.service';

function httpContext(request: Record<string, unknown>): ExecutionContext {
  const headers: Record<string, string> = {};
  return {
    getHandler: () => httpContext,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({
        headers,
        setHeader(k: string, v: string | number) {
          headers[k] = String(v);
        },
      }),
    }),
  } as unknown as ExecutionContext;
}

function buildGuard(
  reflector: Reflector,
  config: ConfigService = { get: () => undefined } as ConfigService,
): { guard: RateLimitGuard; service: RateLimitService } {
  const service = new RateLimitService(config);
  service.resetLocalCounters();
  return { guard: new RateLimitGuard(reflector, service), service };
}

describe('RateLimitGuard', () => {
  beforeEach(() => {
    const service = new RateLimitService({ get: () => undefined } as ConfigService);
    service.resetLocalCounters();
  });

  it('limits requests by metadata key prefix and authenticated user id', async () => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === RATE_LIMIT
          ? { limit: 2, windowSec: 60, keyPrefix: 'playback:events' }
          : undefined,
    } as Reflector;
    const { guard } = buildGuard(reflector);
    const context = httpContext({
      user: { id: 'user-1' },
      ip: '203.0.113.10',
      method: 'POST',
      path: '/playback/events',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
  });

  it('uses partner id when a partner-authenticated request is present', async () => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === RATE_LIMIT
          ? { limit: 1, windowSec: 60, keyPrefix: 'partner:ingest' }
          : undefined,
    } as Reflector;
    const { guard } = buildGuard(reflector);
    const context = httpContext({
      partner: { id: 'partner-1' },
      ip: '203.0.113.10',
      method: 'POST',
      path: '/partner/ingest',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
  });

  it('honors SkipRateLimit metadata', async () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === SKIP_RATE_LIMIT) return true;
        if (key === RATE_LIMIT) {
          return { limit: 1, windowSec: 60, keyPrefix: 'guard-skip' };
        }
        return undefined;
      },
    } as Reflector;
    const { guard } = buildGuard(reflector);
    const context = httpContext({
      user: { id: 'skip-guard-u' },
      ip: '203.0.113.11',
      method: 'POST',
      path: '/anything',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
