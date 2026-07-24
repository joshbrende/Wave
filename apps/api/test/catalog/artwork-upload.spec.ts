import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogUploadService } from '../../src/catalog/catalog-upload.service';

const creator = { id: 'user-1', roles: ['CREATOR'] as const };
const trackId = 'track-1';

function createService(overrides?: {
  track?: {
    id: string;
    status: string;
    creator: { id: string; userId: string } | null;
  } | null;
  exists?: boolean;
}) {
  const prisma = {
    track: {
      findUnique: vi.fn().mockResolvedValue(
        overrides && 'track' in overrides
          ? overrides.track
          : {
              id: trackId,
              status: 'ATTRIBUTED',
              creator: { id: 'creator-1', userId: 'user-1' },
            },
      ),
      update: vi.fn().mockResolvedValue({
        id: trackId,
        artworkObjectKey: 'creators/creator-1/track-1/artwork',
        status: 'ATTRIBUTED',
      }),
    },
  };
  const storage = {
    getSignedPutUrl: vi.fn().mockResolvedValue('http://upload.test/signed'),
    objectExists: vi.fn().mockResolvedValue(overrides?.exists ?? true),
    getObject: vi.fn().mockResolvedValue(Buffer.from('artwork')),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  const scanner = {
    scanBytes: vi.fn().mockResolvedValue({ clean: true }),
  };

  return {
    service: new CatalogUploadService(prisma as never, storage as never, scanner as never),
    prisma,
    storage,
  };
}

describe('CatalogUploadService.artworkIntent', () => {
  it('returns a signed upload URL for an accepted image content type', async () => {
    const { service, storage } = createService();

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'image/png', byteSize: 2048 }),
    ).resolves.toEqual({
      trackId,
      uploadUrl: 'http://upload.test/signed',
      objectKey: expect.stringMatching(/\/artwork$/),
      expiresAt: expect.any(String),
      maxBytes: 10_485_760,
      accept: ['image/jpeg', 'image/png', 'image/webp'],
    });

    expect(storage.getSignedPutUrl).toHaveBeenCalledWith(
      'creators/creator-1/track-1/artwork',
      'image/png',
      900,
    );
  });

  it('rejects audio/mpeg', async () => {
    const { service } = createService();

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'audio/mpeg' }),
    ).rejects.toThrow(/image/i);
  });

  it('rejects unsupported content type with a BadRequestException', async () => {
    const { service } = createService();

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'audio/mpeg' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects oversized artwork', async () => {
    const { service } = createService();

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'image/png', byteSize: 10_485_761 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects when the track does not exist', async () => {
    const { service } = createService({ track: null });

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'image/png' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects when the user is neither the owner nor an admin', async () => {
    const { service } = createService({
      track: { id: trackId, status: 'ATTRIBUTED', creator: { id: 'creator-1', userId: 'someone-else' } },
    });

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'image/png' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an admin to set artwork for another creator track', async () => {
    const { service } = createService({
      track: { id: trackId, status: 'ATTRIBUTED', creator: { id: 'creator-1', userId: 'someone-else' } },
    });

    await expect(
      service.artworkIntent({ id: 'admin-1', roles: ['ADMIN'] }, trackId, { contentType: 'image/png' }),
    ).resolves.toMatchObject({ trackId });
  });

  it('rejects when the track is not attributed', async () => {
    const { service } = createService({
      track: { id: trackId, status: 'PUBLISHED', creator: { id: 'creator-1', userId: 'user-1' } },
    });

    await expect(
      service.artworkIntent(creator, trackId, { contentType: 'image/png' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('CatalogUploadService.confirmArtwork', () => {
  it('sets artworkObjectKey when object exists', async () => {
    const { service } = createService();

    const result = await service.confirmArtwork(trackId, creator);

    expect(result.artworkObjectKey).toMatch(/\/artwork$/);
  });

  it('updates the track with the expected artwork object key', async () => {
    const { service, prisma, storage } = createService();

    await service.confirmArtwork(trackId, creator);

    expect(storage.objectExists).toHaveBeenCalledWith('creators/creator-1/track-1/artwork');
    expect(prisma.track.update).toHaveBeenCalledWith({
      where: { id: trackId },
      data: { artworkObjectKey: 'creators/creator-1/track-1/artwork' },
      select: { id: true, artworkObjectKey: true, status: true },
    });
  });

  it('requires the uploaded object to exist', async () => {
    const { service, prisma } = createService({ exists: false });

    await expect(service.confirmArtwork(trackId, creator)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects when the track does not exist', async () => {
    const { service } = createService({ track: null });

    await expect(service.confirmArtwork(trackId, creator)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects when the user is neither the owner nor an admin', async () => {
    const { service } = createService({
      track: { id: trackId, status: 'ATTRIBUTED', creator: { id: 'creator-1', userId: 'someone-else' } },
    });

    await expect(service.confirmArtwork(trackId, creator)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an admin to confirm artwork for another creator track', async () => {
    const { service } = createService({
      track: { id: trackId, status: 'ATTRIBUTED', creator: { id: 'creator-1', userId: 'someone-else' } },
    });

    await expect(
      service.confirmArtwork(trackId, { id: 'admin-1', roles: ['ADMIN'] }),
    ).resolves.toMatchObject({ artworkObjectKey: expect.stringMatching(/\/artwork$/) });
  });

  it('rejects when the track is not attributed', async () => {
    const { service } = createService({
      track: { id: trackId, status: 'PUBLISHED', creator: { id: 'creator-1', userId: 'user-1' } },
    });

    await expect(service.confirmArtwork(trackId, creator)).rejects.toBeInstanceOf(BadRequestException);
  });
});
