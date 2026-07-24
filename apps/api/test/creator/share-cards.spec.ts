import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ShareCardsService } from '../../src/creator/share-cards.service';

const ZERO_STATS = {
  plays7d: 0,
  trackCount: 0,
  publishedCount: 0,
  totalStreams: 0,
  totalVotes: 0,
  monthlyListeners: 0,
};

function buildCatalog(overrides: Record<string, unknown> = {}) {
  return {
    getCreatorStats: vi.fn().mockResolvedValue(ZERO_STATS),
    getCreatorTrack: vi
      .fn()
      .mockResolvedValue({ id: 'track-1', title: 'Midnight Signal', artworkUrl: null }),
    ...overrides,
  };
}

describe('ShareCardsService', () => {
  it('rejects a track share card when the track does not belong to the creator', async () => {
    const catalog = buildCatalog({
      getCreatorTrack: vi.fn().mockRejectedValue(new NotFoundException('Track not found')),
    });
    const service = new ShareCardsService(catalog as never);

    await expect(
      service.render('intruder', {
        scope: 'track',
        trackId: 'not-mine',
        metric: 'totalStreams',
        template: 'trackSpotlight',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(catalog.getCreatorStats).not.toHaveBeenCalled();
  });

  it('renders an honest-zero milestone PNG for the owning creator', async () => {
    const catalog = buildCatalog();
    const service = new ShareCardsService(catalog as never);

    const png = await service.render('creator-1', {
      scope: 'profile',
      metric: 'monthlyListeners',
      template: 'milestone',
    });

    expect(png).toBeInstanceOf(Buffer);
    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(catalog.getCreatorStats).toHaveBeenCalledWith('creator-1', undefined);
  });

  it('renders a track-scoped spotlight PNG using the owned track title', async () => {
    const catalog = buildCatalog();
    const service = new ShareCardsService(catalog as never);

    const png = await service.render('creator-1', {
      scope: 'track',
      trackId: 'track-1',
      metric: 'totalVotes',
      template: 'trackSpotlight',
    });

    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    expect(catalog.getCreatorTrack).toHaveBeenCalledWith('creator-1', 'track-1');
    expect(catalog.getCreatorStats).toHaveBeenCalledWith('creator-1', 'track-1');
  });
});
