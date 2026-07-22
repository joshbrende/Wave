import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Role, TrackStatus } from '@prisma/client';
import { PayoutLedgerService } from '../billing/payout-ledger.service';
import { PAYMENT_PORT, type PaymentPort } from '../billing/payment.port';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CampaignRecord,
  assertBoostAmountCents,
  boostWeightFromAmount,
  cappedBoostAdd,
  nextDeclineIndex,
  pickWinnerEntryId,
  publicCampaignDto,
  sumBoostWeightTowardCap,
  voteWeight,
} from './commissioning.rules';

type ShortlistInput = {
  displayName: string;
  sortOrder: number;
  preCommitted?: boolean;
};

type CurrentUser = {
  id: string;
  roles?: Role[];
};

const CAMPAIGN_INCLUDE = {
  shortlist: {
    orderBy: {
      sortOrder: 'asc' as const,
    },
  },
  votes: true,
  boosts: true,
  winnerShortlist: true,
};

@Injectable()
export class CommissioningService {
  private readonly logger = new Logger(CommissioningService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly ledger: PayoutLedgerService,
    @Inject(PAYMENT_PORT) private readonly payments: PaymentPort,
  ) {}

  async createCampaign(input: {
    trackId: string;
    shortlist: ShortlistInput[];
    votingClosesAt?: Date;
  }) {
    this.assertShortlistSize(input.shortlist);

    const track = await this.prisma.track.findUnique({
      where: { id: input.trackId },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    if (
      track.status !== TrackStatus.COMMISSION_ELIGIBLE &&
      track.status !== TrackStatus.PUBLISHED
    ) {
      throw new BadRequestException(
        'Track must be published or commission eligible',
      );
    }

    if (track.status === TrackStatus.PUBLISHED) {
      await this.prisma.track.update({
        where: { id: track.id },
        data: { status: TrackStatus.COMMISSION_ELIGIBLE },
      });
    }

    const campaign = await this.prisma.commissionCampaign.create({
      data: {
        trackId: input.trackId,
        status: 'voting_open',
        votingClosesAt: input.votingClosesAt,
        shortlist: {
          create: input.shortlist.map((entry) => ({
            displayName: entry.displayName,
            sortOrder: entry.sortOrder,
            preCommitted: entry.preCommitted ?? false,
          })),
        },
      },
      include: CAMPAIGN_INCLUDE,
    });

    await this.notifications.publish({
      type: 'commission.tba',
      campaignId: campaign.id,
    });

    return this.toPublicDto(campaign);
  }

  async closeCampaign(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status !== 'voting_open') {
      throw new BadRequestException('Campaign is not open for voting');
    }

    await this.cancelPendingBoosts(campaignId);

    const refreshed = await this.requireCampaign(campaignId);
    const winnerShortlistId = pickWinnerEntryId(
      refreshed.shortlist,
      refreshed.votes,
      refreshed.boosts,
    );

    if (!winnerShortlistId) {
      throw new BadRequestException('No eligible shortlist winner');
    }

    const updated = await this.prisma.commissionCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'artist_confirmed',
        winnerShortlistId,
      },
      include: CAMPAIGN_INCLUDE,
    });

    return this.toAdminDto(updated);
  }

  async listActiveCampaigns() {
    const campaigns = await this.prisma.commissionCampaign.findMany({
      where: {
        status: {
          in: ['voting_open', 'artist_confirmed', 'in_production', 'released'],
        },
      },
      include: CAMPAIGN_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return campaigns.map((campaign) => this.toPublicDto(campaign));
  }

  async listAdminCampaigns() {
    const campaigns = await this.prisma.commissionCampaign.findMany({
      include: CAMPAIGN_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });

    return campaigns.map((campaign) => this.toPublicDto(campaign));
  }

  async getAdminCampaign(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    return this.toAdminDto(campaign);
  }

  async getCampaign(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);
    return this.toPublicDto(campaign);
  }

  async castVote(
    campaignId: string,
    user: CurrentUser,
    shortlistEntryId: string,
  ) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status !== 'voting_open') {
      throw new BadRequestException('Campaign is not open for voting');
    }

    const entry = campaign.shortlist.find((item) => item.id === shortlistEntryId);
    if (!entry || entry.declined) {
      throw new BadRequestException('Invalid shortlist entry');
    }

    const existing = await this.prisma.vote.findUnique({
      where: {
        campaignId_userId: {
          campaignId,
          userId: user.id,
        },
      },
    });

    if (existing) {
      throw new ConflictException('User already voted in this campaign');
    }

    const isSubscriber = user.roles?.includes(Role.SUBSCRIBER) ?? false;
    const weight = voteWeight(isSubscriber);

    await this.prisma.vote.create({
      data: {
        campaignId,
        userId: user.id,
        shortlistEntryId,
        weight,
      },
    });

    return this.getCampaign(campaignId);
  }

  async createBoost(
    campaignId: string,
    user: CurrentUser,
    shortlistEntryId: string,
    amountCents: number,
  ) {
    try {
      assertBoostAmountCents(amountCents);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'Invalid boost amount',
      );
    }

    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status !== 'voting_open') {
      throw new BadRequestException('Campaign is not open for boosts');
    }

    const entry = campaign.shortlist.find((item) => item.id === shortlistEntryId);
    if (!entry || entry.declined) {
      throw new BadRequestException('Invalid shortlist entry');
    }

    const requestedWeight = boostWeightFromAmount(amountCents);
    const alreadyUsed = sumBoostWeightTowardCap(
      campaign.boosts.filter((boost) => boost.userId === user.id),
    );
    const weightAdd = cappedBoostAdd(requestedWeight, alreadyUsed);

    if (weightAdd <= 0) {
      throw new BadRequestException('Boost cap reached for this campaign');
    }

    const boost = await this.prisma.boost.create({
      data: {
        campaignId,
        userId: user.id,
        shortlistEntryId,
        amountCents,
        weightAdd,
        status: 'pending_payment',
      },
    });

    const session = await this.payments.createBoostCheckoutSession({
      boostId: boost.id,
      campaignId,
      userId: user.id,
      shortlistEntryId,
      amountCents,
      successUrl: buildBoostReturnUrl(
        process.env.STRIPE_SUCCESS_URL,
        'http://localhost:3001/boosts/success',
        { boostId: boost.id, campaignId },
      ),
      cancelUrl: buildBoostReturnUrl(
        process.env.STRIPE_CANCEL_URL,
        'http://localhost:3001/boosts/cancel',
        { boostId: boost.id, campaignId },
      ),
    });

    await this.prisma.boost.update({
      where: { id: boost.id },
      data: { stripeCheckoutSessionId: session.id },
    });

    return {
      boostId: boost.id,
      checkoutUrl: session.url,
      amountCents,
      weightAdd,
      status: 'pending_payment' as const,
    };
  }

  async getBoostForUser(boostId: string, userId: string) {
    const boost = await this.prisma.boost.findUnique({ where: { id: boostId } });
    if (!boost) {
      throw new NotFoundException('Boost not found');
    }

    if (boost.userId !== userId) {
      throw new ForbiddenException();
    }

    return {
      id: boost.id,
      status: boost.status,
      campaignId: boost.campaignId,
      amountCents: boost.amountCents,
    };
  }

  async declineWinner(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status !== 'artist_confirmed' || !campaign.winnerShortlistId) {
      throw new BadRequestException('Campaign has no confirmed winner to decline');
    }

    await this.prisma.artistShortlistEntry.update({
      where: { id: campaign.winnerShortlistId },
      data: { declined: true },
    });

    const refreshed = await this.requireCampaign(campaignId);
    const nextIndex = nextDeclineIndex(
      refreshed.declineOfferIndex,
      refreshed.shortlist.length,
    );

    if (nextIndex === 'voided') {
      await this.settleBoostsOnVoid(campaignId);

      const voided = await this.prisma.commissionCampaign.update({
        where: { id: campaignId },
        data: {
          status: 'voided',
          winnerShortlistId: null,
          declineOfferIndex: refreshed.declineOfferIndex + 1,
        },
        include: CAMPAIGN_INCLUDE,
      });

      return this.toAdminDto(voided);
    }

    const nextWinnerId = pickWinnerEntryId(
      refreshed.shortlist,
      refreshed.votes,
      refreshed.boosts,
    );

    if (!nextWinnerId) {
      await this.settleBoostsOnVoid(campaignId);

      const voided = await this.prisma.commissionCampaign.update({
        where: { id: campaignId },
        data: {
          status: 'voided',
          winnerShortlistId: null,
          declineOfferIndex: refreshed.declineOfferIndex + 1,
        },
        include: CAMPAIGN_INCLUDE,
      });

      return this.toAdminDto(voided);
    }

    const updated = await this.prisma.commissionCampaign.update({
      where: { id: campaignId },
      data: {
        winnerShortlistId: nextWinnerId,
        declineOfferIndex: nextIndex,
      },
      include: CAMPAIGN_INCLUDE,
    });

    return this.toAdminDto(updated);
  }

  async markShortlistInvited(campaignId: string, shortlistEntryId: string) {
    const campaign = await this.requireCampaign(campaignId);
    const entry = campaign.shortlist.find((item) => item.id === shortlistEntryId);
    if (!entry) {
      throw new NotFoundException('Shortlist entry not found');
    }

    await this.prisma.artistShortlistEntry.update({
      where: { id: shortlistEntryId },
      data: { invitedAt: new Date() },
    });

    return this.getAdminCampaign(campaignId);
  }

  async setShortlistPreCommitted(
    campaignId: string,
    shortlistEntryId: string,
    preCommitted: boolean,
  ) {
    const campaign = await this.requireCampaign(campaignId);
    const entry = campaign.shortlist.find((item) => item.id === shortlistEntryId);
    if (!entry) {
      throw new NotFoundException('Shortlist entry not found');
    }

    await this.prisma.artistShortlistEntry.update({
      where: { id: shortlistEntryId },
      data: { preCommitted },
    });

    return this.getAdminCampaign(campaignId);
  }

  async startProduction(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status !== 'artist_confirmed' || !campaign.winnerShortlistId) {
      throw new BadRequestException('Campaign must have a confirmed winner');
    }

    const updated = await this.prisma.commissionCampaign.update({
      where: { id: campaignId },
      data: { status: 'in_production' },
      include: CAMPAIGN_INCLUDE,
    });

    await this.prisma.track.update({
      where: { id: campaign.trackId },
      data: { status: TrackStatus.COMMISSIONED },
    });

    return this.toAdminDto(updated);
  }

  async voidCampaign(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status === 'released' || campaign.status === 'voided') {
      throw new BadRequestException('Campaign cannot be voided from this status');
    }

    await this.settleBoostsOnVoid(campaignId);

    const voided = await this.prisma.commissionCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'voided',
        winnerShortlistId: null,
      },
      include: CAMPAIGN_INCLUDE,
    });

    return this.toAdminDto(voided);
  }

  async releaseCampaign(
    campaignId: string,
    input: { releaseTitle: string; objectKey?: string },
  ) {
    const campaign = await this.requireCampaign(campaignId);

    if (
      !['artist_confirmed', 'in_production'].includes(campaign.status) ||
      !campaign.winnerShortlistId
    ) {
      throw new BadRequestException('Campaign is not ready for release');
    }

    const track = await this.prisma.track.findUnique({
      where: { id: campaign.trackId },
      select: {
        id: true,
        creatorId: true,
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const release = await this.prisma.$transaction(async (tx) => {
      const createdRelease = await tx.release.create({
        data: {
          trackId: campaign.trackId,
          kind: 'commissioned',
          title: input.releaseTitle,
          objectKey: input.objectKey,
        },
      });

      await tx.track.update({
        where: { id: campaign.trackId },
        data: { status: TrackStatus.COMMISSION_RELEASED },
      });

      const releasedCampaign = await tx.commissionCampaign.update({
        where: { id: campaignId },
        data: { status: 'released' },
        include: CAMPAIGN_INCLUDE,
      });

      return { createdRelease, releasedCampaign };
    });

    await this.notifications.publish({
      type: 'commission.revealed',
      campaignId,
    });

    const totalBoostCents = campaign.boosts
      .filter((boost) => boost.status === 'recorded')
      .reduce((sum, boost) => sum + boost.amountCents, 0);

    if (totalBoostCents > 0) {
      await this.ledger.recordAllocation(
        'commission_release',
        release.createdRelease.id,
        totalBoostCents,
        'commission_release',
        {
          creator: track.creatorId ?? undefined,
          artist: campaign.winnerShortlistId,
        },
      );
    }

    return {
      release: release.createdRelease,
      campaign: this.toPublicDto(release.releasedCampaign, true),
    };
  }

  private assertShortlistSize(shortlist: ShortlistInput[]) {
    if (shortlist.length < 3 || shortlist.length > 5) {
      throw new BadRequestException('Shortlist must contain 3 to 5 artists');
    }
  }

  private async cancelPendingBoosts(campaignId: string) {
    const pending = await this.prisma.boost.findMany({
      where: { campaignId, status: 'pending_payment' },
    });

    for (const boost of pending) {
      if (boost.stripeCheckoutSessionId) {
        try {
          await this.payments.expireCheckoutSession(boost.stripeCheckoutSessionId);
        } catch (error) {
          this.logger.warn(
            `Failed to expire checkout ${boost.stripeCheckoutSessionId}: ${
              error instanceof Error ? error.message : 'unknown'
            }`,
          );
        }
      }

      await this.prisma.boost.update({
        where: { id: boost.id },
        data: { status: 'canceled' },
      });
    }
  }

  private async settleBoostsOnVoid(campaignId: string) {
    await this.cancelPendingBoosts(campaignId);

    const recorded = await this.prisma.boost.findMany({
      where: { campaignId, status: 'recorded' },
    });

    for (const boost of recorded) {
      await this.prisma.boost.update({
        where: { id: boost.id },
        data: { status: 'refund_pending' },
      });

      if (!boost.stripePaymentIntentId) {
        this.logger.warn(
          `Boost ${boost.id} has no payment intent; marking refunded without Stripe`,
        );
        await this.prisma.boost.update({
          where: { id: boost.id },
          data: { status: 'refunded' },
        });
        continue;
      }

      try {
        const refund = await this.payments.refundPaymentIntent(boost.stripePaymentIntentId);
        await this.prisma.boost.update({
          where: { id: boost.id },
          data: {
            status: 'refunded',
            stripeRefundId: refund.id,
          },
        });
      } catch (error) {
        this.logger.error(
          `Refund failed for boost ${boost.id}: ${
            error instanceof Error ? error.message : 'unknown'
          }`,
        );
      }
    }
  }

  private async requireCampaign(campaignId: string) {
    const campaign = await this.prisma.commissionCampaign.findUnique({
      where: { id: campaignId },
      include: CAMPAIGN_INCLUDE,
    });

    if (!campaign) {
      throw new NotFoundException('Campaign not found');
    }

    return campaign;
  }

  private toPublicDto(campaign: CampaignRecord, forceReveal = false) {
    return publicCampaignDto(campaign, {
      includeWinner: forceReveal || campaign.status === 'released',
    });
  }

  private toAdminDto(campaign: CampaignRecord) {
    const dto = {
      ...this.toPublicDto(campaign),
      winnerShortlistId: campaign.winnerShortlistId,
    };

    if (campaign.winnerShortlist) {
      return {
        ...dto,
        winner: {
          id: campaign.winnerShortlist.id,
          displayName: campaign.winnerShortlist.displayName,
        },
      };
    }

    return dto;
  }
}

/** Prefer WEB_APP path; strip legacy `?boostId=` env prefixes and attach campaignId + boostId. */
export function buildBoostReturnUrl(
  envUrl: string | undefined,
  defaultPath: string,
  query: { boostId: string; campaignId: string },
) {
  const raw = envUrl?.trim();
  let base = defaultPath;
  if (raw) {
    base = raw.replace(/[?&]boostId=$/i, '').replace(/\?$/, '');
  }
  const url = new URL(base);
  url.searchParams.set('campaignId', query.campaignId);
  url.searchParams.set('boostId', query.boostId);
  return url.toString();
}
