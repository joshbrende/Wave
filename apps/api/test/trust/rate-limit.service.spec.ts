import { describe, expect, it, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { RateLimitService } from '../../src/trust/rate-limit.service';

function mockRes() {
  const headers: Record<string, string> = {};
  return {
    headers,
    setHeader(k: string, v: string | number) {
      headers[k] = String(v);
    },
  };
}

describe('RateLimitService', () => {
  let svc: RateLimitService;

  beforeEach(() => {
    const config = { get: () => undefined } as ConfigService;
    svc = new RateLimitService(config);
    svc.resetLocalCounters();
  });

  it('RATE_LIMIT_DISABLED skips enforcement', async () => {
    const config = {
      get: (k: string) => (k === 'RATE_LIMIT_DISABLED' ? 'true' : undefined),
    } as ConfigService;
    const disabled = new RateLimitService(config);
    disabled.resetLocalCounters();
    const res = mockRes();
    for (let i = 0; i < 50; i++) {
      await disabled.enforce(
        { user: { id: 'u' }, ip: '1.1.1.1' } as never,
        res as never,
        { limit: 1, windowSec: 60, keyPrefix: 't' },
        false,
      );
    }
  });

  it('applies multiplier to limit', async () => {
    const config = {
      get: (k: string) => (k === 'RATE_LIMIT_MULTIPLIER' ? '3' : undefined),
    } as ConfigService;
    const scaled = new RateLimitService(config);
    scaled.resetLocalCounters();
    const res = mockRes();
    const meta = { limit: 1, windowSec: 60, keyPrefix: 'mult-test' };
    await scaled.enforce(
      { user: { id: 'u2' }, ip: '1.1.1.2' } as never,
      res as never,
      meta,
      false,
    );
    await scaled.enforce(
      { user: { id: 'u2' }, ip: '1.1.1.2' } as never,
      res as never,
      meta,
      false,
    );
    await scaled.enforce(
      { user: { id: 'u2' }, ip: '1.1.1.2' } as never,
      res as never,
      meta,
      false,
    );
    await expect(
      scaled.enforce(
        { user: { id: 'u2' }, ip: '1.1.1.2' } as never,
        res as never,
        meta,
        false,
      ),
    ).rejects.toThrow('Rate limit exceeded');
  });

  it('sets Retry-After on 429', async () => {
    const res = mockRes();
    const meta = { limit: 1, windowSec: 60, keyPrefix: 'hdr-test' };
    await svc.enforce(
      { user: { id: 'u3' }, ip: '1.1.1.3' } as never,
      res as never,
      meta,
      false,
    );
    await expect(
      svc.enforce(
        { user: { id: 'u3' }, ip: '1.1.1.3' } as never,
        res as never,
        meta,
        false,
      ),
    ).rejects.toThrow('Rate limit exceeded');
    expect(Number(res.headers['Retry-After'])).toBeGreaterThan(0);
    expect(res.headers['X-RateLimit-Limit']).toBeDefined();
    expect(res.headers['X-RateLimit-Remaining']).toBeDefined();
    expect(res.headers['X-RateLimit-Reset']).toBeDefined();
  });

  it('enforces dual user+IP keys when includeUserAndIp', async () => {
    const res = mockRes();
    const meta = {
      limit: 1,
      windowSec: 60,
      keyPrefix: 'dual-test',
      includeUserAndIp: true,
    };
    const reqUserA = { user: { id: 'dual-u' }, ip: '203.0.113.1' };
    await svc.enforce(reqUserA as never, res as never, meta, false);
    await expect(
      svc.enforce(reqUserA as never, res as never, meta, false),
    ).rejects.toThrow('Rate limit exceeded');

    svc.resetLocalCounters();
    await svc.enforce(reqUserA as never, res as never, meta, false);
    // Same user, different IP — user key still trips after second hit... first hit ok
    // Different user, same IP — IP key should trip after one prior hit on that IP
    await expect(
      svc.enforce(
        { user: { id: 'dual-u-other' }, ip: '203.0.113.1' } as never,
        res as never,
        meta,
        false,
      ),
    ).rejects.toThrow('Rate limit exceeded');
  });

  it('uses admin identity when identityMode is admin', async () => {
    const res = mockRes();
    const meta = {
      limit: 1,
      windowSec: 60,
      keyPrefix: 'admin-id-test',
      identityMode: 'admin' as const,
    };
    await svc.enforce(
      { user: { id: 'admin-1' }, ip: '9.9.9.9' } as never,
      res as never,
      meta,
      false,
    );
    await expect(
      svc.enforce(
        { user: { id: 'admin-1' }, ip: '9.9.9.9' } as never,
        res as never,
        meta,
        false,
      ),
    ).rejects.toThrow('Rate limit exceeded');
  });

  it('skipped flag bypasses enforcement', async () => {
    const res = mockRes();
    const meta = { limit: 1, windowSec: 60, keyPrefix: 'skip-test' };
    for (let i = 0; i < 5; i++) {
      await svc.enforce(
        { user: { id: 'skip-u' }, ip: '2.2.2.2' } as never,
        res as never,
        meta,
        true,
      );
    }
  });

  it('exempt routeMeta skips enforcement', async () => {
    const res = mockRes();
    for (let i = 0; i < 5; i++) {
      await svc.enforce(
        { user: { id: 'ex-u' }, ip: '3.3.3.3' } as never,
        res as never,
        'exempt',
        false,
      );
    }
  });
});
