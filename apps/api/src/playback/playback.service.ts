import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TrackStatus } from '@prisma/client';
import { MediaService } from '../media/media.service';
import { PrismaService } from '../prisma/prisma.service';
import { AbuseIpService } from '../trust/abuse-ip.service';

const PLAYBACK_SESSION_TTL_MS = 15 * 60 * 1000;
const RECENT_PLAY_EVENT_MS = 30 * 1000;
const DEFAULT_TRACK_DURATION_MS = 180_000;
const DISCOVERABLE_TRACK_STATUSES = [
  TrackStatus.PUBLISHED,
  TrackStatus.COMMISSION_ELIGIBLE,
  TrackStatus.COMMISSIONED,
  TrackStatus.COMMISSION_RELEASED,
];

export type CreateSessionResult = {
  sessionId: string;
  trackId: string;
  signedUrl: string;
  expiresAt: Date;
};

export type RecordEventInput = {
  userId?: string;
  sessionId: string;
  trackId: string;
  progressMs: number;
  deviceHash?: string;
  requestIp?: string;
};

export type RecordEventResult = {
  id: string;
  counted: boolean;
  progressMs: number;
};

export function isCountedPlay(input: {
  progressMs: number;
  durationMs: number;
}) {
  return input.progressMs >= 30_000 || input.progressMs >= input.durationMs * 0.5;
}

@Injectable()
export class PlaybackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
    private readonly abuseIp?: AbuseIpService,
  ) {}

  async createSession(
    userId: string | null,
    trackId: string,
  ): Promise<CreateSessionResult> {
    const track = await this.prisma.track.findFirst({
      where: {
        id: trackId,
        status: { in: DISCOVERABLE_TRACK_STATUSES },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const mediaKey = track.hlsManifestKey ?? track.objectKey;

    if (!mediaKey) {
      throw new BadRequestException('Track has no playable media');
    }

    const expiresAt = new Date(Date.now() + PLAYBACK_SESSION_TTL_MS);
    const [session, signedUrl] = await Promise.all([
      this.prisma.playbackSession.create({
        data: {
          userId,
          trackId,
          expiresAt,
        },
      }),
      this.media.getSignedUrl(mediaKey),
    ]);

    return {
      sessionId: session.id,
      trackId,
      signedUrl,
      expiresAt: session.expiresAt,
    };
  }

  async recordEvent(input: RecordEventInput): Promise<RecordEventResult> {
    await this.rejectSuspiciousIp(input.requestIp);
    await this.assertLiveSession(input);

    const track = await this.prisma.track.findFirst({
      where: {
        id: input.trackId,
        status: { in: DISCOVERABLE_TRACK_STATUSES },
      },
    });

    if (!track) {
      throw new NotFoundException('Track not found');
    }

    const durationMs = track.durationMs ?? DEFAULT_TRACK_DURATION_MS;
    const counted = isCountedPlay({
      progressMs: input.progressMs,
      durationMs,
    });
    const eventData = {
      ...(input.userId ? { userId: input.userId } : {}),
      progressMs: input.progressMs,
      counted,
    };

    if (input.deviceHash) {
      const recentEvent = await this.prisma.playEvent.findFirst({
        where: {
          trackId: input.trackId,
          ...(input.userId ? { userId: input.userId } : {}),
          deviceHash: input.deviceHash,
          createdAt: {
            gte: new Date(Date.now() - RECENT_PLAY_EVENT_MS),
          },
        },
      });

      if (recentEvent) {
        const event = await this.prisma.playEvent.update({
          where: { id: recentEvent.id },
          data: eventData,
        });

        return {
          id: event.id,
          counted: event.counted,
          progressMs: event.progressMs,
        };
      }
    }

    const event = await this.prisma.playEvent.create({
      data: {
        ...eventData,
        trackId: input.trackId,
        ...(input.deviceHash ? { deviceHash: input.deviceHash } : {}),
      },
    });

    return {
      id: event.id,
      counted: event.counted,
      progressMs: event.progressMs,
    };
  }

  private async rejectSuspiciousIp(requestIp?: string) {
    if (!requestIp || !this.abuseIp) {
      return;
    }

    if (await this.abuseIp.isSuspicious(requestIp)) {
      throw new ForbiddenException('Suspicious request IP');
    }
  }

  private async assertLiveSession(input: RecordEventInput) {
    if (!input.userId) {
      throw new ForbiddenException('Playback session is not valid');
    }

    const session = await this.prisma.playbackSession.findFirst({
      where: {
        id: input.sessionId,
        userId: input.userId,
        trackId: input.trackId,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });

    if (!session) {
      throw new ForbiddenException('Playback session is not valid');
    }
  }
}
