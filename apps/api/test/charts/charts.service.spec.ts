import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChartsService } from '../../src/charts/charts.service';

describe('ChartsService', () => {
  const prisma = {
    chartDefinition: {
      findUnique: vi.fn(),
    },
    playEvent: {
      groupBy: vi.fn(),
    },
    save: {
      groupBy: vi.fn(),
    },
    rating: {
      groupBy: vi.fn(),
    },
    track: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
    chartSnapshot: {
      create: vi.fn(),
    },
  };
  const notifications = {
    publish: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.REDIS_URL;
    prisma.save.groupBy.mockResolvedValue([]);
    prisma.rating.groupBy.mockResolvedValue([]);
  });

  it('recomputes a ranked snapshot from counted plays and window saves', async () => {
    prisma.chartDefinition.findUnique.mockResolvedValue({
      id: 'chart-global',
      slug: 'global',
      name: 'Global',
      windowDays: 7,
    });
    prisma.playEvent.groupBy.mockResolvedValue([
      { trackId: 'track-low', _count: { _all: 2 } },
      { trackId: 'track-high', _count: { _all: 5 } },
    ]);
    prisma.save.groupBy.mockResolvedValue([
      { trackId: 'track-high', _count: { _all: 2 } },
    ]);
    prisma.rating.groupBy.mockResolvedValue([
      { trackId: 'track-high', _avg: { score: 4 } },
      { trackId: 'track-low', _avg: { score: 3 } },
    ]);
    prisma.track.findMany.mockResolvedValue([
      { id: 'track-low', status: 'PUBLISHED' },
      { id: 'track-high', status: 'PUBLISHED' },
    ]);
    prisma.chartSnapshot.create.mockResolvedValue({ id: 'snapshot-1' });

    const service = new ChartsService(prisma as never, notifications as never);

    await expect(service.recompute('global')).resolves.toEqual({
      snapshotId: 'snapshot-1',
    });

    expect(prisma.playEvent.groupBy).toHaveBeenCalledWith({
      by: ['trackId'],
      where: {
        counted: true,
        createdAt: {
          gte: expect.any(Date),
        },
      },
      _count: {
        _all: true,
      },
    });
    expect(prisma.save.groupBy).toHaveBeenCalledWith({
      by: ['trackId'],
      where: {
        trackId: { in: ['track-low', 'track-high'] },
        createdAt: { gte: expect.any(Date) },
      },
      _count: { _all: true },
    });
    expect(prisma.track.findMany).toHaveBeenCalledWith({
      where: {
        id: {
          in: ['track-low', 'track-high'],
        },
        status: {
          in: [
            'PUBLISHED',
            'COMMISSION_ELIGIBLE',
            'COMMISSIONED',
            'COMMISSION_RELEASED',
          ],
        },
      },
      select: {
        id: true,
        status: true,
      },
    });
    // track-high: plays 5, saves 2, avgRating 4 → eng 6.25+10=16.25, quality 32 → 48.25
    // track-low: plays 2, saves 0, avgRating 3 → eng 2.5, quality 24 → 26.5
    expect(prisma.chartSnapshot.create).toHaveBeenCalledWith({
      data: {
        chartId: 'chart-global',
        entries: {
          create: [
            { trackId: 'track-high', rank: 1, score: 48.25 },
            { trackId: 'track-low', rank: 2, score: 26.5 },
          ],
        },
      },
      select: {
        id: true,
      },
    });
    expect(prisma.track.update).toHaveBeenCalledWith({
      where: { id: 'track-high' },
      data: { status: 'COMMISSION_ELIGIBLE' },
    });
    expect(notifications.publish).toHaveBeenCalledWith({
      type: 'chart.snapshot.ready',
      chartSlug: 'global',
      snapshotId: 'snapshot-1',
    });
  });

  it('skips recompute when the shared freeze store has frozen the chart', async () => {
    prisma.chartDefinition.findUnique.mockResolvedValue({
      id: 'chart-global',
      slug: 'global',
      name: 'Global',
      windowDays: 7,
    });
    const freezeStore = {
      isFrozen: vi.fn().mockResolvedValue(true),
    };
    const service = new ChartsService(
      prisma as never,
      notifications as never,
      freezeStore as never,
    );

    await expect(service.recompute('global')).resolves.toEqual({ frozen: true });

    expect(freezeStore.isFrozen).toHaveBeenCalledWith('global');
    expect(prisma.chartSnapshot.create).not.toHaveBeenCalled();
    expect(notifications.publish).not.toHaveBeenCalled();
  });

  it('loads latest snapshots with only discoverable track entries', async () => {
    const localPrisma = {
      chartDefinition: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'chart-global',
          slug: 'global',
          name: 'Global',
          windowDays: 7,
        }),
      },
      chartSnapshot: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'snapshot-1',
          computedAt: new Date('2026-07-13T00:00:00.000Z'),
          entries: [
            {
              id: 'entry-1',
              rank: 1,
              score: 12,
              track: { id: 'track-1', title: 'Neon Pulse', status: 'PUBLISHED' },
            },
          ],
        }),
      },
    };
    const service = new ChartsService(localPrisma as never, notifications as never);

    await expect(service.latest('global')).resolves.toMatchObject({
      snapshot: {
        entries: [
          {
            id: 'entry-1',
            track: { id: 'track-1', status: 'PUBLISHED' },
          },
        ],
      },
    });
    expect(localPrisma.chartSnapshot.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          entries: expect.objectContaining({
            where: {
              track: {
                status: {
                  in: [
                    'PUBLISHED',
                    'COMMISSION_ELIGIBLE',
                    'COMMISSIONED',
                    'COMMISSION_RELEASED',
                  ],
                },
              },
            },
          }),
        }),
      }),
    );
  });
});
