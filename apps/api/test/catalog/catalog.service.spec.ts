import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';

describe('CatalogService.publishTrack', () => {
  it('publishes a track when the current user owns the linked creator profile', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'track-1',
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
});

describe('CatalogService creator reads', () => {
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
          },
        ]),
      },
    };
    const service = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(service.listCreatorTracks('user-1')).resolves.toEqual([
      expect.objectContaining({
        id: 'track-1',
        title: 'Neon Pulse',
        status: 'ATTRIBUTED',
      }),
    ]);
    expect(prisma.track.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { creatorId: 'creator-1' },
        orderBy: { createdAt: 'desc' },
      }),
    );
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
