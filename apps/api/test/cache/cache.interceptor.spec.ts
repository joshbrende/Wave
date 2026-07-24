import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CACHE_RESPONSE } from '../../src/cache/cache.decorator';
import { CacheInterceptor } from '../../src/cache/cache.interceptor';
import { CacheService } from '../../src/cache/cache.service';

describe('CacheInterceptor', () => {
  let cache: CacheService;
  let reflector: Reflector;
  let interceptor: CacheInterceptor;
  let headers: Record<string, string>;

  beforeEach(() => {
    delete process.env.REDIS_URL;
    delete process.env.CACHE_DISABLED;
    delete process.env.CACHE_TTL_MULTIPLIER;
    cache = new CacheService();
    cache.resetLocalForTests();
    reflector = new Reflector();
    interceptor = new CacheInterceptor(cache, reflector);
    headers = {};
  });

  afterEach(() => {
    cache.resetLocalForTests();
    delete process.env.CACHE_DISABLED;
    delete process.env.CACHE_TTL_MULTIPLIER;
    delete process.env.REDIS_URL;
  });

  function mockContext(opts: {
    method?: string;
    path?: string;
    query?: Record<string, unknown>;
    params?: Record<string, string>;
    metadata?: { ttlSec: number; tags: string[] } | undefined;
  }): ExecutionContext {
    const request = {
      method: opts.method ?? 'GET',
      path: opts.path ?? '/v1/catalog/tracks',
      query: opts.query ?? {},
      params: opts.params ?? {},
    };
    const response = {
      setHeader: (key: string, value: string) => {
        headers[key] = value;
      },
    };

    vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === CACHE_RESPONSE) {
        return opts.metadata;
      }
      return undefined;
    });

    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: () => response,
      }),
    } as unknown as ExecutionContext;
  }

  function mockNext(body: unknown): CallHandler {
    return {
      handle: vi.fn(() => of(body)),
    };
  }

  it('MISS then HIT: caches body and short-circuits handler on second request', async () => {
    const metadata = {
      ttlSec: 30,
      tags: ['catalog', 'catalog:track:{id}'],
    };
    const body = { id: 't1', title: 'Song' };
    const ctx = mockContext({
      path: '/v1/catalog/tracks/t1',
      params: { id: 't1' },
      metadata,
    });
    const next = mockNext(body);

    const miss = await firstValueFrom(await interceptor.intercept(ctx, next));
    expect(miss).toEqual(body);
    expect(headers['X-Wave-Cache']).toBe('MISS');
    expect(next.handle).toHaveBeenCalledTimes(1);

    headers = {};
    const next2 = mockNext({ id: 't1', title: 'Should not run' });
    const hit = await firstValueFrom(await interceptor.intercept(ctx, next2));
    expect(hit).toEqual(body);
    expect(headers['X-Wave-Cache']).toBe('HIT');
    expect(next2.handle).not.toHaveBeenCalled();
  });

  it('BYPASS when handler has no @CacheResponse metadata', async () => {
    const body = { ok: true };
    const ctx = mockContext({ metadata: undefined });
    const next = mockNext(body);

    const result = await firstValueFrom(await interceptor.intercept(ctx, next));
    expect(result).toEqual(body);
    expect(headers['X-Wave-Cache']).toBe('BYPASS');
    expect(next.handle).toHaveBeenCalledTimes(1);
  });

  it('BYPASS when cache is disabled', async () => {
    process.env.CACHE_DISABLED = 'true';
    const disabledCache = new CacheService();
    interceptor = new CacheInterceptor(disabledCache, reflector);

    const body = { ok: true };
    const ctx = mockContext({
      metadata: { ttlSec: 30, tags: ['catalog'] },
    });
    const next = mockNext(body);

    const result = await firstValueFrom(await interceptor.intercept(ctx, next));
    expect(result).toEqual(body);
    expect(headers['X-Wave-Cache']).toBe('BYPASS');
    expect(next.handle).toHaveBeenCalledTimes(1);
  });

  it('passes through non-GET without caching', async () => {
    const body = { ok: true };
    const ctx = mockContext({
      method: 'POST',
      metadata: { ttlSec: 30, tags: ['catalog'] },
    });
    const next = mockNext(body);

    const result = await firstValueFrom(await interceptor.intercept(ctx, next));
    expect(result).toEqual(body);
    expect(headers['X-Wave-Cache']).toBeUndefined();
    expect(next.handle).toHaveBeenCalledTimes(1);
  });
});
