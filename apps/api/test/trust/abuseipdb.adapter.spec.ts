import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbuseIpDbAdapter } from '../../src/trust/adapters/abuseipdb.adapter';

describe('AbuseIpDbAdapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns false when no AbuseIPDB key is configured', async () => {
    const config = { get: vi.fn() } as unknown as ConfigService;
    const adapter = new AbuseIpDbAdapter(config);

    await expect(adapter.isSuspicious('203.0.113.10')).resolves.toBe(false);
  });

  it('fails open when AbuseIPDB lookup errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network unavailable')),
    );
    const config = {
      get: vi.fn((key: string) =>
        key === 'ABUSEIPDB_API_KEY' ? 'abuse-key' : undefined,
      ),
    } as unknown as ConfigService;
    const adapter = new AbuseIpDbAdapter(config);

    await expect(adapter.isSuspicious('203.0.113.10')).resolves.toBe(false);
  });
});
