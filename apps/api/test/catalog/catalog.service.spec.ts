import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';

describe('CatalogService.publishTrack', () => {
  it('publishes a track when the current user owns the linked creator profile', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'track-1',
          status: 'ATTRIBUTED',
          title: 'Neon Pulse',
          objectKey: 'uploads/track-1.mp3',
          outputClass: 'FULL_SONG',
          generationPlatformId: 'platform-1',
          artworkObjectKey: 'artwork/track-1.png',
          releaseYear: 2024,
          generationPlatform: { slug: 'suno' },
          categories: [{ categoryId: 'cat-1' }],
          creator: { userId: 'user-1' },
        }),
        update: vi.fn().mockResolvedValue({
          id: 'track-1',
          status: 'PUBLISHED',
          aiOrigin: true,
        }),
      },
    };
    const notifications = { publish: vi.fn() };
    const service = new CatalogService(prisma as never, notifications as never);

    await expect(
      service.publishTrack('track-1', { id: 'user-1', roles: ['CREATOR'] }),
    ).resolves.toEqual({
      id: 'track-1',
      status: 'PUBLISHED',
      aiOrigin: true,
    });
    expect(prisma.track.update).toHaveBeenCalledWith({
      where: { id: 'track-1' },
      data: { status: 'PUBLISHED', aiOrigin: true },
      select: { id: true, status: true, aiOrigin: true },
    });
    expect(notifications.publish).toHaveBeenCalledWith({
      type: 'track.published',
      trackId: 'track-1',
    });
  });

  it('publishes a track for admins even when they do not own the creator profile', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'track-1',
          status: 'ATTRIBUTED',
          title: 'Neon Pulse',
          objectKey: 'uploads/track-1.mp3',
          outputClass: 'FULL_SONG',
          generationPlatformId: 'platform-1',
          artworkObjectKey: 'artwork/track-1.png',
          releaseYear: 2024,
          generationPlatform: { slug: 'suno' },
          categories: [{ categoryId: 'cat-1' }],
          creator: { userId: 'creator-user' },
        }),
        update: vi.fn().mockResolvedValue({
          id: 'track-1',
          status: 'PUBLISHED',
          aiOrigin: true,
        }),
      },
    };
    const notifications = { publish: vi.fn() };
    const service = new CatalogService(prisma as never, notifications as never);

    await expect(
      service.publishTrack('track-1', { id: 'admin-user', roles: ['ADMIN'] }),
    ).resolves.toMatchObject({ status: 'PUBLISHED', aiOrigin: true });
  });

  it('rejects users who neither own the creator profile nor have admin role', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'track-1',
          status: 'ATTRIBUTED',
          creator: { userId: 'creator-user' },
        }),
        update: vi.fn(),
      },
    };
    const notifications = { publish: vi.fn() };
    const service = new CatalogService(prisma as never, notifications as never);

    await expect(
      service.publishTrack('track-1', { id: 'other-user', roles: ['CREATOR'] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.track.update).not.toHaveBeenCalled();
    expect(notifications.publish).not.toHaveBeenCalled();
  });

  it('returns not found when the track does not exist', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn(),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      service.publishTrack('missing', { id: 'admin-user', roles: ['ADMIN'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects publishing tracks that are not attributed yet', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'track-1',
          status: 'UNCLAIMED',
          creator: { userId: 'user-1' },
        }),
        update: vi.fn(),
      },
    };
    const notifications = { publish: vi.fn() };
    const service = new CatalogService(prisma as never, notifications as never);

    await expect(
      service.publishTrack('track-1', { id: 'user-1', roles: ['CREATOR'] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.track.update).not.toHaveBeenCalled();
    expect(notifications.publish).not.toHaveBeenCalled();
  });
});

