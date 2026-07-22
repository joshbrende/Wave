import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { OutputClass, Role, TrackStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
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

@Injectable()
export class CatalogUploadService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly objectStorage: ObjectStoragePort,
    @Inject(THREAT_SCAN) private readonly threatScan: ThreatScanPort,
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
