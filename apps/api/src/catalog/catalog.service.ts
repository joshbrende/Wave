import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { LedgerStatus, OutputClass, Role, TrackStatus } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { signMediaObjectUrl } from '../media/media-signing';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type PublishingUser = {
  id: string;
  roles?: Role[];
};

type ListPublishedTracksInput = {
  category?: string;
  q?: string;
  limit?: number;
  outputClass?: OutputClass;
  generationPlatform?: string;
};

type CatalogTrackRecord = {
  id: string;
  title: string;
  status: TrackStatus;
  aiOrigin: boolean;
  outputClass: OutputClass;
  durationMs: number | null;
  artworkObjectKey: string | null;
  lyrics: string | null;
  releaseYear: number | null;
  generationPlatform: {
    slug: string;
    name: string;
    logoObjectKey: string | null;
  };
  partner: {
    id: string;
    name: string;
    brandingName: string | null;
    slug: string;
  } | null;
  creator: {
    id: string;
    verified: boolean;
    user: {
      id: string;
      displayName: string | null;
    };
  } | null;
  categories: Array<{
    category: {
      id: string;
      slug: string;
      name: string;
    };
  }>;
  _count?: {
    votes: number;
  };
};

const DISCOVERABLE_TRACK_STATUSES = [
  TrackStatus.PUBLISHED,
  TrackStatus.COMMISSION_ELIGIBLE,
  TrackStatus.COMMISSIONED,
  TrackStatus.COMMISSION_RELEASED,
];

