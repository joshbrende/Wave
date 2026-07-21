import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatalogController } from '../../src/catalog/catalog.controller';
import { CatalogService } from '../../src/catalog/catalog.service';
import { CatalogUploadService } from '../../src/catalog/catalog-upload.service';
import { CategoryService } from '../../src/catalog/category.service';

describe('CatalogController public track discovery', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('serves public catalog track list with filters', async () => {
    const catalog = {
      listPublishedTracks: vi.fn().mockResolvedValue([
        {
          id: 'track-1',
          title: 'Neon Pulse',
          status: 'PUBLISHED',
          aiOrigin: true,
          partner: { id: 'partner-1', name: 'Arcade FM' },
          creator: { id: 'creator-1', displayName: 'Mira', verified: true },
          categories: [{ id: 'cat-1', slug: 'synthwave', name: 'Synthwave' }],
        },
      ]),
    };
    app = await createCatalogApp(catalog);

    await request(app.getHttpServer())
      .get('/v1/catalog/tracks?category=synthwave&q=neon&limit=5')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual([
          expect.objectContaining({
            id: 'track-1',
            status: 'PUBLISHED',
            aiOrigin: true,
          }),
        ]);
      });
    expect(catalog.listPublishedTracks).toHaveBeenCalledWith({
      category: 'synthwave',
      q: 'neon',
      limit: 5,
    });
  });

  it('passes track characteristic filters to the catalog service', async () => {
    const catalog = {
      listPublishedTracks: vi.fn().mockResolvedValue([]),
    };
    app = await createCatalogApp(catalog);

    await request(app.getHttpServer())
      .get('/v1/catalog/tracks?outputClass=FULL_SONG&generationPlatform=suno')
      .expect(200);

    expect(catalog.listPublishedTracks).toHaveBeenCalledWith({
      category: undefined,
      q: undefined,
      limit: undefined,
      outputClass: 'FULL_SONG',
      generationPlatform: 'suno',
    });
  });

  it('rejects an unsupported output class filter', async () => {
    const catalog = {
      listPublishedTracks: vi.fn(),
    };
    app = await createCatalogApp(catalog);

    await request(app.getHttpServer())
      .get('/v1/catalog/tracks?outputClass=ALBUM')
      .expect(400);

    expect(catalog.listPublishedTracks).not.toHaveBeenCalled();
  });

  it('serves active generation platforms', async () => {
    const catalog = {
      listGenerationPlatforms: vi.fn().mockResolvedValue([
        {
          slug: 'suno',
          name: 'Suno',
          defaultOutputClass: 'FULL_SONG',
          sortOrder: 1,
        },
      ]),
    };
    app = await createCatalogApp(catalog);

    await request(app.getHttpServer())
      .get('/v1/catalog/platforms')
      .expect(200)
      .expect([
        {
          slug: 'suno',
          name: 'Suno',
          defaultOutputClass: 'FULL_SONG',
          sortOrder: 1,
        },
      ]);

    expect(catalog.listGenerationPlatforms).toHaveBeenCalledOnce();
  });

  it('serves public catalog track detail by id', async () => {
    const catalog = {
      getPublishedTrack: vi.fn().mockResolvedValue({
        id: 'track-1',
        title: 'Neon Pulse',
        status: 'COMMISSION_ELIGIBLE',
        aiOrigin: true,
        partner: { id: 'partner-1', name: 'Arcade FM' },
        creator: { id: 'creator-1', displayName: 'Mira', verified: true },
        categories: [{ id: 'cat-1', slug: 'synthwave', name: 'Synthwave' }],
      }),
    };
    app = await createCatalogApp(catalog);

    await request(app.getHttpServer())
      .get('/v1/catalog/tracks/track-1')
      .expect(200)
      .expect((response) => {
        expect(response.body).toEqual(
          expect.objectContaining({
            id: 'track-1',
            status: 'COMMISSION_ELIGIBLE',
          }),
        );
      });
    expect(catalog.getPublishedTrack).toHaveBeenCalledWith('track-1');
  });
});

async function createCatalogApp(catalog: Partial<CatalogService>) {
  const moduleRef = await Test.createTestingModule({
    controllers: [CatalogController],
    providers: [
      { provide: CatalogService, useValue: catalog },
      { provide: CategoryService, useValue: { list: vi.fn() } },
      {
        provide: CatalogUploadService,
        useValue: { uploadIntent: vi.fn(), confirmUpload: vi.fn() },
      },
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('v1');
  await app.init();
  return app;
}
