import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OutputClass, TrackStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const DISCOVERABLE_TRACK_STATUSES = [
  TrackStatus.PUBLISHED,
  TrackStatus.COMMISSION_ELIGIBLE,
  TrackStatus.COMMISSIONED,
  TrackStatus.COMMISSION_RELEASED,
];

@Injectable()
export class ListenerService {
  constructor(private readonly prisma: PrismaService) {}

  async toggleSave(userId: string, trackId: string) {
    await this.assertDiscoverableTrack(trackId);

    const existing = await this.prisma.save.findUnique({
      where: { userId_trackId: { userId, trackId } },
    });

    if (existing) {
      await this.prisma.save.delete({ where: { id: existing.id } });
      return { trackId, saved: false };
    }

    await this.prisma.save.create({
      data: { userId, trackId },
    });
    return { trackId, saved: true };
  }

  async listSaves(userId: string) {
    const saves = await this.prisma.save.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    if (!saves.length) {
      return [];
    }

    const tracks = await this.prisma.track.findMany({
      where: { id: { in: saves.map((save) => save.trackId) } },
      select: SAVE_TRACK_SELECT,
    });
    const byId = new Map(tracks.map((track) => [track.id, track]));

    return saves.map((save) => {
      const track = byId.get(save.trackId);
      return {
        id: save.id,
        trackId: save.trackId,
        createdAt: save.createdAt,
        track: track ? mapSaveTrack(track) : null,
      };
    });
  }

  async rateTrack(userId: string, trackId: string, score: number) {
    if (score < 1 || score > 5) {
      throw new BadRequestException('Rating score must be between 1 and 5');
    }

    await this.assertDiscoverableTrack(trackId);

    const rating = await this.prisma.rating.upsert({
      where: { userId_trackId: { userId, trackId } },
      update: { score },
      create: { userId, trackId, score },
    });

    return {
      trackId: rating.trackId,
      score: rating.score,
    };
  }

  async toggleFollow(userId: string, creatorProfileId: string) {
    await this.assertCreatorProfileExists(creatorProfileId);

    const existing = await this.prisma.follow.findUnique({
      where: { userId_creatorProfileId: { userId, creatorProfileId } },
    });

    if (existing) {
      await this.prisma.follow.delete({ where: { id: existing.id } });
      return { creatorProfileId, following: false };
    }

    await this.prisma.follow.create({
      data: { userId, creatorProfileId },
    });
    return { creatorProfileId, following: true };
  }

  async listFollows(userId: string) {
    const follows = await this.prisma.follow.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    if (!follows.length) {
      return [];
    }

    const creators = await this.prisma.creatorProfile.findMany({
      where: { id: { in: follows.map((follow) => follow.creatorProfileId) } },
      select: {
        id: true,
        verified: true,
        bio: true,
        user: { select: { displayName: true, email: true } },
      },
    });
    const byId = new Map(creators.map((creator) => [creator.id, creator]));

    return follows.map((follow) => {
      const creator = byId.get(follow.creatorProfileId);
      return {
        id: follow.id,
        creatorProfileId: follow.creatorProfileId,
        createdAt: follow.createdAt,
        creator: creator
          ? {
              id: creator.id,
              displayName: creator.user.displayName,
              email: creator.user.email,
              verified: creator.verified,
              bio: creator.bio,
            }
          : null,
      };
    });
  }

  private async assertDiscoverableTrack(trackId: string) {
    const track = await this.prisma.track.findFirst({
      where: {
        id: trackId,
        status: { in: DISCOVERABLE_TRACK_STATUSES },
      },
      select: { id: true },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }
  }

  private async assertCreatorProfileExists(creatorProfileId: string) {
    const creator = await this.prisma.creatorProfile.findUnique({
      where: { id: creatorProfileId },
      select: { id: true },
    });

    if (!creator) {
      throw new NotFoundException('Creator profile not found');
    }
  }
}

const SAVE_TRACK_SELECT = {
  id: true,
  title: true,
  status: true,
  aiOrigin: true,
  outputClass: true,
  durationMs: true,
  generationPlatform: {
    select: {
      slug: true,
      name: true,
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
      user: { select: { displayName: true } },
    },
  },
  categories: {
    select: {
      category: { select: { id: true, slug: true, name: true } },
    },
  },
} as const;

type SaveTrackRecord = {
  id: string;
  title: string;
  status: TrackStatus;
  aiOrigin: boolean;
  outputClass: OutputClass;
  durationMs: number | null;
  generationPlatform: {
    slug: string;
    name: string;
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
    user: { displayName: string | null };
  } | null;
  categories: Array<{ category: { id: string; slug: string; name: string } }>;
};

function mapSaveTrack(track: SaveTrackRecord) {
  return {
    id: track.id,
    title: track.title,
    status: track.status,
    aiOrigin: track.aiOrigin,
    outputClass: track.outputClass,
    durationMs: track.durationMs,
    generationPlatform: track.generationPlatform,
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
