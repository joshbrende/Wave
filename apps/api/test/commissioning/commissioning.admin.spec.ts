import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommissioningService } from '../../src/commissioning/commissioning.service';
import { buildCampaign, shortlist } from './commissioning.fixtures';

describe('CommissioningService admin create and close', () => {
  const prisma = {
    track: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    commissionCampaign: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    boost: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
  };
  const notifications = { publish: vi.fn() };
  const ledger = { recordAllocation: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.boost.findMany.mockResolvedValue([]);
  });

  it('opens a campaign, promotes published tracks, and emits commission.tba', async () => {
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      status: 'PUBLISHED',
    });
    prisma.track.update.mockResolvedValue({});
    prisma.commissionCampaign.create.mockResolvedValue(buildCampaign());

    const service = new CommissioningService(prisma as never, notifications as never, ledger as never, { createBoostCheckoutSession: vi.fn(), expireCheckoutSession: vi.fn(), refundPaymentIntent: vi.fn() } as never);

    const result = await service.createCampaign({
      trackId: 'track-1',
      shortlist: shortlist.map((entry) => ({
        displayName: entry.displayName,
        sortOrder: entry.sortOrder,
      })),
    });

    expect(prisma.track.update).toHaveBeenCalledWith({
      where: { id: 'track-1' },
      data: { status: 'COMMISSION_ELIGIBLE' },
    });
    expect(notifications.publish).toHaveBeenCalledWith({
      type: 'commission.tba',
      campaignId: 'campaign-1',
    });
    expect(result).not.toHaveProperty('winnerShortlistId');
    expect(result.winner).toBeUndefined();
  });

  it('rejects shortlists outside the 3 to 5 artist range', async () => {
    const service = new CommissioningService(prisma as never, notifications as never, ledger as never, { createBoostCheckoutSession: vi.fn(), expireCheckoutSession: vi.fn(), refundPaymentIntent: vi.fn() } as never);

    await expect(
      service.createCampaign({
        trackId: 'track-1',
        shortlist: [
          { displayName: 'Only One', sortOrder: 0 },
          { displayName: 'Only Two', sortOrder: 1 },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('closes voting, stores the secret winner for admins, and keeps public DTO redacted', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(
      buildCampaign({
        votes: [{ id: 'vote-1', userId: 'user-1', shortlistEntryId: 'entry-b', weight: 3 }],
      }),
    );
    prisma.commissionCampaign.update.mockResolvedValue(
      buildCampaign({
        status: 'artist_confirmed',
        winnerShortlistId: 'entry-b',
        winnerShortlist: {
          id: 'entry-b',
          displayName: 'Artist B',
        },
        votes: [{ id: 'vote-1', userId: 'user-1', shortlistEntryId: 'entry-b', weight: 3 }],
      }),
    );

    const service = new CommissioningService(prisma as never, notifications as never, ledger as never, { createBoostCheckoutSession: vi.fn(), expireCheckoutSession: vi.fn(), refundPaymentIntent: vi.fn() } as never);

    const adminResult = await service.closeCampaign('campaign-1');
    const publicResult = await service.getCampaign('campaign-1');

    expect(adminResult.winnerShortlistId).toBe('entry-b');
    expect(adminResult.winner).toEqual({
      id: 'entry-b',
      displayName: 'Artist B',
    });
    expect(publicResult).not.toHaveProperty('winnerShortlistId');
    expect(publicResult.winner).toBeUndefined();
  });
});
