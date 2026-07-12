import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { RATE_LIMIT, RateLimitGuard } from '../../src/trust/rate-limit.guard';

function httpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => httpContext,
    getClass: () => class TestController {},
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

describe('RateLimitGuard', () => {
  it('limits requests by metadata key prefix and authenticated user id', async () => {
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === RATE_LIMIT
          ? { limit: 2, windowSec: 60, keyPrefix: 'playback:events' }
          : undefined,
    } as Reflector;
    const guard = new RateLimitGuard(reflector);
    const context = httpContext({
      user: { id: 'user-1' },
      ip: '203.0.113.10',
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
    const guard = new RateLimitGuard(reflector);
    const context = httpContext({
      partner: { id: 'partner-1' },
      ip: '203.0.113.10',
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).rejects.toThrow('Rate limit exceeded');
  });
});
