import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommissioningService } from '../../src/commissioning/commissioning.service';
import { buildCampaign, shortlist } from './commissioning.fixtures';

describe('CommissioningService decline and release', () => {
  const prisma = {
    track: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    commissionCampaign: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    artistShortlistEntry: {
      update: vi.fn(),
    },
    boost: {
      updateMany: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    release: {
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  const notifications = { publish: vi.fn() };
  const ledger = { recordAllocation: vi.fn() };
  const stripe = {
    createBoostCheckoutSession: vi.fn(),
    expireCheckoutSession: vi.fn(),
    refundPaymentIntent: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.boost.findMany.mockResolvedValue([]);
    prisma.boost.update.mockResolvedValue({});
    stripe.refundPaymentIntent.mockResolvedValue({ id: 're_test' });
  });

  it('cascades to the next vote winner when the confirmed artist declines', async () => {
    prisma.commissionCampaign.findUnique
      .mockResolvedValueOnce(
        buildCampaign({
          status: 'artist_confirmed',
          winnerShortlistId: 'entry-b',
          winnerShortlist: { id: 'entry-b', displayName: 'Artist B' },
          votes: [
            { id: 'vote-1', userId: 'user-1', shortlistEntryId: 'entry-b', weight: 5 },
            { id: 'vote-2', userId: 'user-2', shortlistEntryId: 'entry-a', weight: 3 },
          ],
        }),
      )
      .mockResolvedValueOnce(
        buildCampaign({
          status: 'artist_confirmed',
          winnerShortlistId: 'entry-b',
          shortlist: shortlist.map((entry) =>
            entry.id === 'entry-b' ? { ...entry, declined: true } : entry,
          ),
          votes: [
            { id: 'vote-1', userId: 'user-1', shortlistEntryId: 'entry-b', weight: 5 },
            { id: 'vote-2', userId: 'user-2', shortlistEntryId: 'entry-a', weight: 3 },
          ],
        }),
      );
    prisma.artistShortlistEntry.update.mockResolvedValue({});
    prisma.commissionCampaign.update.mockResolvedValue(
      buildCampaign({
        status: 'artist_confirmed',
        winnerShortlistId: 'entry-a',
        declineOfferIndex: 1,
        shortlist: shortlist.map((entry) =>
          entry.id === 'entry-b' ? { ...entry, declined: true } : entry,
        ),
      }),
    );

    const service = new CommissioningService(
      prisma as never,
      notifications as never,
      ledger as never,
      stripe as never,
    );

    const result = await service.declineWinner('campaign-1');
    expect(result.winnerShortlistId).toBe('entry-a');
    expect(result.declineOfferIndex).toBe(1);
  });

  it('voids the campaign and refunds boosts when offers are exhausted', async () => {
    prisma.commissionCampaign.findUnique
      .mockResolvedValueOnce(
        buildCampaign({
          status: 'artist_confirmed',
          winnerShortlistId: 'entry-c',
          declineOfferIndex: 2,
          shortlist: shortlist.map((entry) =>
            entry.id === 'entry-c' ? entry : { ...entry, declined: true },
          ),
          boosts: [
            {
              id: 'boost-1',
              userId: 'user-1',
              shortlistEntryId: 'entry-a',
              amountCents: 500,
              weightAdd: 5,
              status: 'recorded',
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        buildCampaign({
          status: 'artist_confirmed',
          winnerShortlistId: 'entry-c',
          declineOfferIndex: 2,
          shortlist: shortlist.map((entry) => ({ ...entry, declined: true })),
          boosts: [
            {
              id: 'boost-1',
              userId: 'user-1',
              shortlistEntryId: 'entry-a',
              amountCents: 500,
              weightAdd: 5,
              status: 'recorded',
            },
          ],
        }),
      );
    prisma.artistShortlistEntry.update.mockResolvedValue({});
    prisma.boost.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'boost-1',
          campaignId: 'campaign-1',
          status: 'recorded',
          stripePaymentIntentId: 'pi_test',
          stripeCheckoutSessionId: null,
        },
      ]);
    prisma.commissionCampaign.update.mockResolvedValue(
      buildCampaign({
        status: 'voided',
        winnerShortlistId: null,
        declineOfferIndex: 3,
      }),
    );

    const service = new CommissioningService(
      prisma as never,
      notifications as never,
      ledger as never,
      stripe as never,
    );

    const result = await service.declineWinner('campaign-1');
    expect(result.status).toBe('voided');
    expect(stripe.refundPaymentIntent).toHaveBeenCalledWith('pi_test');
    expect(prisma.boost.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'boost-1' },
        data: expect.objectContaining({ status: 'refunded', stripeRefundId: 're_test' }),
      }),
    );
  });

  it('creates a commissioned release, reveals the winner, and records ledger lines', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(
      buildCampaign({
        status: 'artist_confirmed',
        winnerShortlistId: 'entry-b',
        winnerShortlist: { id: 'entry-b', displayName: 'Artist B' },
        boosts: [
          {
            id: 'boost-1',
            userId: 'user-1',
            shortlistEntryId: 'entry-b',
            amountCents: 1000,
            weightAdd: 10,
            status: 'recorded',
          },
        ],
      }),
    );
    prisma.track.findUnique.mockResolvedValue({
      id: 'track-1',
      creatorId: 'creator-1',
    });
    prisma.$transaction.mockImplementation(async (callback) =>
      callback({
        release: {
          create: vi.fn().mockResolvedValue({
            id: 'release-1',
            trackId: 'track-1',
            kind: 'commissioned',
            title: 'Commission Drop',
          }),
        },
        track: {
          update: vi.fn().mockResolvedValue({}),
        },
        commissionCampaign: {
          update: vi.fn().mockResolvedValue(
            buildCampaign({
              status: 'released',
              winnerShortlistId: 'entry-b',
              winnerShortlist: { id: 'entry-b', displayName: 'Artist B' },
            }),
          ),
        },
      }),
    );
    ledger.recordAllocation.mockResolvedValue([]);

    const service = new CommissioningService(prisma as never, notifications as never, ledger as never, { createBoostCheckoutSession: vi.fn(), expireCheckoutSession: vi.fn(), refundPaymentIntent: vi.fn() } as never);

    const result = await service.releaseCampaign('campaign-1', {
      releaseTitle: 'Commission Drop',
    });

    expect(notifications.publish).toHaveBeenCalledWith({
      type: 'commission.revealed',
      campaignId: 'campaign-1',
    });
    expect(ledger.recordAllocation).toHaveBeenCalledWith(
      'commission_release',
      'release-1',
      1000,
      'commission_release',
      {
        creator: 'creator-1',
        artist: 'entry-b',
      },
    );
    expect(result.campaign.winner).toEqual({
      id: 'entry-b',
      displayName: 'Artist B',
    });
  });

  it('throws when releasing a campaign that is not artist confirmed', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(buildCampaign());

    const service = new CommissioningService(prisma as never, notifications as never, ledger as never, { createBoostCheckoutSession: vi.fn(), expireCheckoutSession: vi.fn(), refundPaymentIntent: vi.fn() } as never);

    await expect(
      service.releaseCampaign('campaign-1', { releaseTitle: 'Too early' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws when a campaign cannot be found', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(null);

    const service = new CommissioningService(prisma as never, notifications as never, ledger as never, { createBoostCheckoutSession: vi.fn(), expireCheckoutSession: vi.fn(), refundPaymentIntent: vi.fn() } as never);

    await expect(service.getCampaign('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});