const CATALOG_TRACK_SELECT = {
  id: true,
  title: true,
  status: true,
  aiOrigin: true,
  outputClass: true,
  durationMs: true,
  artworkObjectKey: true,
  lyrics: true,
  releaseYear: true,
  generationPlatform: {
    select: {
      slug: true,
      name: true,
      logoObjectKey: true,
    },
  },
  partner: {
    select: {
      id: true,
      name: true,
      brandingName: true,
      slug: true,
    },
  },
  creator: {
    select: {
      id: true,
      verified: true,
      user: {
        select: {
          id: true,
          displayName: true,
        },
      },
    },
  },
  categories: {
    select: {
      category: {
        select: {
          id: true,
          slug: true,
          name: true,
        },
      },
    },
  },
  _count: {
    select: {
      votes: true,
    },
  },
} as const;

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly cache?: CacheService,
  ) {}

  async publishTrack(trackId: string, user: PublishingUser) {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
        status: true,
        title: true,
        objectKey: true,
        outputClass: true,
        generationPlatformId: true,
        artworkObjectKey: true,
        releaseYear: true,
        generationPlatform: {
          select: {
            slug: true,
          },
        },
        categories: {
          select: {
            categoryId: true,
          },
        },
        creator: {
          select: {
            userId: true,
          },
        },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;
    const isOwner = track.creator?.userId === user.id;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Only the creator owner or an admin can publish this track');
    }

    if (track.status !== TrackStatus.ATTRIBUTED) {
      throw new BadRequestException('Only attributed tracks can be published');
    }

    if (!track.outputClass || !track.generationPlatformId) {
      throw new BadRequestException('Track is missing generation characteristics');
    }

    if (track.generationPlatform.slug === 'wave-draft') {
      throw new BadRequestException('Select a generation platform before publishing');
    }

    const normalizedTitle = track.title.trim();
    if (!normalizedTitle || normalizedTitle === 'Untitled') {
      throw new BadRequestException('Track title is required before publishing');
    }

    if (!track.objectKey) {
      throw new BadRequestException('Track audio is required before publishing');
    }

    if (track.categories.length === 0) {
      throw new BadRequestException('At least one category is required before publishing');
    }

    if (!track.artworkObjectKey) {
      throw new BadRequestException('Cover art is required before publishing');
    }

    if (
      track.releaseYear == null ||
      track.releaseYear < 1000 ||
      track.releaseYear > 2100
    ) {
      throw new BadRequestException('Release year is required before publishing');
    }

    const published = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        status: TrackStatus.PUBLISHED,
        aiOrigin: true,
      },
      select: {
        id: true,
        status: true,
        aiOrigin: true,
      },
    });

    await this.notifications.publish({
      type: 'track.published',
      trackId: track.id,
    });

    await this.invalidateCatalogTrack(track.id);

    return published;
  }

  async setTrackCategories(
    trackId: string,
    user: PublishingUser,
    categorySlugs: string[],
  ) {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
        status: true,
        creator: {
          select: {
            userId: true,
          },
        },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;
    const isOwner = track.creator?.userId === user.id;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'Only the creator owner or an admin can update this track categories',
      );
    }

    if (track.status !== TrackStatus.ATTRIBUTED) {
      throw new BadRequestException('Only attributed tracks can update categories');
    }

    const uniqueSlugs = [...new Set(categorySlugs)];
    const categories = uniqueSlugs.length
      ? await this.prisma.category.findMany({
          where: { slug: { in: uniqueSlugs } },
          select: {
            id: true,
            slug: true,
            name: true,
          },
        })
      : [];

    if (categories.length !== uniqueSlugs.length) {
      throw new NotFoundException('One or more categories not found');
    }

    const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
    const orderedCategories = uniqueSlugs.map((slug) => categoryBySlug.get(slug)!);

    await this.prisma.$transaction([
      this.prisma.trackCategory.deleteMany({ where: { trackId: track.id } }),
      ...(orderedCategories.length
        ? [
            this.prisma.trackCategory.createMany({
              data: orderedCategories.map((category) => ({
                trackId: track.id,
                categoryId: category.id,
              })),
            }),
          ]
        : []),
    ]);

    return {
      id: track.id,
      categories: orderedCategories.map((category) => ({
        slug: category.slug,
        name: category.name,
      })),
    };
  }

  async updateTrackCharacteristics(
    trackId: string,
    user: PublishingUser,
    input: { outputClass: OutputClass; generationPlatform: string },
  ) {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
        status: true,
        creator: {
          select: {
            userId: true,
          },
        },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;
    const isOwner = track.creator?.userId === user.id;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'Only the creator owner or an admin can update this track characteristics',
      );
    }

    if (track.status !== TrackStatus.ATTRIBUTED) {
      throw new BadRequestException('Only attributed tracks can update characteristics');
    }

    if (input.generationPlatform === 'wave-draft' || input.generationPlatform === 'wave-seed') {
      throw new BadRequestException(
        'Choose a real generation platform (Wave Seed and Draft are internal only)',
      );
    }

    const generationPlatform = await this.prisma.generationPlatform.findFirst({
      where: {
        slug: input.generationPlatform,
        active: true,
      },
      select: {
        id: true,
      },
    });

    if (!generationPlatform) {
      throw new NotFoundException('Generation platform not found');
    }

    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: {
        outputClass: input.outputClass,
        generationPlatformId: generationPlatform.id,
      },
      select: {
        id: true,
        outputClass: true,
        generationPlatform: {
          select: {
            slug: true,
            name: true,
          },
        },
      },
    });

    await this.invalidateCatalogTrack(track.id);

    return updated;
  }

  async updateTrackMetadata(
    trackId: string,
    user: PublishingUser,
    input: { title?: string; lyrics?: string | null; releaseYear?: number | null },
  ) {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
        status: true,
        creator: {
          select: {
            userId: true,
          },
        },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;
    const isOwner = track.creator?.userId === user.id;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'Only the creator owner or an admin can update this track metadata',
      );
    }

    const isAttributed = track.status === TrackStatus.ATTRIBUTED;
    const data: { title?: string; lyrics?: string | null; releaseYear?: number | null } = {};

    if (input.title !== undefined) {
      if (!isAttributed) {
        throw new BadRequestException('Title can only be edited before publishing');
      }

      const normalizedTitle = input.title.trim();
      if (!normalizedTitle) {
        throw new BadRequestException('Track title is required');
      }

      data.title = normalizedTitle;
    }

    if (input.releaseYear !== undefined) {
      if (!isAttributed) {
        throw new BadRequestException('Release year can only be edited before publishing');
      }

      if (
        input.releaseYear !== null &&
        (!Number.isInteger(input.releaseYear) ||
          input.releaseYear < 1000 ||
          input.releaseYear > 2100)
      ) {
        throw new BadRequestException('Release year must be between 1000 and 2100');
      }

      data.releaseYear = input.releaseYear;
    }

    if (input.lyrics !== undefined) {
      data.lyrics = input.lyrics === '' ? null : input.lyrics;
    }

    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data,
      select: {
        id: true,
        title: true,
        lyrics: true,
        releaseYear: true,
      },
    });

    await this.invalidateCatalogTrack(track.id);

    return updated;
  }

  private async invalidateCatalogTrack(trackId: string) {
    await this.cache?.invalidateTags([
      'catalog',
      `catalog:track:${trackId}`,
      'catalog:list',
    ]);
  }

  async listPublishedTracks(input: ListPublishedTracksInput = {}) {
    const where = {
      status: { in: DISCOVERABLE_TRACK_STATUSES },
      ...(input.q
        ? { title: { contains: input.q, mode: 'insensitive' as const } }
        : {}),
      ...(input.category
        ? {
            categories: {
              some: {
                category: { slug: input.category },
              },
            },
          }
        : {}),
      ...(input.outputClass ? { outputClass: input.outputClass } : {}),
      ...(input.generationPlatform
        ? { generationPlatform: { slug: input.generationPlatform } }
        : {}),
    };
    const tracks = await this.prisma.track.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: clampCatalogLimit(input.limit),
      select: CATALOG_TRACK_SELECT,
    });

    return tracks.map(mapCatalogTrack);
  }

  listGenerationPlatforms() {
    return this.prisma.generationPlatform
      .findMany({
        where: { active: true, slug: { notIn: ['wave-draft', 'wave-seed'] } },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          slug: true,
          name: true,
          defaultOutputClass: true,
          sortOrder: true,
          logoObjectKey: true,
        },
      })
      .then((rows) =>
        rows.map((row) => ({
          slug: row.slug,
          name: row.name,
          defaultOutputClass: row.defaultOutputClass,
          sortOrder: row.sortOrder,
          logoUrl: row.logoObjectKey
            ? signMediaObjectUrl(row.logoObjectKey, 60 * 60)
            : null,
        })),
      );
  }

  async getPublishedTrack(trackId: string) {
    const track = await this.prisma.track.findFirst({
      where: {
        id: trackId,
        status: { in: DISCOVERABLE_TRACK_STATUSES },
      },
      select: CATALOG_TRACK_SELECT,
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    return mapCatalogTrack(track);
  }

  async listCreatorTracks(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      return [];
    }

    const tracks = await this.prisma.track.findMany({
      where: { creatorId: profile.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        status: true,
        aiOrigin: true,
        outputClass: true,
        createdAt: true,
        lyrics: true,
        releaseYear: true,
        artworkObjectKey: true,
        generationPlatform: {
          select: {
            slug: true,
            name: true,
            logoObjectKey: true,
          },
        },
        partner: {
          select: {
            id: true,
            name: true,
            brandingName: true,
            slug: true,
          },
        },
        categories: {
          select: {
            category: {
              select: {
                id: true,
                slug: true,
                name: true,
              },
            },
          },
        },
        audioProfile: {
          select: {
            status: true,
            format: true,
            durationMs: true,
            sampleRate: true,
            channels: true,
            bitrate: true,
            integratedLoudnessLufs: true,
            truePeakDbtp: true,
            clippingRatio: true,
            dynamicRangeDb: true,
            bpmEstimated: true,
            keyEstimated: true,
            uniquenessStatus: true,
            possibleMatchTrackId: true,
            mixReadiness: true,
            mixNotesJson: true,
            errorMessage: true,
            analyzedAt: true,
          },
        },
      },
    });

    if (!tracks.length) {
      return [];
    }

    const campaigns = await this.prisma.commissionCampaign.findMany({
      where: { trackId: { in: tracks.map((track) => track.id) } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        trackId: true,
        status: true,
        winnerShortlist: {
          select: {
            displayName: true,
          },
        },
      },
    });

    const latestCampaignByTrack = new Map<string, (typeof campaigns)[number]>();
    for (const campaign of campaigns) {
      if (!latestCampaignByTrack.has(campaign.trackId)) {
        latestCampaignByTrack.set(campaign.trackId, campaign);
      }
    }

    return tracks.map((track) => ({
      id: track.id,
      title: track.title,
      status: track.status,
      aiOrigin: track.aiOrigin,
      outputClass: track.outputClass,
      createdAt: track.createdAt,
      lyrics: track.lyrics ?? null,
      releaseYear: track.releaseYear ?? null,
      artworkUrl: track.artworkObjectKey
        ? signMediaObjectUrl(track.artworkObjectKey, 60 * 60)
        : null,
      generationPlatform: {
        slug: track.generationPlatform.slug,
        name: track.generationPlatform.name,
        logoUrl: track.generationPlatform.logoObjectKey
          ? signMediaObjectUrl(track.generationPlatform.logoObjectKey, 60 * 60)
          : null,
      },
      partner: track.partner,
      categories: track.categories.map(({ category }) => category),
      audioProfile: track.audioProfile,
      commission: mapCreatorCommissionSummary(latestCampaignByTrack.get(track.id) ?? null),
    }));
  }

  async getCreatorTrack(userId: string, trackId: string) {
    const tracks = await this.listCreatorTracks(userId);
    const track = tracks.find((candidate) => candidate.id === trackId);
    if (!track) {
      throw new NotFoundException('Track not found');
    }
    return track;
  }

  async getCreatorStats(userId: string, trackId?: string) {
    const emptyStats = {
      plays7d: 0,
      trackCount: 0,
      publishedCount: 0,
      totalStreams: 0,
      totalVotes: 0,
      monthlyListeners: 0,
    };

    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      return emptyStats;
    }

    if (trackId) {
      const owned = await this.prisma.track.findFirst({
        where: { id: trackId, creatorId: profile.id },
        select: { id: true },
      });

      if (!owned) {
        throw new NotFoundException('Track not found');
      }
    }

    const trackWhere = trackId
      ? { id: trackId, creatorId: profile.id }
      : { creatorId: profile.id };

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [plays7d, trackCount, publishedCount, totalStreams, totalVotes, monthlyListenerRows] =
      await Promise.all([
        this.prisma.playEvent.count({
          where: {
            counted: true,
            createdAt: { gte: sevenDaysAgo },
            track: trackWhere,
          },
        }),
        this.prisma.track.count({
          where: trackWhere,
        }),
        this.prisma.track.count({
          where: { ...trackWhere, status: TrackStatus.PUBLISHED },
        }),
        this.prisma.playEvent.count({
          where: {
            counted: true,
            track: trackWhere,
          },
        }),
        this.prisma.trackVote.count({
          where: { track: trackWhere },
        }),
        this.prisma.playEvent.groupBy({
          by: ['userId', 'deviceHash'],
          where: {
            counted: true,
            createdAt: { gte: thirtyDaysAgo },
            track: trackWhere,
          },
        }),
      ]);

    const monthlyListeners = new Set(
      monthlyListenerRows
        .map((row: { userId: string | null; deviceHash: string | null }) => row.userId ?? row.deviceHash)
        .filter((value: string | null): value is string => Boolean(value)),
    ).size;

    return {
      plays7d,
      trackCount,
      publishedCount,
      totalStreams,
      totalVotes,
      monthlyListeners,
    };
  }

  async getCreatorPayouts(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    const beneficiaryRefs = profile ? [userId, profile.id] : [userId];
    const rows = await this.prisma.payoutLedgerEntry.groupBy({
      by: ['status'],
      where: {
        beneficiary: 'creator',
        beneficiaryRef: { in: beneficiaryRefs },
      },
      _sum: { amountCents: true },
    });
    const totals: Record<LedgerStatus, number> = {
      [LedgerStatus.PENDING]: 0,
      [LedgerStatus.PAYABLE]: 0,
      [LedgerStatus.PAID]: 0,
      [LedgerStatus.HELD]: 0,
      [LedgerStatus.REFUNDED]: 0,
    };

    for (const row of rows) {
      totals[row.status] = row._sum.amountCents ?? 0;
    }

    return { totals };
  }

  listCreatorInbox() {
    return this.prisma.track.findMany({
      where: { status: TrackStatus.UNCLAIMED },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        title: true,
        status: true,
        aiOrigin: true,
        createdAt: true,
        partner: {
          select: {
            id: true,
            name: true,
            brandingName: true,
            slug: true,
          },
        },
      },
    });
  }
}

