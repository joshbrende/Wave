import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { raw } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryObjectStorageAdapter } from '../../src/media/adapters/in-memory-object-storage.adapter';
import {
  DirectUploadController,
  MAX_DIRECT_UPLOAD_BYTES,
} from '../../src/media/direct-upload.controller';
import { OBJECT_STORAGE } from '../../src/media/ports/object-storage.port';

type DirectUploadStorage = InMemoryObjectStorageAdapter & {
  getObject(key: string): Promise<Buffer>;
  objectExists(key: string): Promise<boolean>;
  getSignedPutUrl(key: string, contentType: string, expiresSeconds: number): Promise<string>;
  consumeSignedPutToken(token: string): {
    key: string;
    contentType: string;
  };
};

describe('InMemoryObjectStorageAdapter direct uploads', () => {
  it('stores a signed upload that can be retrieved', async () => {
    const storage = new InMemoryObjectStorageAdapter() as DirectUploadStorage;
    const body = Buffer.from('audio bytes');
    const signedUrl = await storage.getSignedPutUrl('creator/demo.mp3', 'audio/mpeg', 60);
    const token = new URL(signedUrl).pathname.split('/').at(-1)!;
    const upload = storage.consumeSignedPutToken(token);

    await storage.putObject(upload.key, body, upload.contentType);

    await expect(storage.objectExists('creator/demo.mp3')).resolves.toBe(true);
    await expect(storage.getObject('creator/demo.mp3')).resolves.toEqual(body);
  });

  it('deletes a stored object', async () => {
    const storage = new InMemoryObjectStorageAdapter() as DirectUploadStorage;
    await storage.putObject('creator/demo.mp3', Buffer.from('audio bytes'), 'audio/mpeg');

    await storage.deleteObject('creator/demo.mp3');

    await expect(storage.objectExists('creator/demo.mp3')).resolves.toBe(false);
  });

  it('reports a missing object as absent', async () => {
    const storage = new InMemoryObjectStorageAdapter() as DirectUploadStorage;

    await expect(storage.objectExists('creator/missing.mp3')).resolves.toBe(false);
  });
});

async function createDirectUploadApp(
  storage = new InMemoryObjectStorageAdapter(),
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [DirectUploadController],
    providers: [{ provide: OBJECT_STORAGE, useValue: storage }],
  }).compile();
  const nestApp = moduleRef.createNestApplication({ rawBody: true });
  nestApp.setGlobalPrefix('v1');
  nestApp.use(raw({ type: '*/*', limit: MAX_DIRECT_UPLOAD_BYTES }));
  await nestApp.init();
  return nestApp;
}

describe('DirectUploadController', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    vi.useRealTimers();
    await app?.close();
  });

  it('stores a body through a signed PUT URL', async () => {
    const storage = new InMemoryObjectStorageAdapter();
    app = await createDirectUploadApp(storage);

    const signedUrl = await storage.getSignedPutUrl('creator/direct.mp3', 'audio/mpeg', 60);
    const path = new URL(signedUrl).pathname;
    const body = Buffer.from('signed upload body');

    const response = await request(app.getHttpServer())
      .put(path)
      .set('Content-Type', 'audio/mpeg')
      .send(body);

    expect(response).toMatchObject({ status: 200, body: {} });

    await expect(storage.getObject('creator/direct.mp3')).resolves.toEqual(body);
  });

  it('rejects an unknown upload token with 404', async () => {
    app = await createDirectUploadApp();

    await request(app.getHttpServer())
      .put('/v1/media/direct/00000000-0000-0000-0000-000000000000')
      .set('Content-Type', 'audio/mpeg')
      .send(Buffer.from('body'))
      .expect(404);
  });

  it('rejects an expired upload token with 404', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-12T19:00:00.000Z'));

    const storage = new InMemoryObjectStorageAdapter();
    app = await createDirectUploadApp(storage);
    const signedUrl = await storage.getSignedPutUrl('creator/expired.mp3', 'audio/mpeg', 60);
    const path = new URL(signedUrl).pathname;

    vi.setSystemTime(new Date('2026-07-12T19:01:01.000Z'));

    await request(app.getHttpServer())
      .put(path)
      .set('Content-Type', 'audio/mpeg')
      .send(Buffer.from('body'))
      .expect(404);
  });

  it('rejects a Content-Type mismatch with 400', async () => {
    const storage = new InMemoryObjectStorageAdapter();
    app = await createDirectUploadApp(storage);
    const signedUrl = await storage.getSignedPutUrl('creator/wrong-type.mp3', 'audio/mpeg', 60);
    const path = new URL(signedUrl).pathname;

    await request(app.getHttpServer())
      .put(path)
      .set('Content-Type', 'audio/wav')
      .send(Buffer.from('body'))
      .expect(400);
  });

  it('rejects a body larger than 52428800 bytes with 413', async () => {
    const storage = new InMemoryObjectStorageAdapter();
    app = await createDirectUploadApp(storage);
    const signedUrl = await storage.getSignedPutUrl('creator/huge.mp3', 'audio/mpeg', 60);
    const path = new URL(signedUrl).pathname;

    await request(app.getHttpServer())
      .put(path)
      .set('Content-Type', 'audio/mpeg')
      .send(Buffer.alloc(MAX_DIRECT_UPLOAD_BYTES + 1))
      .expect(413);
  });
});
