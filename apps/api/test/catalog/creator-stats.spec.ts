import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';

function buildPrisma(overrides: Record<string, unknown> = {}) {
  return {
    creatorProfile: {
      findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
    },
    track: {
      findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }),
      count: vi.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(2),
    },
    playEvent: {
      count: vi.fn().mockResolvedValueOnce(8).mockResolvedValueOnce(40),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    trackVote: {
      count: vi.fn().mockResolvedValue(0),
    },
    ...overrides,
  };
}

describe('CatalogService.getCreatorStats aggregation', () => {
  it('returns totalStreams, totalVotes, and monthlyListeners alongside existing counters', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-24T00:00:00.000Z'));

    const prisma = buildPrisma({
      playEvent: {
        count: vi.fn().mockResolvedValueOnce(8).mockResolvedValueOnce(40),
        groupBy: vi.fn().mockResolvedValue([
          { userId: 'user-1', deviceHash: null },
          { userId: 'user-1', deviceHash: 'device-a' },
          { userId: null, deviceHash: 'device-b' },
          { userId: null, deviceHash: 'device-b' },
          { userId: null, deviceHash: null },
        ]),
      },
      trackVote: {
        count: vi.fn().mockResolvedValue(12),
      },
    });
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorStats('user-1')).resolves.toEqual({
      plays7d: 8,
      trackCount: 5,
      publishedCount: 2,
      totalStreams: 40,
      totalVotes: 12,
      monthlyListeners: 2,
    });

    expect(prisma.playEvent.count).toHaveBeenNthCalledWith(1, {
      where: {
        counted: true,
        createdAt: { gte: new Date('2026-07-17T00:00:00.000Z') },
        track: { creatorId: 'creator-1' },
      },
    });
    expect(prisma.playEvent.count).toHaveBeenNthCalledWith(2, {
      where: {
        counted: true,
        track: { creatorId: 'creator-1' },
      },
    });
    expect(prisma.trackVote.count).toHaveBeenCalledWith({
      where: { track: { creatorId: 'creator-1' } },
    });
    expect(prisma.playEvent.groupBy).toHaveBeenCalledWith({
      by: ['userId', 'deviceHash'],
      where: {
        counted: true,
        createdAt: { gte: new Date('2026-06-24T00:00:00.000Z') },
        track: { creatorId: 'creator-1' },
      },
    });

    vi.useRealTimers();
  });

  it('scopes every aggregate to a single creator-owned track when trackId is provided', async () => {
    const prisma = buildPrisma();
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await service.getCreatorStats('user-1', 'track-1');

    expect(prisma.track.findFirst).toHaveBeenCalledWith({
      where: { id: 'track-1', creatorId: 'creator-1' },
      select: { id: true },
    });
    expect(prisma.track.count).toHaveBeenNthCalledWith(1, {
      where: { id: 'track-1', creatorId: 'creator-1' },
    });
    expect(prisma.trackVote.count).toHaveBeenCalledWith({
      where: { track: { id: 'track-1', creatorId: 'creator-1' } },
    });
  });

  it('throws not found when trackId does not belong to the current creator', async () => {
    const prisma = buildPrisma({
      track: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn(),
      },
    });
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorStats('user-1', 'not-mine')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.track.count).not.toHaveBeenCalled();
  });

  it('returns honest zeros for every field when the user has no creator profile', async () => {
    const prisma = buildPrisma({
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    });
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorStats('listener-1')).resolves.toEqual({
      plays7d: 0,
      trackCount: 0,
      publishedCount: 0,
      totalStreams: 0,
      totalVotes: 0,
      monthlyListeners: 0,
    });
    expect(prisma.track.findFirst).not.toHaveBeenCalled();
  });
});
