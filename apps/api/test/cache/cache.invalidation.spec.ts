import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';
import { CacheService } from '../../src/cache/cache.service';
import { ChartsService } from '../../src/charts/charts.service';
import { FreezeStore } from '../../src/charts/freeze-store.service';
import { PartnersService } from '../../src/partners/partners.service';
import { CommissioningService } from '../../src/commissioning/commissioning.service';

const publishReadyTrack = {
  id: 't1',
  status: 'ATTRIBUTED',
  title: 'Neon Pulse',
  objectKey: 'uploads/t1.mp3',
  outputClass: 'FULL_SONG',
  generationPlatformId: 'plat-suno',
  generationPlatform: { slug: 'suno' },
  categories: [{ categoryId: 'cat-1' }],
  creator: { userId: 'u1' },
  artworkObjectKey: 'artwork/t1.png',
  releaseYear: 2024,
};

describe('write-path cache invalidation', () => {
  let cache: CacheService;

  beforeEach(() => {
    delete process.env.REDIS_URL;
    delete process.env.CACHE_DISABLED;
    delete process.env.CACHE_TTL_MULTIPLIER;
    cache = new CacheService();
    cache.resetLocalForTests();
  });

  afterEach(() => {
    cache.resetLocalForTests();
  });

  it('invalidateTags clears keys under catalog:list', async () => {
    const key = 'cache:http:GET:/v1/catalog/tracks?limit=24';
    await cache.set(key, { items: [] }, 30, ['catalog', 'catalog:list']);

    await cache.invalidateTags(['catalog:list']);

    await expect(cache.get(key)).resolves.toBeUndefined();
  });

  it('publishTrack invalidates catalog tags for the track', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...publishReadyTrack })),
        update: vi.fn(async () => ({ id: 't1', status: 'PUBLISHED', aiOrigin: true })),
      },
    };
    const invalidateTags = vi.fn(async () => undefined);
    const catalog = new CatalogService(
      prisma as never,
      { publish: vi.fn() } as never,
      { invalidateTags } as never,
    );

    await catalog.publishTrack('t1', { id: 'u1', roles: [] });

    expect(invalidateTags).toHaveBeenCalledWith([
      'catalog',
      'catalog:track:t1',
      'catalog:list',
    ]);
  });

  it('updateTrackMetadata invalidates catalog tags', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'PUBLISHED',
          creator: { userId: 'u1' },
        })),
        update: vi.fn(async () => ({
          id: 't1',
          title: 'Neon Pulse',
          lyrics: 'hello',
          releaseYear: 2024,
        })),
      },
    };
    const invalidateTags = vi.fn(async () => undefined);
    const catalog = new CatalogService(
      prisma as never,
      { publish: vi.fn() } as never,
      { invalidateTags } as never,
    );

    await catalog.updateTrackMetadata('t1', { id: 'u1', roles: [] }, { lyrics: 'hello' });

    expect(invalidateTags).toHaveBeenCalledWith([
      'catalog',
      'catalog:track:t1',
      'catalog:list',
    ]);
  });

  it('recompute invalidates charts tags for the slug', async () => {
    const prisma = {
      chartDefinition: {
        findUnique: vi.fn(async () => ({
          id: 'chart-global',
          slug: 'global',
          name: 'Global',
          windowDays: 7,
        })),
      },
      playEvent: { groupBy: vi.fn(async () => []) },
      save: { groupBy: vi.fn(async () => []) },
      rating: { groupBy: vi.fn(async () => []) },
      track: { findMany: vi.fn(async () => []), update: vi.fn() },
      chartSnapshot: { create: vi.fn(async () => ({ id: 'snapshot-1' })) },
    };
    const invalidateTags = vi.fn(async () => undefined);
    const service = new ChartsService(
      prisma as never,
      { publish: vi.fn() } as never,
      undefined,
      { invalidateTags } as never,
    );

    await service.recompute('global');

    expect(invalidateTags).toHaveBeenCalledWith(['charts', 'charts:global']);
  });

  it('freeze invalidates charts tags for the slug', async () => {
    const invalidateTags = vi.fn(async () => undefined);
    const store = new FreezeStore(undefined, { invalidateTags } as never);

    await store.freeze('global');

    expect(invalidateTags).toHaveBeenCalledWith(['charts', 'charts:global']);
  });

  it('partner ingest that creates a track invalidates catalog list tags', async () => {
    const prisma = {
      partnerIngestJob: { upsert: vi.fn(async () => ({})) },
      track: {
        findUnique: vi.fn(async () => null),
        create: vi.fn(async () => ({ id: 'new-track', status: 'UNCLAIMED' })),
      },
      partner: {
        findUnique: vi.fn(async () => ({
          defaultPlatformId: 'plat-1',
          defaultPlatform: { id: 'plat-1', defaultOutputClass: 'FULL_SONG' },
        })),
      },
      user: { findFirst: vi.fn(async () => null) },
    };
    const invalidateTags = vi.fn(async () => undefined);
    const partners = new PartnersService(prisma as never, undefined, {
      invalidateTags,
    } as never);

    await partners.ingest('partner-1', {
      externalId: 'ext-1',
      title: 'Ingested',
      objectKey: 'partners/ext-1.mp3',
    });

    expect(invalidateTags).toHaveBeenCalledWith(['catalog', 'catalog:list']);
  });

  it('createCampaign invalidates commission public tags', async () => {
    const campaignId = 'camp-1';
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 'track-1',
          status: 'COMMISSION_ELIGIBLE',
        })),
        update: vi.fn(),
      },
      commissionCampaign: {
        create: vi.fn(async () => ({
          id: campaignId,
          trackId: 'track-1',
          status: 'voting_open',
          declineOfferIndex: 0,
          votingClosesAt: null,
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
          shortlist: [
            {
              id: 's1',
              displayName: 'A',
              sortOrder: 1,
              preCommitted: false,
              declined: false,
            },
            {
              id: 's2',
              displayName: 'B',
              sortOrder: 2,
              preCommitted: false,
              declined: false,
            },
            {
              id: 's3',
              displayName: 'C',
              sortOrder: 3,
              preCommitted: false,
              declined: false,
            },
          ],
          votes: [],
          boosts: [],
          winnerShortlist: null,
          winnerShortlistId: null,
        })),
      },
    };
    const invalidateTags = vi.fn(async () => undefined);
    const service = new CommissioningService(
      prisma as never,
      { publish: vi.fn() } as never,
      { record: vi.fn() } as never,
      { invalidateTags } as never,
    );

    await service.createCampaign({
      trackId: 'track-1',
      shortlist: [
        { displayName: 'A', sortOrder: 1 },
        { displayName: 'B', sortOrder: 2 },
        { displayName: 'C', sortOrder: 3 },
      ],
    });

    expect(invalidateTags).toHaveBeenCalledWith([
      'commission:public',
      `commission:${campaignId}`,
    ]);
  });
});
