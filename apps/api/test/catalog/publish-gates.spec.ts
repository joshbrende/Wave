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
  artworkObjectKey: 'artwork/t1.png',
  releaseYear: 2024,
};

const attributedMetadataTrack = {
  id: 't1',
  status: 'ATTRIBUTED',
  creator: { userId: 'u1' },
};

const publishedMetadataTrack = {
  id: 't1',
  status: 'PUBLISHED',
  creator: { userId: 'u1' },
};

describe('CatalogService publish gate — artwork and release year', () => {
  it('rejects publish without artworkObjectKey', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          ...publishReadyTrack,
          artworkObjectKey: null,
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(
      /cover|artwork/i,
    );
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects publish without releaseYear', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          ...publishReadyTrack,
          releaseYear: null,
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(/year/i);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects publish when releaseYear is out of range', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({
          ...publishReadyTrack,
          releaseYear: 999,
        })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(catalog.publishTrack('t1', { id: 'u1', roles: [] })).rejects.toThrow(/year/i);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('publishes when artwork and release year are present', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...publishReadyTrack })),
        update: vi.fn(async () => ({ id: 't1', status: 'PUBLISHED', aiOrigin: true })),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.publishTrack('t1', { id: 'u1', roles: [] });

    expect(result.status).toBe('PUBLISHED');
    expect(prisma.track.update).toHaveBeenCalled();
  });
});

describe('CatalogService.updateTrackMetadata', () => {
  it('sets title, lyrics, and releaseYear on ATTRIBUTED tracks', async () => {
    const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 't1',
      title: data.title,
      lyrics: data.lyrics,
      releaseYear: data.releaseYear,
    }));
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...attributedMetadataTrack })),
        update,
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.updateTrackMetadata(
      't1',
      { id: 'u1' },
      { title: 'Night Circuit', lyrics: 'Line one', releaseYear: 2024 },
    );

    expect(result.title).toBe('Night Circuit');
    expect(result.lyrics).toBe('Line one');
    expect(result.releaseYear).toBe(2024);
  });

  it('normalizes empty-string lyrics to null', async () => {
    const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 't1',
      lyrics: data.lyrics,
    }));
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...attributedMetadataTrack })),
        update,
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.updateTrackMetadata('t1', { id: 'u1' }, { lyrics: '' });

    expect(result.lyrics).toBeNull();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ lyrics: null }) }),
    );
  });

  it('rejects out-of-range releaseYear on ATTRIBUTED tracks', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...attributedMetadataTrack })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      catalog.updateTrackMetadata('t1', { id: 'u1' }, { releaseYear: 42 }),
    ).rejects.toThrow(/year/i);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('allows only lyrics edits once a track is no longer ATTRIBUTED', async () => {
    const update = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 't1',
      lyrics: data.lyrics,
    }));
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...publishedMetadataTrack })),
        update,
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    const result = await catalog.updateTrackMetadata('t1', { id: 'u1' }, { lyrics: 'New line' });

    expect(result.lyrics).toBe('New line');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { lyrics: 'New line' } }),
    );
  });

  it('rejects title changes once a track is no longer ATTRIBUTED', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...publishedMetadataTrack })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      catalog.updateTrackMetadata('t1', { id: 'u1' }, { title: 'New Title' }),
    ).rejects.toBeInstanceOf(Error);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects releaseYear changes once a track is no longer ATTRIBUTED', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...publishedMetadataTrack })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      catalog.updateTrackMetadata('t1', { id: 'u1' }, { releaseYear: 2025 }),
    ).rejects.toBeInstanceOf(Error);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });

  it('rejects updates from non-owner non-admin users', async () => {
    const prisma = {
      track: {
        findUnique: vi.fn(async () => ({ ...attributedMetadataTrack })),
        update: vi.fn(),
      },
    };
    const catalog = new CatalogService(prisma as never, { publish: vi.fn() } as never);

    await expect(
      catalog.updateTrackMetadata('t1', { id: 'stranger' }, { lyrics: 'hi' }),
    ).rejects.toBeInstanceOf(Error);
    expect(prisma.track.update).not.toHaveBeenCalled();
  });
});
