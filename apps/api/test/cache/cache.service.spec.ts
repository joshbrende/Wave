import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CacheService } from '../../src/cache/cache.service';

describe('CacheService', () => {
  let cache: CacheService;

  beforeEach(() => {
    delete process.env.REDIS_URL;
    delete process.env.CACHE_DISABLED;
    delete process.env.CACHE_TTL_MULTIPLIER;
    cache = new CacheService();
    cache.resetLocalForTests();
  });

  afterEach(() => {
    cache.resetLocalForTests();
    delete process.env.CACHE_DISABLED;
    delete process.env.CACHE_TTL_MULTIPLIER;
    delete process.env.REDIS_URL;
  });

  it('sets and gets a value via local fallback', async () => {
    const key = 'cache:http:GET:/v1/catalog/tracks?limit=1';
    await cache.set(key, { items: [1] }, 30, ['catalog', 'catalog:list']);

    await expect(cache.get<{ items: number[] }>(key)).resolves.toEqual({
      items: [1],
    });
  });

  it('invalidateTags removes tagged keys', async () => {
    const key = 'cache:http:GET:/v1/catalog/tracks/:id';
    await cache.set(key, { id: 't1' }, 30, ['catalog', 'catalog:track:t1']);

    await cache.invalidateTags(['catalog:track:t1']);

    await expect(cache.get(key)).resolves.toBeUndefined();
  });

  it('local write then invalidateTags clears local Maps (no Redis)', async () => {
    delete process.env.REDIS_URL;
    const localOnly = new CacheService();
    localOnly.resetLocalForTests();

    const keyA = 'cache:http:GET:/v1/catalog/tracks?limit=2';
    const keyB = 'cache:http:GET:/v1/catalog/categories';
    await localOnly.set(keyA, { items: [1, 2] }, 30, ['catalog', 'catalog:list']);
    await localOnly.set(keyB, { categories: [] }, 60, [
      'catalog',
      'catalog:categories',
    ]);

    await localOnly.invalidateTags(['catalog']);

    await expect(localOnly.get(keyA)).resolves.toBeUndefined();
    await expect(localOnly.get(keyB)).resolves.toBeUndefined();
  });

  it('isDisabled when CACHE_DISABLED=true', () => {
    process.env.CACHE_DISABLED = 'true';
    const disabled = new CacheService();
    expect(disabled.isDisabled()).toBe(true);
  });

  it('skips set when disabled', async () => {
    process.env.CACHE_DISABLED = 'true';
    const disabled = new CacheService();
    disabled.resetLocalForTests();
    await disabled.set('cache:http:GET:/v1/catalog/categories', { ok: true }, 60, [
      'catalog',
    ]);

    delete process.env.CACHE_DISABLED;
    const reader = new CacheService();
    await expect(
      reader.get('cache:http:GET:/v1/catalog/categories'),
    ).resolves.toBeUndefined();
  });

  it('skips invalidate when disabled', async () => {
    const key = 'cache:http:GET:/v1/catalog/platforms';
    await cache.set(key, { platforms: [] }, 60, ['catalog:platforms']);

    process.env.CACHE_DISABLED = 'true';
    const disabled = new CacheService();
    await disabled.invalidateTags(['catalog:platforms']);

    delete process.env.CACHE_DISABLED;
    const reader = new CacheService();
    await expect(reader.get(key)).resolves.toEqual({ platforms: [] });
  });

  it('scaleTtl applies multiplier with floor >= 1', () => {
    process.env.CACHE_TTL_MULTIPLIER = '2.5';
    const scaled = new CacheService();
    expect(scaled.scaleTtl(30)).toBe(75);

    process.env.CACHE_TTL_MULTIPLIER = '0.01';
    const tiny = new CacheService();
    expect(tiny.scaleTtl(30)).toBe(1);
  });
});
