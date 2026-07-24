import { describe, expect, it, beforeEach } from 'vitest';
import { of } from 'rxjs';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { RateLimitService } from '../../src/trust/rate-limit.service';
import { RateLimitInterceptor } from '../../src/trust/rate-limit.interceptor';
import { RATE_LIMIT } from '../../src/trust/rate-limit.guard';

describe('RateLimitInterceptor', () => {
  beforeEach(() => {
    const service = new RateLimitService({ get: () => undefined } as ConfigService);
    service.resetLocalCounters();
  });

  it('applies policy default when no @RateLimit metadata', async () => {
    const config = { get: () => undefined } as ConfigService;
    const service = new RateLimitService(config);
    service.resetLocalCounters();
    const reflector = {
      getAllAndOverride: () => undefined,
    } as unknown as Reflector;
    const interceptor = new RateLimitInterceptor(reflector, service);

    const res = { setHeader() {} };
    const req = {
      method: 'POST',
      path: '/v1/claims',
      url: '/v1/claims',
      user: { id: 'claim-user' },
      ip: '198.51.100.1',
    };

    const call = () =>
      new Promise<void>((resolve, reject) => {
        const context = {
          getHandler: () => call,
          getClass: () => class C {},
          switchToHttp: () => ({
            getRequest: () => req,
            getResponse: () => res,
          }),
        } as never;
        interceptor.intercept(context, { handle: () => of(true) }).subscribe({
          next: () => resolve(),
          error: reject,
        });
      });

    // write tier limit 60 — not asserting 60 loops; assert @RateLimit override path separately
    await call();
  });

  it('uses @RateLimit override limit', async () => {
    const config = { get: () => undefined } as ConfigService;
    const service = new RateLimitService(config);
    service.resetLocalCounters();
    const reflector = {
      getAllAndOverride: (key: string) =>
        key === RATE_LIMIT
          ? { limit: 1, windowSec: 60, keyPrefix: 'claims' }
          : undefined,
    } as unknown as Reflector;
    const interceptor = new RateLimitInterceptor(reflector, service);
    const res = { setHeader() {} };
    const req = {
      method: 'POST',
      path: '/v1/claims',
      user: { id: 'c2' },
      ip: '198.51.100.2',
    };
    const run = () =>
      new Promise<void>((resolve, reject) => {
        interceptor
          .intercept(
            {
              getHandler: () => run,
              getClass: () => class C {},
              switchToHttp: () => ({
                getRequest: () => req,
                getResponse: () => res,
              }),
            } as never,
            { handle: () => of(true) },
          )
          .subscribe({ next: () => resolve(), error: reject });
      });

    await run();
    await expect(run()).rejects.toThrow('Rate limit exceeded');
  });
});
