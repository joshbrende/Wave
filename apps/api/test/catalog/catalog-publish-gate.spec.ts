import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../../src/catalog/catalog.service';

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
};

describe('CatalogService publish gate', () => {
  it('rejects publish when generation platform is wave-draft', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          ...publishReadyTrack,
          generationPlatform: { slug: 'wave-draft' },
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(
      /generation platform/i,
    );
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects publish when track has no categories', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          ...publishReadyTrack,
          categories: [],
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(
      /categor/i,
    );
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects publish when title is Untitled or empty', async () => {
    const prisma = {
      track: {
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ ...publishReadyTrack, title: 'Untitled' })
          .mockResolvedValueOnce({ ...publishReadyTrack, title: '   ' }),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(/title/i);
    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(/title/i);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects publish when objectKey is missing', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          ...publishReadyTrack,
          objectKey: null,
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(
      /audio|objectKey/i,
    );
    expect(prisma.track.update).not.toHaveBeenCalled();
  });
});

describe('CatalogService.setTrackCategories', () => {
  it('replaces track category join rows', async () => {
    const deleteMany = vi.fn(async () => ({ count: 1 }));
    const createMany = vi.fn(async () => ({ count: 2 }));
    const transaction = vi.fn(async (ops: unknown[]) => {
      for (const op of ops) {
        await (op as Promise<unknown>);
      }
    });
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'ATTRIBUTED',
          creator: { userId: 'u1' },
        })),
      },
      category: {
        findMany: vi.fn(async () => [
          { id: 'cat-a', slug: 'synth-pop', name: 'Synth Pop' },
          { id: 'cat-b', slug: 'neon-soul', name: 'Neon Soul' },
        ]),
      },
      trackCategory: { deleteMany, createMany },
      $transaction: transaction,
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.setTrackCategories('t1', { id: 'u1' }, [
      'synth-pop',
      'neon-soul',
    ]);

    expect(deleteMany).toHaveBeenCalledWith({ where: { trackId: 't1' } });
    expect(createMany).toHaveBeenCalledWith({
      data: [
        { trackId: 't1', categoryId: 'cat-a' },
        { trackId: 't1', categoryId: 'cat-b' },
      ],
    });
    expect(result.categories).toEqual([
      { slug: 'synth-pop', name: 'Synth Pop' },
      { slug: 'neon-soul', name: 'Neon Soul' },
    ]);
  });

  it('allows clearing categories for draft saves', async () => {
    const deleteMany = vi.fn(async () => ({ count: 1 }));
    const createMany = vi.fn();
    const transaction = vi.fn(async (ops: unknown[]) => {
      for (const op of ops) {
        await (op as Promise<unknown>);
      }
    });
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'ATTRIBUTED',
          creator: { userId: 'u1' },
        })),
      },
      category: { findMany: vi.fn(async () => []) },
      trackCategory: { deleteMany, createMany },
      $transaction: transaction,
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.setTrackCategories('t1', { id: 'u1' }, []);

    expect(deleteMany).toHaveBeenCalledWith({ where: { trackId: 't1' } });
    expect(createMany).not.toHaveBeenCalled();
    expect(result.categories).toEqual([]);
  });

  it('rejects unknown category slugs', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          id: 't1',
          status: 'ATTRIBUTED',
          creator: { userId: 'u1' },
        })),
      },
      category: {
        findMany: vi.fn(async () => [{ id: 'cat-a', slug: 'synth-pop', name: 'Synth Pop' }]),
      },
      trackCategory: { deleteMany: vi.fn(), createMany: vi.fn() },
      $transaction: vi.fn(),
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      catalog.setTrackCategories('t1', { id: 'u1' }, ['synth-pop', 'missing']),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
