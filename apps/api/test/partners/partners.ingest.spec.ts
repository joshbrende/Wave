import { describe, expect, it, vi } from 'vitest';
import { PartnersService } from '../../src/partners/partners.service';

const defaultPartnerMock = () => ({
  id: 'partner-1',
  defaultPlatformId: 'plat-1',
  defaultPlatform: {
    id: 'plat-1',
    defaultOutputClass: 'FULL_SONG',
  },
});

describe('PartnersService.ingest', () => {
  it('creates unclaimed track once per partner externalId', async () => {
    const partnerId = 'partner-1';
    const tracks: Array<{
      id: string;
      partnerId: string;
      partnerExternalId: string;
      status: 'UNCLAIMED';
    }> = [];

    const prisma = {
      partnerIngestJob: {
        upsert: vi.fn(),
      },
      partner: {
        findUnique: vi.fn(async () => defaultPartnerMock()),
      },
      track: {
        findUnique: vi.fn(async ({ where }) => {
          const { partnerId, partnerExternalId } =
            where.partnerId_partnerExternalId;
          return (
            tracks.find(
              (track) =>
                track.partnerId === partnerId &&
                track.partnerExternalId === partnerExternalId,
            ) ?? null
          );
        }),
        create: vi.fn(async ({ data }) => {
          const track = {
            id: `track-${tracks.length + 1}`,
            partnerId: data.partnerId,
            partnerExternalId: data.partnerExternalId,
            status: data.status,
          };

          tracks.push(track);
          return track;
        }),
      },
    };

    const partners = new PartnersService(prisma as never);

    const first = await partners.ingest(partnerId, {
      externalId: 'ext-1',
      title: 'Neon Pulse',
      durationMs: 180000,
      objectKey: 'partners/p1/ext-1/audio.wav',
    });
    const second = await partners.ingest(partnerId, {
      externalId: 'ext-1',
      title: 'Neon Pulse',
      durationMs: 180000,
      objectKey: 'partners/p1/ext-1/audio.wav',
    });

    expect(first.trackId).toBe(second.trackId);
    expect(first.status).toBe('UNCLAIMED');
    expect(prisma.track.create).toHaveBeenCalledOnce();
  });

  it('attributes track when creatorExternalId maps to an existing creator profile', async () => {
    const prisma = {
      partnerIngestJob: {
        upsert: vi.fn(),
      },
      partner: {
        findUnique: vi.fn(async () => defaultPartnerMock()),
      },
      user: {
        findFirst: vi.fn(async () => ({
          id: 'user-1',
          clerkUserId: 'creator-clerk-1',
          email: 'creator@example.com',
          creatorProfile: {
            id: 'creator-1',
          },
        })),
      },
      track: {
        findUnique: vi.fn(async () => null),
        create: vi.fn(async ({ data }) => ({
          id: 'track-1',
          status: data.status,
          creatorId: data.creatorId,
        })),
      },
    };

    const partners = new PartnersService(prisma as never);

    const result = await partners.ingest('partner-1', {
      externalId: 'ext-1',
      title: 'Neon Pulse',
      objectKey: 'partners/p1/ext-1/audio.wav',
      creatorExternalId: 'creator@example.com',
    });

    expect(result).toEqual({
      trackId: 'track-1',
      status: 'ATTRIBUTED',
    });
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        OR: [
          { clerkUserId: 'creator@example.com' },
          { email: 'creator@example.com' },
        ],
      },
      include: {
        creatorProfile: true,
      },
    });
    expect(prisma.track.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        creatorId: 'creator-1',
        status: 'ATTRIBUTED',
      }),
    });
  });

  it('rejects suspicious ingest request IPs', async () => {
    const prisma = {
      partnerIngestJob: {
        upsert: vi.fn(),
      },
      track: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    };
    const abuseIp = {
      isSuspicious: vi.fn(async () => true),
    };
    const partners = new PartnersService(prisma as never, abuseIp as never);

    await expect(
      partners.ingest(
        'partner-1',
        {
          externalId: 'ext-1',
          title: 'Neon Pulse',
          objectKey: 'partners/p1/ext-1/audio.wav',
        },
        '203.0.113.10',
      ),
    ).rejects.toThrow('Suspicious request IP');
    expect(prisma.partnerIngestJob.upsert).not.toHaveBeenCalled();
  });

  it('stamps outputClass and generationPlatform from partner default', async () => {
    const prisma = {
      partnerIngestJob: { upsert: vi.fn() },
      partner: {
        findUnique: vi.fn(async () => ({
          id: 'partner-1',
          defaultPlatformId: 'plat-1',
          defaultPlatform: {
            id: 'plat-1',
            defaultOutputClass: 'FULL_SONG',
          },
        })),
      },
      track: {
        findUnique: vi.fn(async () => null),
        create: vi.fn(async ({ data }) => ({
          id: 'track-1',
          status: data.status,
          partnerId: data.partnerId,
          partnerExternalId: data.partnerExternalId,
        })),
      },
    };

    const partners = new PartnersService(prisma as never);
    await partners.ingest('partner-1', {
      externalId: 'ext-1',
      title: 'Neon Pulse',
      objectKey: 'partners/p1/ext-1/audio.wav',
    });

    expect(prisma.track.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          generationPlatformId: 'plat-1',
          outputClass: 'FULL_SONG',
        }),
      }),
    );
  });

  it('rejects ingest when partner has no default platform', async () => {
    const prisma = {
      partnerIngestJob: { upsert: vi.fn() },
      partner: {
        findUnique: vi.fn(async () => ({
          id: 'partner-1',
          defaultPlatformId: null,
          defaultPlatform: null,
        })),
      },
      track: { findUnique: vi.fn(async () => null), create: vi.fn() },
    };

    const partners = new PartnersService(prisma as never);
    await expect(
      partners.ingest('partner-1', {
        externalId: 'ext-1',
        title: 'Neon Pulse',
        objectKey: 'x',
      }),
    ).rejects.toThrow(/default generation platform/i);
    expect(prisma.track.create).not.toHaveBeenCalled();
  });
});
