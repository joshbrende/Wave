import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role, TrackStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

type PublishingUser = {
  id: string;
  roles?: Role[];
};

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async publishTrack(trackId: string, user: PublishingUser) {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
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

    return published;
  }

  async listCreatorTracks(userId: string) {
    const profile = await this.prisma.creatorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!profile) {
      return [];
    }

    return this.prisma.track.findMany({
      where: { creatorId: profile.id },
      orderBy: { createdAt: 'desc' },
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
