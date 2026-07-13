import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { TrackStatus } from '@prisma/client';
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

  listSaves(userId: string) {
    return this.prisma.save.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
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

  listFollows(userId: string) {
    return this.prisma.follow.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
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
