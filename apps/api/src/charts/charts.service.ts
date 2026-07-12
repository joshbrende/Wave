import { Injectable, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { TrackStatus } from '@prisma/client';
import Redis from 'ioredis';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { computeChartScore } from './chart-score';

type RecomputeResult = { snapshotId: string } | { frozen: true };

@Injectable()
export class ChartsService implements OnModuleDestroy {
  private readonly redis: Redis | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {
    if (process.env.REDIS_URL) {
      this.redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        lazyConnect: true,
      });
    }
  }

  async onModuleDestroy() {
    if (this.redis) {
      await this.redis.quit();
    }
  }

  async recompute(slug: string): Promise<RecomputeResult> {
    const chart = await this.prisma.chartDefinition.findUnique({
      where: { slug },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    if (this.redis) {
      const frozen = await this.redis.get(`chart:freeze:${slug}`);
      if (frozen) {
        return { frozen: true };
      }
    }

    const windowStart = new Date(
      Date.now() - chart.windowDays * 24 * 60 * 60 * 1000,
    );
    const playCounts = await this.prisma.playEvent.groupBy({
      by: ['trackId'],
      where: {
        counted: true,
        createdAt: {
          gte: windowStart,
        },
      },
      _count: {
        _all: true,
      },
    });
    const trackIds = playCounts.map((playCount) => playCount.trackId);
    const tracks = trackIds.length
      ? await this.prisma.track.findMany({
          where: {
            id: {
              in: trackIds,
            },
            status: TrackStatus.PUBLISHED,
          },
          select: {
            id: true,
            status: true,
          },
        })
      : [];
    const tracksById = new Map(tracks.map((track) => [track.id, track]));
    const rankedEntries = playCounts
      .filter((playCount) => tracksById.has(playCount.trackId))
      .map((playCount) => {
        const plays = playCount._count._all;

        return {
          trackId: playCount.trackId,
          score: computeChartScore({
            plays,
            saves: 0,
            completionRate: plays > 0 ? 0.5 : 0,
            shares: 0,
            avgRating: 3,
            partnerQuality: 0,
          }),
        };
      })
      .sort((a, b) => b.score - a.score)
      .map((entry, index) => ({
        ...entry,
        rank: index + 1,
      }));

    const snapshot = await this.prisma.chartSnapshot.create({
      data: {
        chartId: chart.id,
        entries: {
          create: rankedEntries,
        },
      },
      select: {
        id: true,
      },
    });
    await this.notifications.publish({
      type: 'chart.snapshot.ready',
      chartSlug: slug,
      snapshotId: snapshot.id,
    });
    const topEntry = rankedEntries[0];

    if (topEntry && tracksById.get(topEntry.trackId)?.status === TrackStatus.PUBLISHED) {
      await this.prisma.track.update({
        where: { id: topEntry.trackId },
        data: { status: TrackStatus.COMMISSION_ELIGIBLE },
      });
    }

    return { snapshotId: snapshot.id };
  }

  async latest(slug: string) {
    const chart = await this.prisma.chartDefinition.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        windowDays: true,
      },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    const snapshot = await this.prisma.chartSnapshot.findFirst({
      where: {
        chartId: chart.id,
      },
      orderBy: {
        computedAt: 'desc',
      },
      select: {
        id: true,
        computedAt: true,
        entries: {
          orderBy: {
            rank: 'asc',
          },
          select: {
            id: true,
            rank: true,
            score: true,
            track: {
              select: {
                id: true,
                title: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!snapshot) {
      throw new NotFoundException('Chart snapshot not found');
    }

    return {
      chart,
      snapshot,
    };
  }
}
