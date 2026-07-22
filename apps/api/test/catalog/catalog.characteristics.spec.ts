import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';

describe('CatalogService characteristics', () => {
  it('filters published tracks by outputClass and generationPlatform slug', async () => {
    const findMany = vi.fn(async () => []);
    const prisma = { track: { findMany } };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await catalog.listPublishedTracks({
      outputClass: 'FULL_SONG',
      generationPlatform: 'suno',
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          outputClass: 'FULL_SONG',
          generationPlatform: { slug: 'suno' },
        }),
      }),
    );
  });

  it('lists active generation platforms ordered by sortOrder', async () => {
    const findMany = vi.fn(async () => [
      { slug: 'suno', name: 'Suno', defaultOutputClass: 'FULL_SONG', sortOrder: 1, active: true },
    ]);
    const prisma = { generationPlatform: { findMany } };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const rows = await catalog.listGenerationPlatforms();
    expect(findMany).toHaveBeenCalledWith({
      where: { active: true, slug: { notIn: ['wave-draft', 'wave-seed'] } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        slug: true,
        name: true,
        defaultOutputClass: true,
        sortOrder: true,
      },
    });
    expect(rows[0].slug).toBe('suno');
  });

  it('rejects publish when characteristics are missing', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'ATTRIBUTED',
          outputClass: null,
          generationPlatformId: null,
          creator: { userId: 'u1' },
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(
      /characteristics/i,
    );
  });

  it('updates characteristics for an attributed owner', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'ATTRIBUTED',
          creator: { userId: 'u1' },
        })),
        update: vi.fn(async ({ data }) => ({
          id: 't1',
          outputClass: data.outputClass,
          generationPlatform: { slug: 'suno', name: 'Suno' },
        })),
      },
      generationPlatform: {
        findFirst: vi.fn(async () => ({
          id: 'plat-suno',
          slug: 'suno',
          name: 'Suno',
          active: true,
        })),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.updateTrackCharacteristics(
      't1',
      { id: 'u1' },
      { outputClass: 'FULL_SONG', generationPlatform: 'suno' },
    );

    expect(result.generationPlatform.slug).toBe('suno');
  });

  it('rejects characteristics update to internal platforms', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'ATTRIBUTED',
          creator: { userId: 'u1' },
        })),
        update: vi.fn(),
      },
      generationPlatform: { findFirst: vi.fn() },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      catalog.updateTrackCharacteristics(
        't1',
        { id: 'u1' },
        { outputClass: 'FULL_SONG', generationPlatform: 'wave-seed' },
      ),
    ).rejects.toThrow(/internal/i);
    expect(prisma.generationPlatform.findFirst).not.toHaveBeenCalled();
  });
});
