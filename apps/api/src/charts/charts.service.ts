import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { TrackStatus } from '@prisma/client';
import { CacheService } from '../cache/cache.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { computeChartScore } from './chart-score';
import { FreezeStore } from './freeze-store.service';

type RecomputeResult = { snapshotId: string } | { frozen: true };
const DISCOVERABLE_TRACK_STATUSES = [
  TrackStatus.PUBLISHED,
  TrackStatus.COMMISSION_ELIGIBLE,
  TrackStatus.COMMISSIONED,
  TrackStatus.COMMISSION_RELEASED,
];

@Injectable()
export class ChartsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly freezeStore?: FreezeStore,
    @Optional() private readonly cache?: CacheService,
  ) {}

  async recompute(slug: string): Promise<RecomputeResult> {
    const chart = await this.prisma.chartDefinition.findUnique({
      where: { slug },
    });

    if (!chart) {
      throw new NotFoundException('Chart not found');
    }

    if (await this.freezeStore?.isFrozen(slug)) {
      return { frozen: true };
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
    const [tracks, saveCounts, ratingAvgs] = await Promise.all([
      trackIds.length
        ? this.prisma.track.findMany({
            where: {
              id: {
                in: trackIds,
              },
              status: { in: DISCOVERABLE_TRACK_STATUSES },
            },
            select: {
              id: true,
              status: true,
            },
          })
        : Promise.resolve([]),
      trackIds.length
        ? this.prisma.save.groupBy({
            by: ['trackId'],
            where: {
              trackId: { in: trackIds },
              createdAt: { gte: windowStart },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
      trackIds.length
        ? this.prisma.rating.groupBy({
            by: ['trackId'],
            where: { trackId: { in: trackIds } },
            _avg: { score: true },
          })
        : Promise.resolve([]),
    ]);
    const tracksById = new Map(tracks.map((track) => [track.id, track]));
    const savesByTrack = new Map(
      saveCounts.map((row) => [row.trackId, row._count._all]),
    );
    const ratingByTrack = new Map(
      ratingAvgs.map((row) => [row.trackId, row._avg.score ?? 3]),
    );
    const rankedEntries = playCounts
      .filter((playCount) => tracksById.has(playCount.trackId))
      .map((playCount) => {
        const plays = playCount._count._all;
        const saves = savesByTrack.get(playCount.trackId) ?? 0;
        const avgRating = ratingByTrack.get(playCount.trackId) ?? 3;

        return {
          trackId: playCount.trackId,
          score: computeChartScore({
            plays,
            saves,
            completionRate: plays > 0 ? 0.5 : 0,
            shares: 0,
            avgRating,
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

    await this.cache?.invalidateTags(['charts', `charts:${slug}`]);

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
            where: {
              track: {
                status: { in: DISCOVERABLE_TRACK_STATUSES },
              },
            },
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
