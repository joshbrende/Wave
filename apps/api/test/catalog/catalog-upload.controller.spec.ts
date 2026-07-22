import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CatalogController } from '../../src/catalog/catalog.controller';

describe('CatalogController upload routes', () => {
  it('delegates a signed upload intent for the authenticated creator', async () => {
    const uploads = {
      uploadIntent: vi.fn().mockResolvedValue({ trackId: 'track-1' }),
      confirmUpload: vi.fn(),
    };
    const controller = new CatalogController({} as never, {} as never, uploads as never);

    await expect(
      controller.uploadIntent(
        { id: 'user-1', roles: ['CREATOR'] },
        { contentType: 'audio/mpeg', byteSize: 100 },
      ),
    ).resolves.toEqual({ trackId: 'track-1' });
    expect(uploads.uploadIntent).toHaveBeenCalledWith(
      { id: 'user-1', roles: ['CREATOR'] },
      { contentType: 'audio/mpeg', byteSize: 100 },
    );
  });

  it('rejects confirm-upload without an authenticated user', () => {
    const uploads = { uploadIntent: vi.fn(), confirmUpload: vi.fn() };
    const controller = new CatalogController({} as never, {} as never, uploads as never);

    expect(() => controller.confirmUpload('track-1', undefined, { title: 'Neon Pulse' })).toThrow(
      UnauthorizedException,
    );
    expect(uploads.confirmUpload).not.toHaveBeenCalled();
  });
});
