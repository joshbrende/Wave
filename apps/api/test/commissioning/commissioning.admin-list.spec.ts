import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommissioningService } from '../../src/commissioning/commissioning.service';
import { buildCampaign } from './commissioning.fixtures';

describe('CommissioningService admin list endpoints', () => {
  const prisma = {
    commissionCampaign: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  };
  const notifications = { publish: vi.fn() };
  const ledger = { recordAllocation: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists all campaigns without winner fields on list responses', async () => {
    prisma.commissionCampaign.findMany.mockResolvedValue([
      buildCampaign(),
      buildCampaign({
        id: 'campaign-2',
        status: 'artist_confirmed',
        winnerShortlistId: 'entry-b',
        winnerShortlist: {
          id: 'entry-b',
          displayName: 'Artist B',
        },
      }),
    ]);

    const service = new CommissioningService(
      prisma as never,
      notifications as never,
      ledger as never,
    );

    const result = await service.listAdminCampaigns();

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: 'campaign-1',
    });
    expect(result[0]).not.toHaveProperty('winnerShortlistId');
    expect(result[0].winner).toBeUndefined();
    expect(result[1]).toMatchObject({
      id: 'campaign-2',
      status: 'artist_confirmed',
    });
    expect(result[1]).not.toHaveProperty('winnerShortlistId');
    expect(result[1].winner).toBeUndefined();
  });

  it('returns admin campaign detail with winner metadata', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(
      buildCampaign({
        status: 'artist_confirmed',
        winnerShortlistId: 'entry-b',
        winnerShortlist: {
          id: 'entry-b',
          displayName: 'Artist B',
        },
      }),
    );

    const service = new CommissioningService(
      prisma as never,
      notifications as never,
      ledger as never,
    );

    const result = await service.getAdminCampaign('campaign-1');

    expect(result).toMatchObject({
      id: 'campaign-1',
      winnerShortlistId: 'entry-b',
      winner: {
        id: 'entry-b',
        displayName: 'Artist B',
      },
    });
  });

  it('throws when admin campaign detail is missing', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(null);

    const service = new CommissioningService(
      prisma as never,
      notifications as never,
      ledger as never,
    );

    await expect(service.getAdminCampaign('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
