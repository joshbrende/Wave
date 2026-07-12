import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../ports/object-storage.port';

@Injectable()
export class InMemoryObjectStorageAdapter implements ObjectStoragePort {
  private readonly store = new Map<string, { body: Buffer; contentType: string }>();

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    this.store.set(key, { body: Buffer.from(body), contentType });
  }

  async getSignedGetUrl(key: string, expiresSeconds: number): Promise<string> {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresSeconds;
    return `memory://${key}?exp=${expiresAt}`;
  }
}
