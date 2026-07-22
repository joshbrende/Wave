import { BadRequestException, ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommissioningService } from '../../src/commissioning/commissioning.service';
import { buildCampaign } from './commissioning.fixtures';

describe('CommissioningService public vote and boost', () => {
  const prisma = {
    commissionCampaign: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    vote: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    boost: {
      create: vi.fn(),
      update: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  };
  const notifications = { publish: vi.fn() };
  const ledger = { recordAllocation: vi.fn() };
  const stripe = {
    createBoostCheckoutSession: vi.fn(),
    expireCheckoutSession: vi.fn(),
    refundPaymentIntent: vi.fn(),
  };

  function service() {
    return new CommissioningService(
      prisma as never,
      notifications as never,
      ledger as never,
      stripe as never,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.commissionCampaign.findUnique.mockResolvedValue(buildCampaign());
    prisma.commissionCampaign.findMany.mockResolvedValue([buildCampaign()]);
    prisma.boost.create.mockResolvedValue({
      id: 'boost-new',
      amountCents: 300,
      weightAdd: 1,
      status: 'pending_payment',
    });
    prisma.boost.update.mockResolvedValue({});
    stripe.createBoostCheckoutSession.mockResolvedValue({
      id: 'cs_test',
      url: 'https://checkout.stripe.com/test',
    });
  });

  it('lists active campaigns without leaking winner fields', async () => {
    prisma.commissionCampaign.findMany.mockResolvedValue([
      buildCampaign({
        winnerShortlistId: 'entry-b',
        winnerShortlist: { id: 'entry-b', displayName: 'Artist B' },
      }),
    ]);

    const campaigns = await service().listActiveCampaigns();
    expect(campaigns[0]).not.toHaveProperty('winnerShortlistId');
    expect(campaigns[0]?.winner).toBeUndefined();
  });

  it('records one vote per user with subscriber weighting', async () => {
    prisma.vote.findUnique.mockResolvedValue(null);
    prisma.vote.create.mockResolvedValue({});
    prisma.commissionCampaign.findUnique
      .mockResolvedValueOnce(buildCampaign())
      .mockResolvedValueOnce(
        buildCampaign({
          votes: [{ id: 'vote-1', userId: 'user-1', shortlistEntryId: 'entry-a', weight: 3 }],
        }),
      );

    await service().castVote('campaign-1', { id: 'user-1', roles: ['SUBSCRIBER'] }, 'entry-a');

    expect(prisma.vote.create).toHaveBeenCalledWith({
      data: {
        campaignId: 'campaign-1',
        userId: 'user-1',
        shortlistEntryId: 'entry-a',
        weight: 3,
      },
    });
  });

  it('rejects duplicate votes', async () => {
    prisma.vote.findUnique.mockResolvedValue({ id: 'vote-1' });

    await expect(
      service().castVote('campaign-1', { id: 'user-1', roles: ['LISTENER'] }, 'entry-a'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates a pending Checkout boost and caps residual weight', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValueOnce(
      buildCampaign({
        boosts: [
          {
            id: 'boost-1',
            userId: 'user-1',
            shortlistEntryId: 'entry-a',
            amountCents: 400,
            weightAdd: 4,
            status: 'recorded',
          },
        ],
      }),
    );
    prisma.boost.create.mockResolvedValue({
      id: 'boost-new',
      amountCents: 300,
      weightAdd: 1,
      status: 'pending_payment',
    });

    const result = await service().createBoost(
      'campaign-1',
      { id: 'user-1', roles: ['LISTENER'] },
      'entry-b',
      300,
    );

    expect(prisma.boost.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        weightAdd: 1,
        amountCents: 300,
        status: 'pending_payment',
      }),
    });
    expect(stripe.createBoostCheckoutSession).toHaveBeenCalled();
    expect(result).toEqual({
      boostId: 'boost-new',
      checkoutUrl: 'https://checkout.stripe.com/test',
      amountCents: 300,
      weightAdd: 1,
      status: 'pending_payment',
    });

    prisma.commissionCampaign.findUnique.mockResolvedValue(
      buildCampaign({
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

    await expect(
      service().createBoost('campaign-1', { id: 'user-1', roles: ['LISTENER'] }, 'entry-b', 200),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('counts pending_payment toward the boost cap', async () => {
    prisma.commissionCampaign.findUnique.mockResolvedValue(
      buildCampaign({
        boosts: [
          {
            id: 'boost-1',
            userId: 'user-1',
            shortlistEntryId: 'entry-a',
            amountCents: 500,
            weightAdd: 5,
            status: 'pending_payment',
          },
        ],
      }),
    );

    await expect(
      service().createBoost('campaign-1', { id: 'user-1', roles: ['LISTENER'] }, 'entry-b', 200),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
