import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { normalizeMediaCdnBase } from '../media-cdn-url';
import { ObjectStoragePort } from '../ports/object-storage.port';

type R2Credentials = {
  accessKeyId: string;
  secretAccessKey: string;
};

export function resolveGetPresignClient(opts: {
  internal: S3Client;
  cdnBase?: string;
  credentials: R2Credentials;
  region: string;
}): S3Client {
  const normalized = normalizeMediaCdnBase(opts.cdnBase);
  if (!normalized) {
    return opts.internal;
  }

  return new S3Client({
    region: opts.region,
    endpoint: normalized,
    forcePathStyle: true,
    credentials: opts.credentials,
  });
}

@Injectable()
export class R2ObjectStorageAdapter implements ObjectStoragePort {
  private readonly bucketName: string;
  private readonly client: S3Client;
  private readonly getPresignClient: S3Client;

  constructor(config: ConfigService) {
    const accountId = config.get<string>('R2_ACCOUNT_ID');
    const endpoint =
      config.get<string>('R2_ENDPOINT') ??
      (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);
    const credentials: R2Credentials = {
      accessKeyId: config.getOrThrow<string>('R2_ACCESS_KEY_ID'),
      secretAccessKey: config.getOrThrow<string>('R2_SECRET_ACCESS_KEY'),
    };
    const region = config.get<string>('R2_REGION') ?? 'auto';

    this.bucketName = config.getOrThrow<string>('R2_BUCKET');
    this.client = new S3Client({
      region,
      endpoint,
      forcePathStyle: true,
      credentials,
    });
    this.getPresignClient = resolveGetPresignClient({
      internal: this.client,
      cdnBase: config.get<string>('MEDIA_CDN_BASE_URL'),
      credentials,
      region,
    });
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async getObject(key: string): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );

    if (!result.Body) {
      throw new Error(`Object not found: ${key}`);
    }

    return Buffer.from(await result.Body.transformToByteArray());
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );
  }

  async objectExists(key: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      );
      return true;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        ('$metadata' in error || 'name' in error) &&
        ((('$metadata' in error &&
          typeof error.$metadata === 'object' &&
          error.$metadata !== null &&
          'httpStatusCode' in error.$metadata &&
          error.$metadata.httpStatusCode === 404) ||
          ('name' in error && error.name === 'NotFound')))
      ) {
        return false;
      }

      throw error;
    }
  }

  async getSignedGetUrl(key: string, expiresSeconds: number): Promise<string> {
    return getSignedUrl(
      this.getPresignClient,
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
      { expiresIn: expiresSeconds },
    );
  }

  async getSignedPutUrl(
    key: string,
    contentType: string,
    expiresSeconds: number,
  ): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn: expiresSeconds },
    );
  }
}