function clampCatalogLimit(limit?: number) {
  if (!limit || !Number.isFinite(limit)) {
    return 20;
  }

  return Math.min(Math.max(Math.trunc(limit), 1), 100);
}

function mapCatalogTrack(track: CatalogTrackRecord) {
  return {
    id: track.id,
    title: track.title,
    status: track.status,
    aiOrigin: track.aiOrigin,
    outputClass: track.outputClass,
    durationMs: track.durationMs,
    artworkUrl: track.artworkObjectKey
      ? signMediaObjectUrl(track.artworkObjectKey, 60 * 60)
      : null,
    lyrics: track.lyrics ?? null,
    releaseYear: track.releaseYear ?? null,
    voteCount: track._count?.votes ?? 0,
    generationPlatform: {
      slug: track.generationPlatform.slug,
      name: track.generationPlatform.name,
      logoUrl: track.generationPlatform.logoObjectKey
        ? signMediaObjectUrl(track.generationPlatform.logoObjectKey, 60 * 60)
        : null,
    },
    partner: track.partner
      ? {
          id: track.partner.id,
          name: track.partner.brandingName ?? track.partner.name,
          slug: track.partner.slug,
        }
      : null,
    creator: track.creator
      ? {
          id: track.creator.id,
          displayName: track.creator.user.displayName,
          verified: track.creator.verified,
        }
      : null,
    categories: track.categories.map(({ category }) => category),
  };
}

