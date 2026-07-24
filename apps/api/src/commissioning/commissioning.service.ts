import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Role, TrackStatus } from '@prisma/client';
import { PayoutLedgerService } from '../billing/payout-ledger.service';
import { CacheService } from '../cache/cache.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CampaignRecord,
  MAX_BOOST_WEIGHT_PER_USER,
  boostWeightFromAmount,
  cappedBoostAdd,
  nextDeclineIndex,
  pickWinnerEntryId,
  publicCampaignDto,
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly ledger: PayoutLedgerService,
    @Optional() private readonly cache?: CacheService,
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

    await this.invalidateCommissionPublic(campaign.id);

    return this.toPublicDto(campaign);
  }

  async closeCampaign(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status !== 'voting_open') {
      throw new BadRequestException('Campaign is not open for voting');
    }

    const winnerShortlistId = pickWinnerEntryId(
      campaign.shortlist,
      campaign.votes,
      campaign.boosts,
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

    await this.invalidateCommissionPublic(campaignId);

    return this.toAdminDto(updated);
  }

  async listActiveCampaigns() {
    const campaigns = await this.prisma.commissionCampaign.findMany({
      where: { status: 'voting_open' },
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
    if (amountCents <= 0) {
      throw new BadRequestException('Boost amount must be positive');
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
    const alreadyUsed = campaign.boosts
      .filter((boost) => boost.userId === user.id && boost.status === 'recorded')
      .reduce((sum, boost) => sum + boost.weightAdd, 0);
    const weightAdd = cappedBoostAdd(requestedWeight, alreadyUsed);

    if (weightAdd <= 0) {
      throw new BadRequestException('Boost cap reached for this campaign');
    }

    await this.prisma.boost.create({
      data: {
        campaignId,
        userId: user.id,
        shortlistEntryId,
        amountCents,
        weightAdd,
        status: 'recorded',
      },
    });

    return this.getCampaign(campaignId);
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
      await this.prisma.boost.updateMany({
        where: {
          campaignId,
          status: 'recorded',
        },
        data: {
          status: 'refunded',
        },
      });

      const voided = await this.prisma.commissionCampaign.update({
        where: { id: campaignId },
        data: {
          status: 'voided',
          winnerShortlistId: null,
          declineOfferIndex: refreshed.declineOfferIndex + 1,
        },
        include: CAMPAIGN_INCLUDE,
      });

      await this.invalidateCommissionPublic(campaignId);

      return this.toAdminDto(voided);
    }

    const nextWinnerId = pickWinnerEntryId(
      refreshed.shortlist,
      refreshed.votes,
      refreshed.boosts,
    );

    if (!nextWinnerId) {
      await this.prisma.boost.updateMany({
        where: {
          campaignId,
          status: 'recorded',
        },
        data: {
          status: 'refunded',
        },
      });

      const voided = await this.prisma.commissionCampaign.update({
        where: { id: campaignId },
        data: {
          status: 'voided',
          winnerShortlistId: null,
          declineOfferIndex: refreshed.declineOfferIndex + 1,
        },
        include: CAMPAIGN_INCLUDE,
      });

      await this.invalidateCommissionPublic(campaignId);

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

    await this.invalidateCommissionPublic(campaignId);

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

    await this.invalidateCommissionPublic(campaignId);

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

    await this.invalidateCommissionPublic(campaignId);

    return this.toAdminDto(updated);
  }

  async voidCampaign(campaignId: string) {
    const campaign = await this.requireCampaign(campaignId);

    if (campaign.status === 'released' || campaign.status === 'voided') {
      throw new BadRequestException('Campaign cannot be voided from this status');
    }

    await this.prisma.boost.updateMany({
      where: {
        campaignId,
        status: 'recorded',
      },
      data: {
        status: 'refunded',
      },
    });

    const voided = await this.prisma.commissionCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'voided',
        winnerShortlistId: null,
      },
      include: CAMPAIGN_INCLUDE,
    });

    await this.invalidateCommissionPublic(campaignId);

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

    await this.invalidateCommissionPublic(campaignId);

    return {
      release: release.createdRelease,
      campaign: this.toPublicDto(release.releasedCampaign, true),
    };
  }

  private async invalidateCommissionPublic(campaignId: string) {
    await this.cache?.invalidateTags([
      'commission:public',
      `commission:${campaignId}`,
    ]);
  }

  private assertShortlistSize(shortlist: ShortlistInput[]) {
    if (shortlist.length < 3 || shortlist.length > 5) {
      throw new BadRequestException('Shortlist must contain 3 to 5 artists');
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
