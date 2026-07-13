import { describe, expect, it, vi } from 'vitest';
import { PartnersService } from '../../src/partners/partners.service';

describe('PartnersService.listPartnersSummary', () => {
  it('returns partner rows with ingest job counts', async () => {
    const prisma = {
      partner: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'partner-1',
            name: 'Demo Partner',
            slug: 'demo-partner',
            _count: { ingestJobs: 7 },
          },
        ]),
      },
    };
    const service = new PartnersService(prisma as never);

    await expect(service.listPartnersSummary()).resolves.toEqual([
      {
        id: 'partner-1',
        name: 'Demo Partner',
        slug: 'demo-partner',
        ingestJobCount: 7,
      },
    ]);
  });
});
