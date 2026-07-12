import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PlaybackService, isCountedPlay } from '../../src/playback/playback.service';

describe('isCountedPlay', () => {
  it('counts at 30s', () => {
    expect(isCountedPlay({ progressMs: 30_000, durationMs: 180_000 })).toBe(
      true,
    );
  });

  it('counts at 50% duration', () => {
    expect(isCountedPlay({ progressMs: 45_000, durationMs: 90_000 })).toBe(
      true,
    );
  });

  it('does not count early scrub', () => {
    expect(isCountedPlay({ progressMs: 10_000, durationMs: 180_000 })).toBe(
      false,
    );
  });
});

describe('PlaybackService.createSession', () => {
  it('creates a 15 minute session with a signed media URL', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-12T19:30:00.000Z'));
    const { media, prisma } = createPlaybackPrismaMock();
    const service = new PlaybackService(prisma as never, media as never);

    const result = await service.createSession('user-1', 'track-1');

    expect(result).toEqual({
      sessionId: 'session-1',
      trackId: 'track-1',
      signedUrl: 'https://media.local/tracks/track-1.mp3',
      expiresAt: new Date('2026-07-12T19:45:00.000Z'),
    });
    expect(media.getSignedUrl).toHaveBeenCalledWith('tracks/track-1.mp3');
    expect(prisma.playbackSession.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        trackId: 'track-1',
        expiresAt: new Date('2026-07-12T19:45:00.000Z'),
      },
    });
    vi.useRealTimers();
  });

  it('rejects tracks without an object key', async () => {
    const { media, prisma } = createPlaybackPrismaMock();
    const service = new PlaybackService(prisma as never, media as never);

    await expect(service.createSession(null, 'track-no-object')).rejects.toThrow(
      BadRequestException,
    );
    expect(media.getSignedUrl).not.toHaveBeenCalled();
  });

  it('rejects missing tracks', async () => {
    const { prisma, media } = createPlaybackPrismaMock();
    const service = new PlaybackService(prisma as never, media as never);

    await expect(service.createSession('user-1', 'missing-track')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('PlaybackService.recordEvent', () => {
  it('creates a counted play event at the counted threshold', async () => {
    const { playEvents, prisma, media } = createPlaybackPrismaMock();
    const service = new PlaybackService(prisma as never, media as never);

    const result = await service.recordEvent({
      userId: 'user-1',
      trackId: 'track-1',
      progressMs: 30_000,
      deviceHash: 'device-1',
    });

    expect(result).toEqual({
      id: 'event-1',
      counted: true,
      progressMs: 30_000,
    });
    expect(playEvents).toHaveLength(1);
    expect(playEvents[0]).toMatchObject({
      userId: 'user-1',
      trackId: 'track-1',
      progressMs: 30_000,
      counted: true,
      deviceHash: 'device-1',
    });
  });

  it('uses 180s default duration when track duration is null', async () => {
    const { playEvents, prisma, media } = createPlaybackPrismaMock();
    const service = new PlaybackService(prisma as never, media as never);

    await service.recordEvent({
      trackId: 'track-null-duration',
      progressMs: 29_000,
    });

    expect(playEvents[0]).toMatchObject({
      trackId: 'track-null-duration',
      progressMs: 29_000,
      counted: false,
    });
  });

  it('updates a recent device event instead of inserting a duplicate', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-12T19:30:30.000Z'));
    const { playEvents, prisma, media } = createPlaybackPrismaMock();
    playEvents.push({
      id: 'event-existing',
      userId: 'user-1',
      trackId: 'track-1',
      progressMs: 5_000,
      counted: false,
      deviceHash: 'device-1',
      createdAt: new Date('2026-07-12T19:30:10.000Z'),
    });
    const service = new PlaybackService(prisma as never, media as never);

    const result = await service.recordEvent({
      userId: 'user-1',
      trackId: 'track-1',
      progressMs: 60_000,
      deviceHash: 'device-1',
    });

    expect(result).toEqual({
      id: 'event-existing',
      counted: true,
      progressMs: 60_000,
    });
    expect(playEvents).toHaveLength(1);
    expect(playEvents[0]).toMatchObject({
      id: 'event-existing',
      progressMs: 60_000,
      counted: true,
    });
    expect(prisma.playEvent.create).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('rejects suspicious playback event IPs', async () => {
    const { prisma, media } = createPlaybackPrismaMock();
    const abuseIp = {
      isSuspicious: vi.fn(async () => true),
    };
    const service = new PlaybackService(
      prisma as never,
      media as never,
      abuseIp as never,
    );

    await expect(
      service.recordEvent({
        userId: 'user-1',
        trackId: 'track-1',
        progressMs: 30_000,
        requestIp: '203.0.113.10',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.playEvent.create).not.toHaveBeenCalled();
  });
});

function createPlaybackPrismaMock() {
  const tracks = [
    {
      id: 'track-1',
      durationMs: 120_000,
      objectKey: 'tracks/track-1.mp3',
    },
    {
      id: 'track-no-object',
      durationMs: 120_000,
      objectKey: null,
    },
    {
      id: 'track-null-duration',
      durationMs: null,
      objectKey: 'tracks/track-null-duration.mp3',
    },
  ];
  const playbackSessions: Array<{
    id: string;
    userId: string | null;
    trackId: string;
    expiresAt: Date;
  }> = [];
  const playEvents: Array<{
    id: string;
    userId: string | null;
    trackId: string;
    progressMs: number;
    counted: boolean;
    deviceHash: string | null;
    createdAt: Date;
  }> = [];

  const prisma = {
    track: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return tracks.find((track) => track.id === where.id) ?? null;
      }),
    },
    playbackSession: {
      create: vi.fn(
        async ({
          data,
        }: {
          data: { userId: string | null; trackId: string; expiresAt: Date };
        }) => {
          const session = {
            id: `session-${playbackSessions.length + 1}`,
            ...data,
          };
          playbackSessions.push(session);
          return session;
        },
      ),
    },
    playEvent: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: {
            trackId: string;
            deviceHash: string;
            createdAt: { gte: Date };
          };
        }) => {
          return (
            playEvents.find(
              (event) =>
                event.trackId === where.trackId &&
                event.deviceHash === where.deviceHash &&
                event.createdAt >= where.createdAt.gte,
            ) ?? null
          );
        },
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            userId?: string;
            trackId: string;
            progressMs: number;
            counted: boolean;
            deviceHash?: string;
          };
        }) => {
          const event = {
            id: `event-${playEvents.length + 1}`,
            userId: data.userId ?? null,
            trackId: data.trackId,
            progressMs: data.progressMs,
            counted: data.counted,
            deviceHash: data.deviceHash ?? null,
            createdAt: new Date(),
          };
          playEvents.push(event);
          return event;
        },
      ),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: { userId?: string; progressMs: number; counted: boolean };
        }) => {
          const event = playEvents.find((candidate) => candidate.id === where.id);
          if (!event) {
            return null;
          }

          event.userId = data.userId ?? event.userId;
          event.progressMs = data.progressMs;
          event.counted = data.counted;
          return event;
        },
      ),
    },
  };

  const media = {
    getSignedUrl: vi.fn(async (key: string) => `https://media.local/${key}`),
  };

  return { media, playbackSessions, playEvents, prisma, tracks };
}
