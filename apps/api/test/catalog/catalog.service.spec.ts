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
