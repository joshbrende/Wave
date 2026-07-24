import { describe, expect, it } from 'vitest';
import { buildCacheKey, expandTags } from '../../src/cache/cache.keys';

describe('cache.keys', () => {
  it('builds stable keys with sorted query', () => {
    expect(buildCacheKey('GET', '/v1/catalog/tracks', { limit: '24', q: 'a' })).toBe(
      buildCacheKey('GET', '/v1/catalog/tracks', { q: 'a', limit: '24' }),
    );
  });

  it('formats method, normalized path, and sorted query', () => {
    expect(buildCacheKey('GET', '/v1/catalog/tracks/', { b: '2', a: '1' })).toBe(
      'cache:http:GET:/v1/catalog/tracks?a=1&b=2',
    );
  });

  it('strips query string from path arg', () => {
    expect(buildCacheKey('GET', '/v1/catalog/tracks?limit=24', { q: 'a' })).toBe(
      'cache:http:GET:/v1/catalog/tracks?q=a',
    );
  });

  it('omits query suffix when query empty', () => {
    expect(buildCacheKey('GET', '/v1/charts/global')).toBe(
      'cache:http:GET:/v1/charts/global',
    );
  });

  it('expands {param} tags', () => {
    expect(expandTags(['catalog', 'catalog:track:{id}'], { id: 't1' })).toEqual([
      'catalog',
      'catalog:track:t1',
    ]);
  });

  it('leaves unresolved placeholders when param missing', () => {
    expect(expandTags(['catalog:track:{id}'], {})).toEqual(['catalog:track:{id}']);
  });
});
