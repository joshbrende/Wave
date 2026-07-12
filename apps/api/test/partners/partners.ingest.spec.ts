import { describe, expect, it, vi } from 'vitest';
import { PartnersService } from '../../src/partners/partners.service';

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
});
