import { describe, expect, it, vi } from 'vitest';
import { AdminController } from '../../src/admin/admin.controller';

describe('AdminController admin list endpoints', () => {
  it('returns contested tracks for admin review', async () => {
    const contested = [
      {
        id: 'track-1',
        title: 'Contested Track',
        status: 'CONTESTED',
        updatedAt: new Date('2026-07-13T00:00:00.000Z'),
        claims: [],
      },
    ];
    const controller = new AdminController(
      { freeze: vi.fn() } as never,
      {} as never,
      { auditLog: { create: vi.fn() } } as never,
      { listContestedTracks: vi.fn().mockResolvedValue(contested) } as never,
      { listPartnersSummary: vi.fn() } as never,
    );

    await expect(controller.listContestedClaims()).resolves.toEqual(contested);
  });

  it('returns partner ingest summaries', async () => {
    const partners = [
      {
        id: 'partner-1',
        name: 'Demo Partner',
        slug: 'demo-partner',
        ingestJobCount: 12,
      },
    ];
    const controller = new AdminController(
      { freeze: vi.fn() } as never,
      {} as never,
      { auditLog: { create: vi.fn() } } as never,
      { listContestedTracks: vi.fn() } as never,
      { listPartnersSummary: vi.fn().mockResolvedValue(partners) } as never,
    );

    await expect(controller.listPartners()).resolves.toEqual(partners);
  });
});
