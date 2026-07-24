import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { OutputClass, Role, TrackStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { OBJECT_STORAGE, ObjectStoragePort } from '../media/ports/object-storage.port';
import { THREAT_SCAN, ThreatScanPort } from '../media/ports/threat-scan.port';

export const MAX_UPLOAD_BYTES = 52_428_800;
export const PUT_TTL_SEC = 900;
export const ACCEPTED_AUDIO_CONTENT_TYPES = [
  'audio/mpeg',
  'audio/wav',
  'audio/flac',
  'audio/mp4',
] as const;
export const MAX_ARTWORK_BYTES = 10_485_760;
export const ACCEPTED_ARTWORK_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

type UploadUser = {
  id: string;
  roles?: Role[];
};

type UploadIntentInput = {
  contentType: string;
  byteSize?: number;
};

type ConfirmUploadInput = {
  title: string;
};

type ArtworkIntentInput = {
  contentType: string;
  byteSize?: number;
};

type TrackForArtwork = {
  id: string;
  status: TrackStatus;
  creator: { id: string; userId: string } | null;
};

@Injectable()
export class CatalogUploadService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly objectStorage: ObjectStoragePort,
    @Inject(THREAT_SCAN) private readonly threatScan: ThreatScanPort,
    @Optional() private readonly cache?: CacheService,
  ) {}

  async uploadIntent(user: UploadUser, input: UploadIntentInput) {
    this.assertCreator(user);
    this.validateUpload(input);

    const [creator, draftPlatform] = await Promise.all([
      this.prisma.creatorProfile.findUnique({
        where: { userId: user.id },
        select: { id: true },
      }),
      this.prisma.generationPlatform.findUnique({
        where: { slug: 'wave-draft' },
        select: { id: true },
      }),
    ]);

    if (!creator) {
      throw new NotFoundException('Creator profile not found');
    }

    if (!draftPlatform) {
      throw new NotFoundException('Draft generation platform not found');
    }

    const trackId = randomUUID();
    const objectKey = `creators/${creator.id}/${trackId}/audio`;
    const track = await this.prisma.track.create({
      data: {
        id: trackId,
        title: 'Untitled',
        status: TrackStatus.ATTRIBUTED,
        aiOrigin: true,
        outputClass: OutputClass.FULL_SONG,
        generationPlatformId: draftPlatform.id,
        creatorId: creator.id,
        objectKey,
      },
      select: { id: true },
    });
    const uploadUrl = await this.objectStorage.getSignedPutUrl(
      objectKey,
      input.contentType,
      PUT_TTL_SEC,
    );

    return {
      trackId: track.id,
      uploadUrl,
      objectKey,
      expiresAt: new Date(Date.now() + PUT_TTL_SEC * 1000).toISOString(),
      maxBytes: MAX_UPLOAD_BYTES,
      accept: [...ACCEPTED_AUDIO_CONTENT_TYPES],
    };
  }

  async confirmUpload(trackId: string, user: UploadUser, input: ConfirmUploadInput) {
    this.assertCreator(user);
    const title = input.title?.trim();
    if (!title) {
      throw new BadRequestException('title is required');
    }

    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
        status: true,
        objectKey: true,
        creator: { select: { userId: true } },
      },
    });
    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;
    if (!isAdmin && track.creator?.userId !== user.id) {
      throw new ForbiddenException('Only the creator owner or an admin can confirm this upload');
    }

    if (track.status !== TrackStatus.ATTRIBUTED || !track.objectKey) {
      throw new BadRequestException('Only attributed tracks with reserved audio can be confirmed');
    }

    if (!(await this.objectStorage.objectExists(track.objectKey))) {
      throw new BadRequestException('Uploaded audio was not found');
    }

    const bytes = await this.objectStorage.getObject(track.objectKey);
    const scan = await this.threatScan.scanBytes(lastObjectKeySegment(track.objectKey), bytes);
    if (!scan.clean) {
      try {
        await this.objectStorage.deleteObject(track.objectKey);
      } catch {
        // Best-effort cleanup when a threat scan rejects the upload.
      }
      throw new UnprocessableEntityException(scan.detail ?? 'Uploaded audio failed threat scan');
    }

    const updatedTrack = await this.prisma.track.update({
      where: { id: track.id },
      data: { title },
      select: { id: true, title: true, status: true },
    });
    const pendingJob = await this.prisma.audioAnalysisJob.findFirst({
      where: { trackId: track.id, status: { in: ['pending', 'running'] } },
      select: { id: true },
    });
    if (!pendingJob) {
      await this.prisma.audioAnalysisJob.create({
        data: { trackId: track.id, status: 'pending' },
      });
    }
    await this.prisma.trackAudioProfile.upsert({
      where: { trackId: track.id },
      create: {
        trackId: track.id,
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

    return updatedTrack;
  }

  async artworkIntent(user: UploadUser, trackId: string, input: ArtworkIntentInput) {
    const track = await this.findTrackForArtwork(trackId);
    this.assertArtworkOwner(track, user);
    this.validateArtwork(input);

    const objectKey = this.artworkObjectKey(track, trackId);
    const uploadUrl = await this.objectStorage.getSignedPutUrl(
      objectKey,
      input.contentType,
      PUT_TTL_SEC,
    );

    return {
      trackId,
      uploadUrl,
      objectKey,
      expiresAt: new Date(Date.now() + PUT_TTL_SEC * 1000).toISOString(),
      maxBytes: MAX_ARTWORK_BYTES,
      accept: [...ACCEPTED_ARTWORK_CONTENT_TYPES],
    };
  }

  async confirmArtwork(trackId: string, user: UploadUser) {
    const track = await this.findTrackForArtwork(trackId);
    this.assertArtworkOwner(track, user);

    const objectKey = this.artworkObjectKey(track, trackId);
    if (!(await this.objectStorage.objectExists(objectKey))) {
      throw new BadRequestException('Uploaded artwork was not found');
    }

    const updated = await this.prisma.track.update({
      where: { id: track.id },
      data: { artworkObjectKey: objectKey },
      select: { id: true, artworkObjectKey: true, status: true },
    });

    await this.cache?.invalidateTags([
      'catalog',
      `catalog:track:${track.id}`,
      'catalog:list',
    ]);

    return updated;
  }

  private async findTrackForArtwork(trackId: string): Promise<TrackForArtwork> {
    const track = await this.prisma.track.findUnique({
      where: { id: trackId },
      select: {
        id: true,
        status: true,
        creator: { select: { id: true, userId: true } },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    return track;
  }

  private artworkObjectKey(track: TrackForArtwork, trackId: string) {
    if (!track.creator) {
      throw new NotFoundException('Creator profile not found');
    }

    return `creators/${track.creator.id}/${trackId}/artwork`;
  }

  private assertArtworkOwner(track: TrackForArtwork, user: UploadUser) {
    const isAdmin = user.roles?.includes(Role.ADMIN) ?? false;
    const isOwner = track.creator?.userId === user.id;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException('Only the creator owner or an admin can set this track artwork');
    }

    if (track.status !== TrackStatus.ATTRIBUTED) {
      throw new BadRequestException('Only attributed tracks can have artwork set');
    }
  }

  private validateArtwork(input: ArtworkIntentInput) {
    if (
      !ACCEPTED_ARTWORK_CONTENT_TYPES.includes(
        input.contentType as (typeof ACCEPTED_ARTWORK_CONTENT_TYPES)[number],
      )
    ) {
      throw new BadRequestException(
        'Unsupported artwork content type. Must be image/jpeg, image/png, or image/webp',
      );
    }

    if (
      input.byteSize !== undefined &&
      (!Number.isInteger(input.byteSize) || input.byteSize < 1 || input.byteSize > MAX_ARTWORK_BYTES)
    ) {
      throw new BadRequestException(`Artwork must be between 1 and ${MAX_ARTWORK_BYTES} bytes`);
    }
  }

  private assertCreator(user: UploadUser) {
    if (!user.roles?.some((role) => role === Role.CREATOR || role === Role.ADMIN)) {
      throw new ForbiddenException('Creator or admin role is required');
    }
  }

  private validateUpload(input: UploadIntentInput) {
    if (!ACCEPTED_AUDIO_CONTENT_TYPES.includes(input.contentType as (typeof ACCEPTED_AUDIO_CONTENT_TYPES)[number])) {
      throw new BadRequestException('Unsupported audio content type');
    }

    if (
      input.byteSize !== undefined &&
      (!Number.isInteger(input.byteSize) || input.byteSize < 1 || input.byteSize > MAX_UPLOAD_BYTES)
    ) {
      throw new BadRequestException(`Upload must be between 1 and ${MAX_UPLOAD_BYTES} bytes`);
    }
  }
}

function lastObjectKeySegment(key: string) {
  return key.split('/').at(-1) ?? 'audio';
}
