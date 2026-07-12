import { UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { InMemoryObjectStorageAdapter } from '../../src/media/adapters/in-memory-object-storage.adapter';
import { MediaService } from '../../src/media/media.service';
import { ThreatScanPort } from '../../src/media/ports/threat-scan.port';

describe('MediaService.storeAndScan', () => {
  it('stores media when the scan is clean', async () => {
    const storage = new InMemoryObjectStorageAdapter();
    const scanner: ThreatScanPort = {
      scanBytes: async () => ({ clean: true }),
    };
    const service = new MediaService(storage, scanner);

    await expect(
      service.storeAndScan('tracks/demo.mp3', Buffer.from('audio'), 'audio/mpeg', 'demo.mp3'),
    ).resolves.toEqual({ key: 'tracks/demo.mp3', clean: true });

    await expect(service.getSignedUrl('tracks/demo.mp3', 60)).resolves.toMatch(
      /^memory:\/\/tracks\/demo\.mp3\?exp=/,
    );
  });

  it('throws when the scan reports unsafe media', async () => {
    const storage = new InMemoryObjectStorageAdapter();
    const scanner: ThreatScanPort = {
      scanBytes: async () => ({ clean: false, detail: 'malware' }),
    };
    const service = new MediaService(storage, scanner);

    await expect(
      service.storeAndScan('tracks/bad.mp3', Buffer.from('bad'), 'audio/mpeg', 'bad.mp3'),
    ).rejects.toThrow(UnprocessableEntityException);
  });
});