type CreatorCommissionBadge = 'voting' | 'released' | 'commissioned_tba';

type CreatorCommissionSummary = {
  campaignId: string;
  status: string;
  badge: CreatorCommissionBadge;
  winnerDisplayName?: string;
};

type CreatorCampaignRecord = {
  id: string;
  status: string;
  winnerShortlist: { displayName: string } | null;
};

function mapCreatorCommissionSummary(
  campaign: CreatorCampaignRecord | null,
): CreatorCommissionSummary | null {
  if (!campaign) {
    return null;
  }

  const badge = deriveCreatorCommissionBadge(campaign.status);
  if (!badge) {
    return null;
  }

  const summary: CreatorCommissionSummary = {
    campaignId: campaign.id,
    status: campaign.status,
    badge,
  };

  if (campaign.status === 'released' && campaign.winnerShortlist?.displayName) {
    summary.winnerDisplayName = campaign.winnerShortlist.displayName;
  }

  return summary;
}

function deriveCreatorCommissionBadge(status: string): CreatorCommissionBadge | null {
  if (status === 'voting_open') {
    return 'voting';
  }

  if (status === 'released') {
    return 'released';
  }

  if (status === 'artist_confirmed' || status === 'in_production' || status === 'settled') {
    return 'commissioned_tba';
  }

  return null;
}
