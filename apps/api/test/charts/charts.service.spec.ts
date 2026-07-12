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
  });

  it('recomputes a ranked snapshot from counted plays', async () => {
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
    expect(prisma.track.findMany).toHaveBeenCalledWith({
      where: {
        id: {
          in: ['track-low', 'track-high'],
        },
        status: 'PUBLISHED',
      },
      select: {
        id: true,
        status: true,
      },
    });
    expect(prisma.chartSnapshot.create).toHaveBeenCalledWith({
      data: {
        chartId: 'chart-global',
        entries: {
          create: [
            { trackId: 'track-high', rank: 1, score: 30.25 },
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
});
