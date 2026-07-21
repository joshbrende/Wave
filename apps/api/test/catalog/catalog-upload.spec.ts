import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogUploadService } from '../../src/catalog/catalog-upload.service';

const creator = { id: 'user-1', roles: ['CREATOR'] as const };

function createService(overrides?: {
  creatorProfile?: { id: string; userId: string } | null;
  platform?: { id: string } | null;
  track?: {
    id: string;
    creator: { userId: string } | null;
    objectKey: string | null;
  } | null;
  exists?: boolean;
  scan?: { clean: boolean; detail?: string };
}) {
  const prisma = {
    creatorProfile: {
      findUnique: vi.fn().mockResolvedValue(
        overrides && 'creatorProfile' in overrides
          ? overrides.creatorProfile
          : { id: 'creator-1', userId: 'user-1' },
      ),
    },
    generationPlatform: {
      findUnique: vi.fn().mockResolvedValue(overrides?.platform ?? { id: 'platform-draft' }),
    },
    track: {
      create: vi.fn().mockResolvedValue({ id: 'track-1' }),
      findUnique: vi.fn().mockResolvedValue(
        overrides?.track ?? {
          id: 'track-1',
          status: 'ATTRIBUTED',
          creator: { userId: 'user-1' },
          objectKey: 'creators/creator-1/track-1/audio',
        },
      ),
      update: vi.fn().mockResolvedValue({
        id: 'track-1',
        title: 'Neon Pulse',
        status: 'ATTRIBUTED',
      }),
    },
    audioAnalysisJob: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 'job-1' }),
    },
    trackAudioProfile: {
      upsert: vi.fn().mockResolvedValue({ id: 'profile-1' }),
    },
  };
  const storage = {
    getSignedPutUrl: vi.fn().mockResolvedValue('http://upload.test/signed'),
    objectExists: vi.fn().mockResolvedValue(overrides?.exists ?? true),
    getObject: vi.fn().mockResolvedValue(Buffer.from('audio')),
    deleteObject: vi.fn().mockResolvedValue(undefined),
  };
  const scanner = {
    scanBytes: vi.fn().mockResolvedValue(overrides?.scan ?? { clean: true }),
  };

  return {
    service: new CatalogUploadService(prisma as never, storage as never, scanner as never),
    prisma,
    storage,
    scanner,
  };
}

describe('CatalogUploadService.uploadIntent', () => {
  it('creates an attributed wave draft with a signed upload URL', async () => {
    const { service, prisma, storage } = createService();

    await expect(
      service.uploadIntent(creator, { contentType: 'audio/mpeg', byteSize: 1024 }),
    ).resolves.toEqual({
      trackId: expect.any(String),
      uploadUrl: 'http://upload.test/signed',
      objectKey: expect.stringMatching(/^creators\/creator-1\/.+\/audio$/),
      expiresAt: expect.any(String),
      maxBytes: 52_428_800,
      accept: ['audio/mpeg', 'audio/wav', 'audio/flac', 'audio/mp4'],
    });

    expect(prisma.track.create).toHaveBeenCalledWith({
      data: {
        id: expect.any(String),
        title: 'Untitled',
        status: 'ATTRIBUTED',
        aiOrigin: true,
        outputClass: 'FULL_SONG',
        generationPlatformId: 'platform-draft',
        creatorId: 'creator-1',
        objectKey: expect.stringMatching(/^creators\/creator-1\/.+\/audio$/),
      },
      select: { id: true },
    });
    const createdTrack = prisma.track.create.mock.calls[0]?.[0].data;
    expect(storage.getSignedPutUrl).toHaveBeenCalledWith(
      `creators/creator-1/${createdTrack.id}/audio`,
      'audio/mpeg',
      900,
    );
  });

  it('rejects an intent when the creator profile is absent', async () => {
    const { service, prisma } = createService({ creatorProfile: null });

    await expect(
      service.uploadIntent(creator, { contentType: 'audio/mpeg' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.track.create).not.toHaveBeenCalled();
  });

  it('rejects unsupported or oversized audio before creating a track', async () => {
    const { service, prisma } = createService();

    await expect(
      service.uploadIntent(creator, { contentType: 'video/mp4' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.uploadIntent(creator, { contentType: 'audio/mpeg', byteSize: 52_428_801 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.track.create).not.toHaveBeenCalled();
  });
});

describe('CatalogUploadService.confirmUpload', () => {
  it('allows an admin to confirm another creator upload', async () => {
    const { service, prisma } = createService({
      track: {
        id: 'track-1',
        status: 'ATTRIBUTED',
        creator: { userId: 'creator-user' },
        objectKey: 'creators/creator-1/track-1/audio',
      },
    });

    await expect(
      service.confirmUpload('track-1', { id: 'admin-1', roles: ['ADMIN'] }, { title: 'Neon Pulse' }),
    ).resolves.toEqual({
      id: 'track-1',
      title: 'Neon Pulse',
      status: 'ATTRIBUTED',
    });
    expect(prisma.track.update).toHaveBeenCalled();
  });

  it('requires the uploaded object to exist', async () => {
    const { service, prisma } = createService({ exists: false });

    await expect(service.confirmUpload('track-1', creator, { title: 'Neon Pulse' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('scans, finalizes, and creates pending analysis records', async () => {
    const { service, prisma, storage, scanner } = createService();

    await expect(
      service.confirmUpload('track-1', creator, { title: '  Neon Pulse  ' }),
    ).resolves.toEqual({
      id: 'track-1',
      title: 'Neon Pulse',
      status: 'ATTRIBUTED',
    });

    expect(storage.getObject).toHaveBeenCalledWith('creators/creator-1/track-1/audio');
    expect(scanner.scanBytes).toHaveBeenCalledWith('audio', Buffer.from('audio'));
    expect(prisma.track.update).toHaveBeenCalledWith({
      where: { id: 'track-1' },
      data: { title: 'Neon Pulse' },
      select: { id: true, title: true, status: true },
    });
    expect(prisma.audioAnalysisJob.create).toHaveBeenCalledWith({
      data: { trackId: 'track-1', status: 'pending' },
    });
    expect(prisma.trackAudioProfile.upsert).toHaveBeenCalledWith({
      where: { trackId: 'track-1' },
      create: {
        trackId: 'track-1',
        status: 'pending',
        analyzerId: 'pending',
        uniquenessStatus: 'pending',
        mixReadiness: 'pending',
      },
      update: {
        status: 'pending',
        analyzerId: 'pending',
        uniquenessStatus: 'pending',
        mixReadiness: 'pending',
        errorMessage: null,
      },
    });
  });

  it('deletes the uploaded object and returns 422 when the threat scan fails', async () => {
    const { service, prisma, storage } = createService({
      scan: { clean: false, detail: 'Malware detected' },
    });

    await expect(
      service.confirmUpload('track-1', creator, { title: 'Neon Pulse' }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(storage.deleteObject).toHaveBeenCalledWith('creators/creator-1/track-1/audio');
    expect(prisma.track.update).not.toHaveBeenCalled();
  });
});
