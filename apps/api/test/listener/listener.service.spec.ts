import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ListenerService } from '../../src/listener/listener.service';

describe('ListenerService saves', () => {
  it('creates a save when the track is not already saved', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }),
      },
      save: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'save-1' }),
        delete: vi.fn(),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.toggleSave('user-1', 'track-1')).resolves.toEqual({
      trackId: 'track-1',
      saved: true,
    });
    expect(prisma.save.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', trackId: 'track-1' },
    });
    expect(prisma.save.delete).not.toHaveBeenCalled();
  });

  it('removes an existing save when toggled again', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }),
      },
      save: {
        findUnique: vi.fn().mockResolvedValue({ id: 'save-1' }),
        create: vi.fn(),
        delete: vi.fn().mockResolvedValue({ id: 'save-1' }),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.toggleSave('user-1', 'track-1')).resolves.toEqual({
      trackId: 'track-1',
      saved: false,
    });
    expect(prisma.save.delete).toHaveBeenCalledWith({ where: { id: 'save-1' } });
    expect(prisma.save.create).not.toHaveBeenCalled();
  });

  it('rejects saves for tracks that are not discoverable', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      save: {
        findUnique: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.toggleSave('user-1', 'track-hidden')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.save.findUnique).not.toHaveBeenCalled();
    expect(prisma.save.create).not.toHaveBeenCalled();
    expect(prisma.save.delete).not.toHaveBeenCalled();
  });

  it('lists saves for the current listener with track payloads', async () => {
    const prisma = {
      save: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'save-1', userId: 'user-1', trackId: 'track-1', createdAt: new Date('2026-01-01') },
        ]),
      },
      track: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            title: 'Saved Song',
            status: 'PUBLISHED',
            aiOrigin: true,
            outputClass: 'FULL_SONG',
            durationMs: 180_000,
            generationPlatform: { slug: 'suno', name: 'Suno' },
            partner: null,
            creator: {
              id: 'creator-1',
              verified: true,
              user: { displayName: 'Miaow' },
            },
            categories: [],
          },
        ]),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.listSaves('user-1')).resolves.toEqual([
      {
        id: 'save-1',
        trackId: 'track-1',
        createdAt: new Date('2026-01-01'),
        track: {
          id: 'track-1',
          title: 'Saved Song',
          status: 'PUBLISHED',
          aiOrigin: true,
          outputClass: 'FULL_SONG',
          durationMs: 180_000,
          generationPlatform: { slug: 'suno', name: 'Suno' },
          partner: null,
          creator: { id: 'creator-1', displayName: 'Miaow', verified: true },
          categories: [],
        },
      },
    ]);
    expect(prisma.save.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      orderBy: { createdAt: 'desc' },
    });
  });
});

describe('ListenerService ratings', () => {
  it('upserts a 1-5 rating for a track', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue({ id: 'track-1' }),
      },
      rating: {
        upsert: vi.fn().mockResolvedValue({
          id: 'rating-1',
          userId: 'user-1',
          trackId: 'track-1',
          score: 5,
        }),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.rateTrack('user-1', 'track-1', 5)).resolves.toEqual({
      trackId: 'track-1',
      score: 5,
    });
    expect(prisma.rating.upsert).toHaveBeenCalledWith({
      where: { userId_trackId: { userId: 'user-1', trackId: 'track-1' } },
      update: { score: 5 },
      create: { userId: 'user-1', trackId: 'track-1', score: 5 },
    });
  });

  it('rejects ratings for tracks that are not discoverable', async () => {
    const prisma = {
      track: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
      rating: {
        upsert: vi.fn(),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.rateTrack('user-1', 'track-hidden', 5)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.rating.upsert).not.toHaveBeenCalled();
  });

  it('rejects ratings outside 1-5', async () => {
    const prisma = {
      rating: {
        upsert: vi.fn(),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.rateTrack('user-1', 'track-1', 0)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.rateTrack('user-1', 'track-1', 6)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.rating.upsert).not.toHaveBeenCalled();
  });
});

describe('ListenerService follows', () => {
  it('creates a follow when the creator is not already followed', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      follow: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'follow-1' }),
        delete: vi.fn(),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.toggleFollow('user-1', 'creator-1')).resolves.toEqual({
      creatorProfileId: 'creator-1',
      following: true,
    });
    expect(prisma.follow.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', creatorProfileId: 'creator-1' },
    });
    expect(prisma.follow.delete).not.toHaveBeenCalled();
  });

  it('removes an existing follow when toggled again', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue({ id: 'creator-1' }),
      },
      follow: {
        findUnique: vi.fn().mockResolvedValue({ id: 'follow-1' }),
        create: vi.fn(),
        delete: vi.fn().mockResolvedValue({ id: 'follow-1' }),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.toggleFollow('user-1', 'creator-1')).resolves.toEqual({
      creatorProfileId: 'creator-1',
      following: false,
    });
    expect(prisma.follow.delete).toHaveBeenCalledWith({
      where: { id: 'follow-1' },
    });
    expect(prisma.follow.create).not.toHaveBeenCalled();
  });

  it('rejects follows for missing creator profiles', async () => {
    const prisma = {
      creatorProfile: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
      follow: {
        findUnique: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.toggleFollow('user-1', 'creator-missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.follow.findUnique).not.toHaveBeenCalled();
    expect(prisma.follow.create).not.toHaveBeenCalled();
    expect(prisma.follow.delete).not.toHaveBeenCalled();
  });

  it('lists follows for the current listener with creator payloads', async () => {
    const prisma = {
      follow: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'follow-1',
            userId: 'user-1',
            creatorProfileId: 'creator-1',
            createdAt: new Date('2026-01-02'),
          },
        ]),
      },
      creatorProfile: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'creator-1',
            verified: true,
            bio: 'Demo creator',
            user: { displayName: 'Miaow', email: 'miaow@demo.local' },
          },
        ]),
      },
    };
    const service = new ListenerService(prisma as never);

    await expect(service.listFollows('user-1')).resolves.toEqual([
      {
        id: 'follow-1',
        creatorProfileId: 'creator-1',
        createdAt: new Date('2026-01-02'),
        creator: {
          id: 'creator-1',
          displayName: 'Miaow',
          email: 'miaow@demo.local',
          verified: true,
          bio: 'Demo creator',
        },
      },
    ]);
    expect(prisma.follow.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      orderBy: { createdAt: 'desc' },
    });
  });
});
