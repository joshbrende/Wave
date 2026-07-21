import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../ports/object-storage.port';

export type DirectUploadToken = {
  key: string;
  contentType: string;
};

@Injectable()
export class InMemoryObjectStorageAdapter implements ObjectStoragePort {
  private readonly store = new Map<string, { body: Buffer; contentType: string }>();
  private readonly uploadTokens = new Map<
    string,
    DirectUploadToken & { expiresAt: number }
  >();

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    this.store.set(key, { body: Buffer.from(body), contentType });
  }

  async getObject(key: string): Promise<Buffer> {
    const object = this.store.get(key);
    if (!object) {
      throw new Error(`Object not found: ${key}`);
    }

    return Buffer.from(object.body);
  }

  async deleteObject(key: string): Promise<void> {
    this.store.delete(key);
  }

  async objectExists(key: string): Promise<boolean> {
    return this.store.has(key);
  }

  async getSignedGetUrl(key: string, expiresSeconds: number): Promise<string> {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresSeconds;
    return `memory://${key}?exp=${expiresAt}`;
  }

  async getSignedPutUrl(
    key: string,
    contentType: string,
    expiresSeconds: number,
  ): Promise<string> {
    const token = crypto.randomUUID();
    this.uploadTokens.set(token, {
      key,
      contentType,
      expiresAt: Date.now() + expiresSeconds * 1_000,
    });

    const apiUrl = process.env.API_PUBLIC_URL ?? 'http://localhost:3000';
    return `${apiUrl.replace(/\/$/, '')}/v1/media/direct/${token}`;
  }

  consumeSignedPutToken(token: string): DirectUploadToken | undefined {
    const upload = this.uploadTokens.get(token);
    this.uploadTokens.delete(token);

    if (!upload || upload.expiresAt <= Date.now()) {
      return undefined;
    }

    return { key: upload.key, contentType: upload.contentType };
  }
}