describe('CatalogService creator reads', () => {
  it('summarizes seven-day plays and catalog counts for the current creator', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-12T20:00:00.000Z'));
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      playEvent: {
        count: vi.fn().mockResolvedValue(8),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      track: {
        count: vi.fn().mockResolvedValueOnce(5).mockResolvedValueOnce(2),
      },
      trackVote: {
        count: vi.fn().mockResolvedValue(0),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorStats('user-1')).resolves.toEqual({
      plays7d: 8,
      trackCount: 5,
      publishedCount: 2,
      totalStreams: 8,
      totalVotes: 0,
      monthlyListeners: 0,
    });
    expect(prisma.playEvent.count).toHaveBeenNthCalledWith(1, {
      where: {
        counted: true,
        createdAt: { gte: new Date('2026-07-05T20:00:00.000Z') },
        track: { creatorId: 'creator-1' },
      },
    });
    expect(prisma.track.count).toHaveBeenNthCalledWith(1, {
      where: { creatorId: 'creator-1' },
    });
    expect(prisma.track.count).toHaveBeenNthCalledWith(2, {
      where: { creatorId: 'creator-1', status: 'PUBLISHED' },
    });
    vi.useRealTimers();
  });

  it('returns zero stats when the user has no creator profile', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      playEvent: {
        count: vi.fn(),
      },
      track: {
        count: vi.fn(),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorStats('listener-1')).resolves.toEqual({
      plays7d: 0,
      trackCount: 0,
      publishedCount: 0,
      totalStreams: 0,
      totalVotes: 0,
      monthlyListeners: 0,
    });
    expect(prisma.playEvent.count).not.toHaveBeenCalled();
    expect(prisma.track.count).not.toHaveBeenCalled();
  });

  it('summarizes creator payout ledger totals by status without counting null refs', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      payoutLedgerEntry: {
        groupBy: vi.fn().mockResolvedValue([
          { status: 'PENDING', _sum: { amountCents: 1250 } },
          { status: 'PAID', _sum: { amountCents: 4000 } },
        ]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorPayouts('user-1')).resolves.toEqual({
      totals: {
        PENDING: 1250,
        PAYABLE: 0,
        PAID: 4000,
        HELD: 0,
        REFUNDED: 0,
      },
    });
    expect(prisma.payoutLedgerEntry.groupBy).toHaveBeenCalledWith({
      by: ['status'],
      where: {
        beneficiary: 'creator',
        beneficiaryRef: { in: ['user-1', 'creator-1'] },
      },
      _sum: { amountCents: true },
    });
  });

  it('falls back to user-scoped creator payout entries without a creator profile', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      payoutLedgerEntry: {
        groupBy: vi.fn().mockResolvedValue([]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getCreatorPayouts('user-1')).resolves.toEqual({
      totals: {
        PENDING: 0,
        PAYABLE: 0,
        PAID: 0,
        HELD: 0,
        REFUNDED: 0,
      },
    });
    expect(prisma.payoutLedgerEntry.groupBy).toHaveBeenCalledWith({
      by: ['status'],
      where: {
        beneficiary: 'creator',
        beneficiaryRef: { in: ['user-1'] },
      },
      _sum: { amountCents: true },
    });
  });

  it('lists tracks for the current user creator profile', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            title: 'Neon Pulse',
            status: 'ATTRIBUTED',
            aiOrigin: true,
            createdAt: new Date('2026-07-12T00:00:00.000Z'),
            partner: null,
            categories: [],
          },
        ]),
      },
      commissionCampaign: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.listCreatorTracks('user-1')).resolves.toEqual([
      expect.objectContaining({
        id: 'track-1',
        title: 'Neon Pulse',
        status: 'ATTRIBUTED',
        commission: null,
      }),
    ]);
    expect(prisma.track.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { creatorId: 'creator-1' },
        orderBy: { createdAt: 'desc' },
      }),
    );
    expect(prisma.commissionCampaign.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { trackId: { in: ['track-1'] } },
      }),
    );
  });

  it('returns lyrics, releaseYear, and a signed artworkUrl for creator tracks that have them saved', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            title: 'Neon Pulse',
            status: 'ATTRIBUTED',
            aiOrigin: true,
            createdAt: new Date('2026-07-12T00:00:00.000Z'),
            lyrics: 'Verse one\nChorus',
            releaseYear: 2024,
            artworkObjectKey: 'artwork/track-1.png',
            generationPlatform: { slug: 'suno', name: 'Suno', logoObjectKey: null },
            partner: null,
            categories: [],
          },
          {
            id: 'track-2',
            title: 'Warehouse Dawn',
            status: 'ATTRIBUTED',
            aiOrigin: true,
            createdAt: new Date('2026-07-11T00:00:00.000Z'),
            lyrics: null,
            releaseYear: null,
            artworkObjectKey: null,
            generationPlatform: { slug: 'suno', name: 'Suno', logoObjectKey: null },
            partner: null,
            categories: [],
          },
        ]),
      },
      commissionCampaign: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const tracks = await service.listCreatorTracks('user-1');

    expect(tracks[0]).toEqual(
      expect.objectContaining({
        id: 'track-1',
        lyrics: 'Verse one\nChorus',
        releaseYear: 2024,
        artworkUrl: expect.stringContaining('key=artwork%2Ftrack-1.png'),
      }),
    );
    expect(tracks[1]).toEqual(
      expect.objectContaining({
        id: 'track-2',
        lyrics: null,
        releaseYear: null,
        artworkUrl: null,
      }),
    );
    expect(prisma.track.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          lyrics: true,
          releaseYear: true,
          artworkObjectKey: true,
        }),
      }),
    );
  });

  it('returns lyrics, releaseYear, and a signed artworkUrl from getCreatorTrack', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            title: 'Neon Pulse',
            status: 'ATTRIBUTED',
            aiOrigin: true,
            createdAt: new Date('2026-07-12T00:00:00.000Z'),
            lyrics: 'verse one\nchorus',
            releaseYear: 2024,
            artworkObjectKey: 'artwork/track-1.png',
            generationPlatform: { slug: 'suno', name: 'Suno', logoObjectKey: null },
            partner: null,
            categories: [],
          },
        ]),
      },
      commissionCampaign: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const single = await service.getCreatorTrack('user-1', 'track-1');
    expect(single).toEqual(
      expect.objectContaining({
        lyrics: 'verse one\nchorus',
        releaseYear: 2024,
        artworkUrl: expect.stringContaining('key=artwork%2Ftrack-1.png'),
      }),
    );
  });

  it('redacts winner name on creator library commission summary before release', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            title: 'Neon Pulse',
            status: 'COMMISSIONED',
            aiOrigin: true,
            createdAt: new Date('2026-07-12T00:00:00.000Z'),
            partner: null,
            categories: [],
          },
          {
            id: 'track-2',
            title: 'Warehouse Dawn',
            status: 'COMMISSION_RELEASED',
            aiOrigin: true,
            createdAt: new Date('2026-07-11T00:00:00.000Z'),
            partner: null,
            categories: [],
          },
        ]),
      },
      commissionCampaign: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'campaign-1',
            trackId: 'track-1',
            status: 'artist_confirmed',
            winnerShortlist: { displayName: 'Secret Artist' },
          },
          {
            id: 'campaign-2',
            trackId: 'track-2',
            status: 'released',
            winnerShortlist: { displayName: 'Artist B' },
          },
        ]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const tracks = await service.listCreatorTracks('user-1');

    expect(tracks[0]?.commission).toEqual({
      campaignId: 'campaign-1',
      status: 'artist_confirmed',
      badge: 'commissioned_tba',
    });
    expect(tracks[0]?.commission).not.toHaveProperty('winnerDisplayName');
    expect(tracks[1]?.commission).toEqual({
      campaignId: 'campaign-2',
      status: 'released',
      badge: 'released',
      winnerDisplayName: 'Artist B',
    });
  });

  it('returns no library tracks when the user has no creator profile', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      track: {
        findMany: vi.fn(),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.listCreatorTracks('listener-1')).resolves.toEqual([]);
    expect(prisma.track.findMany).not.toHaveBeenCalled();
  });

  it('lists the recent unclaimed creator inbox', async () => {
    const prisma = {
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-2',
            title: 'Warehouse Dawn',
            status: 'UNCLAIMED',
            aiOrigin: true,
            partner: { name: 'Arcade FM', brandingName: 'Arcade' },
            createdAt: new Date('2026-07-12T00:00:00.000Z'),
          },
        ]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.listCreatorInbox()).resolves.toEqual([
      expect.objectContaining({
        id: 'track-2',
        title: 'Warehouse Dawn',
        status: 'UNCLAIMED',
      }),
    ]);
    expect(prisma.track.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'UNCLAIMED' },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
  });
});

