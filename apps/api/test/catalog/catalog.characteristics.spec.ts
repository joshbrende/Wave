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
      where: { active: true },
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
});
