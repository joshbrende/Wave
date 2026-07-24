import { describe, expect, it } from 'vitest';
import { resolveRateLimitPolicy } from '../../src/trust/rate-limit.policy';

describe('resolveRateLimitPolicy', () => {
  it('exempts health and media object GET', () => {
    expect(resolveRateLimitPolicy('GET', '/v1/health')).toBe('exempt');
    expect(resolveRateLimitPolicy('GET', 'media/object')).toBe('exempt');
  });

  it('classifies catalog GET as read', () => {
    const meta = resolveRateLimitPolicy('GET', 'catalog/tracks');
    expect(meta).not.toBe('exempt');
    if (meta === 'exempt') throw new Error('unreachable');
    expect(meta.keyPrefix).toBe('tier:read');
    expect(meta.limit).toBe(300);
    expect(meta.windowSec).toBe(60);
  });

  it('classifies admin GET as adminRead and POST as adminMut', () => {
    const read = resolveRateLimitPolicy('GET', 'admin/creators');
    const mut = resolveRateLimitPolicy('POST', 'admin/charts/global/recompute');
    expect(read).toMatchObject({
      keyPrefix: 'tier:adminRead',
      limit: 120,
      identityMode: 'admin',
    });
    expect(mut).toMatchObject({
      keyPrefix: 'tier:adminMut',
      limit: 30,
      identityMode: 'admin',
    });
  });

  it('classifies default POST as write', () => {
    expect(resolveRateLimitPolicy('POST', 'me/creator-profile')).toMatchObject({
      keyPrefix: 'tier:write',
      limit: 60,
    });
  });
});
