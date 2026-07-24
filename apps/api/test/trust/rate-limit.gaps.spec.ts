import { describe, expect, it } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { RateLimitService } from '../../src/trust/rate-limit.service';

describe('abuse gap caps', () => {
  it('listener votes cap at 20/min', async () => {
    const svc = new RateLimitService({ get: () => undefined } as ConfigService);
    svc.resetLocalCounters();
    const res = { setHeader() {} };
    const req = { user: { id: 'voter' }, ip: '203.0.113.9' };
    const meta = { limit: 20, windowSec: 60, keyPrefix: 'listener:votes' };
    for (let i = 0; i < 20; i++) {
      await svc.enforce(req as never, res as never, meta, false);
    }
    await expect(svc.enforce(req as never, res as never, meta, false)).rejects.toThrow(
      'Rate limit exceeded',
    );
  });

  it('claims submit cap at 10/min', async () => {
    const svc = new RateLimitService({ get: () => undefined } as ConfigService);
    svc.resetLocalCounters();
    const res = { setHeader() {} };
    const req = { user: { id: 'claimer' }, ip: '203.0.113.8' };
    const meta = { limit: 10, windowSec: 60, keyPrefix: 'claims:submit' };
    for (let i = 0; i < 10; i++) {
      await svc.enforce(req as never, res as never, meta, false);
    }
    await expect(svc.enforce(req as never, res as never, meta, false)).rejects.toThrow(
      'Rate limit exceeded',
    );
  });
});