describe('CatalogService public catalog reads', () => {
  it('lists discoverable tracks by category and search query', async () => {
    const prisma = {
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            title: 'Neon Pulse',
            status: 'PUBLISHED',
            aiOrigin: true,
            outputClass: 'FULL_SONG',
            durationMs: 180000,
            generationPlatform: { slug: 'suno', name: 'Suno' },
            partner: { id: 'partner-1', name: 'Arcade FM', brandingName: 'Arcade' },
            creator: {
              id: 'creator-1',
              verified: true,
              user: { id: 'user-1', displayName: 'Mira' },
            },
            categories: [
              { category: { id: 'cat-1', slug: 'synthwave', name: 'Synthwave' } },
            ],
          },
        ]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await service.listPublishedTracks({
      category: 'synthwave',
      q: 'neon',
      limit: 5,
    });

    expect(result).toEqual([
      expect.objectContaining({
        id: 'track-1',
        title: 'Neon Pulse',
        status: 'PUBLISHED',
        aiOrigin: true,
        outputClass: 'FULL_SONG',
        generationPlatform: { slug: 'suno', name: 'Suno' },
      }),
    ]);
    expect(result[0]).toEqual(
      expect.objectContaining({
        creator: {
          id: 'creator-1',
          displayName: 'Mira',
          verified: true,
        },
        partner: {
          id: 'partner-1',
          name: 'Arcade',
          slug: undefined,
        },
      }),
    );
    expect(result[0].creator).not.toHaveProperty('userId');
    expect(result[0].partner).not.toHaveProperty('legalName');
    expect(prisma.track.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: {
            in: [
              'PUBLISHED',
              'COMMISSION_ELIGIBLE',
              'COMMISSIONED',
              'COMMISSION_RELEASED',
            ],
          },
          title: { contains: 'neon', mode: 'insensitive' },
          categories: {
            some: {
              category: { slug: 'synthwave' },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    );
  });

  it('keeps commissioned track detail artist-safe before release', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'track-1',
          title: 'Neon Pulse',
          status: 'COMMISSIONED',
          aiOrigin: true,
          outputClass: 'FULL_SONG',
          durationMs: 180000,
          generationPlatform: { slug: 'suno', name: 'Suno' },
          partner: { id: 'partner-1', name: 'Arcade FM', brandingName: 'Arcade' },
          creator: {
            id: 'creator-1',
            verified: true,
            user: { id: 'secret-user-1', displayName: 'Mira' },
          },
          categories: [
            { category: { id: 'cat-1', slug: 'synthwave', name: 'Synthwave' } },
          ],
        }),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await service.getPublishedTrack('track-1');

    expect(result.creator).not.toHaveProperty('userId');
    expect(result.partner).not.toHaveProperty('legalName');
    expect(result).toEqual(
      expect.objectContaining({
        status: 'COMMISSIONED',
        creator: {
          id: 'creator-1',
          displayName: 'Mira',
          verified: true,
        },
      }),
    );
  });

  it('loads public track detail only for discoverable statuses', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'track-1',
          title: 'Neon Pulse',
          status: 'COMMISSION_ELIGIBLE',
          aiOrigin: true,
          outputClass: 'FULL_SONG',
          durationMs: 180000,
          generationPlatform: { slug: 'suno', name: 'Suno' },
          partner: { id: 'partner-1', name: 'Arcade FM', brandingName: 'Arcade' },
          creator: {
            id: 'creator-1',
            verified: true,
            user: { id: 'user-1', displayName: 'Mira' },
          },
          categories: [
            { category: { id: 'cat-1', slug: 'synthwave', name: 'Synthwave' } },
          ],
        }),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getPublishedTrack('track-1')).resolves.toEqual(
      expect.objectContaining({
        id: 'track-1',
        status: 'COMMISSION_ELIGIBLE',
      }),
    );
    expect(prisma.track.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'track-1',
          status: {
            in: [
              'PUBLISHED',
              'COMMISSION_ELIGIBLE',
              'COMMISSIONED',
              'COMMISSION_RELEASED',
            ],
          },
        },
      }),
    );
  });

  it('returns not found for missing or unpublished track detail', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.getPublishedTrack('track-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
