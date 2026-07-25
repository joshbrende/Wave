import { S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import {
  R2ObjectStorageAdapter,
  resolveGetPresignClient,
} from '../../src/media/adapters/r2-object-storage.adapter';

const testCredentials = {
  accessKeyId: 'test-access-key',
  secretAccessKey: 'test-secret-key',
};

function mockConfig(overrides: Record<string, string>): ConfigService {
  return {
    get: (key: string) => overrides[key],
    getOrThrow: (key: string) => {
      const value = overrides[key];
      if (value === undefined) {
        throw new Error(`Missing config: ${key}`);
      }
      return value;
    },
  } as ConfigService;
}

const baseR2Config: Record<string, string> = {
  R2_BUCKET: 'wave-media',
  R2_ACCESS_KEY_ID: testCredentials.accessKeyId,
  R2_SECRET_ACCESS_KEY: testCredentials.secretAccessKey,
  R2_ENDPOINT: 'https://abc.r2.cloudflarestorage.com',
  R2_REGION: 'auto',
};

describe('resolveGetPresignClient', () => {
  it('returns the internal client when cdnBase is unset', () => {
    const internal = new S3Client({
      region: 'auto',
      endpoint: 'https://abc.r2.cloudflarestorage.com',
      forcePathStyle: true,
      credentials: testCredentials,
    });

    const result = resolveGetPresignClient({
      internal,
      credentials: testCredentials,
      region: 'auto',
    });

    expect(result).toBe(internal);
  });

  it('returns a distinct client when cdnBase is set', () => {
    const internal = new S3Client({
      region: 'auto',
      endpoint: 'https://abc.r2.cloudflarestorage.com',
      forcePathStyle: true,
      credentials: testCredentials,
    });

    const result = resolveGetPresignClient({
      internal,
      cdnBase: 'https://media.example',
      credentials: testCredentials,
      region: 'auto',
    });

    expect(result).not.toBe(internal);
  });
});

describe('R2ObjectStorageAdapter CDN presign', () => {
  it('signs GET URLs with MEDIA_CDN_BASE_URL host when configured', async () => {
    const adapter = new R2ObjectStorageAdapter(
      mockConfig({
        ...baseR2Config,
        MEDIA_CDN_BASE_URL: 'https://media.example',
      }),
    );

    const url = await adapter.getSignedGetUrl('tracks/demo.mp3', 3600);

    expect(url).toContain('media.example');
    expect(url).not.toContain('abc.r2.cloudflarestorage.com');
  });

  it('signs PUT URLs with the internal R2 endpoint even when CDN base is set', async () => {
    const adapter = new R2ObjectStorageAdapter(
      mockConfig({
        ...baseR2Config,
        MEDIA_CDN_BASE_URL: 'https://media.example',
      }),
    );

    const url = await adapter.getSignedPutUrl('tracks/demo.mp3', 'audio/mpeg', 3600);

    expect(url).toContain('abc.r2.cloudflarestorage.com');
    expect(url).not.toContain('media.example');
  });

  it('signs GET URLs with the internal endpoint when MEDIA_CDN_BASE_URL is unset', async () => {
    const adapter = new R2ObjectStorageAdapter(mockConfig(baseR2Config));

    const url = await adapter.getSignedGetUrl('tracks/demo.mp3', 3600);

    expect(url).toContain('abc.r2.cloudflarestorage.com');
  });
});
